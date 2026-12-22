import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  back,
  currentStep,
  EDITOR_STEPS,
  finishTour,
  goTo,
  next,
  skipAll,
  TOUR_STEPS,
  type TourStep,
} from '../../../core/onboarding';
import { createSampleCycle } from '../../../data/sampleCycle';
import type { Route } from '../../../ui/hooks/useHashRoute';
import { useOnboarding } from '../../../ui/hooks/useOnboarding';
import { BTN, BTN_PRIMARY, BTN_SMALL } from './styles';

type Copy = { title: string; body: string };

const COPY: Record<Exclude<TourStep, 'welcome'>, Copy> = {
  'new-cycle': {
    title: 'Start with a cycle',
    body: 'A cycle is one registration window, like fall priority registration. Make one here, then open it.',
  },
  'quick-add': {
    title: 'Add your courses',
    body: 'Type each CRN and course code, best choice first. On registration day Copilot offers them in this order.',
  },
  courses: {
    title: 'Backups and rules',
    body: 'Select a course to say what happens if it is full or waitlisted: move on, retry once, or drop another course. Drag rows to change the order.',
  },
  checklist: {
    title: 'Get it ready',
    body: 'Tick these off before the day. Once they are done the cycle says Ready and you can start the real run.',
  },
  'dry-run': {
    title: 'Practise first',
    body: 'A dry run opens the side panel with your plan so you can rehearse. Nothing is saved.',
  },
};

/** Where each step points, in order of preference. */
const ANCHORS: Record<Exclude<TourStep, 'welcome'>, string[]> = {
  'new-cycle': ['new-cycle'],
  'quick-add': ['quick-add'],
  courses: ['courses', 'quick-add'],
  checklist: ['checklist'],
  'dry-run': ['dry-run', 'checklist'],
};

const STEPS_SHOWN = TOUR_STEPS.length - 1; // the welcome is not counted

function findAnchor(names: string[]): HTMLElement | null {
  for (const name of names) {
    const el = document.querySelector<HTMLElement>(`[data-tour="${name}"]`);
    if (el) return el;
  }
  return null;
}

/** The anchor's box, followed every frame (it moves as the page changes). */
function useAnchor(names: string[] | null) {
  const [found, setFound] = useState<{
    el: HTMLElement;
    rect: DOMRect;
  } | null>(null);
  const key = names?.join() ?? '';
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for `names`
  useEffect(() => {
    if (!names) {
      setFound(null);
      return;
    }
    let frame = 0;
    let last = '';
    const tick = () => {
      const el = findAnchor(names);
      const rect = el?.getBoundingClientRect();
      const sig = rect
        ? `${rect.left},${rect.top},${rect.width},${rect.height}`
        : '';
      if (sig !== last) {
        last = sig;
        setFound(el && rect ? { el, rect } : null);
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [key]);
  return found;
}

/**
 * The first-run walkthrough of the planner. It never blocks anything: each
 * step points at one part of the page with a bubble, and the visitor can move
 * on, go back or skip at any time. Shown only after a fresh install.
 */
export function Tour({
  route,
  navigate,
}: {
  route: Route;
  navigate: (path: string) => void;
}) {
  const { onboarding, update } = useOnboarding();
  const step = currentStep(onboarding);

  // Opening a cycle is how the visitor finishes the "make a cycle" step.
  useEffect(() => {
    if (step === 'new-cycle' && route.name === 'cycle') {
      update((o) => goTo(o, 'quick-add'));
    }
  });

  if (!onboarding || !step) return null;
  if (step === 'welcome') {
    return (
      <Welcome
        onSample={async () => {
          const cycle = await createSampleCycle('Practice cycle');
          navigate(`/cycle/${encodeURIComponent(cycle.id)}`);
          update((o) => goTo(o, 'quick-add'));
        }}
        onOwn={() => {
          navigate('/');
          update(next);
        }}
        onSkip={() => update(skipAll)}
      />
    );
  }

  const inEditor = EDITOR_STEPS.includes(step);
  const onRightScreen = inEditor
    ? route.name === 'cycle'
    : route.name === 'cycles';
  return (
    <Bubble
      key={step}
      step={step}
      anchors={onRightScreen ? ANCHORS[step] : null}
      waiting={
        onRightScreen ? null : inEditor ? 'Open a cycle to carry on.' : null
      }
      onNext={step === 'new-cycle' ? null : () => update(next)}
      onBack={EDITOR_STEPS.indexOf(step) > 0 ? () => update(back) : null}
      onSkip={() => update(skipAll)}
      onFinish={() => update(finishTour)}
    />
  );
}

function Welcome({
  onSample,
  onOwn,
  onSkip,
}: {
  onSample: () => Promise<void>;
  onOwn: () => void;
  onSkip: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    return () => {
      if (el?.open) el.close();
    };
  }, []);

  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onSkip();
      }}
      className="app-light m-auto w-[min(30rem,calc(100vw-2rem))] rounded-2xl border border-[var(--run-line)] bg-[var(--run-card)] p-0 text-[var(--run-text)] shadow-2xl backdrop:bg-black/40"
    >
      <div className="p-6">
        <img src="/icon/96.png" alt="" width={48} height={48} />
        <h2
          id={titleId}
          className="m-0 mt-3 font-[family-name:var(--font-heading)] text-xl font-semibold"
        >
          Welcome to Registration Copilot
        </h2>
        <p className="mt-2 text-sm text-[var(--run-muted)]">
          Plan your courses ahead of time. On registration day the side panel
          hands you each CRN in order, and when a class is full it tells you
          what to try next.
        </p>
        <p className="mt-2 text-sm text-[var(--run-muted)]">
          This short tour shows you around. It is quickest with sample courses,
          which you can delete afterwards.
        </p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-[var(--run-alert)]">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            // biome-ignore lint/a11y/noAutofocus: the main choice of a welcome popup
            autoFocus
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await onSample();
              } catch (e) {
                setError(
                  `Couldn't add the sample courses: ${e instanceof Error ? e.message : String(e)}`,
                );
                setBusy(false);
              }
            }}
            className={BTN_PRIMARY}
          >
            Show me with sample courses
          </button>
          <button type="button" disabled={busy} onClick={onOwn} className={BTN}>
            I'll set up my own
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onSkip}
            className="ml-auto rounded px-1 text-sm text-[var(--run-muted)] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-[var(--run-accent)]"
          >
            Skip tour
          </button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}

