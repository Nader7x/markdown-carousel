import { type App, MarkdownRenderChild, MarkdownRenderer, Platform } from 'obsidian';
import {
  type AutoplayHandle,
  attachAutoplayController,
  attachCompareSlider,
  attachScopedKeyboardHandler,
  attachSwipeHandler,
  type BoundedSlideStateStore,
  clampIndex,
  computeCarouselFingerprint,
  formatSlideCounter,
  getEffectivePageSize,
  nextIndex,
  openCarouselLightbox,
  parseCarouselSource,
  pauseInactiveVideos,
  prevIndex,
  renderPaginationDots,
  renderThumbnailStrip,
  renderUnresolvedCard,
  rewriteMarkdownImageTargets,
  sanitizeCarouselHeight,
  type DomElementFactory,
  type LightboxHandle,
  type ParsedSlide,
} from '@markdown-carousel/core';
import { resolveObsidianImageTarget } from './pathResolver.js';
import type { MarkdownCarouselSettings } from './settings.js';

export const MAX_EXTERNAL_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_EXTERNAL_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

const TRANSPARENT_PIXEL_DATA_URI =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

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
    throw new ExternalFileError(
      'unsupported',
      'External local files are only supported on desktop.',
    );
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
  private readonly showFilmstrip: boolean;
  private readonly layout: string;
  private readonly fit: string;
  private readonly compare: boolean;
  private readonly heightOverride: string | undefined;
  private readonly autoplayMs: number;
  private readonly maxDots: number;
  private readonly theme: string;
  private readonly hasThemeOverride: boolean;
  private readonly carouselKey: string;
  private readonly fingerprint: string;

  private activeIndex = 0;
  private disposed = false;

  private prevBtn: HTMLButtonElement | null = null;
  private nextBtn: HTMLButtonElement | null = null;
  private dotsContainer: HTMLElement | null = null;
  private viewportEl: HTMLElement | null = null;
  private gridEl: HTMLElement | null = null;
  private filmstripEl: HTMLElement | null = null;
  private captionEl: HTMLElement | null = null;
  private counterEl: HTMLElement | null = null;
  private expandBtn: HTMLButtonElement | null = null;
  private autoplayBtn: HTMLButtonElement | null = null;

  private lightboxHandle: LightboxHandle | null = null;
  private detachKeyboard: (() => void) | null = null;
  private detachSwipe: (() => void) | null = null;
  private detachCompare: (() => void) | null = null;
  private autoplayHandle: AutoplayHandle | null = null;

  constructor(
    containerEl: HTMLElement,
    private readonly app: App,
    source: string,
    private readonly sourcePath: string,
    private readonly settings: MarkdownCarouselSettings,
    private readonly stateStore: Map<string, number>,
    ordinal = 0,
    info?: string,
    private readonly persistedStore?: BoundedSlideStateStore,
    private readonly onPersist?: () => void,
  ) {
    super(containerEl);

    const parsed = parseCarouselSource(source, info);
    this.slides = parsed.slides;
    this.loop = parsed.flags.loop ?? settings.loop;
    this.showCaptions = parsed.flags.showCaptions ?? settings.showCaptions;
    this.showCounter = settings.showCounter;
    this.enableLightbox = settings.enableLightbox;
    this.showFilmstrip = parsed.flags.showFilmstrip ?? settings.showFilmstrip;
    this.layout = parsed.flags.layout ?? 'single';
    this.fit = parsed.flags.fit ?? 'contain';
    this.compare = parsed.flags.compare === true;
    this.heightOverride = parsed.flags.height;
    this.autoplayMs = parsed.flags.autoplaySeconds
      ? Math.round(parsed.flags.autoplaySeconds * 1000)
      : 0;
    this.maxDots = Math.max(3, Math.trunc(settings.maxDots || 16));
    this.hasThemeOverride = Boolean(parsed.flags.theme);
    this.theme = parsed.flags.theme ?? settings.theme ?? 'auto';

    this.fingerprint = computeCarouselFingerprint(source, ordinal);
    this.carouselKey = `${sourcePath}::${this.fingerprint}`;

    const sessionSaved = this.stateStore.get(this.carouselKey);
    const persistedSaved =
      sessionSaved === undefined && this.settings.rememberSlidePosition
        ? this.persistedStore?.get(this.carouselKey)
        : undefined;
    const startIdx = sessionSaved ?? persistedSaved ?? parsed.flags.startIndex ?? 0;
    this.activeIndex = clampIndex(startIdx, this.slides.length);
  }

  override onload(): void {
    this.renderShell();
  }

  override onunload(): void {
    this.disposed = true;
    this.autoplayHandle?.destroy();
    this.autoplayHandle = null;
    this.detachCompare?.();
    this.detachCompare = null;
    this.detachKeyboard?.();
    this.detachKeyboard = null;
    this.detachSwipe?.();
    this.detachSwipe = null;
    this.closeLightbox();
    pauseInactiveVideos(this.slideEls, []);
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
    if (this.layout === '2up') {
      root.setAttribute('data-mdc-layout', '2up');
    } else {
      root.removeAttribute('data-mdc-layout');
    }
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
    if (this.fit === 'cover') {
      root.setAttribute('data-mdc-fit', 'cover');
    } else {
      root.removeAttribute('data-mdc-fit');
    }
    root.style.setProperty(
      '--mdc-max-height',
      sanitizeCarouselHeight(this.heightOverride ?? this.settings.maxHeight),
    );

    if (this.slides.length === 0) {
      const viewport = root.createDiv({ cls: 'mdc-viewport' });
      const empty = viewport.createDiv({ cls: 'mdc-empty' });
      empty.textContent = 'Empty carousel — add Markdown slides separated by <!-- slide -->.';
      return;
    }

    // Interactive Before/After split compare mode (when compare flag is set on 2 image slides).
    const isCompareMode =
      this.compare &&
      this.slides.length === 2 &&
      Boolean(this.slides[0]?.isSingleImage && this.slides[1]?.isSingleImage);
    if (isCompareMode && this.slides[0] && this.slides[1]) {
      this.renderCompareMode(root, this.slides[0], this.slides[1]);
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
    this.viewportEl = viewport;

    this.slides.forEach((slide, idx) => {
      const slideClasses = slide.isSingleImage
        ? 'mdc-slide mdc-slide-image mdc-slide-render-host'
        : 'mdc-slide mdc-slide-rich mdc-slide-render-host';
      // Use aria-labelledby with visually hidden text so Obsidian does NOT render
      // its native floating blue `aria-label` tooltip over the entire slide image.
      const labelId = `${this.fingerprint}-sl-${idx}`;
      const slideEl = viewport.createDiv({
        cls: slideClasses,
        attr: {
          role: 'group',
          'aria-roledescription': 'slide',
          'aria-labelledby': labelId,
          'data-mdc-slide': String(idx),
          ...(slide.caption ? { 'data-mdc-caption': slide.caption } : {}),
        },
      });
      slideEl.createSpan({
        cls: 'mdc-sr-only',
        text: `Slide ${idx + 1} of ${this.slides.length}`,
        attr: { id: labelId },
      });
      slideEl.hidden = idx !== this.activeIndex;
      this.slideEls.push(slideEl);
    });

    this.gridEl = root.createDiv({
      cls: 'mdc-overview-grid',
      attr: { 'data-mdc-grid': '' },
    });
    this.gridEl.hidden = true;

    this.filmstripEl = root.createDiv({
      cls: 'mdc-filmstrip',
      attr: { 'data-mdc-filmstrip': '' },
    });
    this.filmstripEl.hidden = !this.showFilmstrip;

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
      if (this.autoplayMs >= 1000 && this.slides.length > 1) {
        this.autoplayBtn = meta.createEl('button', {
          cls: 'mdc-expand-btn',
          text: '⏸',
          attr: {
            type: 'button',
            'aria-label': 'Pause autoplay',
            title: 'Toggle autoplay',
            'data-mdc-autoplay-toggle': '',
          },
        });
      }
      if (this.slides.length > 1) {
        const gridBtn = meta.createEl('button', {
          cls: 'mdc-expand-btn',
          text: '⊞',
          attr: {
            type: 'button',
            'aria-label': 'Toggle overview grid (G)',
            title: 'Overview grid (G)',
            'data-mdc-grid-toggle': '',
          },
        });
        gridBtn.addEventListener('click', (event: MouseEvent) => {
          event.stopPropagation();
          this.toggleOverviewGrid();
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
      this.step(-1);
    });
    this.nextBtn.addEventListener('click', (event: MouseEvent) => {
      event.stopPropagation();
      this.step(1);
    });
    this.expandBtn?.addEventListener('click', (event: MouseEvent) => {
      event.stopPropagation();
      this.openLightbox(this.activeIndex);
    });

    this.detachKeyboard = attachScopedKeyboardHandler(root, {
      onPrev: () => this.step(-1),
      onNext: () => this.step(1),
      onFirst: () => this.setSlide(0),
      onLast: () => this.setSlide(this.slides.length - 1),
      onToggleGrid: () => this.toggleOverviewGrid(),
      onEscape: () => this.toggleOverviewGrid(false),
      onExpand: this.enableLightbox ? () => this.openLightbox(this.activeIndex) : undefined,
      isBlocked: () => this.lightboxHandle !== null,
    });

    this.detachSwipe = attachSwipeHandler(
      viewport,
      () => this.step(1),
      () => this.step(-1),
      { stopPropagationOnSwipe: true },
    );

    if (this.autoplayMs >= 1000 && this.slides.length > 1) {
      this.autoplayHandle = attachAutoplayController(
        root,
        this.autoplayMs,
        () => this.step(1),
        this.autoplayBtn,
      );
    }

    this.setSlide(this.activeIndex);
  }

  private renderCompareMode(root: HTMLElement, before: ParsedSlide, after: ParsedSlide): void {
    root.setAttribute('data-mdc-compare', 'true');
    const viewport = root.createDiv({ cls: 'mdc-viewport' });
    const compareEl = viewport.createDiv({
      cls: 'mdc-compare',
      attr: { 'data-mdc-compare-container': '' },
    });

    const mountLayer = (slide: ParsedSlide, cls: string, fallbackLabel: string): void => {
      const layer = compareEl.createDiv({ cls: `mdc-compare-layer ${cls}` });
      const img = layer.createEl('img', {
        cls: 'mdc-compare-img',
        attr: { alt: slide.caption || fallbackLabel, decoding: 'async' },
      });
      layer.createSpan({
        cls: `mdc-compare-badge ${cls === 'mdc-compare-after' ? 'mdc-compare-badge-after' : 'mdc-compare-badge-before'}`,
        text: slide.caption || fallbackLabel,
        attr: { dir: 'auto' },
      });

      const target = slide.imageTarget ?? '';
      const vaultBasePath = getVaultBasePath(this.app);
      const resolved = resolveObsidianImageTarget(target, {
        vaultBasePath,
        isDesktopApp: Platform.isDesktopApp,
        resolveExternalLocalImages: this.settings.resolveExternalLocalImages,
      });

      if (resolved.action === 'external-blob' && resolved.externalFsPath && resolved.mimeType) {
        void readExternalFile(resolved.externalFsPath)
          .then((buf) => {
            if (this.disposed) {
              return;
            }
            const url = URL.createObjectURL(
              new Blob([buf as BlobPart], { type: resolved.mimeType }),
            );
            this.blobUrls.push(url);
            img.src = url;
          })
          .catch(() => {
            if (!this.disposed) {
              img.classList.add('mdc-hidden-img');
            }
          });
      } else {
        const rel = resolved.vaultRelativePath ?? target;
        const adapter = this.app.vault.adapter as { getResourcePath?: (p: string) => string };
        img.src =
          typeof adapter.getResourcePath === 'function' ? adapter.getResourcePath(rel) : rel;
      }
    };

    mountLayer(before, 'mdc-compare-before', 'Before');
    mountLayer(after, 'mdc-compare-after', 'After');

    compareEl.createDiv({
      cls: 'mdc-compare-handle',
      attr: {
        'data-mdc-compare-handle': '',
        role: 'slider',
        tabindex: '0',
        'aria-label': 'Before and after split slider',
        'aria-valuemin': '0',
        'aria-valuemax': '100',
        'aria-valuenow': '50',
      },
    });

    if (this.showCaptions) {
      const footer = root.createDiv({ cls: 'mdc-footer' });
      footer.createSpan({
        cls: 'mdc-caption',
        text: `${before.caption || 'Before'} ↔ ${after.caption || 'After'}`,
        attr: { dir: 'auto' },
      });
    }

    this.detachCompare = attachCompareSlider(compareEl);
  }

  private getPageSize(): 1 | 2 {
    return getEffectivePageSize(this.containerEl, this.layout);
  }

  private step(dir: 1 | -1): void {
    const total = this.slides.length;
    if (this.getPageSize() === 2) {
      const target = dir === 1 ? this.activeIndex + 2 : this.activeIndex - 2;
      if (dir === 1 && target >= total) {
        this.setSlide(this.loop ? 0 : Math.max(0, total - 2));
      } else if (dir === -1 && target < 0) {
        this.setSlide(this.loop ? Math.max(0, total - 2) : 0);
      } else {
        this.setSlide(target);
      }
      return;
    }
    this.setSlide(
      dir === 1
        ? nextIndex(this.activeIndex, total, this.loop)
        : prevIndex(this.activeIndex, total, this.loop),
    );
  }

  private refreshOverviewGrid(): void {
    if (!this.gridEl || this.gridEl.hidden) {
      return;
    }
    renderThumbnailStrip(
      this.gridEl,
      this.slideEls,
      this.activeIndex,
      (idx) => this.slides[idx]?.caption ?? '',
      {
        mode: 'grid',
        createEl: obsidianCreateEl,
        onSelect: (idx) => {
          this.setSlide(idx);
          this.toggleOverviewGrid(false);
        },
      },
    );
  }

  public toggleOverviewGrid(forceState?: boolean): void {
    if (!this.gridEl || !this.viewportEl) {
      return;
    }
    const show = forceState ?? this.gridEl.hidden;
    this.gridEl.hidden = !show;
    this.viewportEl.hidden = show;
    if (show) {
      for (let i = 0; i < this.slides.length; i += 1) {
        this.ensureSlideRendered(i);
      }
      this.refreshOverviewGrid();
    }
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

  private renderFilmstrip(): void {
    if (!this.filmstripEl || !this.showFilmstrip) {
      return;
    }
    this.filmstripEl.hidden = false;
    renderThumbnailStrip(
      this.filmstripEl,
      this.slideEls,
      this.activeIndex,
      (idx) => this.slides[idx]?.caption ?? '',
      {
        mode: 'filmstrip',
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

    // Single video slide (.mp4, .webm, .mov) with native streaming / capped Blob URL.
    if (slide.isSingleVideo && slide.videoTarget) {
      const resolved = resolveObsidianImageTarget(slide.videoTarget, {
        vaultBasePath,
        isDesktopApp: Platform.isDesktopApp,
        resolveExternalLocalImages: this.settings.resolveExternalLocalImages,
      });

      if (resolved.action === 'external-blob' && resolved.externalFsPath && resolved.mimeType) {
        void this.renderSingleExternalVideo(slideEl, idx, {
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
        renderUnresolvedCard(slideEl, reason, slide.videoTarget, {
          createEl: obsidianCreateEl,
          replaceContent: true,
        });
        return;
      }

      const rel = resolved.vaultRelativePath ?? slide.videoTarget;
      const adapter = this.app.vault.adapter as { getResourcePath?: (p: string) => string };
      const videoSrc =
        resolved.action === 'passthrough'
          ? rel
          : typeof adapter.getResourcePath === 'function'
            ? adapter.getResourcePath(rel)
            : rel;

      slideEl.empty();
      const labelId = `${this.fingerprint}-sl-${idx}`;
      slideEl.createSpan({
        cls: 'mdc-sr-only',
        text: `Slide ${idx + 1} of ${this.slides.length}`,
        attr: { id: labelId },
      });
      const p = slideEl.createEl('p');
      p.createEl('video', {
        attr: {
          src: videoSrc,
          controls: '',
          playsinline: '',
          preload: 'metadata',
          'aria-label': slide.caption || 'Video slide',
        },
      });
      return;
    }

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
      if (this.showFilmstrip) {
        this.renderFilmstrip();
      }
      this.refreshOverviewGrid();
    });
  }

  private async renderSingleExternalVideo(
    slideEl: HTMLElement,
    idx: number,
    req: ExternalBlobRequest,
  ): Promise<void> {
    if (!Platform.isDesktopApp) {
      return;
    }
    try {
      const buffer = await readExternalFile(req.fsPath, MAX_EXTERNAL_VIDEO_BYTES);
      if (this.disposed) {
        return;
      }
      const blob = new Blob([buffer as BlobPart], { type: req.mimeType });
      const objectUrl = URL.createObjectURL(blob);
      this.blobUrls.push(objectUrl);

      slideEl.empty();
      const labelId = `${this.fingerprint}-sl-${idx}`;
      slideEl.createSpan({
        cls: 'mdc-sr-only',
        text: `Slide ${idx + 1} of ${this.slides.length}`,
        attr: { id: labelId },
      });
      const p = slideEl.createEl('p');
      p.createEl('video', {
        attr: {
          src: objectUrl,
          controls: '',
          playsinline: '',
          preload: 'metadata',
          'aria-label': req.alt || 'Video slide',
        },
      });
    } catch (error) {
      if (!this.disposed) {
        const reason = error instanceof ExternalFileError ? error.reason : 'missing';
        renderUnresolvedCard(slideEl, reason, req.fsPath, {
          createEl: obsidianCreateEl,
          replaceContent: true,
        });
      }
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
      const labelId = `${this.fingerprint}-sl-${idx}`;
      slideEl.createSpan({
        cls: 'mdc-sr-only',
        text: `Slide ${idx + 1} of ${this.slides.length}`,
        attr: { id: labelId },
      });
      const p = slideEl.createEl('p');
      p.createEl('img', {
        attr: {
          src: objectUrl,
          alt: req.alt,
          decoding: 'async',
        },
      });
      this.bindSlideImages(slideEl, idx);
      if (this.showFilmstrip) {
        this.renderFilmstrip();
      }
      this.refreshOverviewGrid();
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
    if (this.settings.rememberSlidePosition && this.persistedStore) {
      this.persistedStore.set(this.carouselKey, this.activeIndex);
      this.onPersist?.();
    }

    const pageSize = this.getPageSize();
    const is2Up = pageSize === 2;
    this.viewportEl?.classList.toggle('mdc-viewport-2up', is2Up);

    const activeIndices: number[] = [];
    this.slideEls.forEach((slideEl, idx) => {
      const isVisible = is2Up
        ? idx === this.activeIndex || (idx === this.activeIndex + 1 && idx < total)
        : idx === this.activeIndex;
      slideEl.hidden = !isVisible;
      slideEl.setAttribute('data-active', isVisible ? 'true' : 'false');
      if (isVisible) {
        activeIndices.push(idx);
      }
    });
    pauseInactiveVideos(this.slideEls, activeIndices);

    if (this.prevBtn) {
      this.prevBtn.disabled = total <= 1 || (!this.loop && this.activeIndex === 0);
    }
    if (this.nextBtn) {
      const atEnd = is2Up ? this.activeIndex + 2 >= total : this.activeIndex >= total - 1;
      this.nextBtn.disabled = total <= 1 || (!this.loop && atEnd);
    }
    if (this.captionEl && this.showCaptions) {
      this.captionEl.textContent = is2Up ? '' : (this.slides[this.activeIndex]?.caption ?? '');
    }
    if (this.counterEl && this.showCounter) {
      this.counterEl.textContent = formatSlideCounter(this.activeIndex, total, pageSize);
    }

    this.renderDots();
    this.renderFilmstrip();
    this.ensureSlideRendered(this.activeIndex);
    this.ensureSlideRendered(this.activeIndex - 1);
    this.ensureSlideRendered(this.activeIndex + 1);
    if (is2Up) {
      this.ensureSlideRendered(this.activeIndex + 2);
    }
    this.syncExpandVisibility();
  }

  public openLightbox(startIndex: number): void {
    this.closeLightbox();
    this.lightboxHandle = openCarouselLightbox({
      slides: this.slideEls,
      startIndex,
      loop: this.loop,
      onSync: (idx) => this.setSlide(idx),
      getCaption: () => this.slides[this.activeIndex]?.caption ?? '',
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
