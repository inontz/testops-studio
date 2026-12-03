"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter, usePathname } from "next/navigation";
import { RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStore } from "@/lib/store";

/**
 * Interactive intro tour.
 *
 * - Auto-starts on the very first visit (no saved state in localStorage).
 *   Every step gates on the user clicking the REAL ui element; the rest of
 *   the app is click-locked until they do.
 * - Skipping counts as done — the tour never auto-starts again.
 * - "Replay intro" (footer button) restarts it any time, and "Start over"
 *   inside the tour jumps back to the first step.
 */

const KEY = "testops-tour-v1";

type Gate = "dialog-open" | "name" | "target" | "step-added" | "created";

type SpotStep = {
  kind: "spot";
  /** selector of the element to highlight (first visible match wins) */
  target: string;
  /** route the target lives on — used to recover when the user is elsewhere */
  page?: string;
  /** extra selectors the user may still click while locked (e.g. hamburger) */
  allow?: string;
  /** clicking anything matching this advances to the next step */
  advanceOn?: string;
  /** polled predicate that also advances when satisfied */
  gate?: Gate;
  /**
   * typing steps set this: the gate no longer auto-advances (a single letter
   * would otherwise jump ahead and lock the input mid-typing) — instead the
   * tooltip shows a Continue button, enabled once the gate is satisfied
   */
  confirm?: string;
  side?: "above";
  title: string;
  body: string;
};

type CenterStep = {
  kind: "center";
  title: string;
  body: ReactNode;
  cta: string;
  restart?: boolean;
};

type TourStep = SpotStep | CenterStep;

const STEPS: TourStep[] = [
  {
    kind: "center",
    title: "Welcome to TestOps Studio 👋",
    body: (
      <>
        Let&apos;s build your first workflow together. This is a hands-on tour —
        you click the real buttons, and each step unlocks once you&apos;ve done
        it. Takes about a minute.
      </>
    ),
    cta: "Start the tour",
  },
  {
    kind: "spot",
    target: 'a[data-tour="nav-workflows"], button[data-tour="nav-toggle"]',
    allow:
      'a[data-tour="nav-workflows"], button[data-tour="nav-toggle"], button[data-tour="new-workflow-cta"]',
    advanceOn: 'a[data-tour="nav-workflows"], button[data-tour="new-workflow-cta"]',
    title: "Open the Workflows page",
    body: 'Click "Workflows" in the top navbar. On a small screen, tap the ☰ menu first, then "Workflows".',
  },
  {
    kind: "spot",
    target: 'button[data-tour="new-workflow"]',
    page: "/workflows",
    allow: 'button[data-tour="new-workflow"]',
    advanceOn: 'button[data-tour="new-workflow"]',
    gate: "dialog-open",
    title: "Start a new workflow",
    body: "This opens the workflow builder. Click the button.",
  },
  {
    kind: "spot",
    target: "#wf-name",
    page: "/workflows",
    allow: "#wf-name",
    gate: "name",
    confirm: "Continue",
    title: "Name your workflow",
    body: 'Type a name — e.g. "My first workflow". Type as much as you like, then tap "Continue".',
  },
  {
    kind: "spot",
    target: "#wf-target",
    page: "/workflows",
    allow: "#wf-target",
    gate: "target",
    confirm: "Continue",
    title: "Point it at a target",
    body: 'Tell it what to test — any URL works in this demo, e.g. https://app.example.com. Then tap "Continue".',
  },
  {
    kind: "spot",
    target: '[data-tour="schedule"]',
    page: "/workflows",
    allow: '[data-tour="schedule"] button',
    advanceOn: '[data-tour="schedule"] button',
    title: "Pick a schedule",
    body: "Manual runs only when you press Run now. Hourly and Daily run on a timer. Click any option to continue.",
  },
  {
    kind: "spot",
    target: '[data-tour="add-step"]',
    page: "/workflows",
    allow: '[data-tour="add-step"], [data-slot="select-item"]',
    advanceOn: '[data-slot="select-item"]',
    gate: "step-added",
    side: "above",
    title: "Add your first step",
    body: "A workflow chains testing tools into steps that run in order. Open this dropdown and pick a tool — try Playwright.",
  },
  {
    kind: "spot",
    target: 'button[data-tour="create-workflow"]',
    page: "/workflows",
    allow: 'button[data-tour="create-workflow"]',
    advanceOn: 'button[data-tour="create-workflow"]',
    gate: "created",
    title: "Ship it",
    body: 'Everything\'s set. Click "Create workflow" to save it — it\'ll appear as a card on the Workflows page.',
  },
  {
    kind: "center",
    title: "🎉 Your first workflow is live",
    body: (
      <>
        You just created a real workflow — it&apos;s on the Workflows page.
        Toggle it on, press Run now, or edit it any time. Replay this guide
        whenever you want via the &quot;Replay intro&quot; button in the footer.
      </>
    ),
    cta: "Done",
    restart: true,
  },
];

