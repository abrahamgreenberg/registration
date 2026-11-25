import { ArrowLeft, FlaskConical, RotateCcw } from 'lucide-react';
import { type KeyboardEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { type CycleStatus, cycleStatus } from '../../../core/cycleStatus';
import { MAX_CYCLE_NAME } from '../../../core/limits';
import {
  type AddAttemptInput,
  type AttemptPatch,
  addAttempt,
  groupSummary,
  moveAttempt,
  type RulePatch,
  removeAttempt,
  renameGroup,
  setAlsoRetire,
  setAttemptRules,
  setGroupNeed,
  ungroup,
  updateAttempt,
} from '../../../core/plan';
import { notReadyReason, readiness } from '../../../core/readiness';
import { type RunStatus, runButtonFor } from '../../../core/runView';
import type { Cycle, Plan } from '../../../core/schema';
import { localInputToUtc, utcToLocalInput } from '../../../core/time';
import { getPlan, savePlan, updateCycle } from '../../../data/repo';
import { useCycles } from '../../../ui/hooks/useCycles';
import { usePlan } from '../../../ui/hooks/usePlan';
import { useRunStatus } from '../../../ui/hooks/useRunStatus';
import { AttemptTable } from '../components/AttemptTable';
import { startDryRun } from '../components/dryRunLauncher';
import { GroupsPanel } from '../components/GroupsPanel';
import { InfoTip } from '../components/InfoTip';
import { Inspector } from '../components/Inspector';
import { KebabMenu, type MenuItem } from '../components/KebabMenu';
import { KindBadge } from '../components/KindBadge';
import { QuickAdd } from '../components/QuickAdd';
import { ReadinessChecklist } from '../components/ReadinessChecklist';
import { ReplaceRunConfirm, RunButton } from '../components/RunButton';
import { RunChip } from '../components/RunChip';
import { StatusChip } from '../components/StatusChip';
import { CARD, FIELD, LABEL, RING } from '../components/styles';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

function BackLink() {
  return (
    <a
      href="#/"
      className={`inline-flex items-center gap-1.5 text-sm font-medium text-[var(--run-accent)] hover:underline ${RING}`}
    >
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />
      All cycles
    </a>
  );
}

/**
 * Enter commits (by blurring, so there is one save path) and Escape reverts.
 * `cancelled` stops the blur that Escape causes from saving.
 */
function useCommitKeys(revert: () => void) {
  const cancelled = useRef(false);
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      cancelled.current = true;
      revert();
      event.currentTarget.blur();
    }
  };
  /** True if this blur should save. */
  const shouldCommit = () => {
    const skip = cancelled.current;
    cancelled.current = false;
    return !skip;
  };
  return { onKeyDown, shouldCommit };
}

// Both fields are remounted (via `key`) when the saved value changes, which
// drops the local draft and picks up changes made in another tab.
function NameField({ cycle }: { cycle: Cycle }) {
  const [draft, setDraft] = useState(cycle.name);
  const [error, setError] = useState<string | null>(null);
  const revert = () => {
    setDraft(cycle.name);
    setError(null);
  };
  const { onKeyDown, shouldCommit } = useCommitKeys(revert);

  const commit = async () => {
    if (!shouldCommit()) return;
    const name = draft.trim();
    if (name === cycle.name) return revert();
    if (name === '') return setError('Name is required.');
    if (name.length > MAX_CYCLE_NAME) {
      return setError(`Name must be ${MAX_CYCLE_NAME} characters or fewer.`);
    }
    try {
      await updateCycle(cycle.id, { name });
      setError(null);
    } catch (e) {
      setError(`Couldn't save: ${message(e)}`);
    }
  };

  return (
    <div className="min-w-0 flex-1">
      <input
        aria-label="Cycle name"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setError(null);
        }}
        onKeyDown={onKeyDown}
        onBlur={commit}
        aria-invalid={error ? true : undefined}
        className={`${FIELD} w-full font-[family-name:var(--font-heading)] text-2xl font-bold`}
      />
      {error && (
        <p role="alert" className="mt-1 text-sm text-[var(--run-alert)]">
          {error}
        </p>
      )}
    </div>
  );
}

