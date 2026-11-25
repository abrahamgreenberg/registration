/** The small slice of a document that copying needs, so tests can fake it. */
export type TextareaLike = {
  value: string;
  style: { position: string; opacity: string; pointerEvents: string };
  setAttribute(name: string, value: string): void;
  select(): void;
};

export type DocLike = {
  createElement(tag: 'textarea'): TextareaLike;
  body: {
    appendChild(node: never): unknown;
    removeChild(node: never): unknown;
  };
  execCommand(command: string): boolean;
};

/**
 * Copies exactly `text` through a hidden textarea. Returns whether the browser
 * says it worked; never throws.
 */
export function copyViaTextarea(doc: DocLike, text: string): boolean {
  let area: TextareaLike | null = null;
  try {
    area = doc.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    area.style.pointerEvents = 'none';
    doc.body.appendChild(area as never);
    area.select();
    return doc.execCommand('copy');
  } catch {
    return false;
  } finally {
    if (area) {
      try {
        doc.body.removeChild(area as never);
      } catch {
        // already gone
      }
    }
  }
}