type Rect = { x: number; y: number; w: number; h: number };

type StoreApi = ReturnType<typeof useStore>;

function firstVisible(selector: string): HTMLElement | null {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

function gateSatisfied(
  gate: Gate,
  storeRef: { current: StoreApi },
  startedAt: { current: number },
): boolean {
  switch (gate) {
    case "dialog-open":
      return !!document.querySelector('[data-slot="dialog-content"]');
    case "name":
      return !!(document.querySelector("#wf-name") as HTMLInputElement | null)?.value.trim();
    case "target":
      return !!(document.querySelector("#wf-target") as HTMLInputElement | null)?.value.trim();
    case "step-added":
      return !!document.querySelector('[data-tour="step-card"]');
    case "created": {
      // the builder dialog must be closed and a workflow created after the
      // tour started must exist in the store
      if (document.querySelector('[data-slot="dialog-content"]')) return false;
      return storeRef.current.state.workflows.some((w) => w.createdAt > startedAt.current);
    }
  }
}

/* ------------------------------------------------------------ provider */

type TourPhase = "loading" | "idle" | "active";

type TourContextValue = { phase: TourPhase; startTour: () => void };

const TourContext = createContext<TourContextValue | null>(null);

export function useTour() {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error("useTour must be used within TourProvider");
  return ctx;
}

export function TourProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<TourPhase>("loading");
  const [step, setStep] = useState(0);
  const startedAt = useRef(0);

  // decide whether to auto-start: only when there is no saved state at all
  // (first visit). skipped/finished tours stay quiet.
  useEffect(() => {
    startedAt.current = Date.now();
    let saved: { done?: boolean; active?: boolean; step?: number } | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    } catch {
      saved = null;
    }
    if (!saved) {
      setStep(0);
      setPhase("active");
    } else if (!saved.done && saved.active) {
      // reload mid-tour — resume, but dialog-internal steps can't be restored
      setStep(typeof saved.step === "number" && saved.step <= 1 ? saved.step : 1);
      setPhase("active");
    } else {
      setPhase("idle");
    }
  }, []);

  // persist tour state (skipping or finishing marks it done, forever)
  useEffect(() => {
    if (phase === "loading") return;
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify(
          phase === "active"
            ? { done: false, active: true, step }
            : { done: true, active: false, step: 0 },
        ),
      );
    } catch {
      /* storage unavailable */
    }
  }, [phase, step]);

  const startTour = useCallback(() => {
    startedAt.current = Date.now();
    setStep(0);
    setPhase("active");
  }, []);
  const stopTour = useCallback(() => setPhase("idle"), []);
  const goTo = useCallback((n: number) => setStep(n), []);

  return (
    <TourContext.Provider value={{ phase, startTour }}>
      {children}
      {phase === "active" && (
        <TourOverlay
          step={step}
          goTo={goTo}
          stopTour={stopTour}
          startedAt={startedAt}
        />
      )}
    </TourContext.Provider>
  );
}

/* ------------------------------------------------------------- overlay */