function OpensField({ cycle }: { cycle: Cycle }) {
  const saved = utcToLocalInput(cycle.opensAt, cycle.timeZone);
  const [date, setDate] = useState(saved.date);
  const [time, setTime] = useState(saved.time);
  const [error, setError] = useState<string | null>(null);
  const revert = () => {
    setDate(saved.date);
    setTime(saved.time);
    setError(null);
  };
  const { onKeyDown, shouldCommit } = useCommitKeys(revert);

  const commit = async () => {
    if (!shouldCommit()) return;
    if (date === saved.date && time === saved.time) return setError(null);
    let opensAt: string;
    try {
      opensAt = localInputToUtc(date, time, cycle.timeZone);
    } catch {
      return setError('Enter a valid date and time.');
    }
    try {
      await updateCycle(cycle.id, { opensAt });
      setError(null);
    } catch (e) {
      setError(`Couldn't save: ${message(e)}`);
    }
  };

  return (
    <div>
      {/* Save once focus leaves the date/time pair, not when tabbing between them. */}
      <fieldset
        className="flex flex-wrap items-center gap-2"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) commit();
        }}
      >
        <legend className="sr-only">Opens</legend>
        <input
          type="date"
          aria-label="Opening date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          onKeyDown={onKeyDown}
          className={FIELD}
        />
        <input
          type="time"
          aria-label="Opening time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          onKeyDown={onKeyDown}
          className={FIELD}
        />
        <span className="text-sm text-[var(--run-muted)]">
          {cycle.timeZone}
        </span>
      </fieldset>
      {error && (
        <p role="alert" className="mt-1 text-sm text-[var(--run-alert)]">
          {error}
        </p>
      )}
    </div>
  );
}

