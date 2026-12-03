import { NextResponse } from "next/server";
import {
  getJob,
  pauseJob,
  resumeJob,
  snapshot,
  startJob,
  stopJob,
} from "@/server/real-runs";
import { TOOLS } from "@/lib/tools";

const JOB_ID_RE = /^[a-z0-9]{4,24}$/;

type StartBody = {
  action: "start";
  run: {
    id: string;
    workflowId: string;
    workflowName: string;
    target: string;
    steps: { tool: string; args: Record<string, string> }[];
  };
};

type ActionBody = { action: "stop" | "pause" | "resume"; id: string };

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!JOB_ID_RE.test(id)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  const job = getJob(id);
  if (!job) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(snapshot(job));
}

export async function POST(request: Request) {
  let body: StartBody | ActionBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }

  if (body.action === "start") {
    const run = body.run;
    if (!run || !JOB_ID_RE.test(run.id ?? "")) {
      return NextResponse.json({ error: "bad run id" }, { status: 400 });
    }
    if (!Array.isArray(run.steps) || run.steps.length === 0 || run.steps.length > 20) {
      return NextResponse.json({ error: "bad steps" }, { status: 400 });
    }
    const known = new Set(TOOLS.map((t) => t.id as string));
    for (const s of run.steps) {
      if (!known.has(s.tool)) return NextResponse.json({ error: "unknown tool" }, { status: 400 });
    }
    const job = startJob({
      id: run.id,
      workflowId: String(run.workflowId ?? ""),
      workflowName: String(run.workflowName ?? "workflow"),
      target: String(run.target ?? ""),
      steps: run.steps.map((s) => ({
        tool: String(s.tool),
        args: s.args && typeof s.args === "object" ? s.args : {},
      })),
    });
    return NextResponse.json({ id: job.id, status: job.status });
  }

  const { action, id } = body as ActionBody;
  if (!JOB_ID_RE.test(id ?? "")) return NextResponse.json({ error: "bad id" }, { status: 400 });
  if (action === "stop") stopJob(id);
  else if (action === "pause") pauseJob(id);
  else if (action === "resume") resumeJob(id);
  else return NextResponse.json({ error: "bad action" }, { status: 400 });
  return NextResponse.json({ ok: true });
}
