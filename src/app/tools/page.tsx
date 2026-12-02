"use client";

import { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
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

type CatFilter = "all" | "e2e" | "load" | "api" | "security" | "mobile";

export default function ToolsPage() {
  const { state, toggleTool } = useStore();
  const [cat, setCat] = useState<CatFilter>("all");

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

      <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((t) => (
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
        ))}
      </div>
    </div>
  );
}