function CycleHeader({
  cycle,
  status,
  plan,
  runStatus,
  names,
}: {
  cycle: Cycle;
  status: CycleStatus | null;
  plan: Plan | null;
  runStatus: RunStatus;
  names: Record<string, string>;
}) {
  const planSize = plan?.attempts.length ?? 0;
  const blockedReason = plan
    ? notReadyReason(readiness(cycle, plan))
    : undefined;
  const ownsRun = runStatus.run?.cycleId === cycle.id;
  const running = ownsRun && runStatus.run?.status === 'running';
  const startOver = runButtonFor(
    runStatus,
    planSize,
    cycle.id,
    names,
    blockedReason,
  ).startOver;
  const [restarting, setRestarting] = useState(false);
  const [menuError, setMenuError] = useState<string | null>(null);
  const menu: MenuItem[] = [
    {
      label: 'Try a dry run',
      hint: 'Rehearse in the side panel. Nothing is saved.',
      icon: <FlaskConical className="h-4 w-4" />,
      disabled: planSize === 0,
      onSelect: () => {
        // First statement, so the side panel is allowed to open.
        const opened = startDryRun(cycle.id);
        opened.catch((e: unknown) => setMenuError(message(e)));
      },
    },
    ...(ownsRun && startOver
      ? [
          {
            label: 'Start over',
            hint: startOver.enabled
              ? running
                ? 'Replace the run in progress with a new one.'
                : 'Replace the last run with a new one.'
              : startOver.reason,
            icon: <RotateCcw className="h-4 w-4" />,
            disabled: !startOver.enabled,
            onSelect: () => setRestarting(true),
          },
        ]
      : []),
  ];

  return (
    <header className={`${CARD} mb-4 flex flex-col gap-4 p-4`}>
      <div className="flex flex-wrap items-start gap-3">
        <NameField key={cycle.name} cycle={cycle} />
        {status && (
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <StatusChip status={status} />
            <RunChip status={runStatus} cycleId={cycle.id} />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <div>
          <p className={LABEL}>Type</p>
          <p className="mt-1.5 text-sm font-medium">
            <KindBadge kind={cycle.kind} />
          </p>
        </div>
        <div>
          <p className={`${LABEL} mb-1 flex items-center gap-1.5`}>
            Opens
            <InfoTip term="the opening time">
              When registration opens for you. The extension does not open
              anything for you at that time; this is for your reference and for
              sorting the list. Times use the time zone shown.
            </InfoTip>
          </p>
          <OpensField key={cycle.opensAt} cycle={cycle} />
        </div>
        <div className="ml-auto flex items-start gap-2">
          <span className="pt-2">
            <InfoTip term="a run" align="right">
              A <strong>run</strong> is registration day: the side panel shows
              the next CRN and copies it, and you tell it what happened. It
              works from a frozen copy of this plan, so later edits do not
              change a run in progress. There is one run at a time, and the
              cycle must be Ready first. <strong>Start over</strong> replaces
              it. A <strong>dry run</strong> is only practice and needs no
              checklist.
            </InfoTip>
          </span>
          <RunButton
            cycleId={cycle.id}
            planSize={planSize}
            status={runStatus}
            names={names}
            notReadyReason={blockedReason}
          />
          <KebabMenu label={`More actions for ${cycle.name}`} items={menu} />
        </div>
      </div>
      {restarting && (
        <ReplaceRunConfirm
          cycleId={cycle.id}
          title={
            running ? 'Replace the run in progress?' : 'Replace the last run?'
          }
          confirmLabel="Start over"
          body={
            running
              ? 'Everything recorded in this run is lost and a fresh run begins at the first course.'
              : 'The last run is replaced by a fresh one that begins at the first course.'
          }
          onDone={() => setRestarting(false)}
        />
      )}
      {menuError && (
        <p role="alert" className="text-sm text-[var(--run-alert)]">
          {menuError}
        </p>
      )}
      {running && (
        <p className="rounded-lg border border-[var(--run-accent)] bg-[var(--run-accent-bg)] px-3 py-2 text-sm">
          A run is in progress for this cycle. Edits here will not change it.
        </p>
      )}
    </header>
  );
}

export function CycleEditorScreen({ id }: { id: string }) {
  const { loading, data: cycles } = useCycles();
  const { data: plan, error: planError } = usePlan(id);
  const cycle = cycles.find((c) => c.id === id);
  const { status: runStatus } = useRunStatus();
  const names = Object.fromEntries(cycles.map((c) => [c.id, c.name]));
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  // A row that was deleted (here or in another tab) is simply not selected.
  const selected = plan?.attempts.find((a) => a.id === selectedId) ?? null;

  // Apply an edit to the plan as it is in storage right now (not the copy last
  // rendered), so a lagging view or another tab's change is never overwritten.
  const edit = async (change: (current: Plan) => Plan) => {
    await savePlan(change(await getPlan(id)));
  };
  const onAdd = (input: AddAttemptInput) =>
    edit((current) => addAttempt(current, input));
  const onUpdate = (attemptId: string, patch: AttemptPatch) =>
    edit((current) => updateAttempt(current, attemptId, patch));
  const onMove = async (attemptId: string, overId: string) => {
    try {
      await edit((current) => {
        const to = current.attempts.findIndex((a) => a.id === overId);
        return to === -1 ? current : moveAttempt(current, attemptId, to);
      });
      setActionError(null);
    } catch (e) {
      setActionError(`Couldn't reorder the courses: ${message(e)}`);
      throw e;
    }
  };
  const onRules = async (attemptId: string, patch: RulePatch) => {
    try {
      await edit((current) => setAttemptRules(current, attemptId, patch));
      setActionError(null);
    } catch (e) {
      setActionError(`Couldn't save the rules: ${message(e)}`);
    }
  };
  const onAlsoRetire = async (attemptId: string, ids: string[]) => {
    try {
      await edit((current) => setAlsoRetire(current, attemptId, ids));
      setActionError(null);
    } catch (e) {
      setActionError(`Couldn't save the rules: ${message(e)}`);
    }
  };
  /** Resolves to an error message, or null once the new name is saved. */
  const onRenameGroup = async (
    groupId: string,
    name: string,
  ): Promise<string | null> => {
    try {
      const result = renameGroup(await getPlan(id), groupId, name);
      if (!result.ok) return `${result.message}.`;
      await savePlan(result.plan);
      return null;
    } catch (e) {
      return `Couldn't save: ${message(e)}`;
    }
  };
  const onGroupAction = async (
    label: string,
    change: (current: Plan) => Plan,
  ) => {
    try {
      await edit(change);
      setActionError(null);
    } catch (e) {
      setActionError(`Couldn't ${label}: ${message(e)}`);
    }
  };
  const onSetNeed = (groupId: string, need: number) =>
    onGroupAction('change how many are needed', (c) =>
      setGroupNeed(c, groupId, need),
    );
  const onUngroup = (groupId: string) =>
    onGroupAction('ungroup', (c) => ungroup(c, groupId));
  const closeInspector = () => {
    const id = selectedId;
    setSelectedId(null);
    // Put focus back on the row so the keyboard picks up where it left off.
    if (id !== null) {
      document
        .querySelector<HTMLElement>(`[data-attempt-id="${CSS.escape(id)}"]`)
        ?.focus();
    }
  };
  const onDelete = async (attemptId: string) => {
    try {
      await edit((current) => removeAttempt(current, attemptId));
      setActionError(null);
    } catch (e) {
      setActionError(`Couldn't delete the course: ${message(e)}`);
    }
  };

  const onTick = async (item: 'courses' | 'reminders', value: boolean) => {
    await updateCycle(id, {
      checklist:
        item === 'courses' ? { coursesAdded: value } : { remindersSet: value },
    });
  };

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <div className="mb-4">
        <BackLink />
      </div>
      {loading ? null : !cycle ? (
        <h1 className="text-3xl font-bold">Cycle not found</h1>
      ) : (
        <div className="flex items-start gap-6">
          <div className="min-w-0 flex-1">
            <CycleHeader
              cycle={cycle}
              status={plan ? cycleStatus(cycle, plan, Date.now()) : null}
              plan={plan}
              runStatus={runStatus}
              names={names}
            />
            {planError && (
              <p role="alert" className="mb-4 text-sm text-[var(--run-alert)]">
                Couldn't load this cycle's courses: {planError.message}
              </p>
            )}
            {actionError && (
              <p role="alert" className="mb-4 text-sm text-[var(--run-alert)]">
                {actionError}
              </p>
            )}
            {plan && (
              <div className="mb-6">
                <ReadinessChecklist
                  cycle={cycle}
                  plan={plan}
                  onTick={onTick}
                  onDryRun={() => startDryRun(id)}
                />
              </div>
            )}
            {plan && (
              <section aria-label="Courses">
                <div className="mb-2 flex items-center gap-2">
                  <h2 className={`${LABEL} m-0`}>
                    Your courses, in the order you will try them
                  </h2>
                  <InfoTip term="the course order">
                    Rank is the order of the list. On registration day the panel
                    offers the first course that is still open, then the next
                    one, and so on. Drag a row, or select it and press Alt with
                    the arrow keys, to change its place.
                  </InfoTip>
                </div>
                <QuickAdd onAdd={onAdd} />
                {plan.attempts.length > 0 && (
                  <GroupsPanel
                    groups={groupSummary(plan)}
                    attempts={plan.attempts}
                    onRename={onRenameGroup}
                    onNeed={onSetNeed}
                    onUngroup={onUngroup}
                  />
                )}
                <AttemptTable
                  plan={plan}
                  onUpdate={onUpdate}
                  onDelete={onDelete}
                  onMove={onMove}
                  onRules={onRules}
                  selectedId={selected?.id ?? null}
                  onSelect={setSelectedId}
                  onRetireClick={(rowId) => {
                    // Render the inspector for this row first, then focus
                    // its retire search.
                    flushSync(() => setSelectedId(rowId));
                    searchRef.current?.focus();
                  }}
                />
              </section>
            )}
          </div>
          {plan && selected && (
            <div className="fixed inset-y-0 right-0 z-30 min-[1100px]:sticky min-[1100px]:inset-auto min-[1100px]:top-6 min-[1100px]:z-auto min-[1100px]:shrink-0">
              <Inspector
                plan={plan}
                attempt={selected}
                onClose={closeInspector}
                onRules={(patch) => onRules(selected.id, patch)}
                onAlsoRetire={(ids) => onAlsoRetire(selected.id, ids)}
                onGroup={(groupName) => onUpdate(selected.id, { groupName })}
                onNeed={onSetNeed}
                searchRef={searchRef}
              />
            </div>
          )}
        </div>
      )}
    </main>
  );
}
