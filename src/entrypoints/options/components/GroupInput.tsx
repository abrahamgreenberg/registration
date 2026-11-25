import { Check, Plus, Tag } from 'lucide-react';
import {
  type ComponentProps,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { type GroupChoice, pickerOptions } from '../../../core/groupPicker';

type Props = ComponentProps<'input'> & {
  /** Every group in the plan, with its color. */
  groups: GroupChoice[];
};

/** Sets an input's value the way typing would, so React sees the change. */
function setNativeValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * A group picker: a text box with a list under it. Opening it (focus, click or
 * Down) lists every group, whatever is already typed; typing narrows the list;
 * a new name can be created on the spot. Picking a row fills the box and then
 * leaves it, which saves exactly as pressing Enter would.
 */
export function GroupInput({
  groups,
  onChange,
  onKeyDown,
  onFocus,
  onBlur,
  onClick,
  ref,
  ...rest
}: Props) {
  const listId = useId();
  const input = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  // null means "show every group"; it becomes the text once the person types.
  const [filter, setFilter] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const [box, setBox] = useState<DOMRect | null>(null);

  const options = pickerOptions(groups, filter);
  const current = String(rest.value ?? '')
    .trim()
    .toLowerCase();

  const measure = useCallback(() => {
    if (input.current) setBox(input.current.getBoundingClientRect());
  }, []);
  useLayoutEffect(() => {
    if (open) measure();
  }, [open, measure]);
  useEffect(() => {
    if (!open) return;
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [open, measure]);

  const show = () => {
    setFilter(null);
    setActive(-1);
    setOpen(true);
  };

  const pick = (index: number) => {
    const option = options[index];
    const el = input.current;
    if (!option || !el) return;
    setNativeValue(el, option.kind === 'none' ? '' : option.name);
    setOpen(false);
    el.blur();
  };

  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) return show();
      setActive((a) => (a + 1) % options.length);
    } else if (e.key === 'ArrowUp' && open) {
      e.preventDefault();
      setActive((a) => (a <= 0 ? options.length - 1 : a - 1));
    } else if (e.key === 'Enter' && open && active >= 0) {
      e.preventDefault();
      pick(active);
    } else if (e.key === 'Escape' && open) {
      // First Escape closes the list; the next one cancels the edit.
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    } else {
      onKeyDown?.(e);
    }
  };

  return (
    <>
      <input
        {...rest}
        ref={(el) => {
          input.current = el;
          if (typeof ref === 'function') ref(el);
          else if (ref) ref.current = el;
        }}
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={
          open && active >= 0 ? `${listId}-${active}` : undefined
        }
        autoComplete="off"
        onFocus={(e) => {
          show();
          onFocus?.(e);
        }}
        onClick={(e) => {
          if (!open) show();
          onClick?.(e);
        }}
        onChange={(e) => {
          setFilter(e.target.value);
          setActive(-1);
          setOpen(true);
          onChange?.(e);
        }}
        onKeyDown={keys}
        onBlur={(e) => {
          setOpen(false);
          onBlur?.(e);
        }}
      />
      {open &&
        box &&
        createPortal(
          <div
            id={listId}
            role="listbox"
            aria-label="Groups"
            style={{
              position: 'fixed',
              top: box.bottom + 4,
              left: box.left,
              minWidth: Math.max(box.width, 224),
            }}
            className="app-light z-50 m-0 max-h-60 overflow-y-auto rounded-xl border border-[var(--run-line)] bg-[var(--run-card)] p-1 text-[var(--run-text)] shadow-lg"
          >
            {options.map((option, i) => {
              const selected =
                option.kind === 'none'
                  ? current === ''
                  : option.kind === 'group' &&
                    option.name.toLowerCase() === current;
              const key =
                option.kind === 'none'
                  ? '(none)'
                  : `${option.kind}:${option.name}`;
              return (
                // The input keeps focus (mouse down is cancelled), so the
                // keys above drive the list; the click is the mouse's route.
                // biome-ignore lint/a11y/useKeyWithClickEvents: keyboard use goes through the combobox input
                <div
                  key={key}
                  id={`${listId}-${i}`}
                  role="option"
                  tabIndex={-1}
                  aria-selected={selected}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => setActive(i)}
                  onClick={() => pick(i)}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-[var(--run-text)] ${
                    i === active ? 'bg-[var(--run-accent-bg)]' : ''
                  }`}
                >
                  {option.kind === 'group' && (
                    <span
                      aria-hidden="true"
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{
                        background:
                          option.colorIndex < 0
                            ? undefined
                            : `var(--group-${option.colorIndex})`,
                      }}
                    />
                  )}
                  {option.kind === 'none' && (
                    <Tag
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-[var(--run-muted)]"
                    />
                  )}
                  {option.kind === 'create' && (
                    <Plus
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-[var(--run-accent)]"
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate">
                    {option.kind === 'none'
                      ? 'No group'
                      : option.kind === 'create'
                        ? `Create “${option.name}”`
                        : option.name}
                  </span>
                  {selected && (
                    <Check
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 text-[var(--run-accent)]"
                    />
                  )}
                </div>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
