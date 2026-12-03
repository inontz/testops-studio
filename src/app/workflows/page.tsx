"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  applyNodeChanges,
  type Edge,
  type Node,
  type NodeTypes,
  type XYPosition,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { StatusBadge } from "@/components/shell";
import { defaultArgs, TOOLS, TOOL_MAP } from "@/lib/tools";
import { nextRunIn, relativeTime, useStore } from "@/lib/store";
import type { ToolId, Workflow, WorkflowStep } from "@/lib/types";

export default function WorkflowsPage() {
  const { state, addWorkflow, updateWorkflow, removeWorkflow, runNow } = useStore();
  const [editing, setEditing] = useState<Workflow | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Workflows</h1>
          <p className="text-sm text-muted-foreground">
            Chain testing tools into a pipeline, then schedule or trigger it on demand.
          </p>
        </div>
        <Button size="sm" onClick={() => setCreating(true)}>
          New workflow
        </Button>
      </div>

      {state.workflows.length === 0 ? (
        <div className="rounded-lg border border-dashed p-12 text-center text-sm text-muted-foreground">
          No workflows yet — create one to get started.
        </div>
      ) : (
        <div className="grid min-w-0 gap-4 lg:grid-cols-2">
          {state.workflows.map((w) => (
            <WorkflowCard
              key={w.id}
              wf={w}
              onEdit={() => setEditing(w)}
              onToggle={(on) => updateWorkflow(w.id, { enabled: on })}
              onRun={() => runNow(w.id)}
              onDelete={() => removeWorkflow(w.id)}
            />
          ))}
        </div>
      )}

      <WorkflowBuilder
        open={creating || editing !== null}
        workflow={editing}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        onSave={(data) => {
          if (editing) updateWorkflow(editing.id, data);
          else addWorkflow(data);
          setCreating(false);
          setEditing(null);
        }}
      />
    </div>
  );
}

/* ---------------------------------------------------------------- card */

