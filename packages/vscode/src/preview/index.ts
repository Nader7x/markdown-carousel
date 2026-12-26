import { clampIndex, getDotWindow, nextIndex, prevIndex } from '@markdown-carousel/core';

interface WindowWithMdcState extends Window {
  __mdcSlideState?: Record<string, number>;
}

const win = window as WindowWithMdcState;
if (!win.__mdcSlideState) {
  win.__mdcSlideState = {};
}
const slideState: Record<string, number> = win.__mdcSlideState;

interface UnresolvedMeta {
  title: string;
  hint: string;
}

const UNRESOLVED_MESSAGES: Record<string, UnresolvedMeta> = {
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
    hint: 'Enable markdownCarousel.resolveExternalLocalImages to inline external local images.',
  },
  'too-large': {
    title: 'Image exceeds inline size limit',
    hint: 'Increase markdownCarousel.maxInlineImageSizeMB or move the file inside the workspace.',
  },
  unsupported: {
    title: 'Unsupported local image type',
    hint: 'Allowed types: .png, .jpg, .jpeg, .webp, .gif, .svg, .avif.',
  },
};

interface LightboxSession {
  overlay: HTMLElement;
  imgEl: HTMLImageElement;
  captionEl: HTMLElement;
  counterEl: HTMLElement;
  prevBtn: HTMLButtonElement;
  nextBtn: HTMLButtonElement;
  zoomBtn: HTMLButtonElement;
  slides: HTMLElement[];
  index: number;
  loop: boolean;
  zoomed: boolean;
  onSync: (newIndex: number) => void;
  cleanup: () => void;
}

let activeLightbox: LightboxSession | null = null;

function closeLightbox(): void {
  if (!activeLightbox) {
    return;
  }
  activeLightbox.cleanup();
  activeLightbox.overlay.remove();
  activeLightbox = null;
}

function renderLightboxSlide(session: LightboxSession, newIndex: number): void {
  const total = session.slides.length;
  session.index = clampIndex(newIndex, total);
  const slide = session.slides[session.index];
  const img = slide?.querySelector('img');
  if (img) {
    session.imgEl.src = img.currentSrc || img.src;
    session.imgEl.alt = img.alt || '';
  }
  const caption = slide?.getAttribute('data-mdc-caption') ?? img?.alt ?? '';
  session.captionEl.textContent = caption;
  session.counterEl.textContent = `${session.index + 1} / ${total}`;
  session.prevBtn.disabled = total <= 1 || (!session.loop && session.index === 0);
  session.nextBtn.disabled = total <= 1 || (!session.loop && session.index === total - 1);
  session.onSync(session.index);
}

function openLightbox(
  slides: HTMLElement[],
  startIndex: number,
  loop: boolean,
  onSync: (newIndex: number) => void,
): void {
  closeLightbox();

  const startSlide = slides[startIndex];
  const startImg = startSlide?.querySelector('img');
  if (!startImg) {
    return;
  }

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
  zoomBtn.title = 'Toggle fit / actual size zoom';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'mdc-lightbox-btn';
  closeBtn.textContent = 'Close';
  closeBtn.setAttribute('aria-label', 'Close lightbox');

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
  prevBtn.setAttribute('aria-label', 'Previous image');

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'mdc-lightbox-btn mdc-lightbox-nav mdc-lightbox-next';
  nextBtn.textContent = '›';
  nextBtn.setAttribute('aria-label', 'Next image');

  overlay.append(bar, stage, prevBtn, nextBtn);
  document.body.appendChild(overlay);

  const toggleZoom = (): void => {
    if (!activeLightbox) {
      return;
    }
    activeLightbox.zoomed = !activeLightbox.zoomed;
    overlay.classList.toggle('mdc-lightbox-zoomed', activeLightbox.zoomed);
    zoomBtn.textContent = activeLightbox.zoomed ? 'Fit' : '100%';
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!activeLightbox) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      closeLightbox();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      renderLightboxSlide(activeLightbox, prevIndex(activeLightbox.index, slides.length, loop));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      renderLightboxSlide(activeLightbox, nextIndex(activeLightbox.index, slides.length, loop));
    }
  };

  const onBackdropClick = (event: MouseEvent): void => {
    if (event.target === stage || event.target === overlay) {
      closeLightbox();
    }
  };

  const session: LightboxSession = {
    overlay,
    imgEl,
    captionEl,
    counterEl,
    prevBtn,
    nextBtn,
    zoomBtn,
    slides,
    index: startIndex,
    loop,
    zoomed: false,
    onSync,
    cleanup: () => {
      document.removeEventListener('keydown', onKeyDown);
      overlay.removeEventListener('click', onBackdropClick);
    },
  };

  activeLightbox = session;
  document.addEventListener('keydown', onKeyDown);
  overlay.addEventListener('click', onBackdropClick);
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeLightbox();
  });
  zoomBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleZoom();
  });
  imgEl.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleZoom();
  });
  prevBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    renderLightboxSlide(session, prevIndex(session.index, slides.length, loop));
  });
  nextBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    renderLightboxSlide(session, nextIndex(session.index, slides.length, loop));
  });

  renderLightboxSlide(session, startIndex);
  overlay.focus();
}

