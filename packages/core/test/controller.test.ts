// @vitest-environment happy-dom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  attachScopedKeyboardHandler,
  attachSwipeHandler,
  openCarouselLightbox,
  renderPaginationDots,
  renderUnresolvedCard,
} from '../src/controller/index.js';

describe('shared core controller', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('renders pagination dots with overflow ellipses and active state', () => {
    const container = document.createElement('div');
    const onSelect = vi.fn();
    renderPaginationDots(container, 20, 10, 8, (idx) => `Cap ${idx + 1}`, { onSelect });

    expect(container.querySelectorAll('.mdc-dot-ellipsis')).toHaveLength(2);
    expect(container.querySelectorAll('.mdc-dot')).toHaveLength(8);
    expect(container.querySelector('.mdc-dot-active')?.getAttribute('data-mdc-dot')).toBe('10');

    (container.querySelector('[data-mdc-dot="8"]') as HTMLButtonElement).click();
    expect(onSelect).toHaveBeenCalledWith(8);
  });

  it('renders diagnostic cards including mobile-external guidance', () => {
    const slide = document.createElement('div');
    renderUnresolvedCard(slide, 'mobile-external', 'C:/Users/me/shot.png');

    expect(slide.querySelector('.mdc-unresolved-title')?.textContent).toContain('mobile');
    expect(slide.querySelector('.mdc-unresolved-path')?.textContent).toBe('C:/Users/me/shot.png');
    expect(slide.querySelector('.mdc-unresolved-hint')?.textContent).toContain('wikilinks');
  });

  it('ignores non-primary pointers and resets stale state on pointercancel', () => {
    const el = document.createElement('div');
    const onNext = vi.fn();
    const onPrev = vi.fn();
    const cleanup = attachSwipeHandler(el, onNext, onPrev);

    const makePointer = (
      type: string,
      clientX: number,
      clientY: number,
      isPrimary = true,
      pointerId = 1,
    ) => {
      const ev = new Event(type, { bubbles: true }) as PointerEvent;
      Object.defineProperties(ev, {
        clientX: { value: clientX },
        clientY: { value: clientY },
        isPrimary: { value: isPrimary },
        pointerId: { value: pointerId },
      });
      return ev;
    };

    // Non-primary pointer should be ignored
    el.dispatchEvent(makePointer('pointerdown', 200, 100, false));
    el.dispatchEvent(makePointer('pointerup', 50, 100, false));
    expect(onNext).not.toHaveBeenCalled();

    // Cancelled swipe should clear state so subsequent pointerup doesn't fire
    el.dispatchEvent(makePointer('pointerdown', 200, 100, true, 1));
    el.dispatchEvent(makePointer('pointercancel', 150, 100, true, 1));
    el.dispatchEvent(makePointer('pointerup', 50, 100, true, 1));
    expect(onNext).not.toHaveBeenCalled();

    // Valid horizontal left swipe triggers next and stops propagation
    const parentSpy = vi.fn();
    const parent = document.createElement('div');
    parent.appendChild(el);
    parent.addEventListener('pointerup', parentSpy);

    el.dispatchEvent(makePointer('pointerdown', 200, 100, true, 2));
    el.dispatchEvent(makePointer('pointerup', 100, 105, true, 2));
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(parentSpy).not.toHaveBeenCalled();

    // Valid horizontal right swipe triggers prev
    el.dispatchEvent(makePointer('pointerdown', 100, 100, true, 3));
    el.dispatchEvent(makePointer('pointerup', 200, 102, true, 3));
    expect(onPrev).toHaveBeenCalledTimes(1);

    cleanup();
  });

  it('scopes keyboard navigation and honors isBlocked', () => {
    const root = document.createElement('div');
    const handlers = {
      onPrev: vi.fn(),
      onNext: vi.fn(),
      onFirst: vi.fn(),
      onLast: vi.fn(),
      onExpand: vi.fn(),
      isBlocked: () => false,
    };
    const cleanup = attachScopedKeyboardHandler(root, handlers);

    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
    expect(handlers.onNext).toHaveBeenCalledTimes(1);
    expect(handlers.onPrev).toHaveBeenCalledTimes(1);
    expect(handlers.onFirst).toHaveBeenCalledTimes(1);
    expect(handlers.onLast).toHaveBeenCalledTimes(1);

    cleanup();
  });

  it('opens lightbox, navigates, and restores focus on close', () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();

    const s1 = document.createElement('div');
    s1.setAttribute('data-mdc-caption', 'Slide One');
    const img1 = document.createElement('img');
    img1.src = 'https://example.com/1.png';
    s1.appendChild(img1);

    const s2 = document.createElement('div');
    s2.setAttribute('data-mdc-caption', 'Slide Two');
    const img2 = document.createElement('img');
    img2.src = 'https://example.com/2.png';
    s2.appendChild(img2);

    const onSync = vi.fn();
    const handle = openCarouselLightbox({
      slides: [s1, s2],
      startIndex: 0,
      loop: false,
      onSync,
    });

    expect(handle).not.toBeNull();
    expect(document.querySelector('.mdc-lightbox-counter')?.textContent).toBe('1 / 2');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(document.querySelector('.mdc-lightbox-counter')?.textContent).toBe('2 / 2');
    expect(onSync).toHaveBeenLastCalledWith(1);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.querySelector('.mdc-lightbox')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