function WorkflowCard({
  wf,
  onEdit,
  onToggle,
  onRun,
  onDelete,
}: {
  wf: Workflow;
  onEdit: () => void;
  onToggle: (on: boolean) => void;
  onRun: () => void;
  onDelete: () => void;
}) {
  const { state, scheduleTick, stopRun } = useStore();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const lastRun = useMemo(
    () => state.runs.find((r) => r.workflowId === wf.id),
    [state.runs, wf.id],
  );
  const activeRun = state.runs.find(
    (r) => r.workflowId === wf.id && (r.status === "running" || r.status === "queued"),
  );
  const countdown = mounted ? nextRunIn(wf, scheduleTick) : null;

  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="flex w-full items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">
              <span className="truncate">{wf.name}</span>
              {!wf.enabled && <Badge variant="outline">paused</Badge>}
            </CardTitle>
            <CardDescription className="truncate">
              {wf.target} · {wf.steps.length} step{wf.steps.length === 1 ? "" : "s"}
            </CardDescription>
          </div>
          <Switch
            checked={wf.enabled}
            onCheckedChange={onToggle}
            aria-label="Enable workflow"
          />
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {wf.steps.map((s) => (
            <Badge key={s.id} variant="secondary" className="font-normal">
              {TOOL_MAP[s.tool]?.name ?? s.tool}
            </Badge>
          ))}
        </div>
        {wf.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {wf.tags.map((t) => (
              <Badge key={t} variant="outline">
                #{t}
              </Badge>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="outline" className="font-normal">
            {wf.schedule === "manual" ? "manual" : `${wf.schedule} · ${countdown ?? ""}`}
          </Badge>
          {lastRun && (
            <>
              last {relativeTime(lastRun.startedAt)}
              <StatusBadge status={lastRun.status} />
            </>
          )}
        </div>
      </CardContent>
      <CardFooter className="gap-2">
        {activeRun ? (
          <Button
            size="sm"
            variant="destructive"
            onClick={() => stopRun(activeRun.id)}
          >
            Stop run
          </Button>
        ) : (
          <Button size="sm" onClick={onRun} disabled={wf.steps.length === 0}>
            Run now
          </Button>
        )}
        <Button size="sm" variant="secondary" onClick={onEdit}>
          Edit
        </Button>
        <div className="flex-1" />
        <Button size="sm" variant="ghost" onClick={() => setConfirmOpen(true)}>
          Delete
        </Button>
      </CardFooter>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`Delete “${wf.name}”?`}</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the workflow. Existing job runs stay in history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => onDelete()}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Delete workflow
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

/* ---------------------------------------------------------------- builder */

function WorkflowBuilder({
  open,
  workflow,
  onClose,
  onSave,
}: {
  open: boolean;
  workflow: Workflow | null;
  onClose: () => void;
  onSave: (w: Omit<Workflow, "id" | "createdAt">) => void;
}) {
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [schedule, setSchedule] = useState<Workflow["schedule"]>("manual");
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState("");
  const [steps, setSteps] = useState<WorkflowStep[]>([]);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [initializedFor, setInitializedFor] = useState<string>("");

  // re-initialize when opening for a different workflow
  const formKey = workflow?.id ?? "new";
  if (open && initializedFor !== formKey) {
    setInitializedFor(formKey);
    setName(workflow?.name ?? "");
    setTarget(workflow?.target ?? "");
    setSchedule(workflow?.schedule ?? "manual");
    setTags(workflow?.tags ?? []);
    setSteps(workflow?.steps ?? []);
    setSelectedStepId(null);
  }

  const addTag = () => {
    const t = tagDraft.trim().replace(/^#/, "");
    if (t && !tags.includes(t) && tags.length < 6) setTags([...tags, t]);
    setTagDraft("");
  };
  const removeTag = (t: string) => setTags(tags.filter((x) => x !== t));

  const addStep = (toolId: ToolId) =>
    setSteps((s) => [
      ...s,
      { id: Math.random().toString(36).slice(2, 10), tool: toolId, args: defaultArgs(toolId) },
    ]);

  const valid = name.trim().length > 0;

  const save = () => {
    if (!valid) return;
    onSave({ name: name.trim(), target: target.trim(), schedule, tags, steps, enabled: true });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="sm:max-w-[880px]">
        <DialogHeader>
          <DialogTitle>{workflow ? "Edit workflow" : "New workflow"}</DialogTitle>
          <DialogDescription>
            Chain tools into steps — each step runs in order and supports its own arguments.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-1.5">
            <Label htmlFor="wf-name">Workflow name</Label>
            <Input
              id="wf-name"
              placeholder="e.g. Checkout smoke test"
              value={name}
              onChange={(e) => setName(e.currentTarget.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="wf-target">Target</Label>
            <Input
              id="wf-target"
              placeholder="https://app.example.com"
              value={target}
              onChange={(e) => setTarget(e.currentTarget.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label className="mb-1.5 block">Schedule</Label>
              <div className="flex flex-wrap gap-1.5">
                {(["manual", "hourly", "daily"] as const).map((s) => (
                  <Button
                    key={s}
                    type="button"
                    size="sm"
                    variant={schedule === s ? "default" : "outline"}
                    onClick={() => setSchedule(s)}
                  >
                    {s === "daily" ? "Daily 03:00" : s[0].toUpperCase() + s.slice(1)}
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <Label htmlFor="wf-tag" className="mb-1.5 block">Tags</Label>
              <div className="flex gap-1.5">
                <Input
                  id="wf-tag"
                  placeholder="staging, smoke…"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                />
                <Button type="button" size="icon" variant="secondary" aria-label="Add tag" onClick={addTag}>
                  <Plus className="size-4" />
                </Button>
              </div>
              {tags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tags.map((t) => (
                    <span key={t} className="inline-flex items-center gap-0.5">
                      <Badge variant="outline">#{t}</Badge>
                      <button
                        type="button"
                        onClick={() => removeTag(t)}
                        aria-label={`Remove tag ${t}`}
                        className="cursor-pointer text-muted-foreground hover:text-foreground"
                      >
                        <X className="size-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <Separator />

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Pipeline ({steps.length} steps)
              </div>
              <Select onValueChange={(v) => addStep(v as ToolId)}>
                <SelectTrigger className="w-[200px]" size="sm" aria-label="Add a step">
                  <SelectValue placeholder="Add a step…" />
                </SelectTrigger>
                <SelectContent>
                  {TOOLS.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {(() => {
              const selectedStep = steps.find((s) => s.id === selectedStepId) ?? null;
              const selIdx = selectedStep ? steps.indexOf(selectedStep) : -1;
              return (
                <div className="flex flex-col gap-2 lg:flex-row">
                  <div className="h-[300px] min-w-0 flex-1 overflow-hidden rounded-lg border bg-muted/20 lg:h-[340px]">
                    <StepCanvas
                      steps={steps}
                      name={name || "New workflow"}
                      target={target || "no target set"}
                      schedule={schedule}
                      selectedId={selectedStepId}
                      onSelect={setSelectedStepId}
                    />
                  </div>
                  {selectedStep && (
                    <StepArgsPanel
                      step={selectedStep}
                      index={selIdx}
                      total={steps.length}
                      onChange={(next) =>
                        setSteps((all) => all.map((x) => (x.id === selectedStep.id ? next : x)))
                      }
                      onRemove={() => {
                        setSteps((all) => all.filter((x) => x.id !== selectedStep.id));
                        setSelectedStepId(null);
                      }}
                      onMove={(dir) =>
                        setSteps((all) => {
                          const j = selIdx + dir;
                          if (selIdx < 0 || j < 0 || j >= all.length) return all;
                          const copy = [...all];
                          [copy[selIdx], copy[j]] = [copy[j], copy[selIdx]];
                          return copy;
                        })
                      }
                      onClose={() => setSelectedStepId(null)}
                    />
                  )}
                </div>
              );
            })()}
            {steps.length === 0 && (
              <p className="mt-2 text-xs text-muted-foreground">
                No steps yet — add a tool above to build the pipeline. Steps run in order, one after
                another. Click a node to edit its arguments.
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" onClick={save} disabled={!valid}>
            {workflow ? "Save changes" : "Create workflow"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------- node canvas (react flow) */

type StepNodeData = { index: number; name: string; category: string; summary: string };
type StartNodeData = { name: string; target: string; schedule: string };

function argsSummary(args: Record<string, string>): string {
  const entries = Object.entries(args).filter(([, v]) => v);
  if (entries.length === 0) return "no arguments";
  return entries.slice(0, 3).map(([k, v]) => `${k}=${v}`).join(" · ");
}

function StartNodeView({ data }: { data: StartNodeData }) {
  return (
    <div className="w-52 rounded-lg border-2 border-primary/40 bg-primary/5 px-3 py-2 shadow-md">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        Trigger
      </div>
      <div className="truncate text-xs font-semibold">{data.name}</div>
      <div className="truncate text-[11px] text-muted-foreground">{data.target}</div>
      <div className="text-[11px] text-muted-foreground">schedule: {data.schedule}</div>
      <Handle type="source" position={Position.Bottom} className="!bg-primary" />
    </div>
  );
}

function StepNodeView({ data, selected }: { data: StepNodeData; selected?: boolean }) {
  return (
    <div
      className={
        "w-52 rounded-lg border bg-background px-3 py-2 shadow-md " +
        (selected ? "ring-2 ring-primary" : "")
      }
    >
      <Handle type="target" position={Position.Top} className="!bg-primary" />
      <div className="flex items-center gap-2">
        <span className="flex size-5 shrink-0 items-center justify-center rounded bg-primary text-[10px] font-bold text-primary-foreground">
          {data.index + 1}
        </span>
        <span className="truncate text-xs font-semibold">{data.name}</span>
        <Badge variant="outline" className="ml-auto px-1 py-0 text-[10px]">
          {data.category}
        </Badge>
      </div>
      <div className="mt-1 truncate text-[11px] text-muted-foreground" title={data.summary}>
        {data.summary}
      </div>
      <Handle type="source" position={Position.Bottom} className="!bg-primary" />
    </div>
  );
}

const nodeTypes = {
  start: StartNodeView,
  step: StepNodeView,
} as unknown as NodeTypes;

function StepCanvas({
  steps,
  name,
  target,
  schedule,
  selectedId,
  onSelect,
}: {
  steps: WorkflowStep[];
  name: string;
  target: string;
  schedule: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const positionsRef = useRef<Record<string, XYPosition>>({});
  const [nodes, setNodes] = useState<Node[]>([]);

  useEffect(() => {
    const next: Node[] = [
      {
        id: "start",
        type: "start",
        position: positionsRef.current["start"] ?? { x: 0, y: 0 },
        data: { name, target, schedule },
        deletable: false,
      },
      ...steps.map((s, i) => ({
        id: s.id,
        type: "step",
        position: positionsRef.current[s.id] ?? { x: 0, y: (i + 1) * 110 },
        selected: selectedId === s.id,
        data: {
          index: i,
          name: TOOL_MAP[s.tool]?.name ?? s.tool,
          category: TOOL_MAP[s.tool]?.category ?? "",
          summary: argsSummary(s.args),
        },
      })),
    ];
    setNodes(next);
  }, [steps, name, target, schedule, selectedId]);

  const edges: Edge[] = useMemo(() => {
    const ids = ["start", ...steps.map((s) => s.id)];
    return ids.slice(0, -1).map((a, i) => ({
      id: `${a}-${ids[i + 1]}`,
      source: a,
      target: ids[i + 1],
      animated: true,
    }));
  }, [steps]);

  return (
    <ReactFlowProvider>
      <ReactFlow
        key={steps.length}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={(changes) => {
          for (const c of changes) {
            if (c.type === "position" && c.position) positionsRef.current[c.id] = c.position;
          }
          setNodes((nds) => applyNodeChanges(changes, nds));
        }}
        onNodeClick={(_, node) => {
          if (node.type === "step") onSelect(node.id);
        }}
        nodesConnectable={false}
        edgesFocusable={false}
        deleteKeyCode={null}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.3}
      >
        <Background gap={16} />
        <MiniMap pannable zoomable className="!bottom-2 !right-2" />
        <Controls showInteractive={false} className="!bottom-2 !left-2" />
      </ReactFlow>
    </ReactFlowProvider>
  );
}

function StepArgsPanel({
  step,
  index,
  total,
  onChange,
  onRemove,
  onMove,
  onClose,
}: {
  step: WorkflowStep;
  index: number;
  total: number;
  onChange: (s: WorkflowStep) => void;
  onRemove: () => void;
  onMove: (dir: -1 | 1) => void;
  onClose: () => void;
}) {
  const def = TOOL_MAP[step.tool];
  return (
    <div className="flex w-full shrink-0 flex-col rounded-lg border bg-background p-3 lg:w-64">
      <div className="flex items-center gap-2">
        <Badge variant="secondary" className="font-normal">
          {index + 1}. {def.name}
        </Badge>
        <div className="flex-1" />
        <Button size="icon" variant="ghost" className="size-6" onClick={onClose} aria-label="Close panel">
          <X className="size-3.5" />
        </Button>
      </div>
      <div className="mt-2 flex-1 space-y-2 overflow-y-auto lg:max-h-[240px]">
        {def.fields.map((f) => (
          <div key={f.key} className="grid gap-1">
            <Label className="text-xs">{f.label}</Label>
            <Input
              className="h-8 text-xs"
              value={step.args[f.key] ?? ""}
              onChange={(e) =>
                onChange({ ...step, args: { ...step.args, [f.key]: e.currentTarget.value } })
              }
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-1 border-t pt-2">
        <Button
          size="sm"
          variant="outline"
          className="h-7 flex-1 px-2 text-xs"
          onClick={() => onMove(-1)}
          disabled={index === 0}
        >
          <ArrowUp className="size-3" /> Up
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 flex-1 px-2 text-xs"
          onClick={() => onMove(1)}
          disabled={index === total - 1}
        >
          <ArrowDown className="size-3" /> Down
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-xs text-destructive hover:text-destructive"
          onClick={onRemove}
        >
          Delete
        </Button>
      </div>
    </div>
  );
}