function TourOverlay({
  step,
  goTo,
  stopTour,
  startedAt,
}: {
  step: number;
  goTo: (n: number) => void;
  stopTour: () => void;
  startedAt: { current: number };
}) {
  const store = useStore();
  const storeRef = useRef(store);
  storeRef.current = store;
  const router = useRouter();
  const pathname = usePathname();

  const stepDef = STEPS[step];
  const isLast = step === STEPS.length - 1;

  const [rect, setRect] = useState<Rect | null>(null);
  const rectRef = useRef<Rect | null>(null);
  const advancedRef = useRef(-1);
  const timerRef = useRef<number | null>(null);
  const scrolledRef = useRef("");
  // when the step's target isn't rendered (wrong page, dialog closed, browser
  // back-navigation…) the tooltip would vanish while the click-lock stays —
  // trapping the user. fall back to a pinned tooltip with recovery buttons.
  const missingSince = useRef<number | null>(null);
  const [fallback, setFallback] = useState(false);
  const fallbackRef = useRef(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const dialogOpenRef = useRef(false);

  const allow =
    "[data-tour-ui]" +
    (stepDef.kind === "spot" && stepDef.allow ? ", " + stepDef.allow : "");
  const advanceOn = stepDef.kind === "spot" ? stepDef.advanceOn : undefined;
  const confirmGate = stepDef.kind === "spot" && stepDef.confirm ? stepDef.gate : undefined;

  const jump = useCallback(
    (n: number) => {
      advancedRef.current = -1;
      if (timerRef.current) window.clearTimeout(timerRef.current);
      scrolledRef.current = "";
      missingSince.current = null;
      fallbackRef.current = false;
      setFallback(false);
      goTo(n);
    },
    [goTo],
  );

  const reopenBuilder = useCallback(() => {
    const btn = document.querySelector('button[data-tour="new-workflow"]') as HTMLElement | null;
    if (btn) btn.click();
  }, []);

  const requestAdvance = useCallback(() => {
    if (advancedRef.current === step) return;
    advancedRef.current = step;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      goTo(Math.min(step + 1, STEPS.length - 1));
    }, 280);
  }, [step, goTo]);

  // typing steps advance only via the Continue button / Enter key
  const confirmAdvance = useCallback(() => {
    advancedRef.current = step;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    goTo(Math.min(step + 1, STEPS.length - 1));
  }, [step, goTo]);

  // re-render on every keystroke so the Continue button enables live
  const [, setKeystroke] = useState(0);
  useEffect(() => {
    if (!(stepDef.kind === "spot" && stepDef.confirm)) return;
    const onInput = () => setKeystroke((k) => k + 1);
    document.addEventListener("input", onInput, true);
    return () => document.removeEventListener("input", onInput, true);
  }, [step, stepDef]);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    [],
  );

  // click-lock: while the tour is active, only the current step's target (and
  // the tour card itself) accept clicks — everything else is swallowed
  useEffect(() => {
    const block = (e: Event) => {
      const t = e.target;
      if (!(t instanceof Element)) {
        e.preventDefault();
        return;
      }
      if (t.closest("[data-tour-ui]")) return;
      if (t.closest(allow)) {
        if (advanceOn && t.closest(advanceOn)) requestAdvance();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // keep Radix dialogs from being dismissed mid-tour
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const t = e.target;
      if (t instanceof Element && (t.closest("[data-tour-ui]") || t.closest(allow))) {
        // Enter inside the confirmed field acts as "Continue"
        if (
          e.key === "Enter" &&
          confirmGate &&
          gateSatisfied(confirmGate, storeRef, startedAt)
        ) {
          e.preventDefault();
          e.stopPropagation();
          confirmAdvance();
          return;
        }
        return;
      }
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener("pointerdown", block, true);
    document.addEventListener("click", block, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", block, true);
      document.removeEventListener("click", block, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [allow, advanceOn, requestAdvance, confirmAdvance, confirmGate, storeRef, startedAt]);

  // spotlight: measure the target every frame (handles scroll, portals,
  // dialog animations) and poll the step's gate
  useEffect(() => {
    let raf = 0;
    let lastKey = "";
    const tick = () => {
      if (stepDef.kind === "spot") {
        const el = firstVisible(stepDef.target);
        if (el) {
          if (missingSince.current !== null || fallbackRef.current) {
            missingSince.current = null;
            fallbackRef.current = false;
            setFallback(false);
          }
          const r = el.getBoundingClientRect();
          const key = `${r.x | 0}:${r.y | 0}:${r.width | 0}:${r.height | 0}`;
          if (key !== lastKey) {
            lastKey = key;
            const next = { x: r.x, y: r.y, w: r.width, h: r.height };
            rectRef.current = next;
            setRect(next);
          }
          const sKey = `s${step}`;
          if (scrolledRef.current !== sKey) {
            scrolledRef.current = sKey;
            el.scrollIntoView({ block: "center", behavior: "smooth" });
          }
        } else {
          if (rectRef.current) {
            rectRef.current = null;
            setRect(null);
            lastKey = "";
          }
          if (missingSince.current === null) missingSince.current = performance.now();
          else if (
            !fallbackRef.current &&
            performance.now() - missingSince.current > 700
          ) {
            fallbackRef.current = true;
            setFallback(true);
          }
        }
        const dlg = !!document.querySelector('[data-slot="dialog-content"]');
        if (dlg !== dialogOpenRef.current) {
          dialogOpenRef.current = dlg;
          setDialogOpen(dlg);
        }
        // confirmed (typing) steps only advance via Continue / Enter —
        // a single keystroke must not jump ahead and lock the input
        if (stepDef.gate && !stepDef.confirm && gateSatisfied(stepDef.gate, storeRef, startedAt))
          requestAdvance();
      } else if (rectRef.current) {
        rectRef.current = null;
        setRect(null);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [step, stepDef, requestAdvance, storeRef, startedAt]);

  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const progress = (
    <div className="mb-3 flex items-center gap-1">
      {STEPS.map((_, i) => (
        <span
          key={i}
          className={"h-1.5 flex-1 rounded-full " + (i <= step ? "bg-primary" : "bg-muted-foreground/25")}
        />
      ))}
    </div>
  );

  const controls = (
    <div className="mt-3 flex items-center gap-1">
      <span className="text-[11px] text-muted-foreground">
        Step {step + 1} / {STEPS.length}
      </span>
      <span className="flex-1" />
      <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => jump(0)}>
        <RotateCcw className="size-3.5" /> Start over
      </Button>
      <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={stopTour}>
        Skip tour
      </Button>
    </div>
  );

  const tooltipBody = (stepDef: SpotStep) => (
    <>
      {progress}
      <h3 className="text-sm font-semibold">{stepDef.title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{stepDef.body}</p>
      {stepDef.confirm && (
        <Button
          size="sm"
          className="mt-3 w-full"
          disabled={!(stepDef.gate && gateSatisfied(stepDef.gate, storeRef, startedAt))}
          onClick={confirmAdvance}
        >
          {stepDef.confirm}
        </Button>
      )}
      {(stepDef.page && pathname !== stepDef.page) ||
      (stepDef.page === pathname && !dialogOpen && step > 2) ? (
        <div className="mt-3 flex flex-col gap-2">
          {stepDef.page && pathname !== stepDef.page && (
            <Button size="sm" onClick={() => router.push(stepDef.page!)}>
              Take me to Workflows
            </Button>
          )}
          {stepDef.page === pathname && !dialogOpen && step > 2 && (
            <Button size="sm" onClick={reopenBuilder}>
              Reopen the builder
            </Button>
          )}
        </div>
      ) : null}
      {controls}
    </>
  );

  if (stepDef.kind === "center") {
    return (
      <>
        <div className="fixed inset-0 z-[100] bg-black/60" />
        <div className="fixed inset-0 z-[101] grid place-items-center p-4">
          <div
            data-tour-ui
            role="dialog"
            aria-label="Intro guide"
            className="pointer-events-auto w-full max-w-md rounded-xl border bg-popover p-6 shadow-2xl"
          >
            {progress}
            <div className="flex items-center gap-1.5 text-xs font-medium text-primary">
              <Sparkles className="size-3.5" /> Intro guide
            </div>
            <h2 className="mt-2 text-lg font-semibold">{stepDef.title}</h2>
            <div className="mt-2 text-sm text-muted-foreground">{stepDef.body}</div>
            <div className="mt-5 flex items-center gap-2">
              <Button size="sm" onClick={() => (isLast ? stopTour() : jump(step + 1))}>
                {stepDef.cta}
              </Button>
              {stepDef.restart && (
                <Button size="sm" variant="ghost" onClick={() => jump(0)}>
                  <RotateCcw className="size-3.5" /> Start over
                </Button>
              )}
            </div>
          </div>
        </div>
      </>
    );
  }

  // spot positioning
  const tw = Math.min(360, vw - 24);
  const left = rect ? Math.min(Math.max(rect.x - 6, 12), vw - tw - 12) : 0;
  const preferAbove = stepDef.side === "above" || (rect ? rect.y + rect.h + 300 > vh : false);
  const tooltipStyle: React.CSSProperties = rect
    ? preferAbove
      ? { left, bottom: vh - rect.y + 14 }
      : { left, top: rect.y + rect.h + 14 }
    : {};

  return (
    <>
      {!rect && fallback && (
        // target not on screen (wrong page / dialog closed) — keep the tour
        // visible and offer recovery instead of leaving a silent click-lock
        <div
          data-tour-ui
          role="dialog"
          aria-label="Intro guide"
          className="pointer-events-auto fixed bottom-6 left-1/2 z-[101] w-[min(360px,calc(100vw-1.5rem))] -translate-x-1/2 rounded-xl border bg-popover p-4 shadow-2xl"
        >
          {tooltipBody(stepDef)}
        </div>
      )}
      {rect && (
        <>
          {/* spotlight mask: dims everything except a rounded hole on the target */}
          <div
            aria-hidden
            className="pointer-events-none fixed z-[100] rounded-xl transition-all duration-300 ease-out"
            style={{
              left: rect.x - 6,
              top: rect.y - 6,
              width: rect.w + 12,
              height: rect.h + 12,
              boxShadow: "0 0 0 9999px rgba(0,0,0,0.55), 0 0 0 2px var(--primary)",
            }}
          />
          <div
            data-tour-ui
            role="dialog"
            aria-label="Intro guide"
            className="pointer-events-auto fixed z-[101] w-[min(360px,calc(100vw-1.5rem))] rounded-xl border bg-popover p-4 shadow-2xl"
            style={tooltipStyle}
          >
            {tooltipBody(stepDef)}
          </div>
        </>
      )}
    </>
  );
}
