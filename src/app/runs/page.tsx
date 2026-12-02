"use client";

import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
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
import type { Run } from "@/lib/types";

type Filter = "all" | "running" | "success" | "failed";

export default function RunsPage() {
  const { state } = useStore();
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
                {rows.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setOpenRunId(r.id)}
                    className="flex w-full items-center gap-3 rounded-md px-2 py-3 text-left transition-colors hover:bg-muted"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <span className="truncate">{r.workflowName}</span>
                        {r.status === "running" && (
                          <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
                        )}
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
                    <StatusBadge status={r.status} />
                    <Badge variant="outline">view</Badge>
                  </button>
                ))}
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
  const { state, runNow } = useStore();
  const steps = run.steps;
  const doneCount = steps.filter((s) => s.status === "success").length;
  const pct = steps.length ? Math.round((doneCount / steps.length) * 100) : 0;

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
                      {s.status === "running" && (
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
                    {s.log.length > 0 ? (
                      <pre className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed text-muted-foreground">
                        {s.log.join("\n")}
                      </pre>
                    ) : (
                      <p className="text-muted-foreground text-xs">No output yet.</p>
                    )}
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </div>

        <DialogFooter className="flex items-center gap-2 sm:justify-between">
          <div className="flex items-center gap-2">
            <StatusBadge status={run.status} />
            {run.durationMs > 0 && (
              <span className="text-xs tabular-nums text-muted-foreground">
                total {(run.durationMs / 1000).toFixed(1)}s
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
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
