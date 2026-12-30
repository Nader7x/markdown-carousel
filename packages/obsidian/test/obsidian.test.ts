// @vitest-environment happy-dom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { MarkdownRenderer, Platform } from 'obsidian';
import { resolveObsidianImageTarget } from '../src/pathResolver.js';
import {
  CarouselRenderChild,
  type ExternalFileError,
  MAX_EXTERNAL_IMAGE_BYTES,
  readExternalFile,
} from '../src/CarouselView.js';
import { DEFAULT_SETTINGS } from '../src/settings.js';

function augmentObsidianDom(el: HTMLElement): HTMLElement {
  const anyEl = el as unknown as Record<string, unknown>;
  anyEl.empty = function (this: HTMLElement) {
    this.innerHTML = '';
  };
  anyEl.addClass = function (this: HTMLElement, cls: string) {
    this.classList.add(...cls.split(/\s+/).filter(Boolean));
  };
  const createEl = function (
    this: HTMLElement,
    tag: string,
    opts?: { cls?: string; text?: string; attr?: Record<string, string> },
  ) {
    const child = document.createElement(tag);
    augmentObsidianDom(child);
    if (opts?.cls) {
      child.classList.add(...opts.cls.split(/\s+/).filter(Boolean));
    }
    if (opts?.text !== undefined) {
      child.textContent = opts.text;
    }
    if (opts?.attr) {
      for (const [k, v] of Object.entries(opts.attr)) {
        child.setAttribute(k, v);
      }
    }
    this.appendChild(child);
    return child;
  };
  anyEl.createEl = createEl;
  anyEl.createDiv = function (
    this: HTMLElement,
    opts?: { cls?: string; text?: string; attr?: Record<string, string> },
  ) {
    return createEl.call(this, 'div', opts);
  };
  anyEl.createSpan = function (
    this: HTMLElement,
    opts?: { cls?: string; text?: string; attr?: Record<string, string> },
  ) {
    return createEl.call(this, 'span', opts);
  };
  return el;
}

describe('resolveObsidianImageTarget', () => {
  it('passes through remote, relative, and wikilink targets', () => {
    expect(
      resolveObsidianImageTarget('https://example.com/a.png', {
        isDesktopApp: true,
        resolveExternalLocalImages: true,
      }).action,
    ).toBe('passthrough');
    expect(
      resolveObsidianImageTarget('./assets/a.png', {
        isDesktopApp: true,
        resolveExternalLocalImages: true,
      }).action,
    ).toBe('passthrough');
  });

  it('converts absolute paths inside the vault to vault-relative paths', () => {
    const res = resolveObsidianImageTarget('C:/Users/me/Vault/shots/01.png', {
      vaultBasePath: 'C:\\Users\\me\\Vault',
      isDesktopApp: true,
      resolveExternalLocalImages: true,
      platform: 'win32',
    });
    expect(res).toEqual({
      action: 'vault-relative',
      vaultRelativePath: 'shots/01.png',
    });
  });

  it('returns external-blob on desktop and skips on mobile', () => {
    expect(
      resolveObsidianImageTarget('C:/Outside/shot.png', {
        vaultBasePath: 'C:\\Users\\me\\Vault',
        isDesktopApp: true,
        resolveExternalLocalImages: true,
        platform: 'win32',
      }),
    ).toEqual({
      action: 'external-blob',
      externalFsPath: 'C:\\Outside\\shot.png',
      mimeType: 'image/png',
    });

    expect(
      resolveObsidianImageTarget('C:/Outside/shot.png', {
        vaultBasePath: 'C:\\Users\\me\\Vault',
        isDesktopApp: false,
        resolveExternalLocalImages: true,
        platform: 'win32',
      }).action,
    ).toBe('skip');
  });
});

