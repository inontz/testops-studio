"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Menu, Moon, Sun, X, GraduationCap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useTour } from "@/components/tour";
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

function LatestRunBadge({ className }: { className?: string }) {
  const { state } = useStore();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  const latest = state.runs[0];
  if (!latest) return null;
  return (
    <div className={"flex items-center gap-2 text-xs text-muted-foreground " + (className ?? "")}>
      <span className="hidden lg:inline">Latest:</span>
      <b className="font-medium text-foreground">{latest.workflowName}</b>
      <StatusBadge status={latest.status} />
      <span>{relativeTime(latest.startedAt)}</span>
    </div>
  );
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const { startTour } = useTour();

  // close the mobile menu whenever the route changes
  useEffect(() => setMenuOpen(false), [pathname]);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-50 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-3 px-4 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
              T
            </span>
            <div className="hidden min-w-0 sm:block">
              <div className="truncate text-sm leading-4 font-semibold">TestOps Studio</div>
              <div className="hidden text-[11px] text-muted-foreground lg:block">testing workflow platform</div>
            </div>
          </Link>

          <nav className="ml-2 hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV.map((n) => {
              const active = isActive(pathname, n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  data-tour={n.href === "/workflows" ? "nav-workflows" : undefined}
                  className={
                    "relative rounded-md px-3 py-2 text-sm transition-colors " +
                    (active
                      ? "font-medium text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground")
                  }
                >
                  {n.label}
                  {active && (
                    <span className="absolute inset-x-3 -bottom-[9px] h-0.5 rounded-full bg-primary" />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex-1" />

          <LatestRunBadge className="hidden sm:flex" />

          <ThemeToggle />

          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            data-tour="nav-toggle"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </Button>
        </div>

        {menuOpen && (
          <nav
            className="border-t bg-background md:hidden"
            aria-label="Main"
          >
            <div className="mx-auto flex w-full max-w-7xl flex-col p-2 sm:px-6">
              {NAV.map((n) => {
                const active = isActive(pathname, n.href);
                return (
                  <Link
                    key={n.href}
                    href={n.href}
                    aria-current={active ? "page" : undefined}
                    data-tour={n.href === "/workflows" ? "nav-workflows" : undefined}
                    className={
                      "rounded-md px-3 py-2.5 text-sm transition-colors " +
                      (active
                        ? "bg-primary/10 font-medium text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground")
                    }
                  >
                    {n.label}
                  </Link>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 p-4 sm:p-6">{children}</main>

      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-2 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:justify-between sm:px-6">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span>TestOps Studio — open-source testing workflow platform</span>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-muted-foreground"
              onClick={startTour}
            >
              <GraduationCap className="size-3.5" /> Replay intro
            </Button>
          </div>
          <div className="flex flex-wrap justify-center gap-1">
            <Badge variant="outline">E2E · Load</Badge>
            <Badge variant="outline">API</Badge>
            <Badge variant="outline">Sec</Badge>
            <Badge variant="outline">Mobile</Badge>
          </div>
        </div>
      </footer>
    </div>
  );
}
