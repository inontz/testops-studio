"use client";

import { useMemo, useState } from "react";
import {
  Accordion,
  Button,
  Card,
  Chip,
  Modal,
  ProgressBar,
  ScrollShadow,
  Spinner,
  Tabs,
} from "@heroui/react";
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
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Job runs</h1>
          <p className="text-sm text-muted">
            Task job history across all workflows — open one to inspect step results.
          </p>
        </div>
        <Tabs
          selectedKey={filter}
          onSelectionChange={(k) => setFilter((k ?? "all") as Filter)}
          aria-label="Filter runs"
        >
          <Tabs.ListContainer>
            <Tabs.List>
              <Tabs.Tab id="all">
                All ({counts.all})
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="running">
                Running ({counts.running})
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="success">
                Passed ({counts.success})
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="failed">
                Failed ({counts.failed})
                <Tabs.Indicator />
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
        </Tabs>
      </div>

      <Card>
        <Card.Content>
          {rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">No runs match this filter.</p>
          ) : (
            <ScrollShadow className="max-h-[640px]">
              <div className="divide-y divide-border">
                {rows.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setOpenRunId(r.id)}
                    className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left transition-colors hover:bg-surface-secondary"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {r.workflowName}
                        {r.status === "running" && (
                          <span className="ml-2 inline-flex items-center align-middle">
                            <Spinner size="sm" />
                          </span>
                        )}
                      </div>
                      <div className="truncate text-xs text-muted">
                        {r.target} · {new Date(r.startedAt).toLocaleString()} (
                        {relativeTime(r.startedAt)}) ·{" "}
                        {r.trigger === "manual" ? "manual" : "scheduled"} · {r.steps.length} steps
                      </div>
                    </div>
                    {r.durationMs > 0 && (
                      <span className="hidden text-xs tabular-nums text-muted sm:block">
                        {(r.durationMs / 1000).toFixed(1)}s
                      </span>
                    )}
                    <StatusBadge status={r.status} />
                    <Chip size="sm" variant="tertiary" color="default">
                      view
                    </Chip>
                  </button>
                ))}
              </div>
            </ScrollShadow>
          )}
        </Card.Content>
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
    <Modal.Backdrop isOpen onOpenChange={(o) => !o && onClose()} isDismissable>
      <Modal.Container>
        <Modal.Dialog className="sm:max-w-[680px]">
          <Modal.CloseTrigger />
          <Modal.Header>
            <div>
              <Modal.Heading>{run.workflowName}</Modal.Heading>
              <p className="text-xs text-muted">
                {run.target} · {new Date(run.startedAt).toLocaleString()} ·{" "}
                {run.trigger === "manual" ? "manual run" : "scheduled run"}
              </p>
            </div>
          </Modal.Header>
          <Modal.Body>
            <div className="space-y-4">
              <Card className="p-3">
                <ProgressBar
                  aria-label="Pipeline progress"
                  value={pct}
                  maxValue={100}
                  className="w-full"
                >
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium">Pipeline progress</span>
                    <ProgressBar.Output className="text-muted tabular-nums" />
                  </div>
                  <ProgressBar.Track>
                    <ProgressBar.Fill />
                  </ProgressBar.Track>
                </ProgressBar>
                <div className="mt-1 text-right text-xs text-muted">
                  {doneCount}/{steps.length} steps passed
                </div>
              </Card>

              <Accordion>
                {steps.map((s, i) => {
                  const activeIdx = steps.findIndex(
                    (x) => x.status !== "success" && x.status !== "failed",
                  );
                  const summary =
                    s.status === "pending" && activeIdx >= 0 && i === activeIdx
                      ? "working…"
                      : s.status === "pending"
                        ? "waiting"
                        : s.summary;
                  return (
                    <Accordion.Item key={s.stepId} id={s.stepId}>
                      <Accordion.Heading>
                        <Accordion.Trigger>
                          <span className="flex min-w-0 flex-1 items-center gap-2 text-left">
                            <span className="text-sm font-medium">
                              {TOOL_MAP[s.tool]?.name ?? s.tool}
                            </span>
                            <span className="truncate text-xs text-muted">{summary}</span>
                            {s.status === "running" && <Spinner size="sm" />}
                            {s.durationMs > 0 && (
                              <span className="ml-auto text-xs tabular-nums text-muted">
                                {(s.durationMs / 1000).toFixed(1)}s
                              </span>
                            )}
                          </span>
                          <StatusBadge status={s.status} />
                          <Accordion.Indicator />
                        </Accordion.Trigger>
                      </Accordion.Heading>
                      <Accordion.Panel>
                        <Accordion.Body>
                          {s.log.length > 0 ? (
                            <pre className="overflow-x-auto rounded-xl bg-surface-secondary p-3 font-mono text-xs leading-relaxed text-muted">
                              {s.log.join("\n")}
                            </pre>
                          ) : (
                            <p className="text-xs text-muted">No output yet.</p>
                          )}
                        </Accordion.Body>
                      </Accordion.Panel>
                    </Accordion.Item>
                  );
                })}
              </Accordion>
            </div>
          </Modal.Body>
          <Modal.Footer>
            <StatusBadge status={run.status} />
            {run.durationMs > 0 && (
              <span className="text-xs tabular-nums text-muted">
                total {(run.durationMs / 1000).toFixed(1)}s
              </span>
            )}
            <div className="flex-1" />
            <Button variant="tertiary" size="sm" slot="close">
              Close
            </Button>
            <Button
              variant="secondary"
              size="sm"
              slot="close"
              onPress={() => runNow(run.workflowId)}
              isDisabled={!state.workflows.some((w) => w.id === run.workflowId)}
            >
              Run again
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
