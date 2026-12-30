import { clampIndex, getDotWindow, nextIndex, prevIndex } from '../state.js';

export type UnresolvedReason =
  'missing' | 'untrusted' | 'disabled' | 'too-large' | 'unsupported' | 'mobile-external';

export interface UnresolvedMeta {
  title: string;
  hint: string;
}

export const UNRESOLVED_MESSAGES: Record<string, UnresolvedMeta> = {
  missing: {
    title: 'Local image not found',
    hint: 'Verify the file path exists on disk.',
  },
  untrusted: {
    title: 'External local image blocked in Restricted Mode',
    hint: 'Trust this workspace to allow reading images outside the workspace folder.',
  },
  disabled: {
    title: 'External local image resolution disabled',
    hint: 'Enable "Resolve external local images" in settings to display external local images.',
  },
  'too-large': {
    title: 'Image exceeds inline size limit',
    hint: 'Reduce the file size, move it inside the workspace/vault, or raise the max size limit.',
  },
  unsupported: {
    title: 'Unsupported local image type',
    hint: 'Allowed types: .png, .jpg, .jpeg, .webp, .gif, .svg, .avif.',
  },
  'mobile-external': {
    title: 'Desktop image path unavailable on mobile',
    hint: 'Store screenshots inside the vault using relative links or ![[wikilinks]] so they sync across devices.',
  },
};

export interface ElementCreateOptions {
  className?: string;
  text?: string;
  attrs?: Record<string, string>;
}

/**
 * Optional DOM factory adapter so hosts like Obsidian can supply `createEl`
 * while vanilla hosts (VS Code preview) fall back to `document.createElement`.
 */
export type DomElementFactory = <K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  opts?: ElementCreateOptions,
) => HTMLElementTagNameMap[K];

export const defaultCreateElement: DomElementFactory = (parent, tag, opts) => {
  const el = parent.ownerDocument.createElement(tag);
  if (opts?.className) {
    el.className = opts.className;
  }
  if (opts?.text !== undefined) {
    el.textContent = opts.text;
  }
  if (opts?.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) {
      el.setAttribute(k, v);
    }
  }
  parent.appendChild(el);
  return el;
};

/**
 * Renders an accessible diagnostic card for an unresolved local/external image.
 */
export function renderUnresolvedCard(
  slide: HTMLElement,
  reason: string,
  originalSrc: string,
  options?: {
    createEl?: DomElementFactory;
    replaceContent?: boolean;
    customHint?: string;
  },
): HTMLElement {
  const existing = slide.querySelector<HTMLElement>('.mdc-unresolved');
  if (existing && !options?.replaceContent) {
    return existing;
  }

  const create = options?.createEl ?? defaultCreateElement;
  const meta = UNRESOLVED_MESSAGES[reason] ?? {
    title: 'Unable to load image',
    hint: 'Check that the image path is valid and accessible.',
  };

  if (options?.replaceContent) {
    slide.textContent = '';
  } else {
    const existingImg = slide.querySelector('img');
    if (existingImg) {
      existingImg.classList.add('mdc-hidden-img');
    }
  }

  const card = create(slide, 'div', { className: 'mdc-unresolved' });
  create(card, 'div', { className: 'mdc-unresolved-title', text: meta.title });
  create(card, 'div', { className: 'mdc-unresolved-path', text: originalSrc });
  create(card, 'div', { className: 'mdc-unresolved-hint', text: options?.customHint ?? meta.hint });
  return card;
}

/**
 * Determines whether a `layout=2up` carousel currently has enough width to display
 * two slides side by side (matching `@container (min-width: 720px)` in CSS).
 */
export function getEffectivePageSize(root: HTMLElement, layout: string | null): 1 | 2 {
  if (layout !== '2up') {
    return 1;
  }
  const width = root.clientWidth;
  if (width >= 720) {
    return 2;
  }
  return 1;
}

/**
 * Formats the footer slide counter for either single (`1 / 11`) or 2-up (`1–2 / 11`) layout.
 */
