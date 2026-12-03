"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Pause, Play, Square } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/shell";
import { relativeTime, useStore } from "@/lib/store";
import { TOOL_MAP } from "@/lib/tools";
import type { Run, ToolId } from "@/lib/types";

type Filter = "all" | "running" | "success" | "failed";

export default function RunsPage() {
  const { state, stopRun, pauseRun, resumeRun } = useStore();
  const [filter, setFilter] = useState<Filter>("all");
  const [openRunId, setOpenRunId] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      all: state.runs.length,
      running: state.runs.filter((r) => r.status === "running" || r.status === "queued").length,
      success: state.runs.filter((r) => r.status === "success").length,
      failed: state.runs.filter((r) => r.status === "failed").length,
    }),
    [state.runs],
  );

  const rows = state.runs.filter((r) =>
    filter === "all"
      ? true
      : filter === "running"
        ? r.status === "running" || r.status === "queued"
        : r.status === filter,
  );

  const openRun = state.runs.find((r) => r.id === openRunId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Job runs</h1>
          <p className="text-sm text-muted-foreground">
            Task job history across all workflows — open one to inspect step results.
          </p>
        </div>
        <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
          <TabsList className="max-w-full flex-wrap">
            <TabsTrigger value="all">All ({counts.all})</TabsTrigger>
            <TabsTrigger value="running">Running ({counts.running})</TabsTrigger>
            <TabsTrigger value="success">Passed ({counts.success})</TabsTrigger>
            <TabsTrigger value="failed">Failed ({counts.failed})</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <Card className="min-w-0">
        <CardContent>
          {rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No runs match this filter.
            </p>
          ) : (
            <ScrollArea className="-mx-2 max-h-[640px]">
              <div className="divide-y">
                {rows.map((r) => {
                  const active = r.status === "running" || r.status === "queued";
                  return (
                    <div
                      key={r.id}
                      onClick={() => setOpenRunId(r.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === "Enter" && setOpenRunId(r.id)}
                      className="flex w-full cursor-pointer items-center gap-3 rounded-md px-2 py-3 text-left transition-colors hover:bg-muted"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-sm font-medium">
                          <span className="truncate">{r.workflowName}</span>
                          {r.status === "running" && !r.paused && (
                            <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
                          )}
                          {r.paused && <Badge variant="outline">paused</Badge>}
                        </div>
                        <div className="truncate text-xs text-muted-foreground">
                          {r.target} · {new Date(r.startedAt).toLocaleString()} (
                          {relativeTime(r.startedAt)}) · {r.trigger === "manual" ? "manual" : "scheduled"}{" "}
                          · {r.steps.length} steps
                        </div>
                      </div>
                      {r.durationMs > 0 && (
                        <span className="hidden shrink-0 text-xs tabular-nums text-muted-foreground sm:block">
                          {(r.durationMs / 1000).toFixed(1)}s
                        </span>
                      )}
                      {active && (
                        <div
                          className="flex shrink-0 gap-0.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {r.paused ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-8"
                              aria-label="Resume run"
                              onClick={() => resumeRun(r.id)}
                            >
                              <Play className="size-4" />
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-8"
                              aria-label="Pause run"
                              onClick={() => pauseRun(r.id)}
                            >
                              <Pause className="size-4" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 text-destructive hover:text-destructive"
                            aria-label="Stop run"
                            onClick={() => stopRun(r.id)}
                          >
                            <Square className="size-3.5" />
                          </Button>
                        </div>
                      )}
                      <StatusBadge status={r.status} />
                      <Badge variant="outline">view</Badge>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      {openRun && <RunDetail run={openRun} onClose={() => setOpenRunId(null)} />}
    </div>
  );
}

function RunDetail({ run, onClose }: { run: Run; onClose: () => void }) {
  const { state, runNow, stopRun, pauseRun, resumeRun } = useStore();
  const consoleRef = useRef<HTMLDivElement>(null);
  const steps = run.steps;
  const doneCount = steps.filter((s) => s.status === "success").length;
  const pct = steps.length ? Math.round((doneCount / steps.length) * 100) : 0;
  const active = run.status === "running" || run.status === "queued";

  // live console follows the newest output
  useEffect(() => {
    const el = consoleRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  });

  const consoleLines = steps.flatMap((s) => s.log.map((l) => ({ step: s.label, line: l })));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[680px]">
        <DialogHeader>
          <DialogTitle>{run.workflowName}</DialogTitle>
          <DialogDescription>
            {run.target} · {new Date(run.startedAt).toLocaleString()} ·{" "}
            {run.trigger === "manual" ? "manual run" : "scheduled run"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Card>
            <CardHeader className="py-3">
              <div className="flex items-center justify-between text-sm">
                <CardTitle className="text-sm">Pipeline progress</CardTitle>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {doneCount}/{steps.length} steps
                </span>
              </div>
            </CardHeader>
            <CardContent>
              <Progress value={pct} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="py-3">
              <CardTitle className="text-sm">Console</CardTitle>
            </CardHeader>
            <CardContent>
              <div
                ref={consoleRef}
                className="max-h-44 overflow-y-auto rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed"
              >
                {consoleLines.length > 0 ? (
                  consoleLines.map((l, i) => (
                    <div key={i} className="whitespace-pre-wrap">
                      <span className="text-muted-foreground/60">[{l.step}]</span>{" "}
                      {l.line}
                    </div>
                  ))
                ) : (
                  <p className="text-muted-foreground">No output yet.</p>
                )}
                {run.status === "running" && !run.paused && (
                  <div className="mt-1 flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="size-3 animate-spin" /> running…
                  </div>
                )}
                {run.paused && <div className="mt-1 text-amber-600 dark:text-amber-400">⏸ paused — กด Resume เพื่อไปต่อ</div>}
              </div>
            </CardContent>
          </Card>

          <Accordion type="multiple">
            {steps.map((s, i) => {
              const activeIdx = steps.findIndex(
                (x) => x.status !== "success" && x.status !== "failed",
              );
              const summary =
                s.status === "pending" && activeIdx >= 0 && i === activeIdx
                  ? "working…"
                  : s.status === "pending"
                    ? "waiting"
                    : s.summary || "";
              return (
                <AccordionItem key={s.stepId} value={s.stepId}>
                  <AccordionTrigger className="hover:no-underline [&>svg]:shrink-0">
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2 pr-2 text-left">
                      <span className="shrink-0 text-sm font-medium">
                        {TOOL_MAP[s.tool]?.name ?? s.tool}
                      </span>
                      <span className="min-w-0 truncate text-muted-foreground text-xs">{summary}</span>
                      {s.status === "running" && !run.paused && (
                        <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
                      )}
                      {s.durationMs > 0 && (
                        <span className="ml-auto shrink-0 text-xs tabular-nums text-muted-foreground">
                          {(s.durationMs / 1000).toFixed(1)}s
                        </span>
                      )}
                      <StatusBadge status={s.status} />
                    </span>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-3">
                      {s.videoUrl && (
                        <video
                          controls
                          className="w-full rounded-lg border"
                          src={s.videoUrl}
                          preload="metadata"
                        />
                      )}
                      {!s.videoUrl && s.screenshotUrl && (
                        <img
                          src={s.screenshotUrl}
                          alt="browser screenshot"
                          className="w-full rounded-lg border"
                        />
                      )}
                      {!s.videoUrl && (
                        <LiveBrowser
                          target={run.target}
                          tool={s.tool}
                          status={s.status}
                          paused={!!run.paused}
                        />
                      )}
                      {s.log.length > 0 ? (
                        <pre className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed text-muted-foreground">
                          {s.log.join("\n")}
                        </pre>
                      ) : (
                        <p className="text-muted-foreground text-xs">No output yet.</p>
                      )}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </div>

        <DialogFooter className="flex items-center gap-2 sm:justify-between">
          <div className="flex items-center gap-2">
            <StatusBadge status={run.status} />
            {run.paused && <Badge variant="outline">paused</Badge>}
            {run.durationMs > 0 && (
              <span className="text-xs tabular-nums text-muted-foreground">
                total {(run.durationMs / 1000).toFixed(1)}s
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {active && (
              <>
                {run.paused ? (
                  <Button variant="secondary" size="sm" onClick={() => resumeRun(run.id)}>
                    <Play className="size-4" /> Resume
                  </Button>
                ) : (
                  <Button variant="secondary" size="sm" onClick={() => pauseRun(run.id)}>
                    <Pause className="size-4" /> Pause
                  </Button>
                )}
                <Button variant="destructive" size="sm" onClick={() => stopRun(run.id)}>
                  <Square className="size-3.5" /> Stop
                </Button>
              </>
            )}
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => runNow(run.workflowId)}
              disabled={!state.workflows.some((w) => w.id === run.workflowId)}
            >
              Run again
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* --------------------------------------------- simulated live browser view */

const UI_TOOLS: ToolId[] = ["playwright", "appium", "maestro"];

function LiveBrowser({
  target,
  tool,
  status,
  paused,
}: {
  target: string;
  tool: ToolId;
  status: string;
  paused: boolean;
}) {
  if (!UI_TOOLS.includes(tool)) return null;
  const running = status === "running";
  return (
    <div className="rounded-lg border bg-muted/40">
      {/* browser chrome */}
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <span className="flex gap-1">
          <span className="size-2 rounded-full bg-red-400" />
          <span className="size-2 rounded-full bg-yellow-400" />
          <span className="size-2 rounded-full bg-green-400" />
        </span>
        <span className="min-w-0 flex-1 truncate rounded-md bg-background px-2 py-1 text-[11px] text-muted-foreground">
          {target}
        </span>
        {running && !paused && (
          <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
        )}
        {paused && <Pause className="size-3.5 shrink-0 text-muted-foreground" />}
      </div>
      {/* viewport */}
      <div className="p-3">
        <div className="rounded-md bg-background p-4">
          {running ? (
            <div className={paused ? "space-y-2.5 opacity-50" : "animate-pulse space-y-2.5"}>
              <div className="h-3 w-1/3 rounded bg-muted" />
              <div className="h-8 w-2/3 rounded bg-muted" />
              <div className="h-3 w-full rounded bg-muted" />
              <div className="h-3 w-5/6 rounded bg-muted" />
              <div className="flex gap-2 pt-1">
                <div className="h-7 w-20 rounded-md bg-primary/70" />
                <div className="h-7 w-20 rounded-md bg-muted" />
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              {status === "success" ? (
                <span className="text-2xl">✅</span>
              ) : (
                <span className="text-2xl">⛔</span>
              )}
              <p className="text-xs text-muted-foreground">
                {status === "success" ? "สถานะโหลดหน้าเว็บเรียบร้อย (จำลอง)" : "หน้าเว็บโหลดไม่สำเร็จ (จำลอง)"}
              </p>
            </div>
          )}
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          ภาพจำลอง live view — เดโม่นี้ไม่ได้รัน browser จริง ดูวิธีการทำ browser แบบ headed จริงได้ในคู่มือ (ปุ่ม คู่มือ ที่มุมขวาบน)
        </p>
      </div>
    </div>
  );
}
