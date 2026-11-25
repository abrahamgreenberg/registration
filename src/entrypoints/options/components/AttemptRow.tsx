import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Trash2, TriangleAlert } from 'lucide-react';
import {
  type ComponentProps,
  type CSSProperties,
  type PointerEventHandler,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { AttemptDescription } from '../../../core/describe';
import type { GroupChoice } from '../../../core/groupPicker';
import { MAX_CODE, MAX_GROUP_NAME, MAX_TITLE } from '../../../core/limits';
import {
  type AttemptPatch,
  type RulePatch,
  validateCrn,
} from '../../../core/plan';
import type { Attempt } from '../../../core/schema';
import { GroupInput } from './GroupInput';
import { groupColorVar } from './GroupsPanel';
import { RuleChips } from './RuleChips';

/** Shared by the header row in AttemptTable so the columns line up. */
export const ROW_GRID =
  'grid grid-cols-[1.5rem_2rem_minmax(0,1fr)_7rem_9rem_2rem] items-center gap-x-3';

const RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--run-accent)]';

type CellProps = {
  /** Names the field for assistive tech, e.g. "Course code". */
  label: string;
  value: string;
  /** Changes whenever fresh data arrives; drops the "just saved" display. */
  version: unknown;
  placeholder: string;
  /** Resolves to an error message, or null once the value is saved. */
  onCommit: (next: string) => Promise<string | null>;
  className?: string;
  /** Replaces the plain input, e.g. with one that offers suggestions. */
  renderInput?: (props: ComponentProps<'input'>) => ReactNode;
};

/**
 * Text that turns into an input when clicked. Enter or blur saves, Escape
 * cancels. A failed save keeps the input open with the error under it.
 */
function EditableCell({
  label,
  value,
  version,
  placeholder,
  onCommit,
  className = '',
  renderInput,
}: CellProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  // Shows what was just saved until the stored plan catches up.
  const [pending, setPending] = useState<string | null>(null);
  const [seenVersion, setSeenVersion] = useState(version);
  if (seenVersion !== version) {
    setSeenVersion(version);
    setPending(null);
  }

  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const finished = useRef(true); // the current edit has ended (or none started)
  const refocusButton = useRef(false);

  const shown = pending ?? value;

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    } else if (refocusButton.current) {
      refocusButton.current = false;
      buttonRef.current?.focus();
    }
  }, [editing]);

  const start = () => {
    finished.current = false;
    setDraft(shown);
    setError(null);
    setEditing(true);
  };

  const cancel = () => {
    finished.current = true;
    refocusButton.current = true;
    setError(null);
    setEditing(false);
  };

  // `text` is read from the input itself so a value picked from a datalist
  // is never missed.
  const commit = async (refocus: boolean, text: string) => {
    if (finished.current) return;
    const next = text.trim();
    if (next === shown) {
      finished.current = true;
      refocusButton.current = refocus;
      setEditing(false);
      return;
    }
    finished.current = true; // block a second commit while this one is saving
    const problem = await onCommit(next);
    if (problem) {
      finished.current = false;
      setError(problem);
      return;
    }
    setPending(next);
    setError(null);
    refocusButton.current = refocus;
    setEditing(false);
  };

  if (!editing) {
    return (
      <button
        ref={buttonRef}
        type="button"
        onClick={start}
        aria-label={`Edit ${label}, currently ${shown === '' ? 'empty' : shown}`}
        className={`-mx-1 max-w-full truncate rounded px-1 text-left hover:bg-black/5 ${RING} ${className} ${
          shown === '' ? 'text-[var(--run-muted)]' : ''
        }`}
      >
        {shown === '' ? placeholder : shown}
      </button>
    );
  }

  const inputProps: ComponentProps<'input'> = {
    ref: inputRef,
    'aria-label': label,
    'aria-invalid': error ? true : undefined,
    value: draft,
    autoComplete: 'off',
    onChange: (e) => {
      setDraft(e.target.value);
      setError(null);
    },
    onKeyDown: (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commit(true, e.currentTarget.value);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancel();
      }
    },
    onBlur: (e) => commit(false, e.currentTarget.value),
    className: `w-full min-w-0 rounded border border-[var(--run-line-strong)] bg-[var(--run-card)] px-1 py-0.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--run-accent)] ${className}`,
  };

  return (
    <span className="block min-w-0">
      {renderInput ? renderInput(inputProps) : <input {...inputProps} />}
      {error && (
        <span
          role="alert"
          className="mt-0.5 block text-xs text-[var(--run-alert)]"
        >
          {error}
        </span>
      )}
    </span>
  );
}