export function formatSlideCounter(activeIndex: number, total: number, pageSize: 1 | 2): string {
  if (total <= 0) {
    return '0 / 0';
  }
  const start = clampIndex(activeIndex, total);
  if (pageSize === 2 && start + 1 < total) {
    return `${start + 1}–${start + 2} / ${total}`;
  }
  return `${start + 1} / ${total}`;
}

/**
 * Renders windowed pagination dots inside a `.mdc-dots` container.
 */
export function renderPaginationDots(
  dotsContainer: HTMLElement,
  total: number,
  activeIndex: number,
  maxDots: number,
  getCaption: (index: number) => string,
  options?: {
    onSelect?: (index: number) => void;
    createEl?: DomElementFactory;
  },
): void {
  const create = options?.createEl ?? defaultCreateElement;
  const dotWindow = getDotWindow(total, activeIndex, maxDots);

  dotsContainer.textContent = '';

  if (dotWindow.hasLeadingOverflow) {
    create(dotsContainer, 'span', {
      className: 'mdc-dot-ellipsis',
      text: '…',
      attrs: { 'aria-hidden': 'true' },
    });
  }

  for (const dotIdx of dotWindow.indices) {
    const isActive = dotIdx === activeIndex;
    const caption = getCaption(dotIdx);
    const title = caption ? `Slide ${dotIdx + 1}: ${caption}` : `Slide ${dotIdx + 1}`;
    const attrs: Record<string, string> = {
      type: 'button',
      'data-mdc-dot': String(dotIdx),
      'aria-label': `Go to slide ${dotIdx + 1} of ${total}`,
      title,
    };
    if (isActive) {
      attrs['aria-current'] = 'true';
    }
    const dot = create(dotsContainer, 'button', {
      className: isActive ? 'mdc-dot mdc-dot-active' : 'mdc-dot',
      attrs,
    });
    if (options?.onSelect) {
      const onSelect = options.onSelect;
      dot.addEventListener('click', (event) => {
        event.stopPropagation();
        onSelect(dotIdx);
      });
    }
  }

  if (dotWindow.hasTrailingOverflow) {
    create(dotsContainer, 'span', {
      className: 'mdc-dot-ellipsis',
      text: '…',
      attrs: { 'aria-hidden': 'true' },
    });
  }
}

/**
 * Renders the toggleable Overview Grid or Thumbnail Filmstrip inside `container`.
 */
export function renderThumbnailStrip(
  container: HTMLElement,
  slides: HTMLElement[],
  activeIndex: number,
  getCaption: (index: number) => string,
  options?: {
    mode?: 'grid' | 'filmstrip';
    onSelect?: (index: number) => void;
    createEl?: DomElementFactory;
  },
): void {
  const create = options?.createEl ?? defaultCreateElement;
  const mode = options?.mode ?? 'grid';
  container.textContent = '';

  slides.forEach((slide, idx) => {
    const isActive = idx === activeIndex;
    const caption = getCaption(idx);
    const img = slide.querySelector('img');
    const src = img?.currentSrc || img?.getAttribute('src') || '';

    const item = create(container, 'button', {
      className: isActive
        ? `mdc-thumb mdc-thumb-${mode} mdc-thumb-active`
        : `mdc-thumb mdc-thumb-${mode}`,
      attrs: {
        type: 'button',
        'data-mdc-thumb': String(idx),
        'aria-label': caption ? `Jump to slide ${idx + 1}: ${caption}` : `Jump to slide ${idx + 1}`,
        ...(isActive ? { 'aria-current': 'true' } : {}),
      },
    });

    const frame = create(item, 'span', { className: 'mdc-thumb-frame' });
    if (src && !slide.querySelector('.mdc-unresolved')) {
      create(frame, 'img', {
        className: 'mdc-thumb-img',
        attrs: {
          src,
          alt: '',
          loading: 'lazy',
          decoding: 'async',
        },
      });
    } else {
      create(frame, 'span', {
        className: 'mdc-thumb-fallback',
        text: String(idx + 1),
      });
    }

    if (mode === 'grid') {
      const label = create(item, 'span', { className: 'mdc-thumb-label', attrs: { dir: 'auto' } });
      create(label, 'span', { className: 'mdc-thumb-num', text: `${idx + 1}` });
      if (caption) {
        create(label, 'span', { className: 'mdc-thumb-caption', text: caption });
      }
    }

    if (options?.onSelect) {
      const onSelect = options.onSelect;
      item.addEventListener('click', (event) => {
        event.stopPropagation();
        onSelect(idx);
      });
    }
  });
}

