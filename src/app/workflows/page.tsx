"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  Chip,
  Input,
  Label,
  ListBox,
  Modal,
  ScrollShadow,
  Select,
  Separator,
  Switch,
  TextField,
} from "@heroui/react";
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
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Workflows</h1>
          <p className="text-sm text-muted">
            Chain testing tools into a pipeline, then schedule or trigger it on demand.
          </p>
        </div>
        <Button size="sm" onPress={() => setCreating(true)}>
          New workflow
        </Button>
      </div>

      {state.workflows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center text-sm text-muted">
          No workflows yet — create one to get started.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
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
    <Card>
      <Card.Header>
        <div className="flex w-full items-start justify-between gap-2">
          <div>
            <Card.Title>
              <span className="flex items-center gap-2">
                {wf.name}
                {!wf.enabled && (
                  <Chip size="sm" variant="soft" color="default">
                    paused
                  </Chip>
                )}
              </span>
            </Card.Title>
            <Card.Description>
              {wf.target} · {wf.steps.length} step{wf.steps.length === 1 ? "" : "s"}
            </Card.Description>
          </div>
          <Switch
            isSelected={wf.enabled}
            onChange={onToggle}
            aria-label="Enable workflow"
            size="sm"
          />
        </div>
      </Card.Header>
      <Card.Content className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {wf.steps.map((s) => (
            <Chip key={s.id} size="sm" variant="soft" color="default">
              {TOOL_MAP[s.tool]?.name ?? s.tool}
            </Chip>
          ))}
        </div>
        {wf.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {wf.tags.map((t) => (
              <Chip key={t} size="sm" variant="tertiary" color="default">
                #{t}
              </Chip>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2 text-xs text-muted">
          <Chip size="sm" variant="soft" color="accent">
            {wf.schedule === "manual" ? "manual" : `${wf.schedule} · ${countdown ?? ""}`}
          </Chip>
          {lastRun && (
            <>
              last {relativeTime(lastRun.startedAt)}
              <StatusBadge status={lastRun.status} />
            </>
          )}
        </div>
      </Card.Content>
      <Card.Footer className="flex gap-2">
        <Button size="sm" onPress={onRun} isDisabled={wf.steps.length === 0}>
          Run now
        </Button>
        <Button size="sm" variant="secondary" onPress={onEdit}>
          Edit
        </Button>
        <div className="flex-1" />
        <Button size="sm" variant="ghost" onPress={() => setConfirmOpen(true)}>
          Delete
        </Button>
      </Card.Footer>

      <Modal.Backdrop isOpen={confirmOpen} onOpenChange={setConfirmOpen} isDismissable>
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-[380px]">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>{`Delete “${wf.name}”?`}</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <p className="text-sm text-muted">
                This removes the workflow. Existing job runs stay in history.
              </p>
            </Modal.Body>
            <Modal.Footer>
              <Button size="sm" variant="tertiary" slot="close">
                Cancel
              </Button>
              <Button
                size="sm"
                variant="danger"
                slot="close"
                onPress={() => onDelete()}
              >
                Delete workflow
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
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
    <Modal.Backdrop
      isOpen={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      isDismissable
    >
      <Modal.Container>
        <Modal.Dialog className="sm:max-w-[640px]">
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>{workflow ? "Edit workflow" : "New workflow"}</Modal.Heading>
          </Modal.Header>
          <Modal.Body>
            <div className="space-y-4">
              <TextField value={name} onChange={setName} name="name">
                <Label>Workflow name</Label>
                <Input placeholder="e.g. Checkout smoke test" />
              </TextField>
              <TextField value={target} onChange={setTarget} name="target">
                <Label>Target</Label>
                <Input placeholder="https://app.example.com" />
              </TextField>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label className="mb-1 block">Schedule</Label>
                  <div className="flex gap-1.5">
                    {(["manual", "hourly", "daily"] as const).map((s) => (
                      <Button
                        key={s}
                        size="sm"
                        variant={schedule === s ? "primary" : "outline"}
                        onPress={() => setSchedule(s)}
                      >
                        {s === "daily" ? "Daily 03:00" : s[0].toUpperCase() + s.slice(1)}
                      </Button>
                    ))}
                  </div>
                </div>
                <div>
                  <Label className="mb-1 block">Tags</Label>
                  <div className="flex gap-1.5">
                    <Input
                      aria-label="Add tag"
                      placeholder="staging, smoke…"
                      value={tagDraft}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTagDraft(e.currentTarget.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addTag();
                        }
                      }}
                    />
                    <Button size="sm" variant="secondary" onPress={addTag}>
                      +
                    </Button>
                  </div>
                  {tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {tags.map((t) => (
                        <span key={t} className="inline-flex items-center">
                          <Chip size="sm" variant="soft" color="default">
                            #{t}
                          </Chip>
                          <button
                            type="button"
                            onClick={() => removeTag(t)}
                            aria-label={`Remove tag ${t}`}
                            className="text-muted -ml-1.5 cursor-pointer text-sm hover:text-foreground"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <Separator />

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <div className="text-muted text-xs font-semibold tracking-wide uppercase">
                    Steps ({steps.length})
                  </div>
                  <Select
                    aria-label="Add a step"
                    className="w-56"
                    placeholder="Add a step…"
                    onSelectionChange={(key) => {
                      if (key != null) addStep(key as ToolId);
                    }}
                  >
                    <Select.Trigger>
                      <Select.Value />
                      <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                      <ListBox>
                        {TOOLS.map((t) => (
                          <ListBox.Item key={t.id} id={t.id} textValue={t.name}>
                            {t.name}
                            <ListBox.ItemIndicator />
                          </ListBox.Item>
                        ))}
                      </ListBox>
                    </Select.Popover>
                  </Select>
                </div>

                {steps.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border p-6 text-center text-xs text-muted">
                    No steps yet — add a tool above. Steps run in the order listed.
                  </div>
                ) : (
                  <ScrollShadow className="max-h-[320px]">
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
                  </ScrollShadow>
                )}
              </div>
            </div>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="tertiary" size="sm" slot="close">
              Cancel
            </Button>
            <Button size="sm" onPress={save} isDisabled={!valid}>
              {workflow ? "Save changes" : "Create workflow"}
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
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
    <Card className="p-3">
      <div className="flex items-center gap-2">
        <Chip size="sm" variant="soft" color="accent">
          {index + 1}. {def.name}
        </Chip>
        <Chip size="sm" variant="tertiary" color="default">
          {def.category}
        </Chip>
        <div className="flex-1" />
        <Button
          size="sm"
          variant="ghost"
          onPress={() => onMove(-1)}
          isDisabled={index === 0}
          aria-label="Move up"
        >
          ↑
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onPress={() => onMove(1)}
          isDisabled={index === total - 1}
          aria-label="Move down"
        >
          ↓
        </Button>
        <Button size="sm" variant="ghost" onPress={onRemove} aria-label="Remove step">
          ✕
        </Button>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {def.fields.map((f) => (
          <TextField
            key={f.key}
            value={step.args[f.key] ?? ""}
            onChange={(v) =>
              onChange({ ...step, args: { ...step.args, [f.key]: String(v) } })
            }
          >
            <Label>{f.label}</Label>
            <Input />
          </TextField>
        ))}
      </div>
    </Card>
  );
}
