import { describe, expect, it } from 'vitest';
import {
  BoundedSlideStateStore,
  buildCarouselMarkdownFromFiles,
  clampZoomScale,
  filenameToCaption,
  formatSlideCounter,
  loadPersistedSlideState,
  naturalCompareFilenames,
  parseCarouselInfo,
  savePersistedSlideState,
} from '../src/index.js';

describe('folder utilities (#18)', () => {
  it('naturally sorts numeric prefixes and letter suffixes', () => {
    const names = ['10.png', '06c.png', '2.png', '06.png', '06b.png', '1.png'];
    expect([...names].sort(naturalCompareFilenames)).toEqual([
      '1.png',
      '2.png',
      '06.png',
      '06b.png',
      '06c.png',
      '10.png',
    ]);
  });

  it('formats filenames into clean captions preserving acronyms', () => {
    expect(filenameToCaption('01-mall-home-en.png')).toBe('01 — Mall Home EN');
    expect(filenameToCaption('06b_storefront_ui.webp')).toBe('06b — Storefront UI');
    expect(filenameToCaption('hero.jpg')).toBe('Hero');
  });

  it('builds filtered, naturally sorted carousel markdown blocks', () => {
    const md = buildCarouselMarkdownFromFiles(
      [
        { name: '10-end.png', target: './shots/10-end.png' },
        { name: 'notes.txt', target: './shots/notes.txt' },
        { name: '2-start.png', target: './shots/2-start.png' },
      ],
      { infoFlags: 'layout=2up' },
    );

    expect(md).toContain('````carousel layout=2up');
    expect(md).not.toContain('notes.txt');
    expect(md.indexOf('2-start.png')).toBeLessThan(md.indexOf('10-end.png'));

    const wikiMd = buildCarouselMarkdownFromFiles(
      [{ name: '01-home.png', target: 'shots/01-home.png' }],
      { useWikilinks: true },
    );
    expect(wikiMd).toContain('![[shots/01-home.png|01 — Home]]');
  });
});

describe('BoundedSlideStateStore (#19)', () => {
  it('evicts least recently used entries past maxEntries', () => {
    const store = new BoundedSlideStateStore(2);
    store.set('a', 1);
    store.set('b', 2);
    // Touch 'a' so 'b' becomes oldest
    expect(store.get('a')).toBe(1);
    store.set('c', 3);

    expect(store.size).toBe(2);
    expect(store.get('b')).toBeUndefined();
    expect(store.get('a')).toBe(1);
    expect(store.get('c')).toBe(3);
  });

  it('handles broken/unavailable storage gracefully', () => {
    const throwingStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };

    const loaded = loadPersistedSlideState(throwingStorage);
    expect(loaded.size).toBe(0);
    loaded.set('k', 4);
    expect(() => savePersistedSlideState(throwingStorage, loaded)).not.toThrow();

    const mem = new Map<string, string>();
    const okStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      },
      removeItem: (k: string) => {
        mem.delete(k);
      },
    };
    savePersistedSlideState(okStorage, loaded);
    expect(loadPersistedSlideState(okStorage).get('k')).toBe(4);
  });
});

describe('layout=2up, filmstrip, and zoom helpers (#15, #16, #17)', () => {
  it('parses layout and filmstrip flags gracefully', () => {
    expect(parseCarouselInfo('carousel layout=2up filmstrip')).toEqual({
      layout: '2up',
      showFilmstrip: true,
    });
    expect(parseCarouselInfo('carousel layout=bogus filmstrip=off')).toEqual({
      showFilmstrip: false,
    });
  });

  it('formats single and 2-up slide counters', () => {
    expect(formatSlideCounter(0, 11, 1)).toBe('1 / 11');
    expect(formatSlideCounter(0, 11, 2)).toBe('1–2 / 11');
    expect(formatSlideCounter(10, 11, 2)).toBe('11 / 11');
  });

  it('clamps zoom scale safely into [1, 4]', () => {
    expect(clampZoomScale(0.2)).toBe(1);
    expect(clampZoomScale(2)).toBe(2);
    expect(clampZoomScale(9)).toBe(4);
    expect(clampZoomScale(Number.NaN)).toBe(1);
  });
});
