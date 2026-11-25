import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react';

/**
 * Where `anchor` is on screen while `open`, following scroll and resize; null
 * while closed or before the first measurement. For popovers drawn in the page
 * body, which have to place themselves beside the element that opened them.
 */
export function useAnchorRect(
  anchor: RefObject<HTMLElement | null>,
  open: boolean,
): DOMRect | null {
  const [rect, setRect] = useState<DOMRect | null>(null);

  const measure = useCallback(() => {
    if (anchor.current) setRect(anchor.current.getBoundingClientRect());
  }, [anchor]);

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

  return open ? rect : null;
}
