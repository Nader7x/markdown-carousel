import { type App, MarkdownRenderChild, MarkdownRenderer, Platform } from 'obsidian';
import {
  attachScopedKeyboardHandler,
  attachSwipeHandler,
  clampIndex,
  computeCarouselFingerprint,
  nextIndex,
  openCarouselLightbox,
  parseCarouselSource,
  prevIndex,
  renderPaginationDots,
  renderUnresolvedCard,
  rewriteMarkdownImageTargets,
  type DomElementFactory,
  type LightboxHandle,
  type ParsedSlide,
} from '@markdown-carousel/core';
import { resolveObsidianImageTarget } from './pathResolver.js';
import type { MarkdownCarouselSettings } from './settings.js';

export const MAX_EXTERNAL_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB

const TRANSPARENT_PIXEL_DATA_URI =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

function sanitizeMaxHeight(raw: string): string {
  const trimmed = raw.trim();
  if (/^[0-9.]+(?:px|vh|vw|rem|em|%|dvh|svh)$/.test(trimmed)) {
    return trimmed;
  }
  return '72vh';
}

function getVaultBasePath(app: App): string | undefined {
  const adapter = app.vault.adapter as { getBasePath?: () => string };
  if (typeof adapter.getBasePath === 'function') {
    return adapter.getBasePath();
  }
  return undefined;
}

/**
 * Obsidian-native DOM factory using `createEl` helpers so the plugin stays compliant
 * with `obsidianmd/prefer-create-el`.
 */
const obsidianCreateEl: DomElementFactory = (parent, tag, opts) => {
  return parent.createEl(tag, {
    ...(opts?.className ? { cls: opts.className } : {}),
    ...(opts?.text !== undefined ? { text: opts.text } : {}),
    ...(opts?.attrs ? { attr: opts.attrs } : {}),
  });
};

interface ExternalBlobRequest {
  fsPath: string;
  mimeType: string;
  alt: string;
}

interface DesktopFsPromises {
  stat: (p: string) => Promise<{ isFile: () => boolean; size: number }>;
  readFile: (p: string) => Promise<Uint8Array>;
}

export class ExternalFileError extends Error {
  constructor(
    public readonly reason: 'missing' | 'too-large' | 'unsupported',
    message: string,
  ) {
    super(message);
  }
}

export async function readExternalFile(
  fsPath: string,
  maxBytes = MAX_EXTERNAL_IMAGE_BYTES,
): Promise<Uint8Array> {
  if (!Platform.isDesktopApp) {
    throw new ExternalFileError('unsupported', 'External local files are only supported on desktop.');
  }
  const win = window as unknown as {
    require?: (id: string) => { promises?: DesktopFsPromises };
  };
  if (typeof win.require !== 'function') {
    throw new ExternalFileError('unsupported', 'Desktop filesystem loader is unavailable.');
  }
  const fsMod = win.require('fs');
  const fsPromises = fsMod?.promises;
  if (!fsPromises?.stat || !fsPromises?.readFile) {
    throw new ExternalFileError('unsupported', 'Desktop fs.promises API is unavailable.');
  }

  const stats = await fsPromises.stat(fsPath);
  if (!stats.isFile()) {
    throw new ExternalFileError('missing', `Not a regular file: ${fsPath}`);
  }
  if (stats.size > maxBytes) {
    throw new ExternalFileError(
      'too-large',
      `File size ${stats.size} exceeds max ${maxBytes} bytes: ${fsPath}`,
    );
  }

  return await fsPromises.readFile(fsPath);
}

export class CarouselRenderChild extends MarkdownRenderChild {
  private readonly slides: ParsedSlide[];
  private readonly slideEls: HTMLElement[] = [];
  private readonly renderedSlideIndices = new Set<number>();
  private readonly blobUrls: string[] = [];
  private readonly externalRequestsBySlide = new Map<number, ExternalBlobRequest[]>();
  private readonly loop: boolean;
  private readonly showCaptions: boolean;
  private readonly showCounter: boolean;
  private readonly enableLightbox: boolean;
  private readonly maxDots: number;
  private readonly theme: string;
  private readonly hasThemeOverride: boolean;
  private readonly carouselKey: string;

