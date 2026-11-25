import { describe, expect, it } from 'vitest';
import {
  copyViaTextarea,
  type DocLike,
  type TextareaLike,
} from '../copyViaTextarea';

function fakeDoc(execResult: boolean | 'throw' = true) {
  const log: string[] = [];
  const body = new Set<unknown>();
  const area: TextareaLike & { selected: boolean } = {
    value: '',
    selected: false,
    style: { position: '', opacity: '', pointerEvents: '' },
    setAttribute(name) {
      log.push(`attr ${name}`);
    },
    select() {
      this.selected = true;
    },
  };
  const doc: DocLike = {
    createElement(tag) {
      log.push(`create ${tag}`);
      return area;
    },
    body: {
      appendChild(node) {
        body.add(node);
        log.push('append');
      },
      removeChild(node) {
        body.delete(node);
        log.push('remove');
      },
    },
    execCommand(command) {
      log.push(
        `exec ${command} (value ${area.value}, selected ${area.selected})`,
      );
      if (execResult === 'throw') throw new Error('blocked');
      return execResult;
    },
  };
  return { doc, area, body, log };
}

describe('copyViaTextarea', () => {
  it('copies exactly the text it is given, then cleans up', () => {
    const { doc, body, log } = fakeDoc(true);
    expect(copyViaTextarea(doc, '12345')).toBe(true);
    expect(log).toContain('exec copy (value 12345, selected true)');
    expect(body.size).toBe(0);
    expect(log.at(-1)).toBe('remove');
  });

  it('hides the textarea from view and input', () => {
    const { doc, area } = fakeDoc(true);
    copyViaTextarea(doc, '12345');
    expect(area.style).toMatchObject({
      position: 'fixed',
      opacity: '0',
      pointerEvents: 'none',
    });
  });

  it('reports false when the browser refuses, and still cleans up', () => {
    const { doc, body } = fakeDoc(false);
    expect(copyViaTextarea(doc, '12345')).toBe(false);
    expect(body.size).toBe(0);
  });

  it('reports false instead of throwing, and still cleans up', () => {
    const { doc, body } = fakeDoc('throw');
    expect(copyViaTextarea(doc, '12345')).toBe(false);
    expect(body.size).toBe(0);
  });
});
