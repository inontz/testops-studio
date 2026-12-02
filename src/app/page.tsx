"use client";

import Link from "next/link";
import { Button, Card, Chip, ScrollShadow, Separator } from "@heroui/react";
import { StatusBadge } from "@/components/shell";
import { useStore, relativeTime } from "@/lib/store";
import { TOOL_MAP } from "@/lib/tools";
import type { Run, ToolId } from "@/lib/types";

export default function DashboardPage() {
  const { state, runNow } = useStore();
  const { workflows, runs, toolEnabled } = state;

  const total = runs.length;
  const passed = runs.filter((r) => r.status === "success").length;
  const failed = runs.filter((r) => r.status === "failed").length;
  const running = runs.filter(
    (r) => r.status === "running" || r.status === "queued",
  ).length;
  const rate = total ? Math.round((passed / total) * 100) : null;
  const enabledTools = Object.values(toolEnabled).filter(Boolean).length;

  const stats = [
    {
      label: "Workflows",
      value: String(workflows.length),
      sub: `${workflows.filter((w) => w.enabled).length} scheduled`,
    },
    { label: "Runs", value: String(total), sub: running ? `${running} busy now` : "idle" },
    {
      label: "Success rate",
      value: rate === null ? "—" : `${rate}%`,
      sub: `${passed} passed · ${failed} failed`,
    },
    { label: "Tools active", value: `${enabledTools}/9`, sub: "open-source stack" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted">
            Orchestrate open-source testing tools as scheduled workflows and task jobs.
          </p>
        </div>
        <Link href="/workflows">
          <Button size="sm">New workflow</Button>
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <div className="text-[11px] font-medium tracking-wide text-muted uppercase">
              {s.label}
            </div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{s.value}</div>
            <div className="mt-0.5 text-xs text-muted">{s.sub}</div>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <Card.Header>
            <Card.Title>Recent job runs</Card.Title>
            <Card.Description>Live status of workflow executions</Card.Description>
          </Card.Header>
          <Card.Content>
            {runs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">
                No runs yet — open a workflow and press <b>Run now</b> to see live jobs.
              </div>
            ) : (
              <ScrollShadow className="max-h-[380px]">
                <div className="divide-y divide-border">
                  {runs.slice(0, 12).map((r) => (
                    <RunRow key={r.id} run={r} />
                  ))}
                </div>
              </ScrollShadow>
            )}
          </Card.Content>
          <Card.Footer>
            <Link href="/runs">
              <Button variant="tertiary" size="sm">
                View all
              </Button>
            </Link>
          </Card.Footer>
        </Card>

        <div className="space-y-4">
          <Card>
            <Card.Header>
              <Card.Title>Quick run</Card.Title>
              <Card.Description>Trigger a workflow immediately</Card.Description>
            </Card.Header>
            <Card.Content className="space-y-2">
              {workflows.length === 0 && (
                <p className="text-sm text-muted">No workflows yet.</p>
              )}
              {workflows.slice(0, 5).map((w) => (
                <div key={w.id} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm">{w.name}</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={() => runNow(w.id)}
                    isDisabled={w.steps.length === 0}
                  >
                    Run
                  </Button>
                </div>
              ))}
            </Card.Content>
          </Card>

          <Card>
            <Card.Header>
              <Card.Title>Stack overview</Card.Title>
              <Card.Description>by category</Card.Description>
            </Card.Header>
            <Card.Content className="flex flex-wrap gap-2">
              {["E2E", "Load", "API", "Security", "Mobile"].map((c) => (
                <Chip key={c} size="md" variant="soft" color="accent">
                  {c}
                </Chip>
              ))}
              <Separator className="my-1" />
              <div className="text-xs text-muted">
                Playwright · k6 · Locust · Schemathesis · Bruno · OWASP ZAP · nuclei · Appium ·
                Maestro
              </div>
            </Card.Content>
          </Card>
        </div>
      </div>
    </div>
  );
}

function RunRow({ run }: { run: Run }) {
  const toolBadges = Array.from(new Set(run.steps.map((s) => s.tool))).slice(0, 4);
  return (
    <div className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{run.workflowName}</div>
        <div className="truncate text-xs text-muted">
          {run.target} · {relativeTime(run.startedAt)} ·{" "}
          {run.trigger === "manual" ? "manual" : "scheduled"}
        </div>
      </div>
      <div className="hidden gap-1 sm:flex">
        {toolBadges.map((t: ToolId) => (
          <Chip key={t} size="sm" variant="soft" color="default">
            {TOOL_MAP[t]?.name ?? t}
          </Chip>
        ))}
      </div>
      <StatusBadge status={run.status} />
    </div>
  );
}