type Props = {
  attempt: Attempt;
  rank: number;
  groupName: string | null;
  /** 0..5, or -1 for an ungrouped course. */
  groupColorIndex: number;
  isDuplicate: boolean;
  /** Every group in the plan, offered by the group dropdown. */
  groups: GroupChoice[];
  /** Should reject if the change could not be saved. */
  onUpdate: (patch: AttemptPatch) => Promise<void>;
  onDelete: () => void;
  /** Alt+Up / Alt+Down while the row is selected. */
  onNudge: (delta: -1 | 1) => void;
  selected: boolean;
  /** True while the inspector is open, so keyboard focus can move its target. */
  inspectorOpen: boolean;
  onSelect: () => void;
  /** Escape on the row itself. */
  onDeselect: () => void;
  /** The R chip: select this row and focus its retire list. */
  onRetireClick: () => void;
  onRules: (patch: RulePatch) => Promise<void>;
  description: AttemptDescription;
  /** How many attempts registering this one drops. */
  drops: number;
};

function isTextField(target: EventTarget): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

export function AttemptRow({
  attempt,
  rank,
  groupName,
  groupColorIndex,
  isDuplicate,
  groups,
  onUpdate,
  onDelete,
  onNudge,
  selected,
  inspectorOpen,
  onSelect,
  onDeselect,
  onRetireClick,
  onRules,
  description,
  drops,
}: Props) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: attempt.id });

  const save = async (patch: AttemptPatch): Promise<string | null> => {
    try {
      await onUpdate(patch);
      return null;
    } catch (e) {
      return `Couldn't save: ${e instanceof Error ? e.message : String(e)}`;
    }
  };
  const tooLong = (what: string, max: number) =>
    `${what} must be ${max} characters or fewer.`;
  const toggleW = () =>
    onRules({
      onWaitlisted: attempt.onWaitlisted === 'keep' ? 'secure' : 'keep',
    });
  const toggleF = () =>
    onRules({ onFull: attempt.onFull === 'next' ? 'retryOnce' : 'next' });

  return (
    // The row is focusable so it can be selected (click or Tab) and moved with
    // Alt+Up / Alt+Down; the outline shows which row is selected.
    <li
      ref={(el) => {
        setNodeRef(el);
        setActivatorNodeRef(el);
      }}
      data-attempt-id={attempt.id}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a row must be focusable to be selected
      tabIndex={0}
      aria-describedby={attributes['aria-describedby']}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        ...(groupColorIndex >= 0
          ? ({
              '--g': groupColorVar(groupColorIndex),
              borderLeftWidth: 3,
              borderLeftColor: groupColorVar(groupColorIndex),
            } as CSSProperties)
          : {}),
      }}
      onClick={onSelect}
      onFocus={(e) => {
        // With the inspector open, keyboard focus on a row moves it there.
        if (
          inspectorOpen &&
          !selected &&
          e.target === e.currentTarget &&
          e.currentTarget.matches(':focus-visible')
        ) {
          onSelect();
        }
      }}
      onKeyDown={(e) => {
        // Space (or Enter) on the selected row itself picks it up; dnd-kit
        // ignores keys that come from the inputs and buttons inside it.
        listeners?.onKeyDown?.(e);
        if (e.defaultPrevented || isTextField(e.target)) return;
        if (e.ctrlKey || e.metaKey) return;

        if (e.altKey) {
          if (e.shiftKey) return;
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          e.preventDefault();
          onNudge(e.key === 'ArrowUp' ? -1 : 1);
          return;
        }
        if (e.shiftKey) return;
        if (e.key === 'w' || e.key === 'W') {
          e.preventDefault();
          onSelect();
          toggleW();
        } else if (e.key === 'f' || e.key === 'F') {
          e.preventDefault();
          onSelect();
          toggleF();
        } else if (e.key === 'Delete') {
          e.preventDefault();
          onDelete();
        } else if (e.key === 'Escape' && e.target === e.currentTarget) {
          if (selected) onDeselect();
        }
      }}
      className={`${ROW_GRID} rounded-lg border px-3 py-2 outline-offset-2 focus-within:outline-2 focus-within:outline-[var(--run-accent)] ${
        isDragging
          ? 'relative z-10 border-[var(--run-line-strong)] bg-[var(--run-card)] shadow-lg'
          : selected
            ? 'border-[var(--run-accent)]/60 bg-[var(--run-card)]'
            : 'border-[var(--run-line)] bg-[var(--run-card)] hover:bg-[var(--run-card)]'
      }`}
    >
      <button
        type="button"
        tabIndex={-1}
        onPointerDown={
          listeners?.onPointerDown as
            | PointerEventHandler<HTMLButtonElement>
            | undefined
        }
        aria-label={`Drag to reorder CRN ${attempt.crn}`}
        title="Drag to reorder. Or select the row and press Space, then the arrow keys."
        className={`cursor-grab touch-none rounded p-0.5 text-[var(--run-muted)] hover:text-[var(--run-muted)] active:cursor-grabbing ${RING}`}
      >
        <GripVertical aria-hidden="true" className="h-4 w-4" />
      </button>
      <span className="font-[family-name:var(--font-mono)] text-sm text-[var(--run-muted)]">
        {rank}
      </span>

      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
        <EditableCell
          label="Course code"
          value={attempt.code}
          version={attempt}
          placeholder="Code"
          className="font-medium"
          onCommit={(next) =>
            next.length > MAX_CODE
              ? Promise.resolve(tooLong('Course code', MAX_CODE))
              : save({ code: next })
          }
        />
        <EditableCell
          label="Title"
          value={attempt.title}
          version={attempt}
          placeholder="Title"
          className="text-[var(--run-muted)]"
          onCommit={(next) =>
            next.length > MAX_TITLE
              ? Promise.resolve(tooLong('Title', MAX_TITLE))
              : save({ title: next })
          }
        />
        <RuleChips
          attempt={attempt}
          drops={drops}
          description={description}
          onRetireClick={onRetireClick}
          onToggleW={toggleW}
          onToggleF={toggleF}
        />
      </div>

      <div className="flex min-w-0 items-start gap-1">
        <div className="min-w-0 flex-1">
          <EditableCell
            label="CRN"
            value={attempt.crn}
            version={attempt}
            placeholder="CRN"
            className="font-[family-name:var(--font-mono)] text-sm"
            onCommit={(next) => {
              const result = validateCrn(next);
              return result.ok
                ? save({ crn: result.value })
                : Promise.resolve(result.message);
            }}
          />
        </div>
        {isDuplicate && (
          <span
            role="img"
            aria-label="Same CRN appears more than once in this cycle"
            title="Same CRN appears more than once in this cycle"
            className="shrink-0 pt-0.5 text-[var(--chip-draft-fg)]"
          >
            <TriangleAlert aria-hidden="true" className="h-4 w-4" />
          </span>
        )}
      </div>

      <EditableCell
        label="Group"
        value={groupName ?? ''}
        version={attempt}
        placeholder="No group"
        className={
          groupName === null
            ? 'text-sm'
            : "rounded-full bg-[color-mix(in_srgb,var(--g)_14%,white)] px-2 text-xs font-medium before:mr-1.5 before:inline-block before:h-2 before:w-2 before:rounded-full before:bg-[var(--g)] before:content-['']"
        }
        renderInput={(props) => <GroupInput {...props} groups={groups} />}
        onCommit={(next) =>
          next.length > MAX_GROUP_NAME
            ? Promise.resolve(tooLong('Group name', MAX_GROUP_NAME))
            : save({ groupName: next })
        }
      />

      <button
        type="button"
        onClick={onDelete}
        aria-label={`Delete CRN ${attempt.crn}`}
        title="Delete"
        className={`rounded-md p-1 text-[var(--run-muted)] hover:bg-black/5 ${RING}`}
      >
        <Trash2 aria-hidden="true" className="h-4 w-4" />
      </button>
    </li>
  );
}
