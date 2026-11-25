import { MoreHorizontal } from 'lucide-react';
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { RING } from './styles';

export type MenuItem = {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** Shown under the label, and the reason when disabled. */
  hint?: string;
};

/**
 * A "three dots" menu. Opens with Enter, Space or Down; arrows, Home and End
 * move; Escape closes and returns focus to the button.
 */
export function KebabMenu({
  label,
  items,
}: {
  /** Names the button for assistive tech, e.g. "More actions for Fall". */
  label: string;
  items: MenuItem[];
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<DOMRect | null>(null);
  const menuId = useId();

  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const focusItem = useCallback((index: number) => {
    const enabled = refs.current.filter(
      (el): el is HTMLButtonElement => el !== null && !el.disabled,
    );
    if (enabled.length === 0) return;
    const wrapped = (index + enabled.length) % enabled.length;
    enabled[wrapped]?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!wrap.current?.contains(target) && !menu.current?.contains(target))
        setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  // The first item takes focus once the menu is on screen.
  const placed = box !== null;
  useEffect(() => {
    if (open && placed) focusItem(0);
  }, [open, placed, focusItem]);

  // The menu is drawn in the page body, outside the card, so no card, overflow
  // or fade can hide it. Its place follows the button.
  const measure = useCallback(() => {
    if (button.current) setBox(button.current.getBoundingClientRect());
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

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const enabled = refs.current.filter(
      (el): el is HTMLButtonElement => el !== null && !el.disabled,
    );
    const at = enabled.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusItem(at + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusItem(at - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusItem(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      focusItem(-1);
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={wrap} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title="More actions"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-[var(--run-muted)] hover:border-[var(--run-line)] hover:bg-[var(--run-card-2)] hover:text-[var(--run-text)] ${RING}`}
      >
        <MoreHorizontal aria-hidden="true" className="h-5 w-5" />
      </button>
      {open &&
        box &&
        createPortal(
          <div
            ref={menu}
            id={menuId}
            role="menu"
            aria-label={label}
            tabIndex={-1}
            onKeyDown={onMenuKey}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              right: Math.max(8, window.innerWidth - box.right),
              ...(window.innerHeight - box.bottom < 280 && box.top > 280
                ? { bottom: window.innerHeight - box.top + 4 }
                : { top: box.bottom + 4 }),
            }}
            className="app-light z-50 w-60 rounded-xl border border-[var(--run-line)] bg-[var(--run-card)] p-1 text-[var(--run-text)] shadow-lg"
          >
            {items.map((item, i) => (
              <button
                key={item.label}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  close(false);
                  item.onSelect();
                }}
                className={`flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--run-card-2)] disabled:cursor-not-allowed disabled:opacity-50 ${RING} ${
                  item.danger
                    ? 'text-[var(--run-alert)]'
                    : 'text-[var(--run-text)]'
                }`}
              >
                <span aria-hidden="true" className="mt-0.5 shrink-0">
                  {item.icon}
                </span>
                <span className="min-w-0">
                  <span className="block font-medium">{item.label}</span>
                  {item.hint && (
                    <span className="block text-xs font-normal text-[var(--run-muted)]">
                      {item.hint}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
