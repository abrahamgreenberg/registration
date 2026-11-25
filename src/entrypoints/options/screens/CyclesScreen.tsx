import { FlaskConical, Plus } from 'lucide-react';
import { useState } from 'react';
import { cycleStatus } from '../../../core/cycleStatus';
import { needsBackup } from '../../../core/format';
import { emptyPlan } from '../../../core/plan';
import { otherRunFor } from '../../../core/runView';
import { samplePlan } from '../../../core/sample';
import type { Cycle } from '../../../core/schema';
import {
  createCycle,
  deleteCycle,
  duplicateCycle,
  savePlan,
} from '../../../data/repo';
import { useBackupMeta } from '../../../ui/hooks/useBackupMeta';
import { useCycles } from '../../../ui/hooks/useCycles';
import { usePlans } from '../../../ui/hooks/usePlans';
import { useRuns } from '../../../ui/hooks/useRuns';
import { BackupNudge } from '../components/BackupNudge';
import { CycleRow } from '../components/CycleRow';
import { InfoTip } from '../components/InfoTip';
import { KebabMenu } from '../components/KebabMenu';
import { NewCycleForm } from '../components/NewCycleForm';
import { discardRunFor } from '../components/RunButton';
import { BTN_PRIMARY } from '../components/styles';

/** Latest opening first, so the newest cycle is at the top. */
export function sortCycles(cycles: Cycle[]): Cycle[] {
  const opens = (c: Cycle) => Date.parse(c.opensAt);
  return [...cycles].sort(
    (a, b) => opens(b) - opens(a) || b.createdAt - a.createdAt,
  );
}

export function CyclesScreen({
  navigate,
}: {
  navigate: (path: string) => void;
}) {
  const { loading, data: cycles, unreadable, error } = useCycles();
  const plans = usePlans(cycles);
  const { runs, activeCycleId } = useRuns();
  const backup = useBackupMeta();
  const names = Object.fromEntries(cycles.map((c) => [c.id, c.name]));
  const [creating, setCreating] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);

  // Debug helper: a new cycle (opening tomorrow) full of made-up courses.
  const addSample = async () => {
    setSampleBusy(true);
    setSampleError(null);
    try {
      const time = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      const cycle = await createCycle({
        name: `Sample cycle ${time}`,
        kind: 'priority',
        opensAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      await savePlan(samplePlan(cycle.id));
    } catch (e) {
      setSampleError(
        `Couldn't add sample data: ${e instanceof Error ? e.message : String(e)}`,
      );
    } finally {
      setSampleBusy(false);
    }
  };

  const now = Date.now();
  // Rows appear once their plan has been read, so statuses never flash wrong.
  const rows = sortCycles(cycles.filter((c) => plans[c.id] !== undefined));

  return (
    <main className="mx-auto max-w-4xl px-6 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="m-0 text-2xl font-bold">Registration cycles</h1>
            <InfoTip term="a cycle">
              A <strong>cycle</strong> is one registration window, such as
              priority registration for fall, with its own ranked list of
              courses. Work through its checklist until it says{' '}
              <strong>Ready</strong>, then start a <strong>run</strong> on
              registration day. A <strong>dry run</strong> is a practice run
              that saves nothing.
            </InfoTip>
          </div>
          <p className="mt-1 text-sm text-[var(--run-muted)]">
            One cycle for each registration window you want to prepare for.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCreating(true)}
            title="Add a registration cycle"
            disabled={creating}
            className={BTN_PRIMARY}
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            New cycle
          </button>
          <KebabMenu
            label="More options"
            items={[
              {
                label: 'Add sample data',
                hint: 'Debug: a cycle of made-up courses, groups and rules.',
                icon: <FlaskConical className="h-4 w-4" />,
                disabled: sampleBusy,
                onSelect: () => void addSample(),
              },
            ]}
          />
        </div>
      </header>
      {sampleError && (
        <p role="alert" className="mb-4 text-sm text-[var(--run-alert)]">
          {sampleError}
        </p>
      )}

      {!loading && (
        <>
          {error && (
            <p role="alert" className="mb-4 text-sm text-[var(--run-alert)]">
              Couldn't load your cycles: {error.message}
            </p>
          )}

          {unreadable.length > 0 && (
            <p className="mb-4 text-sm text-[var(--run-muted)]">
              {unreadable.length === 1
                ? "1 cycle couldn't be read."
                : `${unreadable.length} cycles couldn't be read.`}
            </p>
          )}

          {creating && (
            <NewCycleForm
              cycles={cycles}
              onCreated={() => setCreating(false)}
              onCancel={() => setCreating(false)}
            />
          )}

          {!error && cycles.length === 0 && !creating && (
            <p className="mb-4 rounded-xl border border-dashed border-[var(--run-line-strong)] p-6 text-[var(--run-muted)]">
              You have no cycles yet. Press <strong>New cycle</strong> to make
              one: a registration window, such as priority registration for
              fall, with its own ranked list of the courses you want.
            </p>
          )}

          {!backup.loading && needsBackup(cycles, backup.meta) && (
            <BackupNudge onGo={() => navigate('/settings')} />
          )}

          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {rows.map((cycle) => {
              const plan = plans[cycle.id] ?? emptyPlan(cycle.id);
              return (
                <CycleRow
                  key={cycle.id}
                  cycle={cycle}
                  plan={plan}
                  status={cycleStatus(cycle, plan, now)}
                  onOpen={() =>
                    navigate(`/cycle/${encodeURIComponent(cycle.id)}`)
                  }
                  onDuplicate={() => duplicateCycle(cycle.id)}
                  onDelete={async () => {
                    // Remove its run first. If that fails, the cycle stays.
                    if (runs[cycle.id]) await discardRunFor(cycle.id);
                    await deleteCycle(cycle.id);
                  }}
                  runInfo={runs[cycle.id]}
                  activeCycleId={activeCycleId}
                  other={otherRunFor(activeCycleId, cycle.id, runs, names)}
                  onRemoveRun={() => discardRunFor(cycle.id)}
                />
              );
            })}
          </ul>
        </>
      )}
    </main>
  );
}