  private activeIndex = 0;
  private disposed = false;

  private prevBtn: HTMLButtonElement | null = null;
  private nextBtn: HTMLButtonElement | null = null;
  private dotsContainer: HTMLElement | null = null;
  private captionEl: HTMLElement | null = null;
  private counterEl: HTMLElement | null = null;
  private expandBtn: HTMLButtonElement | null = null;

  private lightboxHandle: LightboxHandle | null = null;
  private detachKeyboard: (() => void) | null = null;
  private detachSwipe: (() => void) | null = null;

  constructor(
    containerEl: HTMLElement,
    private readonly app: App,
    source: string,
    private readonly sourcePath: string,
    private readonly settings: MarkdownCarouselSettings,
    private readonly stateStore: Map<string, number>,
    ordinal = 0,
    info?: string,
  ) {
    super(containerEl);

    const parsed = parseCarouselSource(source, info);
    this.slides = parsed.slides;
    this.loop = parsed.flags.loop ?? settings.loop;
    this.showCaptions = parsed.flags.showCaptions ?? settings.showCaptions;
    this.showCounter = settings.showCounter;
    this.enableLightbox = settings.enableLightbox;
    this.maxDots = Math.max(3, Math.trunc(settings.maxDots || 16));
    this.hasThemeOverride = Boolean(parsed.flags.theme);
    this.theme = parsed.flags.theme ?? settings.theme ?? 'auto';

    const fingerprint = computeCarouselFingerprint(source, ordinal);
    this.carouselKey = `${sourcePath}::${fingerprint}`;

    const saved = this.stateStore.get(this.carouselKey);
    const startIdx = saved !== undefined ? saved : (parsed.flags.startIndex ?? 0);
    this.activeIndex = clampIndex(startIdx, this.slides.length);
  }

  override onload(): void {
    this.renderShell();
  }

  override onunload(): void {
    this.disposed = true;
    this.detachKeyboard?.();
    this.detachKeyboard = null;
    this.detachSwipe?.();
    this.detachSwipe = null;
    this.closeLightbox();
    for (const url of this.blobUrls) {
      URL.revokeObjectURL(url);
    }
    this.blobUrls.length = 0;
  }