function renderUnresolvedCard(slide: HTMLElement, reason: string, originalSrc: string): void {
  if (slide.querySelector('.mdc-unresolved')) {
    return;
  }
  const meta = UNRESOLVED_MESSAGES[reason] ?? {
    title: 'Unable to load image',
    hint: 'Check that the image path is valid and accessible.',
  };

  const card = document.createElement('div');
  card.className = 'mdc-unresolved';

  const title = document.createElement('div');
  title.className = 'mdc-unresolved-title';
  title.textContent = meta.title;

  const pathEl = document.createElement('div');
  pathEl.className = 'mdc-unresolved-path';
  pathEl.textContent = originalSrc;

  const hint = document.createElement('div');
  hint.className = 'mdc-unresolved-hint';
  hint.textContent = meta.hint;

  card.append(title, pathEl, hint);
  const existingImg = slide.querySelector('img');
  if (existingImg) {
    existingImg.classList.add('mdc-hidden-img');
  }
  slide.appendChild(card);
}

function attachImageErrorHandlers(slide: HTMLElement): void {
  const unresolvedReason = slide.getAttribute('data-mdc-unresolved-reason');
  const originalSrc = slide.getAttribute('data-mdc-original-src');

  if (unresolvedReason && originalSrc) {
    renderUnresolvedCard(slide, unresolvedReason, originalSrc);
    return;
  }

  slide.querySelectorAll('img').forEach((img) => {
    if (img.dataset.mdcErrorBound === 'true') {
      return;
    }
    img.dataset.mdcErrorBound = 'true';
    img.addEventListener('error', () => {
      const src = img.getAttribute('src') ?? '';
      renderUnresolvedCard(slide, 'missing', src);
    });
  });
}

