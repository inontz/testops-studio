import { spawn, type ChildProcess } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";

/**
 * Real execution engine — runs testing tools inside Docker containers on a
 * remote docker host (default root@192.168.1.14) over SSH.
 *
 * - playwright  → mcr.microsoft.com/playwright + custom `testops-playwright`
 *                 image (playwright npm lib preinstalled). Records a real
 *                 browser video + screenshot per step.
 * - k6          → grafana/k6 image, script piped over stdin.
 * - api checks  → curlimages/curl image (status code check).
 * - everything else → simulated wait, clearly marked in the log.
 */

export const SSH_TARGET = process.env.TESTOPS_DOCKER_SSH || "root@192.168.1.14";
const JOBS_ROOT = "/tmp/testops-runs"; // local artifact store
const REMOTE_JOBS_ROOT = "/opt/testops-jobs"; // on the docker host

export type RealStepStatus = "pending" | "running" | "success" | "failed";

export type RealStep = {
  tool: string;
  label: string;
  status: RealStepStatus;
  summary: string;
  log: string[];
  durationMs: number;
  videoUrl?: string;
  screenshotUrl?: string;
};

export type RealJob = {
  id: string;
  workflowId: string;
  workflowName: string;
  target: string;
  startedAt: number;
  status: "running" | "success" | "failed";
  durationMs: number;
  paused: boolean;
  stopped: boolean;
  steps: RealStep[];
  child: ChildProcess | null;
  container: string | null;
};

const jobs = new Map<string, RealJob>();
const MAX_JOBS = 40;

class StopError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function sshSpawn(cmd: string[], stdin?: string): ChildProcess {
  const child = spawn("ssh", ["-o", "BatchMode=yes", "-o", "LogLevel=ERROR", SSH_TARGET, ...cmd], {
    stdio: stdin ? ["pipe", "pipe", "pipe"] : ["ignore", "pipe", "pipe"],
  });
  if (stdin) child.stdin?.end(stdin);
  return child;
}

function sshRun(cmd: string[], timeoutMs = 30_000): Promise<number> {
  return new Promise((resolve) => {
    const child = sshSpawn(cmd);
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.on("error", () => {
      clearTimeout(timer);
      resolve(1);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve(code ?? 1);
    });
  });
}

function sshCapture(cmd: string[], timeoutMs = 30_000): Promise<string> {
  return new Promise((resolve) => {
    const child = sshSpawn(cmd);
    let out = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.stdout?.on("data", (d) => (out += d));
    child.on("error", () => {
      clearTimeout(timer);
      resolve("");
    });
    child.on("close", () => {
      clearTimeout(timer);
      resolve(out);
    });
  });
}

/** split streamed output into complete log lines */
function lineSink(step: RealStep) {
  let buf = "";
  return (chunk: Buffer | string) => {
    buf += typeof chunk === "string" ? chunk : chunk.toString("utf8");
    const parts = buf.split("\n");
    buf = parts.pop() ?? "";
    for (const line of parts) {
      const t = line.trim();
      if (t) step.log.push(t);
      if (step.log.length > 200) step.log.splice(0, step.log.length - 200);
    }
  };
}

/* ------------------------------------------------------------------ api */

export function getJob(id: string): RealJob | undefined {
  return jobs.get(id);
}

export function snapshot(job: RealJob) {
  return {
    id: job.id,
    workflowId: job.workflowId,
    status: job.status,
    startedAt: job.startedAt,
    durationMs: job.durationMs,
    paused: job.paused,
    steps: job.steps.map((s) => ({
      tool: s.tool,
      label: s.label,
      status: s.status,
      summary: s.summary,
      log: [...s.log],
      durationMs: s.durationMs,
      videoUrl: s.videoUrl,
      screenshotUrl: s.screenshotUrl,
    })),
  };
}

export function startJob(input: {
  id: string;
  workflowId: string;
  workflowName: string;
  target: string;
  steps: { tool: string; args: Record<string, string> }[];
}): RealJob {
  // evict finished jobs beyond the cap
  while (jobs.size >= MAX_JOBS) {
    const oldest = [...jobs.values()].find((j) => j.status !== "running") ?? [...jobs.values()][0];
    if (oldest.status === "running") stopJob(oldest.id);
    jobs.delete(oldest.id);
  }

  const job: RealJob = {
    id: input.id,
    workflowId: input.workflowId,
    workflowName: input.workflowName,
    target: input.target,
    startedAt: Date.now(),
    status: "running",
    durationMs: 0,
    paused: false,
    stopped: false,
    child: null,
    container: null,
    steps: input.steps.map((s) => ({
      tool: s.tool,
      label: s.tool,
      status: "pending",
      summary: "",
      log: [],
      durationMs: 0,
    })),
  };
  jobs.set(job.id, job);
  void execute(job, input.steps);
  return job;
}

