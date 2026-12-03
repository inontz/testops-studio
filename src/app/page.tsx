"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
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
  const running = runs.filter((r) => r.status === "running" || r.status === "queued").length;
  const rate = total ? Math.round((passed / total) * 100) : null;
  const enabledTools = Object.values(toolEnabled).filter(Boolean).length;

  const stats = [
    { label: "Workflows", value: String(workflows.length), sub: `${workflows.filter((w) => w.enabled).length} scheduled` },
    { label: "Runs", value: String(total), sub: running ? `${running} busy now` : "idle" },
    { label: "Success rate", value: rate === null ? "—" : `${rate}%`, sub: `${passed} passed · ${failed} failed` },
    { label: "Tools active", value: `${enabledTools}/9`, sub: "open-source stack" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Orchestrate open-source testing tools as scheduled workflows and task jobs.
          </p>
        </div>
        <Link href="/workflows">
          <Button size="sm" data-tour="new-workflow-cta">
            New workflow
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="min-w-0 p-4">
            <div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              {s.label}
            </div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{s.value}</div>
            <div className="mt-0.5 truncate text-xs text-muted-foreground">{s.sub}</div>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="min-w-0 lg:col-span-2">
          <CardHeader>
            <CardTitle>Recent job runs</CardTitle>
            <CardDescription>Live status of workflow executions</CardDescription>
          </CardHeader>
          <CardContent>
            {runs.length === 0 ? (
              <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                No runs yet — open a workflow and press <b>Run now</b> to see live jobs.
              </div>
            ) : (
              <ScrollArea className="-mx-2 max-h-[380px]">
                <div className="divide-y">
                  {runs.slice(0, 12).map((r) => (
                    <RunRow key={r.id} run={r} />
                  ))}
                </div>
              </ScrollArea>
            )}
          </CardContent>
          <CardFooter>
            <Link href="/runs">
              <Button variant="ghost" size="sm">
                View all
              </Button>
            </Link>
          </CardFooter>
        </Card>

        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Quick run</CardTitle>
              <CardDescription>Trigger a workflow immediately</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {workflows.length === 0 && (
                <p className="text-sm text-muted-foreground">No workflows yet.</p>
              )}
              {workflows.slice(0, 5).map((w) => (
                <div key={w.id} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm">{w.name}</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => runNow(w.id)}
                    disabled={w.steps.length === 0}
                  >
                    Run
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Stack overview</CardTitle>
              <CardDescription>by category</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {["E2E", "Load", "API", "Security", "Mobile"].map((c) => (
                <Badge key={c} variant="outline">
                  {c}
                </Badge>
              ))}
              <Separator />
              <div className="text-xs text-muted-foreground">
                Playwright · k6 · Locust · Schemathesis · Bruno · OWASP ZAP · nuclei · Appium · Maestro
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function RunRow({ run }: { run: Run }) {
  const toolBadges = Array.from(new Set(run.steps.map((s) => s.tool))).slice(0, 4);
  return (
    <div className="flex items-center gap-3 rounded-md px-2 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{run.workflowName}</div>
        <div className="truncate text-xs text-muted-foreground">
          {run.target} · {relativeTime(run.startedAt)} · {run.trigger === "manual" ? "manual" : "scheduled"}
        </div>
      </div>
      <div className="hidden shrink-0 gap-1 sm:flex">
        {toolBadges.map((t: ToolId) => (
          <Badge key={t} variant="secondary" className="font-normal">
            {TOOL_MAP[t]?.name ?? t}
          </Badge>
        ))}
      </div>
      <StatusBadge status={run.status} />
    </div>
  );
}