function preloadAdjacentSlides(slides: HTMLElement[], activeIdx: number): void {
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

function getCarouselMeta(root: HTMLElement) {
  const slides = Array.from(root.querySelectorAll<HTMLElement>('[data-mdc-slide]'));
  const total = slides.length;
  const carouselId = root.getAttribute('data-mdc-id') ?? '';
  const loop = root.getAttribute('data-mdc-loop') === 'true';
  const showCaptions = root.getAttribute('data-mdc-show-captions') !== 'false';
  const showCounter = root.getAttribute('data-mdc-show-counter') !== 'false';
  const enableLightbox = root.getAttribute('data-mdc-enable-lightbox') !== 'false';
  const maxDots = Number.parseInt(root.getAttribute('data-mdc-max-dots') ?? '16', 10) || 16;
  const fallbackStart = Number.parseInt(root.getAttribute('data-mdc-initial-index') ?? '0', 10) || 0;
  const saved = carouselId && typeof slideState[carouselId] === 'number'
    ? slideState[carouselId]
    : fallbackStart;
  const activeIndex = clampIndex(saved, total);
  return { slides, total, carouselId, loop, showCaptions, showCounter, enableLightbox, maxDots, activeIndex };
}

function applyCarouselSlide(root: HTMLElement, newIndex: number): void {
  const meta = getCarouselMeta(root);
  if (meta.total === 0) {
    return;
  }
  const activeIndex = clampIndex(newIndex, meta.total);
  if (meta.carouselId) {
    slideState[meta.carouselId] = activeIndex;
  }

  meta.slides.forEach((slide, idx) => {
    const isActive = idx === activeIndex;
    slide.hidden = !isActive;
    slide.setAttribute('data-active', isActive ? 'true' : 'false');
  });

  const activeSlide = meta.slides[activeIndex];
  const hasImage = Boolean(
    activeSlide?.querySelector('img') && !activeSlide?.querySelector('.mdc-unresolved'),
  );

  const prevBtn = root.querySelector<HTMLButtonElement>('[data-mdc-prev]');
  const nextBtn = root.querySelector<HTMLButtonElement>('[data-mdc-next]');
  const dotsContainer = root.querySelector<HTMLElement>('[data-mdc-dots]');
  const captionEl = root.querySelector<HTMLElement>('[data-mdc-caption-display]');
  const counterEl = root.querySelector<HTMLElement>('[data-mdc-counter]');
  const expandBtn = root.querySelector<HTMLButtonElement>('[data-mdc-expand]');

  if (prevBtn) {
    prevBtn.disabled = meta.total <= 1 || (!meta.loop && activeIndex === 0);
  }
  if (nextBtn) {
    nextBtn.disabled = meta.total <= 1 || (!meta.loop && activeIndex === meta.total - 1);
  }
  if (captionEl && meta.showCaptions) {
    captionEl.textContent = activeSlide?.getAttribute('data-mdc-caption') ?? '';
  }
  if (counterEl && meta.showCounter) {
    counterEl.textContent = `${activeIndex + 1} / ${meta.total}`;
  }
  if (expandBtn) {
    expandBtn.hidden = !meta.enableLightbox || !hasImage;
  }

  if (dotsContainer) {
    const dotWindow = getDotWindow(meta.total, activeIndex, meta.maxDots);
    const frag = document.createDocumentFragment();

    if (dotWindow.hasLeadingOverflow) {
      const lead = document.createElement('span');
      lead.className = 'mdc-dot-ellipsis';
      lead.setAttribute('aria-hidden', 'true');
      lead.textContent = '…';
      frag.appendChild(lead);
    }

    for (const dotIdx of dotWindow.indices) {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = dotIdx === activeIndex ? 'mdc-dot mdc-dot-active' : 'mdc-dot';
      dot.setAttribute('data-mdc-dot', String(dotIdx));
      dot.setAttribute('aria-label', `Go to slide ${dotIdx + 1} of ${meta.total}`);
      const slideCaption = meta.slides[dotIdx]?.getAttribute('data-mdc-caption') ?? '';
      dot.title = slideCaption ? `Slide ${dotIdx + 1}: ${slideCaption}` : `Slide ${dotIdx + 1}`;
      if (dotIdx === activeIndex) {
        dot.setAttribute('aria-current', 'true');
      }
      frag.appendChild(dot);
    }

    if (dotWindow.hasTrailingOverflow) {
      const trail = document.createElement('span');
      trail.className = 'mdc-dot-ellipsis';
      trail.setAttribute('aria-hidden', 'true');
      trail.textContent = '…';
      frag.appendChild(trail);
    }

    dotsContainer.textContent = '';
    dotsContainer.appendChild(frag);
  }

  preloadAdjacentSlides(meta.slides, activeIndex);
}

function bindCarousel(root: HTMLElement): void {
  const meta = getCarouselMeta(root);
  if (meta.total === 0) {
    return;
  }

  meta.slides.forEach((slide) => attachImageErrorHandlers(slide));

  if (root.dataset.mdcKeyBound !== 'true') {
    root.dataset.mdcKeyBound = 'true';
    root.addEventListener('keydown', (event: KeyboardEvent) => {
      if (activeLightbox) {
        return;
      }
      const m = getCarouselMeta(root);
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        applyCarouselSlide(root, prevIndex(m.activeIndex, m.total, m.loop));
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        applyCarouselSlide(root, nextIndex(m.activeIndex, m.total, m.loop));
      } else if (event.key === 'Home') {
        event.preventDefault();
        applyCarouselSlide(root, 0);
      } else if (event.key === 'End') {
        event.preventDefault();
        applyCarouselSlide(root, m.total - 1);
      } else if ((event.key === 'Enter' || event.key === ' ') && m.enableLightbox && event.target === root) {
        event.preventDefault();
        openLightbox(m.slides, m.activeIndex, m.loop, (idx) => applyCarouselSlide(root, idx));
      }
    });
  }

  const viewport = root.querySelector<HTMLElement>('.mdc-viewport');
  if (viewport && viewport.dataset.mdcSwipeBound !== 'true') {
    viewport.dataset.mdcSwipeBound = 'true';
    let startX: number | null = null;
    let startY: number | null = null;

    viewport.addEventListener('pointerdown', (event: PointerEvent) => {
      startX = event.clientX;
      startY = event.clientY;
    });

    viewport.addEventListener('pointerup', (event: PointerEvent) => {
      if (startX === null || startY === null) {
        return;
      }
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      startX = null;
      startY = null;

      if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        const m = getCarouselMeta(root);
        applyCarouselSlide(root, dx < 0 ? nextIndex(m.activeIndex, m.total, m.loop) : prevIndex(m.activeIndex, m.total, m.loop));
      }
    });
  }

  if (root.dataset.mdcBound !== 'true') {
    root.dataset.mdcBound = 'true';
    applyCarouselSlide(root, meta.activeIndex);
  }
}

