import { X } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { attemptLabel, describeAttempt } from '../../../core/describe';
import { groupKey, groupNeed } from '../../../core/engine';
import type { GroupChoice } from '../../../core/groupPicker';
import { MAX_GROUP_NAME, MAX_NOTE } from '../../../core/limits';
import { groupSummary, type RulePatch } from '../../../core/plan';
import type { Attempt, Plan } from '../../../core/schema';
import { Kbd } from '../../../ui/components/Kbd';
import { GroupInput } from './GroupInput';
import { GroupDot, NeedStepper } from './GroupsPanel';
import { InfoTip } from './InfoTip';

const RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--run-accent)]';

function Section({
  title,
  sentence,
  tip,
  children,
}: {
  title: string;
  sentence: string;
  /** Explains the choice in a "?" beside the title. */
  tip: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-[var(--run-line)] pt-4">
      <div className="flex items-center gap-2">
        <h3 className="m-0 text-sm font-semibold">{title}</h3>
        <InfoTip term={title.toLowerCase()}>{tip}</InfoTip>
      </div>
      <p className="mt-1 mb-3 text-sm text-[var(--run-muted)]">{sentence}</p>
      {children}
    </section>
  );
}

/** Two options, one always chosen. Real radio inputs, so arrows just work. */
function Segmented<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
}: {
  legend: string;
  name: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (next: T) => void;
}) {
  return (
    <fieldset className="m-0 flex min-w-0 gap-0 border-0 p-0">
      <legend className="sr-only">{legend}</legend>
      {options.map((o, i) => (
        <label key={o.value} className="flex-1">
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="peer sr-only"
          />
          <span
            className={`block cursor-pointer border border-[var(--run-line-strong)] px-3 py-1.5 text-center text-sm font-medium peer-checked:border-[var(--run-accent)] peer-checked:bg-[var(--run-accent)] peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--run-accent)] ${
              i === 0 ? 'rounded-l-md' : 'rounded-r-md border-l-0'
            } bg-[var(--run-card)] hover:bg-black/5 peer-checked:hover:bg-[var(--run-accent)]`}
          >
            {o.label}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** Saves when focus leaves. Remounted (via key) when the saved note changes. */
function NoteField({
  note,
  onSave,
}: {
  note: string;
  onSave: (note: string) => void;
}) {
  const [draft, setDraft] = useState(note);
  return (
    <div>
      <label
        htmlFor="inspector-note"
        className="mb-1 block text-sm font-medium"
      >
        Note
      </label>
      <textarea
        id="inspector-note"
        value={draft}
        maxLength={MAX_NOTE}
        rows={3}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft !== note) onSave(draft);
        }}
        className={`w-full rounded-md border border-[var(--run-line-strong)] bg-[var(--run-card)] px-3 py-1.5 text-sm ${RING}`}
      />
      <p className="mt-1 text-right text-xs text-[var(--run-muted)]">
        {draft.length}/{MAX_NOTE}
      </p>
    </div>
  );
}

/** Edits which group the course is in. Enter or blur saves, Escape reverts. */
function GroupField({
  value,
  groups,
  onSave,
}: {
  value: string;
  groups: GroupChoice[];
  onSave: (name: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const skip = useRef(false);

  const commit = async (text: string) => {
    if (skip.current) {
      skip.current = false;
      return;
    }
    const next = text.trim();
    if (next === value) {
      setDraft(value);
      return;
    }
    if (next.length > MAX_GROUP_NAME) {
      setError(`Group name must be ${MAX_GROUP_NAME} characters or fewer.`);
      return;
    }
    try {
      await onSave(next);
      setError(null);
    } catch (e) {
      setError(`Couldn't save: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5">
        <label htmlFor="inspector-group" className="text-sm font-medium">
          Group
        </label>
        <InfoTip term="a group">
          Courses in the same group fill one requirement, such as three sections
          of one class. Pick an existing group or type a new name.
        </InfoTip>
      </div>
      <GroupInput
        id="inspector-group"
        value={draft}
        placeholder="No group"
        groups={groups}
        onChange={(e) => {
          setDraft(e.target.value);
          setError(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            skip.current = true;
            setDraft(value);
            setError(null);
            e.currentTarget.blur();
          }
        }}
        onBlur={(e) => commit(e.currentTarget.value)}
        aria-invalid={error ? true : undefined}
        className={`w-full rounded-md border border-[var(--run-line-strong)] bg-[var(--run-card)] px-3 py-1.5 text-sm ${RING}`}
      />
      {error && (
        <p role="alert" className="mt-1 text-xs text-[var(--run-alert)]">
          {error}
        </p>
      )}
    </div>
  );
}

type Props = {
  plan: Plan;
  attempt: Attempt;
  onClose: () => void;
  onRules: (patch: RulePatch) => Promise<void>;
  onAlsoRetire: (ids: string[]) => Promise<void>;
  /** Moves the course into the named group ('' for none). Rejects on failure. */
  onGroup: (name: string) => Promise<void>;
  onNeed: (groupId: string, need: number) => void;
  /** True when the R chip asked for the retire list to take focus. */
  focusRetire: boolean;
  onFocusRetireDone: () => void;
};

export function Inspector({
  plan,
  attempt,
  onClose,
  onRules,
  onAlsoRetire,
  onGroup,
  onNeed,
  focusRetire,
  onFocusRetireDone,
}: Props) {
  const description = useMemo(
    () => describeAttempt(plan, attempt.id),
    [plan, attempt.id],
  );
  const group = groupSummary(plan).find((g) => g.id === attempt.groupId);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!focusRetire) return;
    searchRef.current?.focus();
    onFocusRetireDone();
  }, [focusRetire, onFocusRetireDone]);

  // Mates the group rule already drops (need 1); shown ticked and locked.
  const key = groupKey(attempt);
  const groupDrops = (other: Attempt) =>
    attempt.groupId !== null &&
    groupKey(other) === key &&
    groupNeed(plan, key) <= 1;

  const others = plan.attempts.filter((a) => a.id !== attempt.id);
  const needle = query.trim().toLowerCase();
  const shown = others.filter(
    (a) =>
      needle === '' ||
      `${attemptLabel(a)} ${a.title}`.toLowerCase().includes(needle),
  );
  const chosen = attempt.onRegistered.alsoRetire;
  const toggle = (id: string, on: boolean) =>
    onAlsoRetire(on ? [...chosen, id] : chosen.filter((x) => x !== id));

  return (
    <aside
      aria-label="Course rules"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return;
        e.preventDefault();
        if (e.target instanceof HTMLElement) e.target.blur(); // saves the note
        onClose();
      }}
      className="flex max-h-screen w-[360px] max-w-full flex-col gap-4 overflow-y-auto border border-[var(--run-line)] bg-[var(--run-card)] p-4 shadow-xl min-[1100px]:max-h-[calc(100vh-3rem)] min-[1100px]:rounded-lg min-[1100px]:shadow-none"
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold">
            {attemptLabel(attempt)}
          </h2>
          {attempt.title !== '' && (
            <p className="truncate text-sm text-[var(--run-muted)]">
              {attempt.title}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          title="Close (Esc)"
          className={`shrink-0 rounded-md p-1 text-[var(--run-muted)] hover:bg-black/5 ${RING}`}
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      </header>

      <div className="flex flex-col gap-2">
        <GroupField
          key={`${attempt.id}:${group?.name ?? ''}`}
          value={group?.name ?? ''}
          groups={groupSummary(plan)}
          onSave={onGroup}
        />
        {group && (
          <div className="flex items-center gap-2">
            <GroupDot colorIndex={group.colorIndex} />
            <NeedStepper
              groupName={group.name}
              need={group.need}
              size={group.size}
              onChange={(n) => onNeed(group.id, n)}
            />
          </div>
        )}
      </div>

      <Section
        title="When I register"
        sentence={description.onR}
        tip="Registering for a course can mean you no longer need others. List them here and they are dropped from your list automatically. Courses in the same group are handled by the group’s need."
      >
        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className="mb-1 text-sm font-medium">
            Also drop these when I register
          </legend>
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search courses to drop"
            placeholder="Search courses"
            className={`mb-2 w-full rounded-md border border-[var(--run-line-strong)] bg-[var(--run-card)] px-3 py-1.5 text-sm ${RING}`}
          />
          {others.length === 0 ? (
            <p className="text-sm text-[var(--run-muted)]">
              Add another course to pick one here.
            </p>
          ) : shown.length === 0 ? (
            <p className="text-sm text-[var(--run-muted)]">No courses match.</p>
          ) : (
            <ul className="max-h-48 overflow-y-auto rounded-md border border-[var(--run-line)]">
              {shown.map((a) => {
                const locked = groupDrops(a);
                return (
                  <li
                    key={a.id}
                    className="border-b border-[var(--run-line)] last:border-0"
                  >
                    <label
                      className={`flex items-start gap-2 px-2 py-1.5 text-sm ${
                        locked
                          ? 'text-[var(--run-muted)]'
                          : 'cursor-pointer hover:bg-black/5'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={locked || chosen.includes(a.id)}
                        disabled={locked}
                        onChange={(e) => toggle(a.id, e.target.checked)}
                        className="mt-0.5"
                      />
                      <span className="min-w-0">
                        <span className="block truncate">
                          {attemptLabel(a)}
                        </span>
                        {locked && (
                          <span className="block text-xs">
                            Dropped as part of the same requirement
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </fieldset>
      </Section>

      <Section
        title="When I'm waitlisted"
        sentence={description.onW}
        tip="Keep trying: a waitlist spot does not count, so the other courses in the group are still tried. Secure: a waitlist spot counts as held, so the others in the group are dropped."
      >
        <Segmented
          legend="When waitlisted"
          name={`w-${attempt.id}`}
          value={attempt.onWaitlisted}
          options={[
            { value: 'keep', label: 'Keep trying' },
            { value: 'secure', label: 'Secure' },
          ]}
          onChange={(onWaitlisted) => onRules({ onWaitlisted })}
        />
      </Section>

      <Section
        title="When it's full"
        sentence={description.onF}
        tip="Move on: skip to the next course. Retry once: the course is offered again after the rest, one more time, in case a seat opened."
      >
        <Segmented
          legend="When full"
          name={`f-${attempt.id}`}
          value={attempt.onFull}
          options={[
            { value: 'next', label: 'Move on' },
            { value: 'retryOnce', label: 'Retry once' },
          ]}
          onChange={(onFull) => onRules({ onFull })}
        />
      </Section>

      <div className="border-t border-[var(--run-line)] pt-4">
        <NoteField
          key={`${attempt.id}:${attempt.note}`}
          note={attempt.note}
          onSave={(note) => onRules({ note })}
        />
      </div>

      <footer className="border-t border-[var(--run-line)] pt-3 text-xs text-[var(--run-muted)]">
        <p className="leading-6">
          <Kbd>Alt</Kbd>+<Kbd>↑</Kbd>/<Kbd>↓</Kbd> move · <Kbd>W</Kbd> waitlist
          rule · <Kbd>F</Kbd> full rule · <Kbd>Delete</Kbd> remove ·{' '}
          <Kbd>Esc</Kbd> close
        </p>
      </footer>
    </aside>
  );
}