/**
 * Marks slides adjacent to `activeIndex` as eager so switching feels instantaneous.
 */
export function preloadAdjacentSlides(slides: HTMLElement[], activeIdx: number): void {
  const toPreload = [activeIdx - 1, activeIdx, activeIdx + 1, activeIdx + 2];
  for (const idx of toPreload) {
    const slide = slides[idx];
    if (!slide) {
      continue;
    }
    slide.querySelectorAll('img[loading="lazy"]').forEach((img) => {
      img.setAttribute('loading', 'eager');
    });
  }
}

export interface SwipeOptions {
  thresholdPx?: number;
  horizontalRatio?: number;
  stopPropagationOnSwipe?: boolean;
}

/**
 * Attaches a hardened horizontal swipe gesture recognizer to an element.
 * Ignores non-primary/multi-touch pointers, cleans up stale state on `pointercancel`,
 * and optionally stops horizontal propagation so host drawers don't steal the swipe.
 */
export function attachSwipeHandler(
  element: HTMLElement,
  onSwipeNext: () => void,
  onSwipePrev: () => void,
  options?: SwipeOptions,
): () => void {
  const threshold = options?.thresholdPx ?? 40;
  const ratio = options?.horizontalRatio ?? 1.4;
  const shouldStop = options?.stopPropagationOnSwipe ?? true;

  let startX: number | null = null;
  let startY: number | null = null;
  let activePointerId: number | null = null;

  const reset = (): void => {
    startX = null;
    startY = null;
    activePointerId = null;
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (!event.isPrimary) {
      return;
    }
    startX = event.clientX;
    startY = event.clientY;
    activePointerId = event.pointerId;
  };

  const onPointerCancel = (event: PointerEvent): void => {
    if (activePointerId === null || event.pointerId === activePointerId) {
      reset();
    }
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (!event.isPrimary || startX === null || startY === null) {
      return;
    }
    if (activePointerId !== null && event.pointerId !== activePointerId) {
      return;
    }

    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    reset();

    if (Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy) * ratio) {
      if (shouldStop) {
        event.stopPropagation();
      }
      if (dx < 0) {
        onSwipeNext();
      } else {
        onSwipePrev();
      }
    }
  };

  element.addEventListener('pointerdown', onPointerDown);
  element.addEventListener('pointerup', onPointerUp);
  element.addEventListener('pointercancel', onPointerCancel);

  return () => {
    reset();
    element.removeEventListener('pointerdown', onPointerDown);
    element.removeEventListener('pointerup', onPointerUp);
    element.removeEventListener('pointercancel', onPointerCancel);
  };
}

export interface ScopedKeyboardHandlers {
  onPrev: () => void;
  onNext: () => void;
  onFirst: () => void;
  onLast: () => void;
  onExpand?: () => void;
  onToggleGrid?: () => void;
  onEscape?: () => void;
  isBlocked?: () => boolean;
}

/**
 * Attaches keyboard navigation strictly to a focused carousel root element.
 */
export function attachScopedKeyboardHandler(
  root: HTMLElement,
  handlers: ScopedKeyboardHandlers,
): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    if (handlers.isBlocked?.()) {
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      handlers.onPrev();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      handlers.onNext();
    } else if (event.key === 'Home') {
      event.preventDefault();
      handlers.onFirst();
    } else if (event.key === 'End') {
      event.preventDefault();
      handlers.onLast();
    } else if ((event.key === 'g' || event.key === 'G') && handlers.onToggleGrid) {
      event.preventDefault();
      handlers.onToggleGrid();
    } else if (event.key === 'Escape' && handlers.onEscape) {
      handlers.onEscape();
    } else if (
      (event.key === 'Enter' || event.key === ' ') &&
      handlers.onExpand &&
      event.target === root
    ) {
      event.preventDefault();
      handlers.onExpand();
    }
  };

  root.addEventListener('keydown', onKeyDown);
  return () => root.removeEventListener('keydown', onKeyDown);
}