export function stopJob(id: string): void {
  const job = jobs.get(id);
  if (!job) return;
  job.stopped = true;
  if (job.container) void sshRun(["docker", "stop", "-t", "2", job.container], 15_000);
  try {
    job.child?.kill("SIGKILL");
  } catch {
    /* already gone */
  }
}

export function pauseJob(id: string): void {
  const job = jobs.get(id);
  if (!job || job.status !== "running") return;
  job.paused = true;
  const active = job.steps.find((s) => s.status === "running");
  if (active) {
    active.log.push("⏸ paused by user");
    if (job.container) void sshRun(["docker", "pause", job.container], 15_000);
  }
}

export function resumeJob(id: string): void {
  const job = jobs.get(id);
  if (!job || job.status !== "running") return;
  job.paused = false;
  const active = job.steps.find((s) => s.status === "running");
  if (active) {
    active.log.push("▶ resumed by user");
    if (job.container) void sshRun(["docker", "unpause", job.container], 15_000);
  }
}

/* ---------------------------------------------------------------- health */

export type ToolHealth = {
  ok: boolean;
  host: string;
  ssh: boolean;
  latencyMs: number;
  images: Record<string, boolean>;
  checkedAt: number;
};

let healthCache: { at: number; data: ToolHealth } | null = null;

export async function healthCheck(): Promise<ToolHealth> {
  if (healthCache && Date.now() - healthCache.at < 10_000) return healthCache.data;
  const t0 = Date.now();
  const out = await sshCapture(
    ["docker", "images", "--format", "{{.Repository}}:{{.Tag}}"],
    8_000,
  );
  const data: ToolHealth = {
    ok: out.includes("testops-playwright"),
    host: SSH_TARGET,
    ssh: out.trim().length > 0,
    latencyMs: Date.now() - t0,
    images: {
      "testops-playwright": out.includes("testops-playwright:"),
      "grafana/k6": out.includes("grafana/k6:"),
      "curlimages/curl": out.includes("curlimages/curl:"),
    },
    checkedAt: Date.now(),
  };
  healthCache = { at: Date.now(), data };
  return data;
}

/* ------------------------------------------------------------- executor */

async function execute(
  job: RealJob,
  wfSteps: { tool: string; args: Record<string, string> }[],
): Promise<void> {
  for (let i = 0; i < wfSteps.length; i++) {
    const ws = wfSteps[i];
    const step = job.steps[i];
    if (job.stopped) break;

    step.status = "running";
    step.log.push(`start target=${job.target} · ${new Date().toLocaleTimeString()}`);
    const t0 = Date.now();
    let failed = false;
    try {
      switch (ws.tool) {
        case "playwright":
          failed = await runPlaywright(job, ws, step, i);
          break;
        case "k6":
          failed = await runK6(job, ws, step, i);
          break;
        case "bruno":
        case "schemathesis":
          failed = await runHttpCheck(job, ws, step, i);
          break;
        default:
          failed = await runSimulated(job, ws, step);
      }
      step.status = failed ? "failed" : "success";
    } catch (e) {
      if (e instanceof StopError) {
        step.status = "failed";
        step.summary = "cancelled by user";
        step.log.push("✗ cancelled by user");
        failed = true;
      } else {
        step.status = "failed";
        step.summary = "error";
        step.log.push(`✗ error: ${e instanceof Error ? e.message : String(e)}`);
        failed = true;
      }
    }
    step.durationMs = Date.now() - t0;

    if (failed) {
      for (const rest of job.steps.slice(i + 1)) {
        if (rest.status === "pending") {
          rest.status = "failed";
          rest.summary = "skipped (previous step failed)";
        }
      }
      break;
    }
  }

  job.status = job.steps.some((s) => s.status === "failed") ? "failed" : "success";
  job.durationMs = Date.now() - job.startedAt;
  job.container = null;
  job.child = null;
}

async function gate(job: RealJob, container?: string): Promise<void> {
  // hold while paused (container-level pause for real tools)
  if (!container && job.paused) {
    const end = Date.now() + 24 * 3600_000;
    while (job.paused && !job.stopped && Date.now() < end) await sleep(400);
  }
  if (job.stopped) throw new StopError();
}

async function simWait(job: RealJob, ms: number): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (job.stopped) throw new StopError();
    if (job.paused) {
      await sleep(400);
      continue;
    }
    await sleep(Math.min(400, end - Date.now()));
  }
}

/* ------------------------------------------------------------ playwright */

