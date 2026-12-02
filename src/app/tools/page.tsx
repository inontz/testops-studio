"use client";

import { useMemo, useState } from "react";
import { Button, Card, Chip, Switch, Tabs } from "@heroui/react";
import { CATEGORY_LABEL, TOOLS } from "@/lib/tools";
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Tool catalog</h1>
          <p className="text-sm text-muted">
            Open-source testing tools available as workflow steps — enable what your pipelines use.
          </p>
        </div>
        <Tabs
          selectedKey={cat}
          onSelectionChange={(k) => setCat((k ?? "all") as CatFilter)}
          aria-label="Filter tools by category"
        >
          <Tabs.ListContainer>
            <Tabs.List>
              {(["all", "e2e", "load", "api", "security", "mobile"] as const).map((c) => (
                <Tabs.Tab key={c} id={c}>
                  {c === "all" ? "All" : c.toUpperCase()}
                  <Tabs.Indicator />
                </Tabs.Tab>
              ))}
            </Tabs.List>
          </Tabs.ListContainer>
        </Tabs>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((t) => (
          <Card key={t.id}>
            <Card.Header>
              <div className="flex w-full items-start justify-between gap-2">
                <div>
                  <Card.Title>
                    <span className="flex items-center gap-2">
                      {t.name}
                      <Chip
                        size="sm"
                        variant="soft"
                        color={state.toolEnabled[t.id] ? "success" : "default"}
                      >
                        {state.toolEnabled[t.id] ? "active" : "off"}
                      </Chip>
                    </span>
                  </Card.Title>
                  <Card.Description>{t.tagline}</Card.Description>
                </div>
                <Switch
                  isSelected={state.toolEnabled[t.id]}
                  onChange={(on) => toggleTool(t.id, on)}
                  aria-label={`Toggle ${t.name}`}
                  size="sm"
                />
              </div>
            </Card.Header>
            <Card.Content className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                <Chip size="sm" variant="soft" color="accent">
                  {CATEGORY_LABEL[t.category]}
                </Chip>
                <Chip size="sm" variant="tertiary" color="default">
                  {t.license}
                </Chip>
              </div>
              <div className="overflow-x-auto rounded-xl border border-border bg-background px-2.5 py-1.5 font-mono text-[11px] whitespace-nowrap text-muted">
                {t.install}
              </div>
              <div className="flex gap-2">
                <a href={t.docs} target="_blank" rel="noreferrer">
                  <Button size="sm" variant="outline">
                    Docs
                  </Button>
                </a>
              </div>
            </Card.Content>
          </Card>
        ))}
      </div>
    </div>
  );
}