/**
 * Clamps Lightbox zoom scale into `[1, 4]`.
 */
export function clampZoomScale(scale: number): number {
  if (!Number.isFinite(scale)) {
    return 1;
  }
  return Math.min(4, Math.max(1, Math.round(scale * 100) / 100));
}

export interface LightboxOptions {
  slides: HTMLElement[];
  startIndex: number;
  loop: boolean;
  onSync: (newIndex: number) => void;
  getCaption?: (slide: HTMLElement, img: HTMLImageElement | null) => string;
  createEl?: DomElementFactory;
  onClose?: () => void;
  /** Optional host hook to push/pop Back-gesture scope (e.g. Obsidian Scope/history). */
  enableHistoryBack?: boolean;
}

export interface LightboxHandle {
  overlay: HTMLElement;
  close: () => void;
}

const ZOOM_PRESETS = [1, 1.5, 2, 3] as const;

/**
 * Opens an accessible, pan/zoom, pinch/swipe-to-dismiss Lightbox modal.
 * Restores focus to the previously focused element on close and intercepts Back gesture.
 */
export function openCarouselLightbox(options: LightboxOptions): LightboxHandle | null {
  const { slides, loop, onSync, onClose } = options;
  const startSlide = slides[options.startIndex];
  const startImg = startSlide?.querySelector('img');
  if (!startImg) {
    return null;
  }

  const create = options.createEl ?? defaultCreateElement;
  const total = slides.length;
  const previousFocus =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;

  let current = clampIndex(options.startIndex, total);
  let zoomScale = 1;
  let panX = 0;
  let panY = 0;
  let closed = false;
  let pushedHistory = false;

  const overlay = create(document.body, 'div', {
    className: 'mdc-lightbox',
    attrs: {
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Image lightbox',
      tabindex: '-1',
    },
  });

  const bar = create(overlay, 'div', { className: 'mdc-lightbox-bar' });
  const captionEl = create(bar, 'span', {
    className: 'mdc-lightbox-caption',
    attrs: { dir: 'auto' },
  });

  const actions = create(bar, 'div', { className: 'mdc-lightbox-actions' });
  const counterEl = create(actions, 'span', { className: 'mdc-lightbox-counter' });
  const zoomOutBtn = create(actions, 'button', {
    className: 'mdc-lightbox-btn mdc-lightbox-icon-btn',
    text: '−',
    attrs: { type: 'button', 'aria-label': 'Zoom out', title: 'Zoom out (-)' },
  });
  const zoomResetBtn = create(actions, 'button', {
    className: 'mdc-lightbox-btn',
    text: 'Fit',
    attrs: { type: 'button', 'aria-label': 'Reset zoom', title: 'Reset zoom (0)' },
  });
  const zoomInBtn = create(actions, 'button', {
    className: 'mdc-lightbox-btn mdc-lightbox-icon-btn',
    text: '+',
    attrs: { type: 'button', 'aria-label': 'Zoom in', title: 'Zoom in (+)' },
  });
  const copyBtn = create(actions, 'button', {
    className: 'mdc-lightbox-btn mdc-lightbox-copy-btn',
    text: 'Copy',
    attrs: { type: 'button', 'aria-label': 'Copy image', title: 'Copy image to clipboard' },
  });
  const closeBtn = create(actions, 'button', {
    className: 'mdc-lightbox-btn',
    text: 'Close',
    attrs: { type: 'button', 'aria-label': 'Close lightbox' },
  });

  const stage = create(overlay, 'div', { className: 'mdc-lightbox-stage' });
  const imgEl = create(stage, 'img', { className: 'mdc-lightbox-img' });

  const prevBtn = create(overlay, 'button', {
    className: 'mdc-lightbox-btn mdc-lightbox-nav mdc-lightbox-prev',
    text: '‹',
    attrs: { type: 'button', 'aria-label': 'Previous image' },
  });
  const nextBtn = create(overlay, 'button', {
    className: 'mdc-lightbox-btn mdc-lightbox-nav mdc-lightbox-next',
    text: '›',
    attrs: { type: 'button', 'aria-label': 'Next image' },
  });

  const applyTransform = (opacity = 1): void => {
    overlay.style.setProperty('--mdc-lb-scale', String(zoomScale));
    overlay.style.setProperty('--mdc-lb-x', `${Math.round(panX)}px`);
    overlay.style.setProperty('--mdc-lb-y', `${Math.round(panY)}px`);
    overlay.style.setProperty('--mdc-lb-opacity', String(Math.max(0.25, Math.min(1, opacity))));
    overlay.classList.toggle('mdc-lightbox-zoomed', zoomScale > 1);
    zoomResetBtn.textContent = zoomScale === 1 ? 'Fit' : `${Math.round(zoomScale * 100)}%`;
  };

  const resetZoom = (): void => {
    zoomScale = 1;
    panX = 0;
    panY = 0;
    applyTransform(1);
  };

  const setZoom = (nextScale: number): void => {
    zoomScale = clampZoomScale(nextScale);
    if (zoomScale === 1) {
      panX = 0;
      panY = 0;
    }
    applyTransform(1);
  };

  const cycleZoom = (): void => {
    if (zoomScale < 1.5) {
      setZoom(2);
    } else {
      resetZoom();
    }
  };

  const stepZoom = (dir: 1 | -1): void => {
    if (dir === 1) {
      const next = ZOOM_PRESETS.find((z) => z > zoomScale + 0.01) ?? 4;
      setZoom(next);
    } else {
      const reversed = [...ZOOM_PRESETS].reverse();
      const prev = reversed.find((z) => z < zoomScale - 0.01) ?? 1;
      setZoom(prev);
    }
  };

  const renderSlide = (nextIdx: number): void => {
    current = clampIndex(nextIdx, total);
    resetZoom();
    onSync(current);
    const slide = slides[current];
    const img = slide?.querySelector('img') ?? null;
    if (img) {
      imgEl.src = img.currentSrc || img.src;
      imgEl.alt = img.alt || '';
    }
    const caption = options.getCaption
      ? slide
        ? options.getCaption(slide, img)
        : ''
      : (slide?.getAttribute('data-mdc-caption') ?? img?.alt ?? '');
    captionEl.textContent = caption;
    counterEl.textContent = `${current + 1} / ${total}`;
    prevBtn.disabled = total <= 1 || (!loop && current === 0);
    nextBtn.disabled = total <= 1 || (!loop && current === total - 1);
  };

  const imgElementToPngBlob = (img: HTMLImageElement): Promise<Blob | null> => {
    return new Promise((resolve) => {
      if (!img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) {
        resolve(null);
        return;
      }
      try {
        const canvas = img.ownerDocument.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((blob) => resolve(blob), 'image/png');
      } catch {
        resolve(null);
      }
    });
  };

  const copyCurrentImage = async (event: MouseEvent): Promise<void> => {
    event.stopPropagation();
    const src = imgEl.currentSrc || imgEl.src;
    if (!src || !navigator.clipboard) {
      return;
    }
    try {
      const ClipboardItemCtor = (
        window as unknown as {
          ClipboardItem?: new (items: Record<string, Blob>) => ClipboardItem;
        }
      ).ClipboardItem;
      if (ClipboardItemCtor && typeof navigator.clipboard.write === 'function') {
        const pngBlob = await imgElementToPngBlob(imgEl);
        if (pngBlob) {
          await navigator.clipboard.write([new ClipboardItemCtor({ 'image/png': pngBlob })]);
        } else if (typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(src);
        }
      } else if (typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(src);
      }
      copyBtn.textContent = 'Copied';
      window.setTimeout(() => {
        if (!closed) {
          copyBtn.textContent = 'Copy';
        }
      }, 1400);
    } catch {
      copyBtn.textContent = 'Unavailable';
      window.setTimeout(() => {
        if (!closed) {
          copyBtn.textContent = 'Copy';
        }
      }, 1400);
    }
  };

  // Back-gesture handling (Android hardware Back / browser Back closes Lightbox cleanly).
  const onPopState = (): void => {
    if (!closed) {
      pushedHistory = false;
      close();
    }
  };

  if (options.enableHistoryBack !== false) {
    try {
      window.history.pushState({ __mdcLightbox: true }, '');
      pushedHistory = true;
      window.addEventListener('popstate', onPopState);
    } catch {
      pushedHistory = false;
    }
  }

  // Panning, swipe-down dismiss, double-tap zoom, and pinch-to-zoom state
  const activePointers = new Map<number, { x: number; y: number }>();
  let dragStartX = 0;
  let dragStartY = 0;
  let dragOriginX = 0;
  let dragOriginY = 0;
  let initialPinchDist = 0;
  let initialPinchZoom = 1;
  let lastTapTime = 0;

  const onPointerDown = (event: PointerEvent): void => {
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      if (pts[0] && pts[1]) {
        initialPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        initialPinchZoom = zoomScale;
      }
      return;
    }
    if (event.isPrimary) {
      dragStartX = event.clientX;
      dragStartY = event.clientY;
      dragOriginX = panX;
      dragOriginY = panY;
      if (zoomScale > 1) {
        overlay.classList.add('mdc-lightbox-grabbing');
      }
    }
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!activePointers.has(event.pointerId)) {
      return;
    }
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (activePointers.size === 2 && initialPinchDist > 0) {
      const pts = Array.from(activePointers.values());
      if (pts[0] && pts[1]) {
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        zoomScale = clampZoomScale((dist / initialPinchDist) * initialPinchZoom);
        applyTransform(1);
      }
      return;
    }

    if (!event.isPrimary || activePointers.size !== 1) {
      return;
    }

    const dx = event.clientX - dragStartX;
    const dy = event.clientY - dragStartY;

    if (zoomScale > 1) {
      panX = dragOriginX + dx;
      panY = dragOriginY + dy;
      applyTransform(1);
    } else if (dy > 12 && Math.abs(dy) > Math.abs(dx) * 1.2) {
      panY = dy;
      applyTransform(1 - Math.min(0.65, dy / 360));
    }
  };

  const onPointerEnd = (event: PointerEvent): void => {
    const wasSingle = activePointers.size === 1;
    activePointers.delete(event.pointerId);
    overlay.classList.remove('mdc-lightbox-grabbing');

    if (activePointers.size < 2) {
      initialPinchDist = 0;
    }

    if (!wasSingle || !event.isPrimary) {
      return;
    }

    const dx = event.clientX - dragStartX;
    const dy = event.clientY - dragStartY;

    if (zoomScale === 1) {
      // Vertical swipe-down to dismiss
      if (dy >= 90 && Math.abs(dy) > Math.abs(dx) * 1.2) {
        close();
        return;
      }
      panY = 0;
      applyTransform(1);

      // Horizontal swipe to navigate
      if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        event.stopPropagation();
        renderSlide(dx < 0 ? nextIndex(current, total, loop) : prevIndex(current, total, loop));
        return;
      }

      // Double-tap zoom (touch)
      if (event.pointerType === 'touch' && Math.abs(dx) < 10 && Math.abs(dy) < 10) {
        const now = Date.now();
        if (now - lastTapTime < 280) {
          cycleZoom();
          lastTapTime = 0;
        } else {
          lastTapTime = now;
        }
      }
    }
  };

  const onWheel = (event: WheelEvent): void => {
    if (!event.ctrlKey && !event.metaKey) {
      return;
    }
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.2 : 0.84;
    setZoom(zoomScale * factor);
  };

  const close = (): void => {
    if (closed) {
      return;
    }
    closed = true;
    document.removeEventListener('keydown', onKeyDown);
    overlay.removeEventListener('click', onBackdropClick);
    stage.removeEventListener('pointerdown', onPointerDown);
    stage.removeEventListener('pointermove', onPointerMove);
    stage.removeEventListener('pointerup', onPointerEnd);
    stage.removeEventListener('pointercancel', onPointerEnd);
    stage.removeEventListener('wheel', onWheel);
    window.removeEventListener('popstate', onPopState);
    if (pushedHistory) {
      pushedHistory = false;
      try {
        const state = window.history.state as { __mdcLightbox?: unknown } | null;
        if (state?.__mdcLightbox) {
          window.history.back();
        }
      } catch {
        // Ignore history cleanup errors.
      }
    }
    overlay.remove();
    onClose?.();
    if (previousFocus?.isConnected) {
      previousFocus.focus();
    }
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      renderSlide(prevIndex(current, total, loop));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      renderSlide(nextIndex(current, total, loop));
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      stepZoom(1);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      stepZoom(-1);
    } else if (event.key === '0') {
      event.preventDefault();
      resetZoom();
    }
  };

  const onBackdropClick = (event: MouseEvent): void => {
    if (event.target === stage || event.target === overlay) {
      close();
    }
  };

  document.addEventListener('keydown', onKeyDown);
  overlay.addEventListener('click', onBackdropClick);
  stage.addEventListener('pointerdown', onPointerDown);
  stage.addEventListener('pointermove', onPointerMove);
  stage.addEventListener('pointerup', onPointerEnd);
  stage.addEventListener('pointercancel', onPointerEnd);
  stage.addEventListener('wheel', onWheel, { passive: false });

  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    close();
  });
  zoomInBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    stepZoom(1);
  });
  zoomOutBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    stepZoom(-1);
  });
  zoomResetBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    resetZoom();
  });
  copyBtn.addEventListener('click', (e) => {
    void copyCurrentImage(e);
  });
  imgEl.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    cycleZoom();
  });
  prevBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    renderSlide(prevIndex(current, total, loop));
  });
  nextBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    renderSlide(nextIndex(current, total, loop));
  });

  renderSlide(current);
  overlay.focus();

  return { overlay, close };
}

