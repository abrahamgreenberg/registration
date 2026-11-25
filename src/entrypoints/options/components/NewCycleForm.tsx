import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { KIND_INFO, KINDS } from '../../../core/kinds';
import { MAX_CYCLE_NAME } from '../../../core/limits';
import type { Cycle } from '../../../core/schema';
import { localInputToUtc } from '../../../core/time';
import { createCycle } from '../../../data/repo';
import { Kbd } from '../../../ui/components/Kbd';
import { InfoTip } from './InfoTip';
import { FIELD as BASE_FIELD, BTN, BTN_PRIMARY } from './styles';

const pad = (n: number) => String(n).padStart(2, '0');

/** Tomorrow at 07:00 in the browser's time zone. */
function defaultOpening(): { date: string; time: string } {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: '07:00',
  };
}

const FIELD = `w-full ${BASE_FIELD}`;

type Props = {
  /** Existing cycles, offered as "Copy of ..." choices. */
  cycles: Cycle[];
  onCreated: () => void;
  onCancel: () => void;
};

export function NewCycleForm({ cycles, onCreated, onCancel }: Props) {
  const initial = useRef(defaultOpening()).current;
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Cycle['kind']>('priority');
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [copyFromId, setCopyFromId] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => nameRef.current?.focus(), []);

  const ids = {
    name: useId(),
    kind: useId(),
    date: useId(),
    time: useId(),
    from: useId(),
  };

  const trimmed = name.trim();
  const nameError =
    trimmed === ''
      ? 'Name is required.'
      : trimmed.length > MAX_CYCLE_NAME
        ? `Name must be ${MAX_CYCLE_NAME} characters or fewer.`
        : null;

  let opensAt: string | null = null;
  try {
    opensAt = localInputToUtc(date, time, timeZone());
  } catch {
    opensAt = null;
  }
  const whenError = opensAt === null ? 'Enter a valid date and time.' : null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (nameError || opensAt === null || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await createCycle({
        name: trimmed,
        kind,
        opensAt,
        timeZone: timeZone(),
        ...(copyFromId ? { copyFromId } : {}),
      });
      onCreated();
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : String(e));
      setSubmitting(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    }
  };

  return (
    <form
      onSubmit={submit}
      onKeyDown={onKeyDown}
      noValidate
      aria-label="New cycle"
      className="mb-4 rounded-xl border-2 border-[var(--run-accent)] bg-[var(--run-card)] p-4"
    >
      <h2 className="mb-3 text-lg font-semibold">New cycle</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor={ids.name} className="mb-1 block text-sm font-medium">
            Name
          </label>
          <input
            id={ids.name}
            ref={nameRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={submitted && nameError ? true : undefined}
            aria-describedby={
              submitted && nameError ? `${ids.name}-error` : undefined
            }
            placeholder="Fall 2026 priority registration"
            className={FIELD}
          />
          {submitted && nameError && (
            <p
              id={`${ids.name}-error`}
              className="mt-1 text-sm text-[var(--run-alert)]"
            >
              {nameError}
            </p>
          )}
        </div>

        <div>
          <div className="mb-1 flex items-center gap-1.5">
            <label htmlFor={ids.kind} className="text-sm font-medium">
              Type of cycle
            </label>
            <InfoTip term="the types of cycle">
              Pick the one that matches your school’s name for this window. It
              only labels the cycle; it does not change how anything works.
            </InfoTip>
          </div>
          <select
            id={ids.kind}
            value={kind}
            onChange={(e) => setKind(e.target.value as Cycle['kind'])}
            className={FIELD}
          >
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_INFO[k].label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-[var(--run-muted)]">
            {KIND_INFO[kind].long}
          </p>
        </div>

        <div>
          <label htmlFor={ids.from} className="mb-1 block text-sm font-medium">
            Start from
          </label>
          <select
            id={ids.from}
            value={copyFromId}
            onChange={(e) => setCopyFromId(e.target.value)}
            className={FIELD}
          >
            <option value="">Blank</option>
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                Copy of {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={ids.date} className="mb-1 block text-sm font-medium">
            Opens on
          </label>
          <input
            id={ids.date}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-invalid={submitted && whenError ? true : undefined}
            className={FIELD}
          />
        </div>

        <div>
          <label htmlFor={ids.time} className="mb-1 block text-sm font-medium">
            Opens at{' '}
            <span className="font-normal text-[var(--run-muted)]">
              ({timeZone()})
            </span>
          </label>
          <input
            id={ids.time}
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            aria-invalid={submitted && whenError ? true : undefined}
            className={FIELD}
          />
        </div>

        {submitted && whenError && (
          <p className="text-sm text-[var(--run-alert)] sm:col-span-2">
            {whenError}
          </p>
        )}
      </div>

      {submitError && (
        <p role="alert" className="mt-3 text-sm text-[var(--run-alert)]">
          Couldn't create the cycle: {submitError}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={submitting} className={BTN_PRIMARY}>
          Create cycle
        </button>
        <button type="button" onClick={onCancel} className={BTN}>
          Cancel
        </button>
        <span className="ml-auto text-xs text-[var(--run-muted)]">
          <Kbd>Enter</Kbd> create · <Kbd>Esc</Kbd> cancel
        </span>
      </div>
    </form>
  );
}

function timeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
