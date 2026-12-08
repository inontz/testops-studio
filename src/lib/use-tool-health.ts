"use client";

import { useCallback, useEffect, useState } from "react";

export type ToolHealth = {
  ok: boolean;
  host: string;
  ssh: boolean;
  latencyMs: number;
  images: Record<string, boolean>;
  checkedAt: number;
};

export type RealStatus = "online" | "simulated" | "offline";

export function toolRealStatus(toolId: string, health: ToolHealth | null): RealStatus {
  if (!health || !health.ssh) return "offline";
  switch (toolId) {
    case "playwright":
      return health.images["testops-playwright"] ? "online" : "offline";
    case "k6":
      return health.images["grafana/k6"] ? "online" : "offline";
    case "bruno":
    case "schemathesis":
      return health.images["curlimages/curl"] ? "online" : "offline";
    default:
      // zap, nuclei, locust, appium, maestro — not deployed on the docker host
      return "simulated";
  }
}

export function useToolHealth(intervalMs = 30_000) {
  const [health, setHealth] = useState<ToolHealth | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/real-run/health");
      if (!res.ok) throw new Error("health unavailable");
      setHealth((await res.json()) as ToolHealth);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    // async body: setState only runs after await, never synchronously inside
    // the effect (react-hooks/set-state-in-effect)
    const poll = async () => {
      try {
        const res = await fetch("/api/real-run/health");
        if (!res.ok) throw new Error("health unavailable");
        if (!alive) return;
        setHealth((await res.json()) as ToolHealth);
        setFailed(false);
      } catch {
        if (alive) setFailed(true);
      } finally {
        if (alive) setLoading(false);
      }
    };
    void poll();
    const iv = setInterval(() => void poll(), intervalMs);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [intervalMs]);

  return { health, failed, loading, reload };
}
