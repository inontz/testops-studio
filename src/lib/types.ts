export type ToolId =
  | "playwright"
  | "k6"
  | "locust"
  | "schemathesis"
  | "bruno"
  | "zap"
  | "nuclei"
  | "appium"
  | "maestro";

export type ToolCategory = "e2e" | "load" | "api" | "security" | "mobile";

export type ToolField = {
  key: string;
  label: string;
  placeholder?: string;
  defaultValue?: string;
};

export type ToolDef = {
  id: ToolId;
  name: string;
  category: ToolCategory;
  tagline: string;
  license: string;
  docs: string;
  install: string;
  accent: BadgeTone
  fields: ToolField[];
};

type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger" | "purple";

export type WorkflowStep = {
  id: string;
  tool: ToolId;
  args: Record<string, string>;
};

export type Workflow = {
  id: string;
  name: string;
  target: string;
  schedule: "manual" | "hourly" | "daily";
  cron?: string;
  enabled: boolean;
  tags: string[];
  steps: WorkflowStep[];
  createdAt: number;
};

export type StepRunStatus = "pending" | "running" | "success" | "failed";

export type StepRun = {
  stepId: string;
  tool: ToolId;
  label: string;
  status: StepRunStatus;
  summary: string;
  log: string[];
  durationMs: number;
  videoUrl?: string;
  screenshotUrl?: string;
};

export type RunStatus = "queued" | "running" | "success" | "failed";

export type Run = {
  id: string;
  workflowId: string;
  workflowName: string;
  target: string;
  trigger: "manual" | "schedule";
  startedAt: number;
  status: RunStatus;
  /** set when the run is executed for real via the server runner */
  realId?: string;
  /** simulation: the run clock is held while paused */
  paused?: boolean;
  durationMs: number;
  steps: StepRun[];
};

export type AppState = {
  workflows: Workflow[];
  runs: Run[];
  toolEnabled: Record<ToolId, boolean>;
};
