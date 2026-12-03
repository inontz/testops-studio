"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  AppState,
  Run,
  RunStatus,
  StepRun,
  StepRunStatus,
  Workflow,
  WorkflowStep,
} from "./types";
import { TOOL_MAP, defaultArgs } from "./tools";

const STORAGE_KEY = "testops-studio-v1";
const uid = () =>
  typeof window === "undefined"
    ? "srv-" + Date.now().toString(36)
    : Math.random().toString(36).slice(2, 10);

/* ------------------------------------------------------------------ seed */

function seedWorkflow(
  id: string,
  name: string,
  target: string,
  schedule: Workflow["schedule"],
  tags: string[],
  steps: Pick<WorkflowStep, "tool" | "args">[],
): Workflow {
  return {
    id,
    name,
    target,
    schedule,
    enabled: true,
    tags,
    steps: steps.map((s, i) => ({
      id: `${id}-step-${i}`,
      tool: s.tool,
      args: Object.keys(s.args ?? {}).length ? s.args : defaultArgs(s.tool),
    })),
    createdAt: 1700000000000,
  };
}

function seedState(): AppState {
  const smoke = seedWorkflow(
    "wf-smoke",
    "Checkout smoke test",
    "https://staging.acme.io",
    "hourly",
    ["staging", "smoke"],
    [
      { tool: "bruno", args: { collection: "api-tests/checkout", env: "staging" } },
      { tool: "playwright", args: { url: "https://staging.acme.io/checkout", browser: "chromium", spec: "tests/smoke/*.spec.ts", headed: "false" } },
    ],
  );
  const load = seedWorkflow(
    "wf-load",
    "API load check",
    "https://api.acme.io",
    "daily",
    ["api", "load"],
    [
      { tool: "schemathesis", args: { spec: "https://api.acme.io/openapi.json", hypotheses: "100", checks: "all" } },
      { tool: "k6", args: { url: "https://api.acme.io/health", vus: "50", duration: "30s", script: "scripts/health.js" } },
    ],
  );
  const sec = seedWorkflow(
    "wf-sec",
    "Nightly security sweep",
    "https://acme.io",
    "daily",
    ["security"],
    [
      { tool: "nuclei", args: { url: "https://acme.io", severity: "critical,high", tags: "cve,misconfig" } },
      { tool: "zap", args: { url: "https://acme.io", scan: "spider+active" } },
    ],
  );
  return {
    workflows: [smoke, load, sec],
    runs: [],
    toolEnabled: {
      playwright: true,
      k6: true,
      locust: true,
      schemathesis: true,
      bruno: true,
      zap: true,
      nuclei: true,
      appium: true,
      maestro: true,
    },
  };
}

/* ------------------------------------------------------------------ store */

type Store = {
  state: AppState;
  scheduleTick: number;
  addWorkflow: (w: Omit<Workflow, "id" | "createdAt">) => void;
  updateWorkflow: (id: string, patch: Partial<Workflow>) => void;
  removeWorkflow: (id: string) => void;
  toggleTool: (id: keyof AppState["toolEnabled"], on: boolean) => void;
  runNow: (workflowId: string) => void;
  stopRun: (runId: string) => void;
  pauseRun: (runId: string) => void;
  resumeRun: (runId: string) => void;
};

const StoreCtx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(StoreCtx);
  if (!s) throw new Error("useStore must be used inside <StoreProvider>");
  return s;
}