describe('CarouselRenderChild', () => {
  beforeEach(() => {
    vi.spyOn(MarkdownRenderer, 'render').mockClear();
    Platform.isDesktopApp = true;
    Platform.isMobile = false;
    document.body.innerHTML = '';
    augmentObsidianDom(document.body);
  });

  it('navigates slides, retains state, opens/closes lightbox, and revokes blob URLs on onunload', async () => {
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const stateStore = new Map<string, number>();
    const source = [
      '![First Slide](./1.png)',
      '<!-- slide -->',
      '![Second Slide](./2.png)',
      '<!-- slide -->',
      '![Third Slide](./3.png)',
    ].join('\n');

    const mockApp = { vault: { adapter: {} } } as never;
    const container = augmentObsidianDom(document.createElement('div'));
    document.body.appendChild(container);

    const view = new CarouselRenderChild(
      container,
      mockApp,
      source,
      'notes/demo.md',
      DEFAULT_SETTINGS,
      stateStore,
      0,
    );
    view.onload();
    await Promise.resolve();

    expect(container.querySelector('[data-mdc-counter]')?.textContent).toBe('1 / 3');
    expect(container.querySelector('[data-mdc-caption-display]')?.textContent).toBe('First Slide');

    // Navigate to slide 2
    (container.querySelector('[data-mdc-next]') as HTMLButtonElement).click();
    expect(container.querySelector('[data-mdc-counter]')?.textContent).toBe('2 / 3');
    expect(view.getActiveIndex()).toBe(1);

    // Track a blob URL and open lightbox
    view.trackBlobUrl('blob:mock-1');
    view.openLightbox(1);
    expect(document.querySelector('.mdc-lightbox')).not.toBeNull();

    // Unload must close lightbox and revoke tracked blob URLs
    view.onunload();
    expect(document.querySelector('.mdc-lightbox')).toBeNull();
    expect(revokeSpy).toHaveBeenCalledWith('blob:mock-1');

    // Re-mounting same carousel restores active slide index from stateStore
    const container2 = augmentObsidianDom(document.createElement('div'));
    const view2 = new CarouselRenderChild(
      container2,
      mockApp,
      source,
      'notes/demo.md',
      DEFAULT_SETTINGS,
      stateStore,
      0,
    );
    view2.onload();
    expect(view2.getActiveIndex()).toBe(1);
    expect(container2.querySelector('[data-mdc-counter]')?.textContent).toBe('2 / 3');

    revokeSpy.mockRestore();
  });

  it('rejects external files exceeding MAX_EXTERNAL_IMAGE_BYTES', async () => {
    const win = window as unknown as {
      require?: (id: string) => unknown;
    };
    const origRequire = win.require;
    win.require = () => ({
      promises: {
        stat: async () => ({ isFile: () => true, size: MAX_EXTERNAL_IMAGE_BYTES + 1024 }),
        readFile: async () => {
          throw new Error('readFile must not be called when over size limit');
        },
      },
    });

    try {
      await expect(readExternalFile('C:/huge.png')).rejects.toMatchObject({
        reason: 'too-large',
      } as Partial<ExternalFileError>);
    } finally {
      win.require = origRequire;
    }
  });

  it('shows mobile-specific diagnostic card for synced absolute desktop paths', () => {
    Platform.isDesktopApp = false;
    Platform.isMobile = true;

    const mockApp = { vault: { adapter: {} } } as never;
    const container = augmentObsidianDom(document.createElement('div'));
    const view = new CarouselRenderChild(
      container,
      mockApp,
      '![Shot](C:/Users/example/shot.png)',
      'notes/synced.md',
      DEFAULT_SETTINGS,
      new Map(),
      0,
    );
    view.onload();

    expect(container.querySelector('.mdc-unresolved-title')?.textContent).toContain('mobile');
    expect(container.querySelector('.mdc-unresolved-path')?.textContent).toBe(
      'C:/Users/example/shot.png',
    );
    expect(container.querySelector('.mdc-unresolved-hint')?.textContent).toContain('wikilinks');
  });
});
