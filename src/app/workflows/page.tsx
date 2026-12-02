"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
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
import { useTour } from "@/components/tour";
import { defaultArgs, TOOLS, TOOL_MAP } from "@/lib/tools";
import { nextRunIn, relativeTime, useStore } from "@/lib/store";
import type { ToolId, Workflow, WorkflowStep } from "@/lib/types";

export default function WorkflowsPage() {
  const { state, addWorkflow, updateWorkflow, removeWorkflow, runNow } = useStore();
  const { phase: tourPhase } = useTour();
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
        <Button size="sm" data-tour="new-workflow" onClick={() => setCreating(true)}>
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
        // while the intro tour is active, outside taps (e.g. on the tour
        // tooltip) must not dismiss the builder — the tap's click would
        // otherwise land on an unmounted element and the tour would stall
        onDismissLocked={tourPhase === "active"}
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
  const { state, scheduleTick } = useStore();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const lastRun = useMemo(
    () => state.runs.find((r) => r.workflowId === wf.id),
    [state.runs, wf.id],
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
        <Button size="sm" onClick={onRun} disabled={wf.steps.length === 0}>
          Run now
        </Button>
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
  onDismissLocked,
}: {
  open: boolean;
  workflow: Workflow | null;
  onClose: () => void;
  onSave: (w: Omit<Workflow, "id" | "createdAt">) => void;
  onDismissLocked?: boolean;
}) {
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [schedule, setSchedule] = useState<Workflow["schedule"]>("manual");
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState("");
  const [steps, setSteps] = useState<WorkflowStep[]>([]);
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
        if (!o && !onDismissLocked) onClose();
      }}
    >
      <DialogContent className="sm:max-w-[660px]">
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
              <div className="flex flex-wrap gap-1.5" data-tour="schedule">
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
                Steps ({steps.length})
              </div>
              <Select onValueChange={(v) => addStep(v as ToolId)}>
                <SelectTrigger className="w-[200px]" size="sm" aria-label="Add a step" data-tour="add-step">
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

            {steps.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                No steps yet — add a tool above. Steps run in the order listed.
              </div>
            ) : (
              <ScrollArea className="max-h-[320px] pr-2">
                <div className="space-y-2">
                  {steps.map((s, i) => (
                    <StepEditor
                      key={s.id}
                      index={i}
                      total={steps.length}
                      step={s}
                      onChange={(next) =>
                        setSteps((all) => all.map((x) => (x.id === s.id ? next : x)))
                      }
                      onRemove={() => setSteps((all) => all.filter((x) => x.id !== s.id))}
                      onMove={(dir) =>
                        setSteps((all) => {
                          const j = i + dir;
                          if (j < 0 || j >= all.length) return all;
                          const copy = [...all];
                          [copy[i], copy[j]] = [copy[j], copy[i]];
                          return copy;
                        })
                      }
                    />
                  ))}
                </div>
              </ScrollArea>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" onClick={save} disabled={!valid} data-tour="create-workflow">
            {workflow ? "Save changes" : "Create workflow"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StepEditor({
  step,
  index,
  total,
  onChange,
  onRemove,
  onMove,
}: {
  step: WorkflowStep;
  index: number;
  total: number;
  onChange: (s: WorkflowStep) => void;
  onRemove: () => void;
  onMove: (dir: -1 | 1) => void;
}) {
  const def = TOOL_MAP[step.tool];
  return (
    <Card className="p-3" data-tour="step-card">
      <div className="flex items-center gap-2">
        <Badge variant="secondary" className="font-normal">
          {index + 1}. {def.name}
        </Badge>
        <Badge variant="outline" className="font-normal">
          {def.category}
        </Badge>
        <div className="flex-1" />
        <Button
          size="icon"
          variant="ghost"
          className="size-6"
          onClick={() => onMove(-1)}
          disabled={index === 0}
          aria-label="Move up"
        >
          <ArrowUp className="size-3.5" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="size-6"
          onClick={() => onMove(1)}
          disabled={index === total - 1}
          aria-label="Move down"
        >
          <ArrowDown className="size-3.5" />
        </Button>
        <Button size="icon" variant="ghost" className="size-6" onClick={onRemove} aria-label="Remove step">
          <X className="size-3.5" />
        </Button>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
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
    </Card>
  );
}