const MAX_RUNS = 60;

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(seedState);

  /* hydrate from localStorage after mount — initial render must match the
     server, otherwise React throws a text-mismatch hydration error */
  useEffect(() => {
    hydratedRef.current = false;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as AppState;
        /* runs "in flight" when the page unloaded have no timers anymore —
           normalize them so they don't look stuck forever */
        saved.runs = saved.runs.map((r) => {
          if (r.status !== "running" && r.status !== "queued") return r;
          return {
            ...r,
            status: "failed" as const,
            durationMs: r.durationMs || Date.now() - r.startedAt,
            steps: r.steps.map((s) =>
              s.status === "running" || s.status === "pending"
                ? { ...s, status: "failed" as const, summary: "interrupted (page reloaded)" }
                : s,
            ),
          };
        });
        setState(saved);
      }
    } catch {
      /* ignore */
    }
    hydratedRef.current = true;
  }, []);

  const [scheduleTick, setScheduleTick] = useState(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  /* persist */
  const hydratedRef = useRef(false);
  useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }, [state]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const later = useCallback((fn: () => void, ms: number) => {
    const t = setTimeout(fn, ms);
    timers.current.push(t);
  }, []);

  /* -------- simulated run engine -------- */

  const startRun = useCallback(
    (wf: Workflow, trigger: Run["trigger"]) => {
      const runId = uid();
      const stepRuns: StepRun[] = wf.steps.map((s) => ({
        stepId: s.id,
        tool: s.tool,
        label: TOOL_MAP[s.tool]?.name ?? s.tool,
        status: "pending",
        summary: "",
        log: [],
        durationMs: 0,
      }));
      const run: Run = {
        id: runId,
        workflowId: wf.id,
        workflowName: wf.name,
        target: wf.target,
        trigger,
        startedAt: Date.now(),
        status: "running",
        durationMs: 0,
        steps: stepRuns,
      };
      setState((s) => ({ ...s, runs: [run, ...s.runs].slice(0, MAX_RUNS) }));

      let i = 0;
      const totalStart = Date.now();

      const runStep = () => {
        if (i >= wf.steps.length || stateRef.current.runs.find((r) => r.id === runId)?.status !== "running") {
          finish();
          return;
        }
        const step = wf.steps[i];
        const def = TOOL_MAP[step.tool];
        const idx = i;

        const setStep = (mut: (sr: StepRun) => StepRun, runStatus?: RunStatus) =>
          setState((s) => ({
            ...s,
            runs: s.runs.map((r) =>
              r.id !== runId
                ? r
                : {
                    ...r,
                    status: r.status === "queued" ? "running" : (runStatus ?? r.status),
                    steps: r.steps.map((sr, k) => (k === idx ? mut(sr) : sr)),
                  },
            ),
          }));

        setStep((sr) => ({
          ...sr,
          status: "running",
          log: [
            `start target=${wf.target} · ${new Date().toLocaleTimeString()}`,
            `$ ${def?.name.toLowerCase()} run --target=${wf.target}`,
          ],
        }));

        const duration = 1200 + Math.random() * 3500;
        const ok = Math.random() > 0.12;

        const complete = () => {
          const argsStr = Object.entries(step.args)
            .map(([k, v]) => `${k}=${v}`)
            .join(" ");
          const log = [
            `$ ${def?.name.toLowerCase()} run --target=${wf.target} ${argsStr}`,
            `→ ${ok ? "completed in " + (duration / 1000).toFixed(1) + "s" : "FAILED"}`,
            ok
              ? `✓ result: ${def?.category === "security" ? "0 critical findings" : def?.category === "load" ? "p95 182 ms · 0 errors" : "all assertions passed"}`
              : `✗ result: ${def?.category === "security" ? "1 critical finding: exposed .git/config" : "assertion failed: expected status 200, got 502"}`,
          ];
          setStep(
            (sr) => ({
              ...sr,
              status: ok ? "success" : "failed",
              summary: ok
                ? def?.category === "security"
                  ? "0 critical findings"
                  : "passed"
                : "assertion failed",
              log,
              durationMs: Math.round(duration),
            }),
            ok ? undefined : "failed",
          );

          i += 1;
          if (!ok) {
            finish();
            return;
          }
          if (i >= wf.steps.length) {
            finish();
          } else {
            runStep();
          }
        };

        // hold the simulated clock while the run is paused; bail out
        // entirely when the run was stopped or removed
        const gate = () => {
          const run = stateRef.current.runs.find((r) => r.id === runId);
          if (!run || run.status !== "running") return;
          if (run.paused) {
            later(gate, 400);
            return;
          }
          complete();
        };
        later(gate, duration);
      };

      const finish = () => {
        setState((s) => ({
          ...s,
          runs: s.runs.map((r) => {
            if (r.id !== runId) return r;
            const anyFail = r.steps.some((sr) => sr.status === "failed");
            const done = anyFail
              ? "failed"
              : r.steps.every((sr) => sr.status === "success")
                ? "success"
                : r.status;
            return {
              ...r,
              status: done as RunStatus,
              durationMs: Date.now() - totalStart,
            };
          }),
        }));
      };

      runStep();
    },
    [later],
  );

  const startedRef = useRef<string[]>([]);
  const runNow = useCallback(
    (workflowId: string) => {
      const wf = stateRef.current.workflows.find((w) => w.id === workflowId);
      if (!wf) return;
      const key = `${wf.id}:${Date.now()}`;
      startedRef.current.push(key);
      startRun(wf, "manual");
    },
    [startRun],
  );

  /* -------- run control (stop / pause / resume) -------- */

  const stopRun = useCallback((runId: string) => {
    setState((s) => ({
      ...s,
      runs: s.runs.map((r) =>
        r.id !== runId
          ? r
          : {
              ...r,
              paused: false,
              status: "failed" as const,
              durationMs: Date.now() - r.startedAt,
              steps: r.steps.map((sr) =>
                sr.status === "running" || sr.status === "pending"
                  ? {
                      ...sr,
                      status: "failed" as const,
                      summary: "cancelled by user",
                      log: [...sr.log, "✗ cancelled by user"],
                    }
                  : sr,
              ),
            },
      ),
    }));
  }, []);

  const pauseRun = useCallback((runId: string) => {
    setState((s) => ({
      ...s,
      runs: s.runs.map((r) =>
        r.id === runId && r.status === "running" && !r.paused
          ? {
              ...r,
              paused: true,
              steps: r.steps.map((sr) =>
                sr.status === "running"
                  ? { ...sr, log: [...sr.log, "⏸ paused by user"] }
                  : sr,
              ),
            }
          : r,
      ),
    }));
  }, []);

  const resumeRun = useCallback((runId: string) => {
    setState((s) => ({
      ...s,
      runs: s.runs.map((r) =>
        r.id === runId && r.status === "running" && r.paused
          ? {
              ...r,
              paused: false,
              steps: r.steps.map((sr) =>
                sr.status === "running"
                  ? { ...sr, log: [...sr.log, "▶ resumed by user"] }
                  : sr,
              ),
            }
          : r,
      ),
    }));
  }, []);

  /* -------- auto schedule (simulated) -------- */
  useEffect(() => {
    const iv = setInterval(() => {
      setScheduleTick((t) => t + 1);
      const s = stateRef.current;
      const now = new Date();
      s.workflows.forEach((wf) => {
        if (!wf.enabled || wf.schedule === "manual") return;
        const due = wf.schedule === "hourly" ? now.getMinutes() === 0 : wf.schedule === "daily" ? (now.getHours() === 3 && now.getMinutes() === 0) : false;
        if (!due) return;
        const alreadyRan = s.runs.some(
          (r) => r.workflowId === wf.id && Date.now() - r.startedAt < 90_000,
        );
        if (!alreadyRan) startRun(wf, "schedule");
      });
    }, 30_000);
    return () => clearInterval(iv);
  }, [startRun]);

  const addWorkflow = useCallback((w: Omit<Workflow, "id" | "createdAt">) => {
    setState((s) => ({
      ...s,
      workflows: [...s.workflows, { ...w, id: uid(), createdAt: Date.now() }],
    }));
  }, []);

  const updateWorkflow = useCallback((id: string, patch: Partial<Workflow>) => {
    setState((s) => ({
      ...s,
      workflows: s.workflows.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    }));
  }, []);

  const removeWorkflow = useCallback((id: string) => {
    setState((s) => ({ ...s, workflows: s.workflows.filter((w) => w.id !== id) }));
  }, []);

  const toggleTool = useCallback((id: keyof AppState["toolEnabled"], on: boolean) => {
    setState((s) => ({ ...s, toolEnabled: { ...s.toolEnabled, [id]: on } }));
  }, []);

  const value = useMemo(
    () => ({
      state,
      scheduleTick,
      addWorkflow,
      updateWorkflow,
      removeWorkflow,
      toggleTool,
      runNow,
      stopRun,
      pauseRun,
      resumeRun,
    }),
    [state, scheduleTick, addWorkflow, updateWorkflow, removeWorkflow, toggleTool, runNow, stopRun, pauseRun, resumeRun],
  );

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

/* ------------------------------------------------------------------ helpers */

export function nextRunIn(wf: Workflow, tick: number): string | null {
  if (!wf.enabled || wf.schedule === "manual") return null;
  void tick;
  const now = new Date();
  const next = new Date(now);
  if (wf.schedule === "hourly") {
    next.setMinutes(0, 0, 0);
    next.setHours(now.getHours() + 1);
  } else {
    next.setDate(now.getDate() + (now.getHours() >= 3 ? 1 : 0));
    next.setHours(3, 0, 0, 0);
  }
  const diff = Math.max(0, next.getTime() - now.getTime());
  const h = Math.floor(diff / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  return h > 0 ? `in ${h}h ${m}m` : `in ${m}m`;
}

export function relativeTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}