function playwrightScript(): string {
  return `
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
(async () => {
  const url = process.env.TESTOPS_URL;
  const work = "/work";
  const idx = process.env.TESTOPS_STEP;
  const videoDir = path.join(work, "vid-" + idx);
  fs.mkdirSync(videoDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: videoDir, size: { width: 1280, height: 720 } },
  });
  const page = await ctx.newPage();
  let ok = false;
  try {
    const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 });
    const status = resp ? resp.status() : null;
    const title = await page.title();
    console.log("page status: " + status);
    console.log("page title: " + title);
    ok = !!status && status < 400;
    console.log(ok ? "✓ page loaded successfully" : "✗ FAIL: unexpected status " + status);
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(work, "shot-" + idx + ".png") });
  } catch (e) {
    console.log("✗ FAIL: " + String(e && e.message ? e.message.split("\\n")[0] : e));
  }
  await ctx.close();
  await browser.close();
  try {
    const vids = fs.readdirSync(videoDir);
    if (vids.length) fs.renameSync(path.join(videoDir, vids[0]), path.join(work, "video-" + idx + ".webm"));
  } catch {}
  process.exit(ok ? 0 : 1);
})();
`;
}

async function fetchRemoteFile(jobId: string, remoteName: string, localName: string): Promise<boolean> {
  const localDir = path.join(JOBS_ROOT, jobId);
  await mkdir(localDir, { recursive: true });
  const localPath = path.join(localDir, localName);
  // binary-safe transfer: pipe ssh stdout straight into a local file
  const child = sshSpawn(["cat", `${REMOTE_JOBS_ROOT}/${jobId}/${remoteName}`]);
  const ws = createWriteStream(localPath);
  child.stdout?.pipe(ws);
  await new Promise<void>((resolve) => {
    child.on("close", () => ws.end());
    child.on("error", () => {
      ws.destroy();
      resolve();
    });
    ws.on("finish", () => resolve());
  });
  try {
    return (await stat(localPath)).size > 0;
  } catch {
    return false;
  }
}

async function runPlaywright(
  job: RealJob,
  ws: { args: Record<string, string> },
  step: RealStep,
  idx: number,
): Promise<boolean> {
  const url = ws.args.url || job.target;
  const remoteDir = `${REMOTE_JOBS_ROOT}/${job.id}`;
  const container = `testops-${job.id}-${idx}`;
  job.container = container;
  const sink = lineSink(step);
  step.log.push(`⚙ real run — playwright container on docker host (${SSH_TARGET})`);
  step.log.push(`$ docker run --rm testops-playwright node /work/step-${idx}.js  # ${url}`);

  await sshRun(["mkdir", "-p", remoteDir]);
  const scriptB64 = Buffer.from(playwrightScript()).toString("base64");
  await sshRun(["sh", "-c", `"echo ${scriptB64} | base64 -d > ${remoteDir}/step-${idx}.js"`]);

  const child = sshSpawn(
    [
      "docker",
      "run",
      "--rm",
      "--name",
      container,
      "-v",
      `${remoteDir}:/work`,
      "-e",
      `TESTOPS_URL=${url}`,
      "-e",
      `TESTOPS_STEP=${idx}`,
      "-e",
      "NODE_PATH=/usr/lib/node_modules",
      "testops-playwright",
      "node",
      `/work/step-${idx}.js`,
    ],
    undefined,
  );
  job.child = child;
  child.stdout?.on("data", sink);
  child.stderr?.on("data", sink);
  const code = await new Promise<number>((resolve) => {
    const timer = setTimeout(() => child.kill("SIGKILL"), 180_000);
    child.on("error", (e) => {
      clearTimeout(timer);
      sink(`✗ ssh error: ${e.message}`);
      resolve(1);
    });
    child.on("close", (c) => {
      clearTimeout(timer);
      resolve(c ?? 1);
    });
  });
  job.child = null;

  if (job.stopped) throw new StopError();

  // pull artifacts back from the docker host
  if (await fetchRemoteFile(job.id, `video-${idx}.webm`, `video-${idx}.webm`)) {
    step.videoUrl = `/api/real-run/file?job=${job.id}&name=video-${idx}.webm`;
    step.log.push("→ browser video recorded (เปิดดูได้ด้านล่าง)");
  }
  if (await fetchRemoteFile(job.id, `shot-${idx}.png`, `shot-${idx}.png`)) {
    step.screenshotUrl = `/api/real-run/file?job=${job.id}&name=shot-${idx}.png`;
  }

  const ok = code === 0;
  step.summary = ok ? "page loaded (real)" : "page check failed (real)";
  return !ok;
}

/* -------------------------------------------------------------------- k6 */

