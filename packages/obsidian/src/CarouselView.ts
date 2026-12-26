import {
  App,
  MarkdownRenderChild,
  MarkdownRenderer,
  Platform,
} from 'obsidian';
import {
  clampIndex,
  computeCarouselFingerprint,
  getDotWindow,
  nextIndex,
  parseCarouselSource,
  prevIndex,
  rewriteMarkdownImageTargets,
  type ParsedSlide,
} from '@markdown-carousel/core';
import { resolveObsidianImageTarget } from './pathResolver.js';
import type { MarkdownCarouselSettings } from './settings.js';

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

interface ExternalBlobRequest {
  fsPath: string;
  mimeType: string;
  alt: string;
}

const TRANSPARENT_PIXEL_DATA_URI =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

async function readExternalFile(fsPath: string): Promise<Uint8Array> {
  if (!Platform.isDesktopApp) {
    throw new Error('External local files are only supported on desktop.');
  }
  const win = window as unknown as {
    require?: (id: string) => { promises?: { readFile: (p: string) => Promise<Uint8Array> } };
  };
  if (typeof win.require !== 'function') {
    throw new Error('Desktop filesystem loader is unavailable.');
  }
  const fsMod = win.require('fs');
  if (!fsMod?.promises?.readFile) {
    throw new Error('Desktop fs.promises.readFile is unavailable.');
  }
  return await fsMod.promises.readFile(fsPath);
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

  private lightboxOverlay: HTMLElement | null = null;
  private lightboxCleanup: (() => void) | null = null;
  private pointerStartX: number | null = null;
  private pointerStartY: number | null = null;

  constructor(
    containerEl: HTMLElement,
    private readonly app: App,
    source: string,
    private readonly sourcePath: string,
    private readonly settings: MarkdownCarouselSettings,
    private readonly stateStore: Map<string, number>,
    private readonly ordinal = 0,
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

    // Header: Previous | Dots | Next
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

    // Viewport
    const viewport = root.createDiv({ cls: 'mdc-viewport' });
    this.slides.forEach((slide, idx) => {
      const slideClasses = slide.isSingleImage
        ? 'mdc-slide mdc-slide-image'
        : 'mdc-slide mdc-slide-rich';
      const slideEl = viewport.createDiv({
        cls: `${slideClasses} mdc-slide-render-host`,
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

    // Footer: Caption | Counter + Expand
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

    // Bind controls with stopPropagation to preserve Obsidian Live Preview cursor state.
    const onPrev = (event: MouseEvent): void => {
      event.stopPropagation();
      this.setSlide(prevIndex(this.activeIndex, this.slides.length, this.loop));
    };
    const onNext = (event: MouseEvent): void => {
      event.stopPropagation();
      this.setSlide(nextIndex(this.activeIndex, this.slides.length, this.loop));
    };
    const onExpand = (event: MouseEvent): void => {
      event.stopPropagation();
      this.openLightbox(this.activeIndex);
    };

    this.prevBtn.addEventListener('click', onPrev);
    this.nextBtn.addEventListener('click', onNext);
    this.expandBtn?.addEventListener('click', onExpand);

    const onKeyDown = (event: KeyboardEvent): void => {
      if (this.lightboxOverlay) {
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        this.setSlide(prevIndex(this.activeIndex, this.slides.length, this.loop));
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        this.setSlide(nextIndex(this.activeIndex, this.slides.length, this.loop));
      } else if (event.key === 'Home') {
        event.preventDefault();
        this.setSlide(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        this.setSlide(this.slides.length - 1);
      }
    };
    root.addEventListener('keydown', onKeyDown);

    const onPointerDown = (event: PointerEvent): void => {
      this.pointerStartX = event.clientX;
      this.pointerStartY = event.clientY;
    };
    const onPointerUp = (event: PointerEvent): void => {
      if (this.pointerStartX === null || this.pointerStartY === null) {
        return;
      }
      const dx = event.clientX - this.pointerStartX;
      const dy = event.clientY - this.pointerStartY;
      this.pointerStartX = null;
      this.pointerStartY = null;
      if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        if (dx < 0) {
          this.setSlide(nextIndex(this.activeIndex, this.slides.length, this.loop));
        } else {
          this.setSlide(prevIndex(this.activeIndex, this.slides.length, this.loop));
        }
      }
    };
    viewport.addEventListener('pointerdown', onPointerDown);
    viewport.addEventListener('pointerup', onPointerUp);

    this.setSlide(this.activeIndex);
  }

  private renderDots(): void {
    const container = this.dotsContainer;
    if (!container) {
      return;
    }
    container.empty();

    const total = this.slides.length;
    const dotWindow = getDotWindow(total, this.activeIndex, this.maxDots);

    if (dotWindow.hasLeadingOverflow) {
      container.createSpan({
        cls: 'mdc-dot-ellipsis',
        text: '…',
        attr: { 'aria-hidden': 'true' },
      });
    }

    for (const dotIdx of dotWindow.indices) {
      const isActive = dotIdx === this.activeIndex;
      const slideCaption = this.slides[dotIdx]?.caption ?? '';
      const dot = container.createEl('button', {
        cls: isActive ? 'mdc-dot mdc-dot-active' : 'mdc-dot',
        attr: {
          type: 'button',
          'data-mdc-dot': String(dotIdx),
          'aria-label': `Go to slide ${dotIdx + 1} of ${total}`,
          title: slideCaption ? `Slide ${dotIdx + 1}: ${slideCaption}` : `Slide ${dotIdx + 1}`,
          ...(isActive ? { 'aria-current': 'true' } : {}),
        },
      });
      dot.addEventListener('click', (event) => {
        event.stopPropagation();
        this.setSlide(dotIdx);
      });
    }

    if (dotWindow.hasTrailingOverflow) {
      container.createSpan({
        cls: 'mdc-dot-ellipsis',
        text: '…',
        attr: { 'aria-hidden': 'true' },
      });
    }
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
    // Read the file into a Blob URL and mount <img> directly without ever passing a
    // `#fragment` placeholder to MarkdownRenderer (which Obsidian treats as a note embed!).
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
        this.renderUnresolvedCard(slideEl, slide.imageTarget, 'External local image skipped (disabled or unsupported).');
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
        // Safe inert data URI (never triggers Obsidian internal note embeds).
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

  private renderUnresolvedCard(slideEl: HTMLElement, filePath: string, hint?: string): void {
    slideEl.empty();
    const card = slideEl.createDiv({ cls: 'mdc-unresolved' });
    card.createDiv({ cls: 'mdc-unresolved-title', text: 'Local image not found' });
    card.createDiv({ cls: 'mdc-unresolved-path', text: filePath });
    if (hint) {
      card.createDiv({ cls: 'mdc-unresolved-hint', text: hint });
    }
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
      if (idx === this.activeIndex) {
        this.syncExpandVisibility();
      }
    } catch {
      if (!this.disposed) {
        this.renderUnresolvedCard(slideEl, req.fsPath, 'Verify the file path exists on disk.');
        if (idx === this.activeIndex) {
          this.syncExpandVisibility();
        }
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
      } catch {
        if (img) {
          img.classList.add('mdc-hidden-img');
          const card = slideEl.createDiv({ cls: 'mdc-unresolved' });
          card.createDiv({ cls: 'mdc-unresolved-title', text: 'Local image not found' });
          card.createDiv({ cls: 'mdc-unresolved-path', text: req.fsPath });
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
    const slideEl = this.slideEls[startIndex];
    const img = slideEl?.querySelector('img');
    if (!img) {
      return;
    }

    const total = this.slides.length;
    let current = startIndex;
    let zoomed = false;

    const overlay = document.createElement('div');
    overlay.className = 'mdc-lightbox';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Image lightbox');
    overlay.tabIndex = -1;

    const bar = document.createElement('div');
    bar.className = 'mdc-lightbox-bar';

    const captionEl = document.createElement('span');
    captionEl.className = 'mdc-lightbox-caption';
    captionEl.dir = 'auto';

    const actions = document.createElement('div');
    actions.className = 'mdc-lightbox-actions';

    const counterEl = document.createElement('span');
    counterEl.className = 'mdc-lightbox-counter';

    const zoomBtn = document.createElement('button');
    zoomBtn.type = 'button';
    zoomBtn.className = 'mdc-lightbox-btn';
    zoomBtn.textContent = '100%';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'mdc-lightbox-btn';
    closeBtn.textContent = 'Close';

    actions.append(counterEl, zoomBtn, closeBtn);
    bar.append(captionEl, actions);

    const stage = document.createElement('div');
    stage.className = 'mdc-lightbox-stage';
    const imgEl = document.createElement('img');
    imgEl.className = 'mdc-lightbox-img';
    stage.appendChild(imgEl);

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'mdc-lightbox-btn mdc-lightbox-nav mdc-lightbox-prev';
    prevBtn.textContent = '‹';

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'mdc-lightbox-btn mdc-lightbox-nav mdc-lightbox-next';
    nextBtn.textContent = '›';

    overlay.append(bar, stage, prevBtn, nextBtn);
    document.body.appendChild(overlay);
    this.lightboxOverlay = overlay;

    const update = (nextIdx: number): void => {
      current = clampIndex(nextIdx, total);
      this.setSlide(current);
      const activeImg = this.slideEls[current]?.querySelector('img');
      if (activeImg) {
        imgEl.src = activeImg.currentSrc || activeImg.src;
        imgEl.alt = activeImg.alt || '';
      }
      captionEl.textContent = this.slides[current]?.caption ?? '';
      counterEl.textContent = `${current + 1} / ${total}`;
      prevBtn.disabled = total <= 1 || (!this.loop && current === 0);
      nextBtn.disabled = total <= 1 || (!this.loop && current === total - 1);
    };

    const toggleZoom = (): void => {
      zoomed = !zoomed;
      overlay.classList.toggle('mdc-lightbox-zoomed', zoomed);
      zoomBtn.textContent = zoomed ? 'Fit' : '100%';
    };

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.closeLightbox();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        update(prevIndex(current, total, this.loop));
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        update(nextIndex(current, total, this.loop));
      }
    };

    const onClick = (event: MouseEvent): void => {
      if (event.target === stage || event.target === overlay) {
        this.closeLightbox();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    overlay.addEventListener('click', onClick);
    closeBtn.addEventListener('click', () => this.closeLightbox());
    zoomBtn.addEventListener('click', toggleZoom);
    imgEl.addEventListener('click', toggleZoom);
    prevBtn.addEventListener('click', () => update(prevIndex(current, total, this.loop)));
    nextBtn.addEventListener('click', () => update(nextIndex(current, total, this.loop)));

    this.lightboxCleanup = () => {
      document.removeEventListener('keydown', onKeyDown);
      overlay.removeEventListener('click', onClick);
    };

    update(startIndex);
    overlay.focus();
  }

  public closeLightbox(): void {
    this.lightboxCleanup?.();
    this.lightboxCleanup = null;
    this.lightboxOverlay?.remove();
    this.lightboxOverlay = null;
  }

  public getActiveIndex(): number {
    return this.activeIndex;
  }

  public trackBlobUrl(url: string): void {
    this.blobUrls.push(url);
  }
}