// Delegated click handler strictly scoped to `[data-mdc-carousel]` elements.
// Survives VS Code morphdom updates, async script loading order, and DOM re-renders.
document.addEventListener('click', (event: MouseEvent) => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) {
    return;
  }

  const root = target.closest<HTMLElement>('[data-mdc-carousel]');
  if (!root) {
    return;
  }

  const meta = getCarouselMeta(root);
  if (meta.total === 0) {
    return;
  }

  if (target.closest('[data-mdc-prev]')) {
    event.preventDefault();
    event.stopPropagation();
    applyCarouselSlide(root, prevIndex(meta.activeIndex, meta.total, meta.loop));
    return;
  }

  if (target.closest('[data-mdc-next]')) {
    event.preventDefault();
    event.stopPropagation();
    applyCarouselSlide(root, nextIndex(meta.activeIndex, meta.total, meta.loop));
    return;
  }

  const dotBtn = target.closest<HTMLElement>('[data-mdc-dot]');
  if (dotBtn) {
    event.preventDefault();
    event.stopPropagation();
    const idx = Number.parseInt(dotBtn.getAttribute('data-mdc-dot') ?? '', 10);
    if (Number.isFinite(idx)) {
      applyCarouselSlide(root, idx);
    }
    return;
  }

  if (target.closest('[data-mdc-expand]')) {
    event.preventDefault();
    event.stopPropagation();
    if (meta.enableLightbox) {
      openLightbox(meta.slides, meta.activeIndex, meta.loop, (idx) => applyCarouselSlide(root, idx));
    }
    return;
  }

  const img = target.closest<HTMLImageElement>('[data-mdc-slide] img');
  if (img && meta.enableLightbox) {
    const slide = img.closest<HTMLElement>('[data-mdc-slide]');
    if (!slide || slide.querySelector('.mdc-unresolved')) {
      return;
    }
    const idx = Number.parseInt(slide.getAttribute('data-mdc-slide') ?? '', 10);
    if (Number.isFinite(idx)) {
      event.preventDefault();
      event.stopPropagation();
      openLightbox(meta.slides, idx, meta.loop, (nextIdx) => applyCarouselSlide(root, nextIdx));
    }
  }
});

function hydrateAll(): void {
  document.querySelectorAll<HTMLElement>('[data-mdc-carousel]').forEach((el) => {
    bindCarousel(el);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', hydrateAll, { once: true });
} else {
  hydrateAll();
}

window.addEventListener('vscode.markdown.updateContent', hydrateAll);

if (typeof MutationObserver !== 'undefined') {
  const observer = new MutationObserver(() => {
    hydrateAll();
  });
  const startObserving = () => {
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
  };
  if (document.body) {
    startObserving();
  } else {
    document.addEventListener('DOMContentLoaded', startObserving, { once: true });
  }
}