const WIDTH = 300;
const GAP = 14;

function Bubble({
  step,
  anchors,
  waiting,
  onNext,
  onBack,
  onSkip,
  onFinish,
}: {
  step: Exclude<TourStep, 'welcome'>;
  anchors: string[] | null;
  waiting: string | null;
  onNext: (() => void) | null;
  onBack: (() => void) | null;
  onSkip: () => void;
  onFinish: () => void;
}) {
  const found = useAnchor(anchors);
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [height, setHeight] = useState(160);
  const last = step === TOUR_STEPS[TOUR_STEPS.length - 1];
  const copy = COPY[step];

  // Bring the target into view once, when the step starts.
  const el = found?.el;
  useEffect(() => {
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 80 || r.bottom > window.innerHeight - 40) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [el]);

  // Using the dry-run button is the end of the tour.
  useEffect(() => {
    if (!el || step !== 'dry-run' || el.dataset.tour !== 'dry-run') return;
    el.addEventListener('click', onFinish);
    return () => el.removeEventListener('click', onFinish);
  }, [el, step, onFinish]);

  useEffect(() => {
    if (box.current) setHeight(box.current.offsetHeight);
  });

  // Below the target if it fits, else above; docked in a corner without one.
  let style: React.CSSProperties = { right: 24, bottom: 24, width: WIDTH };
  let arrow: { side: 'top' | 'bottom'; left: number } | null = null;
  const rect = found?.rect;
  if (rect) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const below = rect.bottom + GAP + height <= vh - 8;
    const top = below
      ? rect.bottom + GAP
      : Math.max(8, rect.top - GAP - height);
    const left = Math.min(
      Math.max(8, rect.left + Math.min(rect.width, 160) / 2 - 40),
      vw - WIDTH - 8,
    );
    style = { top, left, width: WIDTH };
    const target = rect.left + Math.min(rect.width, 160) / 2;
    arrow = {
      side: below ? 'top' : 'bottom',
      left: Math.min(Math.max(16, target - left), WIDTH - 16),
    };
  }

  return createPortal(
    <div className="app-light">
      {rect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-40 rounded-xl border-2 border-[var(--run-accent)] shadow-[0_0_0_4px_rgba(36,86,209,0.18)] motion-safe:animate-pulse"
          style={{
            top: rect.top - 6,
            left: rect.left - 6,
            width: rect.width + 12,
            height: rect.height + 12,
          }}
        />
      )}
      <section
        ref={box}
        aria-labelledby={titleId}
        className="fixed z-50 rounded-xl border-2 border-[var(--run-accent)] bg-[var(--run-card)] p-4 text-[var(--run-text)] shadow-2xl"
        style={style}
      >
        {arrow && (
          <span
            aria-hidden="true"
            className={`absolute h-3.5 w-3.5 -translate-x-1/2 rotate-45 bg-[var(--run-card)] ${
              arrow.side === 'top'
                ? '-top-[9px] border-l-2 border-t-2'
                : '-bottom-[9px] border-b-2 border-r-2'
            } border-[var(--run-accent)]`}
            style={{ left: arrow.left }}
          />
        )}
        <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[var(--run-accent)]">
          Tour · {TOUR_STEPS.indexOf(step)} of {STEPS_SHOWN}
        </p>
        <h2
          id={titleId}
          className="m-0 mt-1 font-[family-name:var(--font-heading)] text-base font-semibold"
        >
          {copy.title}
        </h2>
        <p aria-live="polite" className="mt-1 text-sm text-[var(--run-muted)]">
          {copy.body}
          {waiting && (
            <strong className="mt-1 block text-[var(--run-text)]">
              {waiting}
            </strong>
          )}
        </p>
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={onSkip}
            className="rounded px-1 text-xs text-[var(--run-muted)] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-[var(--run-accent)]"
          >
            Skip tour
          </button>
          <span className="ml-auto flex gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className={`${BTN} ${BTN_SMALL}`}
              >
                Back
              </button>
            )}
            {last ? (
              <button
                type="button"
                onClick={onFinish}
                className={`${BTN_PRIMARY} ${BTN_SMALL}`}
              >
                Finish
              </button>
            ) : (
              onNext &&
              !waiting && (
                <button
                  type="button"
                  onClick={onNext}
                  className={`${BTN_PRIMARY} ${BTN_SMALL}`}
                >
                  Next
                </button>
              )
            )}
          </span>
        </div>
      </section>
    </div>,
    document.body,
  );
}
