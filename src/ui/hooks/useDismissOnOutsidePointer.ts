import { type RefObject, useEffect, useEffectEvent } from 'react';

/** Calls `onDismiss` when a pointer goes down outside every one of `inside`. */
export function useDismissOnOutsidePointer(
  active: boolean,
  inside: RefObject<Node | null>[],
  onDismiss: () => void,
) {
  const dismiss = useEffectEvent((e: PointerEvent) => {
    const target = e.target as Node;
    if (!inside.some((ref) => ref.current?.contains(target))) onDismiss();
  });
  useEffect(() => {
    if (!active) return;
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [active]);
}
