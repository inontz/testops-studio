"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useStore, relativeTime } from "@/lib/store";

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/workflows", label: "Workflows" },
  { href: "/runs", label: "Job runs" },
  { href: "/tools", label: "Tool catalog" },
];

const STATUS: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; label: string }> = {
  queued: { variant: "outline", label: "Queued" },
  pending: { variant: "outline", label: "Pending" },
  running: { variant: "default", label: "Running" },
  success: { variant: "secondary", label: "Passed" },
  failed: { variant: "destructive", label: "Failed" },
};

export function StatusBadge({ status }: { status: string }) {
  const v = STATUS[status] ?? STATUS.pending;
  return <Badge variant={v.variant}>{v.label}</Badge>;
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
    <Button variant="ghost" size="icon" onClick={flip} aria-label="Toggle theme">
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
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
    <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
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
      <div className="mx-auto flex w-full max-w-7xl">
        <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r p-4 md:flex">
          <Link href="/" className="mb-6 flex items-center gap-2 px-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
              T
            </span>
            <div className="min-w-0">
              <div className="text-sm leading-4 font-semibold">TestOps Studio</div>
              <div className="text-[11px] text-muted-foreground">testing workflow platform</div>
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
                    "rounded-md px-3 py-2 text-sm transition-colors " +
                    (active
                      ? "bg-primary/10 font-medium text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground")
                  }
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <div className="mt-auto rounded-lg border bg-card p-3">
            <div className="text-xs font-medium">Open source stack</div>
            <div className="mt-2 flex flex-wrap gap-1">
              <Badge variant="outline">E2E · Load</Badge>
              <Badge variant="outline">API</Badge>
              <Badge variant="outline">Sec</Badge>
              <Badge variant="outline">Mobile</Badge>
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-10 flex items-center gap-3 border-b bg-background/80 px-4 py-3 backdrop-blur sm:px-6">
            <span className="font-semibold md:hidden">TestOps Studio</span>
            <div className="flex-1" />
            <LatestRunBadge />
            <ThemeToggle />
          </header>
          <main className="min-w-0 p-4 sm:p-6">{children}</main>
          <MobileNav pathname={pathname} />
        </div>
      </div>
    </div>
  );
}

function MobileNav({ pathname }: { pathname: string }) {
  return (
    <div className="sticky bottom-0 border-t bg-background p-3 md:hidden">
      <div className="flex gap-1 overflow-x-auto">
        {NAV.map((n) => {
          const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              className={
                "rounded-full px-3 py-1.5 text-xs whitespace-nowrap " +
                (active
                  ? "bg-primary/10 font-medium text-primary"
                  : "text-muted-foreground")
              }
            >
              {n.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
