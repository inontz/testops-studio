"use client";

import { useMemo, useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TOOLS } from "@/lib/tools";
import { useStore } from "@/lib/store";
import { toolRealStatus, useToolHealth, type RealStatus } from "@/lib/use-tool-health";

type CatFilter = "all" | "e2e" | "load" | "api" | "security" | "mobile";

const STATUS_LABEL: Record<RealStatus, { text: string; cls: string }> = {
  online: { text: "● online — รันได้จริง", cls: "text-green-600 dark:text-green-400" },
  simulated: { text: "○ simulated — ยังไม่ deploy", cls: "text-muted-foreground" },
  offline: { text: "✕ offline — image ไม่พบบน docker host", cls: "text-red-600 dark:text-red-400" },
};

export default function ToolsPage() {
  const { state, toggleTool } = useStore();
  const [cat, setCat] = useState<CatFilter>("all");
  const { health, failed, loading, reload } = useToolHealth();

  const visible = useMemo(
    () => (cat === "all" ? TOOLS : TOOLS.filter((t) => t.category === cat)),
    [cat],
  );

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Tool catalog</h1>
          <p className="text-sm text-muted-foreground">
            Open-source testing tools available as workflow steps — enable what your pipelines use.
          </p>
        </div>
        <Tabs value={cat} onValueChange={(v) => setCat(v as CatFilter)}>
          <TabsList className="max-w-full flex-wrap">
            {(["all", "e2e", "load", "api", "security", "mobile"] as const).map((c) => (
              <TabsTrigger key={c} value={c}>
                {c === "all" ? "All" : c.toUpperCase()}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {/* runner health */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-2 py-4">
          <div className="flex items-center gap-2">
            <span
              className={
                "size-2.5 rounded-full " +
                (loading ? "bg-muted-foreground/40 animate-pulse" : health?.ok ? "bg-green-500" : "bg-red-500")
              }
            />
            <span className="text-sm font-medium">
              Execution runner {loading ? "checking…" : health?.ok ? "online" : "offline"}
            </span>
          </div>
          <div className="text-xs text-muted-foreground">
            docker host: <code className="rounded bg-muted px-1">{health?.host ?? "root@192.168.1.14"}</code>
            {health && <> · ssh {health.ssh ? "✓" : "✕"} · {health.latencyMs}ms</>}
          </div>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            {health && (
              <span className="text-[11px] text-muted-foreground">
                เช็คล่าสุด {new Date(health.checkedAt).toLocaleTimeString()}
              </span>
            )}
            {failed && (
              <span className="text-[11px] text-red-600 dark:text-red-400">
                เชื่อมต่อ /api ไม่ได้ — รีเฟรชหน้าหรือเช็ค dev server
              </span>
            )}
            <Button variant="outline" size="sm" onClick={() => void reload()}>
              <RefreshCw className="size-3.5" /> เช็คใหม่
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((t) => {
          const st = toolRealStatus(t.id, health);
          return (
            <Card key={t.id} className="min-w-0">
              <CardHeader>
                <div className="flex w-full items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="flex items-center gap-2">
                      <span className="truncate">{t.name}</span>
                      <Badge variant={state.toolEnabled[t.id] ? "secondary" : "outline"}>
                        {state.toolEnabled[t.id] ? "active" : "off"}
                      </Badge>
                    </CardTitle>
                    <CardDescription className="mt-1 text-pretty">{t.tagline}</CardDescription>
                  </div>
                  <Switch
                    checked={state.toolEnabled[t.id]}
                    onCheckedChange={(on) => toggleTool(t.id, on)}
                    aria-label={`Toggle ${t.name}`}
                  />
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-xs font-medium">
                  <span className={STATUS_LABEL[st].cls}>{STATUS_LABEL[st].text}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <Badge variant="outline" className="font-normal">
                    {t.category}
                  </Badge>
                  <Badge variant="outline" className="font-normal">
                    {t.license}
                  </Badge>
                </div>
                <div className="overflow-x-auto rounded-lg border bg-background px-2.5 py-1.5 font-mono text-[11px] whitespace-nowrap text-muted-foreground">
                  {t.install}
                </div>
                <div className="flex gap-2">
                  <a href={t.docs} target="_blank" rel="noreferrer">
                    <Button size="sm" variant="outline">
                      Docs
                      <ExternalLink className="size-3.5" />
                    </Button>
                  </a>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
