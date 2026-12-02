"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Button, Chip } from "@heroui/react";
import { useStore, relativeTime } from "@/lib/store";

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/workflows", label: "Workflows" },
  { href: "/runs", label: "Job runs" },
  { href: "/tools", label: "Tool catalog" },
];

const STATUS_CHIP: Record<
  string,
  { color: "default" | "accent" | "success" | "danger"; label: string }
> = {
  queued: { color: "default", label: "Queued" },
  pending: { color: "default", label: "Pending" },
  running: { color: "accent", label: "Running" },
  success: { color: "success", label: "Passed" },
  failed: { color: "danger", label: "Failed" },
  pending_step: { color: "default", label: "Pending" },
};

export function StatusBadge({ status }: { status: string }) {
  const v = STATUS_CHIP[status] ?? STATUS_CHIP.pending;
  return (
    <Chip color={v.color} variant="soft" size="sm">
      {v.label}
    </Chip>
  );
}

function ThemeToggle() {
  const [mounted, setMounted] = useState(false);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    setMounted(true);
    setDark(document.documentElement.classList.contains("dark"));
  }, []);
  const flip = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    try {
      window.localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      /* ignore */
    }
  };
  if (!mounted) return null;
  return (
    <Button variant="outline" size="sm" onPress={flip} aria-label="Toggle theme">
      {dark ? "☀" : "☾"}
    </Button>
  );
}

function LatestRunBadge() {
  const { state } = useStore();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  const latest = state.runs[0];
  if (!latest) return null;
  return (
    <div className="flex items-center gap-2 text-xs text-muted">
      Latest: <b className="font-medium text-foreground">{latest.workflowName}</b>
      <StatusBadge status={latest.status} />
      <span>{relativeTime(latest.startedAt)}</span>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex max-w-7xl">
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-border bg-surface p-4 md:flex">
          <Link href="/" className="mb-6 flex items-center gap-2 px-2">
            <span className="flex size-8 items-center justify-center rounded-xl bg-accent text-sm font-bold text-accent-soft-foreground">
              T
            </span>
            <div>
              <div className="text-sm leading-4 font-semibold">TestOps Studio</div>
              <div className="text-[11px] text-muted">testing workflow platform</div>
            </div>
          </Link>
          <nav className="flex flex-col gap-1">
            {NAV.map((n) => {
              const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={
                    "rounded-xl px-3 py-2 text-sm transition-colors " +
                    (active
                      ? "bg-accent-soft font-medium text-accent-soft-foreground"
                      : "text-muted hover:bg-surface-secondary hover:text-foreground")
                  }
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <div className="mt-auto rounded-2xl bg-surface-secondary p-3">
            <div className="text-xs font-medium">Open source stack</div>
            <div className="mt-2 flex flex-wrap gap-1">
              <Chip size="sm" variant="soft" color="accent">E2E · Load</Chip>
              <Chip size="sm" variant="soft" color="success">API</Chip>
              <Chip size="sm" variant="soft" color="danger">Sec</Chip>
              <Chip size="sm" variant="soft" color="warning">Mobile</Chip>
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-10 flex items-center gap-4 border-b border-border bg-background/80 px-6 py-3 backdrop-blur">
            <div className="font-semibold md:hidden">TestOps Studio</div>
            <div className="flex-1" />
            <LatestRunBadge />
            <ThemeToggle />
          </header>
          <main className="p-6">{children}</main>
          <MobileNav pathname={pathname} />
        </div>
      </div>
    </div>
  );
}

function MobileNav({ pathname }: { pathname: string }) {
  return (
    <div className="sticky bottom-0 border-t border-border bg-background p-3 md:hidden">
      <div className="overflow-x-auto">
        <div className="flex gap-1">
          {NAV.map((n) => {
            const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={
                  "rounded-full px-3 py-1.5 text-xs whitespace-nowrap " +
                  (active
                    ? "bg-accent-soft font-medium text-accent-soft-foreground"
                    : "text-muted")
                }
              >
                {n.label}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
