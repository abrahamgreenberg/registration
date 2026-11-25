/**
 * Is the person typing into this element? Single-key shortcuts stay out of
 * the way when it is. A checkbox takes no text, so `ignoreCheckbox` lets
 * shortcuts through while one has focus.
 */
export function isTypingTarget(
  target: EventTarget | null,
  { ignoreCheckbox = false }: { ignoreCheckbox?: boolean } = {},
): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLInputElement) {
    return !(ignoreCheckbox && target.type === 'checkbox');
  }
  return target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
}