  private renderShell(): void {
    const root = this.containerEl;
    root.empty();
    root.addClass('mdc-carousel');
    root.setAttribute('role', 'region');
    root.setAttribute('aria-roledescription', 'carousel');
    root.setAttribute('tabindex', '0');
    root.setAttribute('data-mdc-carousel', '');
    root.setAttribute('data-mdc-id', this.carouselKey);
    root.setAttribute('data-mdc-slide-count', String(this.slides.length));
    if (this.hasThemeOverride) {
      root.setAttribute('data-mdc-theme-override', 'true');
    } else {
      root.removeAttribute('data-mdc-theme-override');
    }
    if (this.theme && this.theme !== 'auto') {
      root.setAttribute('data-mdc-theme', this.theme);
    } else {
      root.removeAttribute('data-mdc-theme');
    }
    root.style.setProperty('--mdc-max-height', sanitizeMaxHeight(this.settings.maxHeight));

    if (this.slides.length === 0) {
      const viewport = root.createDiv({ cls: 'mdc-viewport' });
      const empty = viewport.createDiv({ cls: 'mdc-empty' });
      empty.textContent = 'Empty carousel — add Markdown slides separated by <!-- slide -->.';
      return;
    }

    const header = root.createDiv({ cls: 'mdc-header' });
    this.prevBtn = header.createEl('button', {
      cls: 'mdc-nav-btn',
      text: 'Previous',
      attr: { type: 'button', 'aria-label': 'Previous slide', 'data-mdc-prev': '' },
    });
    this.dotsContainer = header.createDiv({
      cls: 'mdc-dots',
      attr: { role: 'tablist', 'aria-label': 'Slide pagination', 'data-mdc-dots': '' },
    });
    this.nextBtn = header.createEl('button', {
      cls: 'mdc-nav-btn',
      text: 'Next',
      attr: { type: 'button', 'aria-label': 'Next slide', 'data-mdc-next': '' },
    });

    const viewport = root.createDiv({ cls: 'mdc-viewport' });
    this.slides.forEach((slide, idx) => {
      const slideClasses = slide.isSingleImage
        ? 'mdc-slide mdc-slide-image mdc-slide-render-host'
        : 'mdc-slide mdc-slide-rich mdc-slide-render-host';
      const slideEl = viewport.createDiv({
        cls: slideClasses,
        attr: {
          role: 'group',
          'aria-roledescription': 'slide',
          'aria-label': `Slide ${idx + 1} of ${this.slides.length}`,
          'data-mdc-slide': String(idx),
          ...(slide.caption ? { 'data-mdc-caption': slide.caption } : {}),
        },
      });
      slideEl.hidden = idx !== this.activeIndex;
      this.slideEls.push(slideEl);
    });

    if (this.showCaptions || this.showCounter || this.enableLightbox) {
      const footer = root.createDiv({ cls: 'mdc-footer' });
      this.captionEl = footer.createSpan({
        cls: 'mdc-caption',
        attr: { dir: 'auto', 'data-mdc-caption-display': '' },
      });
      const meta = footer.createDiv({ cls: 'mdc-meta' });
      if (this.showCounter) {
        this.counterEl = meta.createSpan({
          cls: 'mdc-counter',
          attr: { 'data-mdc-counter': '' },
        });
      }
      if (this.enableLightbox) {
        this.expandBtn = meta.createEl('button', {
          cls: 'mdc-expand-btn',
          text: '⤢',
          attr: {
            type: 'button',
            'aria-label': 'Open slide image in lightbox',
            title: 'Expand image',
            'data-mdc-expand': '',
          },
        });
      }
    }

    this.prevBtn.addEventListener('click', (event: MouseEvent) => {
      event.stopPropagation();
      this.setSlide(prevIndex(this.activeIndex, this.slides.length, this.loop));
    });
    this.nextBtn.addEventListener('click', (event: MouseEvent) => {
      event.stopPropagation();
      this.setSlide(nextIndex(this.activeIndex, this.slides.length, this.loop));
    });
    this.expandBtn?.addEventListener('click', (event: MouseEvent) => {
      event.stopPropagation();
      this.openLightbox(this.activeIndex);
    });

    this.detachKeyboard = attachScopedKeyboardHandler(root, {
      onPrev: () => this.setSlide(prevIndex(this.activeIndex, this.slides.length, this.loop)),
      onNext: () => this.setSlide(nextIndex(this.activeIndex, this.slides.length, this.loop)),
      onFirst: () => this.setSlide(0),
      onLast: () => this.setSlide(this.slides.length - 1),
      onExpand: this.enableLightbox ? () => this.openLightbox(this.activeIndex) : undefined,
      isBlocked: () => this.lightboxHandle !== null,
    });

    this.detachSwipe = attachSwipeHandler(
      viewport,
      () => this.setSlide(nextIndex(this.activeIndex, this.slides.length, this.loop)),
      () => this.setSlide(prevIndex(this.activeIndex, this.slides.length, this.loop)),
      { stopPropagationOnSwipe: true },
    );

    this.setSlide(this.activeIndex);
  }

  private renderDots(): void {
    if (!this.dotsContainer) {
      return;
    }
    renderPaginationDots(
      this.dotsContainer,
      this.slides.length,
      this.activeIndex,
      this.maxDots,
      (idx) => this.slides[idx]?.caption ?? '',
      {
        createEl: obsidianCreateEl,
        onSelect: (idx) => this.setSlide(idx),
      },
    );
  }

