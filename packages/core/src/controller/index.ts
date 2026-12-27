import { clampIndex, getDotWindow, nextIndex, prevIndex } from '../state.js';

export type UnresolvedReason =
  | 'missing'
  | 'untrusted'
  | 'disabled'
  | 'too-large'
  | 'unsupported'
  | 'mobile-external';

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
 * Marks slides adjacent to `activeIndex` as eager so switching feels instantaneous.
 */
export function preloadAdjacentSlides(slides: HTMLElement[], activeIdx: number): void {
  const toPreload = [activeIdx - 1, activeIdx, activeIdx + 1];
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
    } else if ((event.key === 'Enter' || event.key === ' ') && handlers.onExpand && event.target === root) {
      event.preventDefault();
      handlers.onExpand();
    }
  };

  root.addEventListener('keydown', onKeyDown);
  return () => root.removeEventListener('keydown', onKeyDown);
}

export interface LightboxOptions {
  slides: HTMLElement[];
  startIndex: number;
  loop: boolean;
  onSync: (newIndex: number) => void;
  getCaption?: (slide: HTMLElement, img: HTMLImageElement | null) => string;
  createEl?: DomElementFactory;
  onClose?: () => void;
}

export interface LightboxHandle {
  overlay: HTMLElement;
  close: () => void;
}

/**
 * Opens an accessible, swipe-enabled, safe-area-aware Lightbox modal.
 * Restores focus to the previously focused element on close.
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
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  let current = clampIndex(options.startIndex, total);
  let zoomed = false;
  let closed = false;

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
  const zoomBtn = create(actions, 'button', {
    className: 'mdc-lightbox-btn',
    text: '100%',
    attrs: { type: 'button', title: 'Toggle fit / actual size zoom' },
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

  const renderSlide = (nextIdx: number): void => {
    current = clampIndex(nextIdx, total);
    onSync(current);
    const slide = slides[current];
    const img = slide?.querySelector('img') ?? null;
    if (img) {
      imgEl.src = img.currentSrc || img.src;
      imgEl.alt = img.alt || '';
    }
    const caption = options.getCaption
      ? (slide ? options.getCaption(slide, img) : '')
      : (slide?.getAttribute('data-mdc-caption') ?? img?.alt ?? '');
    captionEl.textContent = caption;
    counterEl.textContent = `${current + 1} / ${total}`;
    prevBtn.disabled = total <= 1 || (!loop && current === 0);
    nextBtn.disabled = total <= 1 || (!loop && current === total - 1);
  };

  const toggleZoom = (event?: MouseEvent): void => {
    event?.stopPropagation();
    zoomed = !zoomed;
    overlay.classList.toggle('mdc-lightbox-zoomed', zoomed);
    zoomBtn.textContent = zoomed ? 'Fit' : '100%';
  };

  let detachSwipe: (() => void) | null = null;

  const close = (): void => {
    if (closed) {
      return;
    }
    closed = true;
    document.removeEventListener('keydown', onKeyDown);
    overlay.removeEventListener('click', onBackdropClick);
    detachSwipe?.();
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
    }
  };

  const onBackdropClick = (event: MouseEvent): void => {
    if (event.target === stage || event.target === overlay) {
      close();
    }
  };

  document.addEventListener('keydown', onKeyDown);
  overlay.addEventListener('click', onBackdropClick);
  closeBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    close();
  });
  zoomBtn.addEventListener('click', toggleZoom);
  imgEl.addEventListener('click', toggleZoom);
  prevBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    renderSlide(prevIndex(current, total, loop));
  });
  nextBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    renderSlide(nextIndex(current, total, loop));
  });

  detachSwipe = attachSwipeHandler(
    stage,
    () => {
      if (!zoomed) {
        renderSlide(nextIndex(current, total, loop));
      }
    },
    () => {
      if (!zoomed) {
        renderSlide(prevIndex(current, total, loop));
      }
    },
  );

  renderSlide(current);
  overlay.focus();

  return { overlay, close };
}
