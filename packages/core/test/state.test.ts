import { describe, expect, it } from 'vitest';
import { clampIndex, getDotWindow, nextIndex, prevIndex } from '../src/state.js';

describe('clampIndex', () => {
  it('clamps indices into valid range', () => {
    expect(clampIndex(-3, 5)).toBe(0);
    expect(clampIndex(2, 5)).toBe(2);
    expect(clampIndex(99, 5)).toBe(4);
    expect(clampIndex(0, 0)).toBe(0);
    expect(clampIndex(Number.NaN, 5)).toBe(0);
  });
});

describe('nextIndex / prevIndex', () => {
  it('stops at bounds when loop is false', () => {
    expect(nextIndex(0, 3, false)).toBe(1);
    expect(nextIndex(2, 3, false)).toBe(2);
    expect(prevIndex(0, 3, false)).toBe(0);
    expect(prevIndex(2, 3, false)).toBe(1);
  });

  it('wraps around when loop is true', () => {
    expect(nextIndex(2, 3, true)).toBe(0);
    expect(prevIndex(0, 3, true)).toBe(2);
    expect(nextIndex(0, 1, true)).toBe(0);
    expect(prevIndex(0, 1, true)).toBe(0);
  });
});

describe('getDotWindow', () => {
  it('returns all dots when total <= maxDots', () => {
    const win = getDotWindow(5, 2, 16);
    expect(win.indices).toEqual([0, 1, 2, 3, 4]);
    expect(win.hasLeadingOverflow).toBe(false);
    expect(win.hasTrailingOverflow).toBe(false);
  });

  it('returns full 16 dots without overflow when total == maxDots', () => {
    const win = getDotWindow(16, 8, 16);
    expect(win.indices).toHaveLength(16);
    expect(win.hasLeadingOverflow).toBe(false);
    expect(win.hasTrailingOverflow).toBe(false);
  });

  it('windows cleanly at start, middle, and end for 33 and 100 slides', () => {
    const start = getDotWindow(33, 0, 16);
    expect(start.start).toBe(0);
    expect(start.end).toBe(16);
    expect(start.hasLeadingOverflow).toBe(false);
    expect(start.hasTrailingOverflow).toBe(true);

    const mid = getDotWindow(33, 16, 16);
    expect(mid.indices).toHaveLength(16);
    expect(mid.indices).toContain(16);
    expect(mid.hasLeadingOverflow).toBe(true);
    expect(mid.hasTrailingOverflow).toBe(true);

    const end = getDotWindow(100, 99, 16);
    expect(end.start).toBe(84);
    expect(end.end).toBe(100);
    expect(end.hasLeadingOverflow).toBe(true);
    expect(end.hasTrailingOverflow).toBe(false);
  });

  it('handles 0 and 1 slides gracefully', () => {
    expect(getDotWindow(0, 0, 16).indices).toEqual([]);
    expect(getDotWindow(1, 0, 16).indices).toEqual([0]);
  });
});