  private ensureSlideRendered(idx: number): void {
    if (idx < 0 || idx >= this.slides.length || this.renderedSlideIndices.has(idx)) {
      return;
    }
    const slide = this.slides[idx];
    const slideEl = this.slideEls[idx];
    if (!slide || !slideEl) {
      return;
    }
    this.renderedSlideIndices.add(idx);

    const vaultBasePath = getVaultBasePath(this.app);

    // Fast & safe path for single-image external local slides:
    // Never pass `#fragment` placeholders into MarkdownRenderer (Obsidian treats them as note embeds!).
    if (slide.isSingleImage && slide.imageTarget && slide.imageKind === 'markdown') {
      const resolved = resolveObsidianImageTarget(slide.imageTarget, {
        vaultBasePath,
        isDesktopApp: Platform.isDesktopApp,
        resolveExternalLocalImages: this.settings.resolveExternalLocalImages,
      });

      if (resolved.action === 'external-blob' && resolved.externalFsPath && resolved.mimeType) {
        void this.renderSingleExternalImage(slideEl, idx, {
          fsPath: resolved.externalFsPath,
          mimeType: resolved.mimeType,
          alt: slide.caption,
        });
        return;
      }

      if (resolved.action === 'skip') {
        const reason = !Platform.isDesktopApp
          ? 'mobile-external'
          : !this.settings.resolveExternalLocalImages
            ? 'disabled'
            : 'unsupported';
        renderUnresolvedCard(slideEl, reason, slide.imageTarget, {
          createEl: obsidianCreateEl,
          replaceContent: true,
        });
        return;
      }
    }

    const externalRequests: ExternalBlobRequest[] = [];

    const preparedMd = rewriteMarkdownImageTargets(slide.content, (match) => {
      const resolved = resolveObsidianImageTarget(match.rawTarget, {
        vaultBasePath,
        isDesktopApp: Platform.isDesktopApp,
        resolveExternalLocalImages: this.settings.resolveExternalLocalImages,
      });
      if (resolved.action === 'vault-relative' && resolved.vaultRelativePath) {
        return resolved.vaultRelativePath;
      }
      if (resolved.action === 'external-blob' && resolved.externalFsPath && resolved.mimeType) {
        externalRequests.push({
          fsPath: resolved.externalFsPath,
          mimeType: resolved.mimeType,
          alt: match.alt,
        });
        return TRANSPARENT_PIXEL_DATA_URI;
      }
      return null;
    });

    if (externalRequests.length > 0) {
      this.externalRequestsBySlide.set(idx, externalRequests);
    }

    void MarkdownRenderer.render(this.app, preparedMd, slideEl, this.sourcePath, this).then(() => {
      if (this.disposed) {
        return;
      }
      this.bindSlideImages(slideEl, idx);
      void this.hydrateExternalBlobs(slideEl, idx);
      if (idx === this.activeIndex) {
        this.syncExpandVisibility();
      }
    });
  }

  private async renderSingleExternalImage(
    slideEl: HTMLElement,
    idx: number,
    req: ExternalBlobRequest,
  ): Promise<void> {
    if (!Platform.isDesktopApp) {
      return;
    }
    try {
      const buffer = await readExternalFile(req.fsPath);
      if (this.disposed) {
        return;
      }
      const blob = new Blob([buffer as BlobPart], { type: req.mimeType });
      const objectUrl = URL.createObjectURL(blob);
      this.blobUrls.push(objectUrl);

      slideEl.empty();
      const p = slideEl.createEl('p');
      p.createEl('img', {
        attr: {
          src: objectUrl,
          alt: req.alt,
          decoding: 'async',
        },
      });
      this.bindSlideImages(slideEl, idx);
    } catch (error) {
      if (!this.disposed) {
        const reason = error instanceof ExternalFileError ? error.reason : 'missing';
        renderUnresolvedCard(slideEl, reason, req.fsPath, {
          createEl: obsidianCreateEl,
          replaceContent: true,
        });
      }
    } finally {
      if (!this.disposed && idx === this.activeIndex) {
        this.syncExpandVisibility();
      }
    }
  }