/**
 * Automatically pauses any `<video>` elements inside inactive/hidden slides so audio
 * and decoding never keep running after navigating away.
 */
export function pauseInactiveVideos(slides: HTMLElement[], activeIndices: number[]): void {
  const activeSet = new Set(activeIndices);
  slides.forEach((slide, idx) => {
    if (activeSet.has(idx)) {
      return;
    }
    slide.querySelectorAll('video').forEach((video) => {
      try {
        if (!video.paused) {
          video.pause();
        }
      } catch {
        // Ignore media errors in mock DOMs (happy-dom).
      }
    });
  });
}

/**
 * Attaches drag and keyboard interaction to a Before/After split-curtain compare view.
 * Updates `--mdc-compare-pos` (0%–100%) without mutating unrelated host scroll or drag events.
 */
export function attachCompareSlider(container: HTMLElement): () => void {
  const handle = container.querySelector<HTMLElement>('[data-mdc-compare-handle]');
  if (!handle) {
    return () => undefined;
  }

  let percent = 50;
  let dragging = false;

  const setPercent = (next: number): void => {
    if (!Number.isFinite(next)) {
      return;
    }
    percent = Math.max(0, Math.min(100, Math.round(next * 10) / 10));
    container.style.setProperty('--mdc-compare-pos', `${percent}%`);
    handle.setAttribute('aria-valuenow', String(Math.round(percent)));
  };

  const updateFromClientX = (clientX: number): void => {
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0) {
      return;
    }
    setPercent(((clientX - rect.left) / rect.width) * 100);
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (!event.isPrimary) {
      return;
    }
    dragging = true;
    event.stopPropagation();
    updateFromClientX(event.clientX);
    try {
      handle.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore environments without pointer capture.
    }
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!dragging || !event.isPrimary) {
      return;
    }
    event.stopPropagation();
    updateFromClientX(event.clientX);
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (!dragging) {
      return;
    }
    dragging = false;
    try {
      handle.releasePointerCapture?.(event.pointerId);
    } catch {
      // Ignore environments without pointer capture.
    }
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    const step = event.shiftKey ? 10 : 5;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      event.stopPropagation();
      setPercent(percent - step);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      event.stopPropagation();
      setPercent(percent + step);
    } else if (event.key === 'Home') {
      event.preventDefault();
      event.stopPropagation();
      setPercent(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      event.stopPropagation();
      setPercent(100);
    }
  };

  setPercent(50);
  container.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  handle.addEventListener('keydown', onKeyDown);

  return () => {
    container.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    handle.removeEventListener('keydown', onKeyDown);
  };
}

