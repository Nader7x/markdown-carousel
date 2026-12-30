// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  attachAutoplayController,
  attachCompareSlider,
  getVideoMimeType,
  isVideoExtensionAllowed,
  parseCarouselInfo,
  parseCarouselSource,
  parseSlideDirective,
  pauseInactiveVideos,
  sanitizeCarouselHeight,
} from '../src/index.js';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('per-slide metadata directives & info overrides (#23)', () => {
  it('parses quoted, single-quoted, escaped, RTL, and malformed directives safely', () => {
    expect(parseSlideDirective('title="Checkout Quote (Cairo)" caption="Custom note"')).toEqual({
      title: 'Checkout Quote (Cairo)',
      caption: 'Custom note',
    });
    expect(parseSlideDirective("title='البحث المتقدم' caption=\"Say \\\"hi\\\"\"")).toEqual({
      title: 'البحث المتقدم',
      caption: 'Say "hi"',
    });
    expect(parseSlideDirective('broken=== "unclosed')).toEqual({});
  });

  it('keeps standard <!-- slide --> backward compatible and applies directive titles', () => {
    const src = [
      '### Heading A',
      '<!-- slide: title="Override Title (AR)" -->',
      '```ts\nconst x = 1;\n```',
      '<!-- slide -->',
      '![Img Alt](./a.png)',
    ].join('\n');

    const parsed = parseCarouselSource(src, 'carousel height=480px fit=cover autoplay=4s');
    expect(parsed.flags).toMatchObject({
      height: '480px',
      fit: 'cover',
      autoplaySeconds: 4,
    });
    expect(parsed.slides).toHaveLength(3);
    expect(parsed.slides[0]?.caption).toBe('Heading A');
    expect(parsed.slides[1]?.caption).toBe('Override Title (AR)');
    expect(parsed.slides[2]?.caption).toBe('Img Alt');
  });

  it('validates CSS heights and autoplay bounds cleanly', () => {
    expect(sanitizeCarouselHeight('60vh')).toBe('60vh');
    expect(sanitizeCarouselHeight('javascript:alert(1)', '72vh')).toBe('72vh');
    expect(parseCarouselInfo('carousel autoplay=0s')).toEqual({});
    expect(parseCarouselInfo('carousel autoplay=99s')).toEqual({});
    expect(parseCarouselInfo('carousel fit=invalid')).toEqual({});
  });

  it('starts/pauses autoplay and respects prefers-reduced-motion', () => {
    vi.useFakeTimers();
    const origMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as typeof window.matchMedia;

    const root = document.createElement('div');
    const toggleBtn = document.createElement('button');
    const onAdvance = vi.fn();

    const handle = attachAutoplayController(root, 2000, onAdvance, toggleBtn);
    expect(handle.isPlaying()).toBe(true);
    vi.advanceTimersByTime(4500);
    expect(onAdvance).toHaveBeenCalledTimes(2);

    handle.pause();
    vi.advanceTimersByTime(4000);
    expect(onAdvance).toHaveBeenCalledTimes(2);

    handle.destroy();
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as typeof window.matchMedia;

    const onAdvanceReduced = vi.fn();
    const reduced = attachAutoplayController(root, 2000, onAdvanceReduced);
    expect(reduced.isPlaying()).toBe(false);
    vi.advanceTimersByTime(6000);
    expect(onAdvanceReduced).not.toHaveBeenCalled();
    reduced.destroy();

    window.matchMedia = origMatchMedia;
  });
});

describe('video slides & auto-pause (#21)', () => {
  it('classifies allowlisted video extensions and detects single-video slides', () => {
    expect(isVideoExtensionAllowed('demo.mp4')).toBe(true);
    expect(getVideoMimeType('walkthrough.webm')).toBe('video/webm');
    expect(getVideoMimeType('clip.mov')).toBe('video/quicktime');
    expect(isVideoExtensionAllowed('note.txt')).toBe(false);

    const parsed = parseCarouselSource('![Demo Walkthrough](./demo.mp4)');
    expect(parsed.slides[0]).toMatchObject({
      isSingleImage: false,
      isSingleVideo: true,
      videoTarget: './demo.mp4',
      caption: 'Demo Walkthrough',
    });
  });

  it('pauses videos in inactive slides', () => {
    const s1 = document.createElement('div');
    const v1 = document.createElement('video');
    const pause1 = vi.fn();
    Object.defineProperty(v1, 'paused', { value: false, configurable: true });
    v1.pause = pause1;
    s1.appendChild(v1);

    const s2 = document.createElement('div');
    const v2 = document.createElement('video');
    const pause2 = vi.fn();
    Object.defineProperty(v2, 'paused', { value: false, configurable: true });
    v2.pause = pause2;
    s2.appendChild(v2);

    pauseInactiveVideos([s1, s2], [1]);
    expect(pause1).toHaveBeenCalledTimes(1);
    expect(pause2).not.toHaveBeenCalled();
  });
});

describe('compare split-curtain mode (#20)', () => {
  it('parses compare flag and updates slider via keyboard', () => {
    expect(parseCarouselInfo('carousel compare')).toEqual({ compare: true });

    const container = document.createElement('div');
    const handle = document.createElement('div');
    handle.setAttribute('data-mdc-compare-handle', '');
    handle.setAttribute('role', 'slider');
    container.appendChild(handle);
    document.body.appendChild(container);

    const cleanup = attachCompareSlider(container);
    expect(handle.getAttribute('aria-valuenow')).toBe('50');

    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true }));
    expect(handle.getAttribute('aria-valuenow')).toBe('60');

    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    expect(handle.getAttribute('aria-valuenow')).toBe('0');

    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
    expect(handle.getAttribute('aria-valuenow')).toBe('100');

    cleanup();
  });
});
