import { describe, expect, it } from 'vitest';

// Only the service worker writes runs: nothing outside src/background (and
// tests) may import runRepo.write.
const files = import.meta.glob('/src/**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const importsWriter = (source: string) =>
  /from\s+['"][^'"]*runRepo\.write['"]/.test(source);

describe('the run writer boundary', () => {
  const entries = Object.entries(files);

  it('sees the source tree', () => {
    expect(entries.length).toBeGreaterThan(20);
    expect(Object.keys(files)).toContain('/src/data/runRepo.write.ts');
  });

  it('is imported only from src/background', () => {
    const offenders = entries
      .filter(([path]) => !path.includes('/__tests__/'))
      .filter(([path]) => !path.startsWith('/src/background/'))
      .filter(([, source]) => importsWriter(source))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });

  it('is not imported by the options page or the side panel', () => {
    const offenders = entries
      .filter(
        ([path]) =>
          path.startsWith('/src/entrypoints/options/') ||
          path.startsWith('/src/entrypoints/sidepanel/'),
      )
      .filter(([, source]) => importsWriter(source))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });

  it('is imported by the handlers (the check can tell the difference)', () => {
    expect(importsWriter(files['/src/background/handlers.ts'] ?? '')).toBe(
      true,
    );
  });
});