async function runK6(
  job: RealJob,
  ws: { args: Record<string, string> },
  step: RealStep,
  idx: number,
): Promise<boolean> {
  const url = ws.args.url || job.target;
  const vus = Math.min(Math.max(parseInt(ws.args.vus || "1", 10) || 1, 1), 100);
  const duration = /^\d+[smh]?$/.test(ws.args.duration || "") ? ws.args.duration : "10s";
  const container = `testops-${job.id}-${idx}`;
  job.container = container;
  const sink = lineSink(step);
  step.log.push(`⚙ real run — k6 container on docker host (${SSH_TARGET})`);
  step.log.push(`$ k6 run --vus ${vus} --duration ${duration}  # ${url}`);

  const script = `
import http from 'k6/http';
import { check, sleep } from 'k6';
export const options = { vus: ${vus}, duration: '${duration}' };
export default function () {
  const res = http.get(__ENV.K6_URL);
  check(res, { 'status < 400': (r) => r.status > 0 && r.status < 400 });
  sleep(0.5);
}
`;
  const secs = parseSeconds(duration);
  const child = sshSpawn(
    [
      "docker",
      "run",
      "--rm",
      "--name",
      container,
      "-i",
      "-e",
      `K6_URL=${url}`,
      "grafana/k6:latest",
      "run",
      "-u",
      String(vus),
      "-d",
      duration,
      "-",
    ],
    script,
  );
  job.child = child;
  child.stdout?.on("data", sink);
  child.stderr?.on("data", sink);
  const code = await new Promise<number>((resolve) => {
    const timer = setTimeout(() => child.kill("SIGKILL"), (secs + 90) * 1000);
    child.on("error", (e) => {
      clearTimeout(timer);
      sink(`✗ ssh error: ${e.message}`);
      resolve(1);
    });
    child.on("close", (c) => {
      clearTimeout(timer);
      resolve(c ?? 1);
    });
  });
  job.child = null;
  if (job.stopped) throw new StopError();
  step.summary = code === 0 ? `load test passed (real, ${vus} VUs)` : "load test failed (real)";
  return code !== 0;
}

function parseSeconds(d: string): number {
  const m = /^(\d+)([smh]?)$/.exec(d);
  if (!m) return 30;
  const n = parseInt(m[1], 10);
  return m[2] === "m" ? n * 60 : m[2] === "h" ? n * 3600 : n;
}

/* ------------------------------------------------------------- http check */

async function runHttpCheck(
  job: RealJob,
  ws: { args: Record<string, string> },
  step: RealStep,
  idx: number,
): Promise<boolean> {
  const url = ws.args.collection || ws.args.spec || job.target;
  const container = `testops-${job.id}-${idx}`;
  job.container = container;
  const sink = lineSink(step);
  step.log.push(`⚙ real run — curl container on docker host (${SSH_TARGET})`);
  step.log.push(`$ curl -sS -o /dev/null -w "%{http_code}" ${url}`);

  const out = await sshCapture(
    [
      "docker",
      "run",
      "--rm",
      "--name",
      container,
      "curlimages/curl:latest",
      "-sS",
      "-o",
      "/dev/null",
      "-w",
      "%{http_code}",
      "--max-time",
      "25",
      url,
    ],
    45_000,
  );
  if (job.stopped) throw new StopError();
  for (const line of out.split("\n")) if (line.trim()) step.log.push(line.trim());
  const code = parseInt(out.trim().split(" ")[0] ?? "", 10);
  const ok = !Number.isNaN(code) && code > 0 && code < 400;
  step.log.push(ok ? `✓ HTTP ${code} — OK` : `✗ HTTP ${Number.isNaN(code) ? "no response" : code} — FAIL`);
  step.summary = ok ? `HTTP ${code} (real)` : "target unreachable (real)";
  return !ok;
}

/* -------------------------------------------------------------- simulated */

const SIM_NAMES: Record<string, string> = {
  zap: "OWASP ZAP",
  nuclei: "nuclei",
  locust: "Locust",
  appium: "Appium",
  maestro: "Maestro",
};

async function runSimulated(job: RealJob, ws: { tool: string; args: Record<string, string> }, step: RealStep): Promise<boolean> {
  const name = SIM_NAMES[ws.tool] ?? ws.tool;
  step.log.push(`⚙ simulated — ${name} ยังไม่ถูก deploy บน docker host จึงจำลองผลให้`);
  step.log.push(`$ ${ws.tool} run --target=${job.target}`);
  await simWait(job, 1500 + Math.random() * 2500);
  const ok = Math.random() > 0.15;
  step.log.push(
    ok ? "✓ simulated result: all checks passed" : "✗ simulated result: checks failed",
  );
  step.summary = ok ? "passed (simulated)" : "failed (simulated)";
  return !ok;
}