export interface AutoplayHandle {
  isPlaying: () => boolean;
  toggle: () => void;
  pause: () => void;
  destroy: () => void;
}

/**
 * Manages optional carousel autoplay safely:
 * - Never starts when `prefers-reduced-motion: reduce` is active.
 * - Automatically pauses on hover, focus, or when the tab is hidden.
 * - Cleans up timers and event listeners completely in `destroy()`.
 */
export function attachAutoplayController(
  root: HTMLElement,
  intervalMs: number,
  onAdvance: () => void,
  toggleBtn?: HTMLButtonElement | null,
): AutoplayHandle {
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let userPaused = reducedMotion || intervalMs < 1000;
  let hovered = false;
  let focused = false;
  let hidden = typeof document !== 'undefined' && document.hidden;
  let timerId: number | null = null;
  let destroyed = false;

  const shouldTick = (): boolean => !destroyed && !userPaused && !hovered && !focused && !hidden;

  const syncButton = (): void => {
    if (!toggleBtn) {
      return;
    }
    const playing = !userPaused;
    toggleBtn.textContent = playing ? '⏸' : '▶';
    toggleBtn.setAttribute('aria-label', playing ? 'Pause autoplay' : 'Start autoplay');
    toggleBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    toggleBtn.title = playing
      ? 'Pause autoplay'
      : reducedMotion
        ? 'Autoplay paused (reduced motion)'
        : 'Start autoplay';
  };

  const stopTimer = (): void => {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  };

  const updateTimer = (): void => {
    stopTimer();
    if (shouldTick()) {
      timerId = window.setInterval(() => {
        if (shouldTick()) {
          onAdvance();
        }
      }, intervalMs);
    }
  };

  const onEnter = (): void => {
    hovered = true;
    updateTimer();
  };
  const onLeave = (): void => {
    hovered = false;
    updateTimer();
  };
  const onFocusIn = (): void => {
    focused = true;
    updateTimer();
  };
  const onFocusOut = (): void => {
    focused = false;
    updateTimer();
  };
  const onVisibility = (): void => {
    hidden = document.hidden;
    updateTimer();
  };

  const toggle = (): void => {
    if (destroyed) {
      return;
    }
    userPaused = !userPaused;
    syncButton();
    updateTimer();
  };

  const pause = (): void => {
    userPaused = true;
    syncButton();
    stopTimer();
  };

  const onToggleClick = (event: MouseEvent): void => {
    event.stopPropagation();
    toggle();
  };

  root.addEventListener('pointerenter', onEnter);
  root.addEventListener('pointerleave', onLeave);
  root.addEventListener('focusin', onFocusIn);
  root.addEventListener('focusout', onFocusOut);
  document.addEventListener('visibilitychange', onVisibility);
  toggleBtn?.addEventListener('click', onToggleClick);

  syncButton();
  updateTimer();

  return {
    isPlaying: () => !userPaused && !destroyed,
    toggle,
    pause,
    destroy: () => {
      destroyed = true;
      stopTimer();
      root.removeEventListener('pointerenter', onEnter);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('focusin', onFocusIn);
      root.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('visibilitychange', onVisibility);
      toggleBtn?.removeEventListener('click', onToggleClick);
    },
  };
}
