import { useEffect, useEffectEvent } from 'react';
import { attemptLabel } from '../../core/describe';
import { finishRunTips } from '../../core/onboarding';
import { groupColorIndexes } from '../../core/plan';
import { ProjectLinks } from '../../ui/components/ProjectLinks';
import { useCycles } from '../../ui/hooks/useCycles';
import { useOnboarding } from '../../ui/hooks/useOnboarding';
import { useRun } from '../../ui/hooks/useRun';
import { useRunActions } from '../../ui/hooks/useRunActions';
import { useRunStatus } from '../../ui/hooks/useRunStatus';
import { isTypingTarget } from '../../ui/isTypingTarget';
import {
  frozenText,
  outcomeLines,
  queueRows,
  remainingText,
  summarySections,
} from '../../ui/runView';
import { DryBanner } from './components/DryBanner';
import { NextUpCard } from './components/NextUpCard';
import { OutcomeButtons } from './components/OutcomeButtons';
import { PanelHeader } from './components/PanelHeader';
import { Queue } from './components/Queue';
import { RunTips } from './components/RunTips';
import { SummaryCard } from './components/SummaryCard';

function Message({ children }: { children: string }) {
  return (
    <p className="rounded-xl border border-[var(--run-line)] bg-[var(--run-card)] p-4 text-sm text-[var(--run-muted)]">
      {children}
    </p>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="run-panel min-h-screen bg-[var(--run-bg)] text-[var(--run-text)]">
      <main className="mx-auto flex min-h-screen w-full min-w-[320px] max-w-[380px] flex-col gap-4 p-4">
        <header className="flex justify-center border-b border-[var(--run-line)] pb-3">
          <ProjectLinks />
        </header>
        {children}
      </main>
    </div>
  );
}

export default function App() {
  const { loading, run, dry, state, nextUp, summary, unreadable, error } =
    useRun();
  const { status: runStatus } = useRunStatus();
  // A real run in progress that the practice run is sitting on top of.
  const realRunWaiting = dry && runStatus.run?.status === 'running';
  const { data: cycles, loading: cyclesLoading } = useCycles();
  const actions = useRunActions({ run, state, nextUp, dry });
  const cycleName = cycles.find((c) => c.id === run?.cycleId)?.name;
  // First run after a fresh install only; see core/onboarding.
  const { onboarding, update: updateOnboarding } = useOnboarding();

  // R, W, F, X, U and C, only with no modifier held, so they never clash with
  // browser shortcuts. Each does exactly what its button does.
  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat) return;
    if (
      e.defaultPrevented ||
      isTypingTarget(e.target, { ignoreCheckbox: true })
    )
      return;
    const key = e.key.toLowerCase();
    if (key === 'r' || key === 'w' || key === 'f' || key === 'x') {
      e.preventDefault();
      actions.apply(key.toUpperCase() as 'R' | 'W' | 'F' | 'X');
    } else if (key === 'u') {
      e.preventDefault();
      actions.undo();
    } else if (key === 'c') {
      e.preventDefault();
      actions.copy();
    }
  });
  useEffect(() => {
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const live = (
    <p role="status" aria-live="polite" className="sr-only">
      {actions.announcement}
    </p>
  );

  let body: React.ReactNode = null;
  let header = <PanelHeader title="Registration Copilot" />;

  if (actions.unreachable) {
    body = (
      <Message>
        Can't reach the extension. Reload it from chrome://extensions.
      </Message>
    );
  } else if (error) {
    body = (
      <Message>
        Couldn't load the run. Close the panel and open it again.
      </Message>
    );
  } else if (loading) {
    body = null;
  } else if (unreadable) {
    body = (
      <Message>This run could not be read. Your plan is untouched.</Message>
    );
  } else if (!run || !state) {
    body = (
      <Message>
        No run in progress. Open a cycle and press Start run, or try a dry run.
      </Message>
    );
  } else {
    header = (
      <PanelHeader
        // The run works from its own frozen plan, so it keeps going if the
        // cycle is gone; only the name is lost.
        title={`${dry ? 'Dry run · ' : ''}${
          cycleName ?? (cyclesLoading ? 'Run' : 'Run (cycle removed)')
        }`}
        remaining={remainingText(run.plan, state)}
        frozen={
          dry ? 'Practice only. Nothing is saved.' : frozenText(run.startedAt)
        }
        autoCopy={run.autoCopy}
        onAutoCopy={actions.setAutoCopy}
      />
    );
    const colors = groupColorIndexes(run.plan);
    const group =
      nextUp?.groupId != null
        ? {
            name:
              run.plan.groups.find((g) => g.id === nextUp.groupId)?.name ?? '',
            colorIndex: colors.get(nextUp.groupId) ?? 0,
          }
        : null;
    const over = state.finished || run.endedAt !== null;
    body = (
      <>
        {dry && (
          <DryBanner
            hasRun={realRunWaiting}
            onLeave={() => void actions.end()}
          />
        )}
        {actions.notice && (
          <p
            role="status"
            className="rounded-lg border border-[var(--run-wait)] bg-[var(--run-wait-bg)] px-3 py-2 text-sm text-[var(--run-wait)]"
          >
            {actions.notice}
          </p>
        )}
        {onboarding?.runTips === 'pending' && nextUp && !over && (
          <RunTips onDone={() => updateOnboarding(finishRunTips)} />
        )}
        {nextUp && !over ? (
          <NextUpCard
            attempt={nextUp}
            label={attemptLabel(nextUp)}
            group={group?.name ? group : null}
            copied={actions.copied}
            onCopy={actions.copy}
          />
        ) : summary ? (
          <SummaryCard
            title={
              dry
                ? 'Dry run finished'
                : state.finished
                  ? 'Run finished'
                  : 'Run ended'
            }
            sections={summarySections(summary)}
            onDone={actions.end}
            {...(dry ? { savedText: 'Done.' } : {})}
          />
        ) : null}
        <OutcomeButtons
          disabled={!nextUp || over}
          onApply={actions.apply}
          onUndo={actions.undo}
          steps={run.events.length}
          undoOnly={over}
          {...(nextUp && !over
            ? { lines: outcomeLines(run.plan, state, nextUp) }
            : {})}
        />
        <Queue rows={queueRows(run, state)} nextId={state.nextUp} />
      </>
    );
  }

  return (
    <Frame>
      {header}
      {body}
      {live}
    </Frame>
  );
}
