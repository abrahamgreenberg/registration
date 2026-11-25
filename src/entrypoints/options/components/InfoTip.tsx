import { CircleHelp } from 'lucide-react';
import {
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

const WIDTH = 288;
const MARGIN = 8;

/**
 * A small "?" that explains a term. Click, Enter or Space toggles it; hovering
 * shows it too; Escape closes it. The text is also the button's description,
 * so a screen reader reads it with the name.
 *
 * The tip is drawn in the page body and kept inside the window, so it can
 * never widen a panel or add a scroll bar.
 */
export function InfoTip({
  term,
  children,
  align = 'left',
}: {
  /** What is being explained, e.g. "CRN". */
  term: string;
  children: ReactNode;
  align?: 'left' | 'right';
}) {
  const [pinned, setPinned] = useState(false);
  const [hover, setHover] = useState(false);
  const [box, setBox] = useState<DOMRect | null>(null);
  const wrap = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const id = useId();
  const open = pinned || hover;

  const measure = useCallback(() => {
    if (wrap.current) setBox(wrap.current.getBoundingClientRect());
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

  useEffect(() => {
    if (!pinned) return;
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!wrap.current?.contains(target) && !tip.current?.contains(target))
        setPinned(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [pinned]);

  const width = Math.min(WIDTH, window.innerWidth - MARGIN * 2);
  const place = (rect: DOMRect) => {
    const wanted = align === 'right' ? rect.right - width : rect.left;
    const left = Math.min(
      Math.max(MARGIN, wanted),
      window.innerWidth - width - MARGIN,
    );
    const above = window.innerHeight - rect.bottom < 180 && rect.top > 180;
    return above
      ? { left, bottom: window.innerHeight - rect.top + 4 }
      : { left, top: rect.bottom + 4 };
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: hover is a convenience; the button inside is the keyboard and screen reader route
    <span
      ref={wrap}
      className="relative inline-flex align-middle"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setPinned(false);
          setHover(false);
        }
      }}
    >
      <button
        type="button"
        aria-label={`What is ${term}?`}
        aria-expanded={pinned}
        aria-describedby={open ? id : undefined}
        onClick={() => setPinned((p) => !p)}
        className={`inline-flex rounded-full text-[var(--run-muted)] hover:text-[var(--run-accent)] ${RING}`}
      >
        <CircleHelp aria-hidden="true" className="h-4 w-4" />
      </button>
      {open &&
        box &&
        createPortal(
          <span
            ref={tip}
            id={id}
            role="tooltip"
            style={{ position: 'fixed', width, ...place(box) }}
            className="app-light z-50 block rounded-lg border border-[var(--run-line)] bg-[var(--run-card)] p-3 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-[var(--run-text)] shadow-lg"
          >
            {children}
          </span>,
          document.body,
        )}
    </span>
  );
}
