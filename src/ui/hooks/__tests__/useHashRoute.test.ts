import { describe, expect, it } from 'vitest';
import { parseRoute } from '../useHashRoute';

describe('parseRoute', () => {
  it('parses the list routes', () => {
    expect(parseRoute('#/')).toEqual({ name: 'cycles' });
    expect(parseRoute('')).toEqual({ name: 'cycles' });
    expect(parseRoute('#')).toEqual({ name: 'cycles' });
  });
  it('parses a cycle route', () => {
    expect(parseRoute('#/cycle/abc')).toEqual({
      name: 'cycle',
      id: 'abc',
    });
    expect(parseRoute('#/cycle/abc/')).toEqual({
      name: 'cycle',
      id: 'abc',
    });
    expect(parseRoute('#/cycle/a%20b')).toEqual({
      name: 'cycle',
      id: 'a b',
    });
  });
  it('no longer has a flow tab', () => {
    expect(parseRoute('#/cycle/abc/flow')).toEqual({ name: 'cycles' });
  });
  it('parses the settings route', () => {
    expect(parseRoute('#/settings')).toEqual({ name: 'settings' });
    expect(parseRoute('#/settings/')).toEqual({ name: 'settings' });
    expect(parseRoute('#/settings/x')).toEqual({ name: 'cycles' });
  });
  it('falls back to the list for anything else', () => {
    expect(parseRoute('#/cycle/')).toEqual({ name: 'cycles' });
    expect(parseRoute('#/cycle/a/b')).toEqual({ name: 'cycles' });
    expect(parseRoute('#/cycle/a/flow/x')).toEqual({ name: 'cycles' });
    expect(parseRoute('#/cycle/a/other')).toEqual({ name: 'cycles' });
    expect(parseRoute('#/nope')).toEqual({ name: 'cycles' });
    expect(parseRoute('#/cycle/%E0%A4%A')).toEqual({ name: 'cycles' });
  });
});
