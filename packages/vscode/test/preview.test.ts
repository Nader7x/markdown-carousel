// @vitest-environment happy-dom
import { describe, expect, it, beforeEach } from 'vitest';
import MarkdownIt from 'markdown-it';
import { DEFAULT_CAROUSEL_CONFIG } from '../src/config.js';
import { createCarouselMarkdownItPlugin } from '../src/markdownItPlugin.js';

function renderCarouselHtml(mdText: string): string {
  const md = new MarkdownIt({ html: true });
  createCarouselMarkdownItPlugin({
    getConfig: () => DEFAULT_CAROUSEL_CONFIG,
    getResolveContext: () => ({
      workspaceRoots: [],
      isTrusted: false,
      resolveExternalLocalImages: true,
      maxInlineImageSizeMB: 15,
    }),
  })(md);
  return md.render(mdText);
}

describe('Preview DOM controller', () => {
  beforeEach(async () => {
    document.body.innerHTML = '';
    (window as { __mdcSlideState?: Record<string, number> }).__mdcSlideState = {};
  });

  it('navigates with Prev/Next, dots, scoped keyboard, and preserves state on updateContent', async () => {
    const mdText = [
      '````carousel',
      '![First Slide](./1.png)',
      '<!-- slide -->',
      '![Second Slide](./2.png)',
      '<!-- slide -->',
      '![Third Slide](./3.png)',
      '````',
    ].join('\n');

    document.body.innerHTML = renderCarouselHtml(mdText);

    // Dynamically import preview script to hydrate current DOM.
    await import('../src/preview/index.js');
    window.dispatchEvent(new Event('vscode.markdown.updateContent'));

    const carousel = document.querySelector<HTMLElement>('[data-mdc-carousel]');
    expect(carousel).not.toBeNull();

    const prevBtn = carousel!.querySelector<HTMLButtonElement>('[data-mdc-prev]')!;
    const nextBtn = carousel!.querySelector<HTMLButtonElement>('[data-mdc-next]')!;
    const counter = carousel!.querySelector<HTMLElement>('[data-mdc-counter]')!;
    const caption = carousel!.querySelector<HTMLElement>('[data-mdc-caption-display]')!;

    expect(counter.textContent).toBe('1 / 3');
    expect(caption.textContent).toBe('First Slide');
    expect(prevBtn.disabled).toBe(true);

    // Next click
    nextBtn.click();
    expect(counter.textContent).toBe('2 / 3');
    expect(caption.textContent).toBe('Second Slide');
    expect(prevBtn.disabled).toBe(false);

    // Keyboard outside carousel must NOT navigate
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(counter.textContent).toBe('2 / 3');

    // Keyboard on focused carousel DOES navigate
    carousel!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(counter.textContent).toBe('3 / 3');
    expect(nextBtn.disabled).toBe(true);

    // Simulate live preview re-render preserving active slide via window.__mdcSlideState
    document.body.innerHTML = renderCarouselHtml(mdText);
    window.dispatchEvent(new Event('vscode.markdown.updateContent'));

    const rehydratedCounter = document.querySelector<HTMLElement>('[data-mdc-counter]')!;
    expect(rehydratedCounter.textContent).toBe('3 / 3');

    // Lightbox open, navigate, and close via Escape
    const expandBtn = document.querySelector<HTMLButtonElement>('[data-mdc-expand]')!;
    expandBtn.click();
    const lightbox = document.querySelector<HTMLElement>('.mdc-lightbox');
    expect(lightbox).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(document.querySelector<HTMLElement>('.mdc-lightbox-counter')?.textContent).toBe('2 / 3');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.querySelector('.mdc-lightbox')).toBeNull();
  });
});
