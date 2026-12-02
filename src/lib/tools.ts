import type { ToolCategory, ToolDef, ToolId } from "./types";

export const CATEGORY_LABEL: Record<ToolCategory, string> = {
  e2e: "Web · E2E",
  load: "Load · Performance",
  api: "API Testing",
  security: "Security",
  mobile: "Mobile",
};

export const CATEGORY_TONE: Record<ToolCategory, "neutral" | "info" | "success" | "warning" | "danger" | "purple"> = {
  e2e: "info",
  load: "purple",
  api: "success",
  security: "danger",
  mobile: "warning",
};

export const TOOLS: ToolDef[] = [
  {
    id: "playwright",
    name: "Playwright",
    category: "e2e",
    tagline: "Cross-browser E2E testing — auto-wait, codegen, trace viewer",
    license: "Apache-2.0",
    docs: "https://playwright.dev",
    install: "npm i -D @playwright/test",
    accent: "info",
    fields: [
      { key: "url", label: "Start URL", placeholder: "https://app.example.com", defaultValue: "https://app.example.com" },
      {
        key: "browser",
        label: "Browser",
        placeholder: "chromium",
        defaultValue: "chromium",
      },
      { key: "spec", label: "Spec glob", placeholder: "tests/**/*.spec.ts", defaultValue: "tests/**/*.spec.ts" },
      { key: "headed", label: "Headed mode (true/false)", placeholder: "false", defaultValue: "false" },
    ],
  },
  {
    id: "k6",
    name: "k6",
    category: "load",
    tagline: "Load testing in JavaScript — HTTP, gRPC, WebSocket",
    license: "AGPL-3.0",
    docs: "https://k6.io",
    install: "brew install k6",
    accent: "purple",
    fields: [
      { key: "url", label: "Target URL", placeholder: "https://api.example.com/health", defaultValue: "https://api.example.com/health" },
      { key: "vus", label: "Virtual users", placeholder: "50", defaultValue: "50" },
      { key: "duration", label: "Duration", placeholder: "30s", defaultValue: "30s" },
      { key: "script", label: "Script file", placeholder: "scripts/checkout.js", defaultValue: "scripts/checkout.js" },
    ],
  },
  {
    id: "locust",
    name: "Locust",
    category: "load",
    tagline: "Python-based load testing — write user behaviour as code",
    license: "MIT",
    docs: "https://locust.io",
    install: "pip install locust",
    accent: "purple",
    fields: [
      { key: "url", label: "Host", placeholder: "https://api.example.com", defaultValue: "https://api.example.com" },
      { key: "users", label: "Users", placeholder: "100", defaultValue: "100" },
      { key: "spawnRate", label: "Spawn rate", placeholder: "10/s", defaultValue: "10" },
      { key: "locustfile", label: "Locustfile", placeholder: "locustfile.py", defaultValue: "locustfile.py" },
    ],
  },
  {
    id: "schemathesis",
    name: "Schemathesis",
    category: "api",
    tagline: "Property-based API testing generated from an OpenAPI spec",
    license: "MIT",
    docs: "https://schemathesis.readthedocs.io",
    install: "pip install schemathesis",
    accent: "success",
    fields: [
      { key: "spec", label: "OpenAPI spec URL", placeholder: "https://api.example.com/openapi.json", defaultValue: "https://api.example.com/openapi.json" },
      { key: "hypotheses", label: "Examples per endpoint", placeholder: "100", defaultValue: "100" },
      { key: "checks", label: "Checks", placeholder: "all", defaultValue: "all" },
    ],
  },
  {
    id: "bruno",
    name: "Bruno",
    category: "api",
    tagline: "Git-friendly API client — requests live as files in your repo",
    license: "MIT",
    docs: "https://usebruno.com",
    install: "npm i -g @usebruno/cli",
    accent: "success",
    fields: [
      { key: "collection", label: "Collection path", placeholder: "api-tests/checkout", defaultValue: "api-tests/checkout" },
      { key: "env", label: "Environment", placeholder: "staging", defaultValue: "staging" },
    ],
  },
  {
    id: "zap",
    name: "OWASP ZAP",
    category: "security",
    tagline: "Dynamic application security scanner with spider + active scan",
    license: "Apache-2.0",
    docs: "https://www.zaproxy.org",
    install: "docker run -d -p 8080 ghcr.io/zaproxy/zaproxy:stable",
    accent: "danger",
    fields: [
      { key: "url", label: "Target URL", placeholder: "https://app.example.com", defaultValue: "https://app.example.com" },
      { key: "scan", label: "Scan type", placeholder: "spider+active", defaultValue: "spider+active" },
    ],
  },
  {
    id: "nuclei",
    name: "nuclei",
    category: "security",
    tagline: "Template-driven vulnerability scanner with thousands of community templates",
    license: "MIT",
    docs: "https://github.com/projectdiscovery/nuclei",
    install: "go install -v github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest",
    accent: "danger",
    fields: [
      { key: "url", label: "Target", placeholder: "https://app.example.com", defaultValue: "https://app.example.com" },
      { key: "severity", label: "Severity filter", placeholder: "critical,high", defaultValue: "critical,high" },
      { key: "tags", label: "Template tags", placeholder: "cve,misconfig", defaultValue: "cve,misconfig" },
    ],
  },
  {
    id: "appium",
    name: "Appium",
    category: "mobile",
    tagline: "Automate native, hybrid and mobile web apps via WebDriver",
    license: "Apache-2.0",
    docs: "https://appium.io",
    install: "npm i -g appium",
    accent: "warning",
    fields: [
      { key: "platform", label: "Platform", placeholder: "android / ios", defaultValue: "android" },
      { key: "caps", label: "Capabilities JSON", placeholder: '{"app":" builds/app.apk"}', defaultValue: '{"app":"build/app.apk"}' },
      { key: "suite", label: "Test suite glob", placeholder: "mobile/**/*.spec.ts", defaultValue: "mobile/**/*.spec.ts" },
    ],
  },
  {
    id: "maestro",
    name: "Maestro",
    category: "mobile",
    tagline: "YAML-driven mobile UI flows — running in minutes",
    license: "Apache-2.0",
    docs: "https://maestro.mobile.dev",
    install: "curl -Ls \"https://get.maestro.dev\" | bash",
    accent: "warning",
    fields: [
      { key: "flow", label: "Flow file", placeholder: "flows/login.yaml", defaultValue: "flows/login.yaml" },
      { key: "deviceId", label: "Device ID", placeholder: "emulator-5554", defaultValue: "emulator-5554" },
      { key: "retries", label: "Retries", placeholder: "1", defaultValue: "1" },
    ],
  },
];

export const TOOL_MAP = Object.fromEntries(TOOLS.map((t) => [t.id, t])) as Record<ToolId, ToolDef>;

export function defaultArgs(toolId: ToolId): Record<string, string> {
  const def = TOOL_MAP[toolId];
  return Object.fromEntries(def.fields.map((f) => [f.key, f.defaultValue ?? ""]));
}
