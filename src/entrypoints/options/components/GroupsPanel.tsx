import { ChevronDown, ChevronRight, Layers, Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import type { GroupInfo } from '../../../core/plan';
import type { Attempt } from '../../../core/schema';
import { ConfirmDialog } from './ConfirmDialog';
import { InfoTip } from './InfoTip';
import { BTN } from './styles';

const RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--run-accent)]';

/** The CSS color for a group's color index; solo (-1) has none. */
export function groupColorVar(index: number): string | undefined {
  return index < 0 ? undefined : `var(--group-${index})`;
}

export function GroupDot({ colorIndex }: { colorIndex: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
      style={{ background: groupColorVar(colorIndex) }}
    />
  );
}

/** "needs [−] 2 [+] of 3". The buttons stop at 1 and at the group size. */
export function NeedStepper({
  groupName,
  need,
  size,
  onChange,
}: {
  groupName: string;
  need: number;
  size: number;
  onChange: (next: number) => void;
}) {
  const step = `${RING} rounded border border-[var(--run-line-strong)] bg-[var(--run-card)] p-0.5 hover:bg-black/5 disabled:opacity-40 disabled:hover:bg-[var(--run-card)]`;
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      needs
      <button
        type="button"
        onClick={() => onChange(need - 1)}
        disabled={need <= 1}
        aria-label={`Need fewer of ${groupName}`}
        title="Need fewer"
        className={step}
      >
        <Minus aria-hidden="true" className="h-3.5 w-3.5" />
      </button>
      <output
        aria-label={`${groupName}: need ${need} of ${size}`}
        className="min-w-4 text-center font-[family-name:var(--font-mono)]"
      >
        {need}
      </output>
      <button
        type="button"
        onClick={() => onChange(need + 1)}
        disabled={need >= size}
        aria-label={`Need more of ${groupName}`}
        title="Need more"
        className={step}
      >
        <Plus aria-hidden="true" className="h-3.5 w-3.5" />
      </button>
      of {size}
    </span>
  );
}

/** Renamed on Enter or blur, reverted on Escape. Remounted when the saved name changes. */
function GroupName({
  group,
  onRename,
}: {
  group: GroupInfo;
  onRename: (name: string) => Promise<string | null>;
}) {
  const [draft, setDraft] = useState(group.name);
  const [error, setError] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState(false);

  const commit = async (text: string) => {
    if (cancelled) {
      setCancelled(false);
      return;
    }
    const next = text.trim();
    if (next === group.name) {
      setDraft(group.name);
      setError(null);
      return;
    }
    setError(await onRename(next));
  };

  return (
    <div className="min-w-0">
      <input
        aria-label={`Name of group ${group.name}`}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setError(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            setCancelled(true);
            setDraft(group.name);
            setError(null);
            e.currentTarget.blur();
          }
        }}
        onBlur={(e) => commit(e.currentTarget.value)}
        aria-invalid={error ? true : undefined}
        className={`w-40 rounded border border-transparent bg-transparent px-1 py-0.5 text-sm font-medium hover:border-[var(--run-line-strong)] focus:bg-[var(--run-card)] ${RING}`}
      />
      {error && (
        <p role="alert" className="text-xs text-[var(--run-alert)]">
          {error}
        </p>
      )}
    </div>
  );
}

function Ungroup({ name, onConfirm }: { name: string; onConfirm: () => void }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        title="Keep the courses, but stop treating them as one requirement"
        aria-label={`Ungroup ${name}`}
        className={`${BTN} px-2 py-0.5 text-xs`}
      >
        Ungroup
      </button>
      {confirming && (
        <ConfirmDialog
          title={`Ungroup “${name}”?`}
          confirmLabel="Ungroup"
          tone="normal"
          onConfirm={() => {
            setConfirming(false);
            onConfirm();
          }}
          onCancel={() => setConfirming(false)}
        >
          The courses stay in your list, but they stop being one requirement, so
          registering for one no longer drops the others.
        </ConfirmDialog>
      )}
    </>
  );
}

type Props = {
  groups: GroupInfo[];
  attempts: Attempt[];
  /** Resolves to an error message, or null once saved. */
  onRename: (groupId: string, name: string) => Promise<string | null>;
  onNeed: (groupId: string, need: number) => void;
  onUngroup: (groupId: string) => void;
};

export function GroupsPanel({
  groups,
  attempts,
  onRename,
  onNeed,
  onUngroup,
}: Props) {
  const [open, setOpen] = useState(true);
  const byId = new Map(attempts.map((a) => [a.id, a]));
  const Chevron = open ? ChevronDown : ChevronRight;

  return (
    <section
      aria-label="Requirements"
      className="mb-4 rounded-xl border border-[var(--run-line)] bg-[var(--run-card)]"
    >
      <div className="flex items-center gap-1 pr-3">
        <h2 className="m-0 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            title={open ? 'Hide requirements' : 'Show requirements'}
            className={`flex w-full items-center gap-2 rounded-xl px-4 py-2.5 text-left ${RING}`}
          >
            <Chevron aria-hidden="true" className="h-4 w-4" />
            <Layers
              aria-hidden="true"
              className="h-4 w-4 text-[var(--run-accent)]"
            />
            <span className="text-xs font-semibold uppercase tracking-wide text-[var(--run-muted)]">
              Requirements
            </span>
            <span className="rounded-full bg-[var(--chip-empty-bg)] px-2 py-0.5 text-xs font-medium text-[var(--chip-empty-fg)]">
              {groups.length}
            </span>
          </button>
        </h2>
        <InfoTip term="requirements" align="right">
          Courses with the same group name are one requirement, like three
          sections of one class. <strong>Need</strong> is how many of them you
          want. Once you hold that many, the rest of the group is dropped from
          your list automatically.
        </InfoTip>
      </div>
      {open && (
        <div className="border-t border-[var(--run-line)] px-4 py-3">
          {groups.length === 0 ? (
            <p className="text-sm text-[var(--run-muted)]">
              Put courses in the same requirement by giving them the same group
              name.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {groups.map((g) => (
                <li
                  key={g.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1"
                >
                  <GroupDot colorIndex={g.colorIndex} />
                  <GroupName
                    key={g.name}
                    group={g}
                    onRename={(name) => onRename(g.id, name)}
                  />
                  <NeedStepper
                    groupName={g.name}
                    need={g.need}
                    size={g.size}
                    onChange={(n) => onNeed(g.id, n)}
                  />
                  <span className="flex min-w-0 flex-wrap items-center gap-1">
                    {g.attemptIds.map((id) => {
                      const a = byId.get(id);
                      if (!a) return null;
                      return (
                        <span
                          key={id}
                          className="rounded border border-[var(--run-line)] bg-[var(--run-card)] px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-xs"
                        >
                          {a.code.trim() === '' ? a.crn : a.code}
                        </span>
                      );
                    })}
                  </span>
                  <span className="ml-auto">
                    <Ungroup name={g.name} onConfirm={() => onUngroup(g.id)} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