  private bindSlideImages(slideEl: HTMLElement, idx: number): void {
    if (!this.enableLightbox) {
      return;
    }
    slideEl.querySelectorAll('img').forEach((img) => {
      img.addEventListener('click', (event) => {
        event.stopPropagation();
        this.openLightbox(idx);
      });
    });
  }

  private async hydrateExternalBlobs(slideEl: HTMLElement, idx: number): Promise<void> {
    const requests = this.externalRequestsBySlide.get(idx);
    if (!requests || requests.length === 0 || !Platform.isDesktopApp) {
      return;
    }

    const placeholders = Array.from(
      slideEl.querySelectorAll<HTMLImageElement>(`img[src="${TRANSPARENT_PIXEL_DATA_URI}"]`),
    );

    for (let i = 0; i < requests.length; i += 1) {
      const req = requests[i];
      if (!req || this.disposed) {
        return;
      }
      const img = placeholders[i];
      try {
        const buffer = await readExternalFile(req.fsPath);
        if (this.disposed) {
          return;
        }
        const blob = new Blob([buffer as BlobPart], { type: req.mimeType });
        const objectUrl = URL.createObjectURL(blob);
        this.blobUrls.push(objectUrl);
        if (img) {
          img.src = objectUrl;
        }
      } catch (error) {
        if (img) {
          img.classList.add('mdc-hidden-img');
          const reason = error instanceof ExternalFileError ? error.reason : 'missing';
          renderUnresolvedCard(slideEl, reason, req.fsPath, {
            createEl: obsidianCreateEl,
          });
        }
      }
    }
  }

  private syncExpandVisibility(): void {
    if (!this.expandBtn) {
      return;
    }
    const activeSlideEl = this.slideEls[this.activeIndex];
    const hasImage = Boolean(
      activeSlideEl?.querySelector('img') && !activeSlideEl?.querySelector('.mdc-unresolved'),
    );
    this.expandBtn.hidden = !this.enableLightbox || !hasImage;
  }

  public setSlide(newIndex: number): void {
    const total = this.slides.length;
    if (total === 0) {
      return;
    }
    this.activeIndex = clampIndex(newIndex, total);
    this.stateStore.set(this.carouselKey, this.activeIndex);

    this.slideEls.forEach((slideEl, idx) => {
      const isActive = idx === this.activeIndex;
      slideEl.hidden = !isActive;
      slideEl.setAttribute('data-active', isActive ? 'true' : 'false');
    });

    if (this.prevBtn) {
      this.prevBtn.disabled = total <= 1 || (!this.loop && this.activeIndex === 0);
    }
    if (this.nextBtn) {
      this.nextBtn.disabled = total <= 1 || (!this.loop && this.activeIndex === total - 1);
    }
    if (this.captionEl && this.showCaptions) {
      this.captionEl.textContent = this.slides[this.activeIndex]?.caption ?? '';
    }
    if (this.counterEl && this.showCounter) {
      this.counterEl.textContent = `${this.activeIndex + 1} / ${total}`;
    }

    this.renderDots();
    this.ensureSlideRendered(this.activeIndex);
    this.ensureSlideRendered(this.activeIndex - 1);
    this.ensureSlideRendered(this.activeIndex + 1);
    this.syncExpandVisibility();
  }

  public openLightbox(startIndex: number): void {
    this.closeLightbox();
    this.lightboxHandle = openCarouselLightbox({
      slides: this.slideEls,
      startIndex,
      loop: this.loop,
      onSync: (idx) => this.setSlide(idx),
      getCaption: (_slide, _img) => this.slides[this.activeIndex]?.caption ?? '',
      createEl: obsidianCreateEl,
      onClose: () => {
        this.lightboxHandle = null;
      },
    });
  }

  public closeLightbox(): void {
    this.lightboxHandle?.close();
    this.lightboxHandle = null;
  }

  public getActiveIndex(): number {
    return this.activeIndex;
  }

  public trackBlobUrl(url: string): void {
    this.blobUrls.push(url);
  }
}
