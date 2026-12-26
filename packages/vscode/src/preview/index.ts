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
  closeBtn.addEventListener('click', () => closeLightbox());
  zoomBtn.addEventListener('click', toggleZoom);
  imgEl.addEventListener('click', toggleZoom);
  prevBtn.addEventListener('click', () => {
    renderLightboxSlide(session, prevIndex(session.index, slides.length, loop));
  });
  nextBtn.addEventListener('click', () => {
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
    existingImg.style.display = 'none';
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

  const images = slide.querySelectorAll('img');
  images.forEach((img) => {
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

function bindCarousel(root: HTMLElement): void {
  if (root.dataset.mdcBound === 'true') {
    return;
  }
  root.dataset.mdcBound = 'true';

  const slides = Array.from(root.querySelectorAll<HTMLElement>('[data-mdc-slide]'));
  const total = slides.length;
  if (total === 0) {
    return;
  }

  const carouselId = root.getAttribute('data-mdc-id') ?? '';
  const loop = root.getAttribute('data-mdc-loop') === 'true';
  const showCaptions = root.getAttribute('data-mdc-show-captions') !== 'false';
  const showCounter = root.getAttribute('data-mdc-show-counter') !== 'false';
  const enableLightbox = root.getAttribute('data-mdc-enable-lightbox') !== 'false';
  const maxDots = Number.parseInt(root.getAttribute('data-mdc-max-dots') ?? '16', 10) || 16;
  const fallbackStart = Number.parseInt(root.getAttribute('data-mdc-initial-index') ?? '0', 10) || 0;

  const savedIndex = carouselId && typeof slideState[carouselId] === 'number'
    ? slideState[carouselId]
    : fallbackStart;

  let activeIndex = clampIndex(savedIndex, total);

  const prevBtn = root.querySelector<HTMLButtonElement>('[data-mdc-prev]');
  const nextBtn = root.querySelector<HTMLButtonElement>('[data-mdc-next]');
  const dotsContainer = root.querySelector<HTMLElement>('[data-mdc-dots]');
  const captionEl = root.querySelector<HTMLElement>('[data-mdc-caption-display]');
  const counterEl = root.querySelector<HTMLElement>('[data-mdc-counter]');
  const expandBtn = root.querySelector<HTMLButtonElement>('[data-mdc-expand]');

  const renderDots = (): void => {
    if (!dotsContainer) {
      return;
    }
    const dotWindow = getDotWindow(total, activeIndex, maxDots);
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
      dot.setAttribute('aria-label', `Go to slide ${dotIdx + 1} of ${total}`);
      const slideCaption = slides[dotIdx]?.getAttribute('data-mdc-caption') ?? '';
      dot.title = slideCaption ? `Slide ${dotIdx + 1}: ${slideCaption}` : `Slide ${dotIdx + 1}`;
      if (dotIdx === activeIndex) {
        dot.setAttribute('aria-current', 'true');
      }
      dot.addEventListener('click', () => setSlide(dotIdx));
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
  };

  const setSlide = (newIndex: number): void => {
    activeIndex = clampIndex(newIndex, total);
    if (carouselId) {
      slideState[carouselId] = activeIndex;
    }

    slides.forEach((slide, idx) => {
      const isActive = idx === activeIndex;
      slide.hidden = !isActive;
      slide.setAttribute('data-active', isActive ? 'true' : 'false');
    });

    const activeSlide = slides[activeIndex];
    const hasImage = Boolean(activeSlide?.querySelector('img') && !activeSlide?.querySelector('.mdc-unresolved'));

    if (prevBtn) {
      prevBtn.disabled = total <= 1 || (!loop && activeIndex === 0);
    }
    if (nextBtn) {
      nextBtn.disabled = total <= 1 || (!loop && activeIndex === total - 1);
    }
    if (captionEl && showCaptions) {
      captionEl.textContent = activeSlide?.getAttribute('data-mdc-caption') ?? '';
    }
    if (counterEl && showCounter) {
      counterEl.textContent = `${activeIndex + 1} / ${total}`;
    }
    if (expandBtn) {
      expandBtn.hidden = !enableLightbox || !hasImage;
    }

    renderDots();
    preloadAdjacentSlides(slides, activeIndex);
  };

  slides.forEach((slide, idx) => {
    attachImageErrorHandlers(slide);
    if (enableLightbox) {
      slide.querySelectorAll('img').forEach((img) => {
        img.addEventListener('click', (event) => {
          if (slide.querySelector('.mdc-unresolved')) {
            return;
          }
          event.stopPropagation();
          openLightbox(slides, idx, loop, setSlide);
        });
      });
    }
  });

  prevBtn?.addEventListener('click', () => {
    setSlide(prevIndex(activeIndex, total, loop));
  });

  nextBtn?.addEventListener('click', () => {
    setSlide(nextIndex(activeIndex, total, loop));
  });

  expandBtn?.addEventListener('click', () => {
    openLightbox(slides, activeIndex, loop, setSlide);
  });

  // Keyboard navigation strictly scoped to this focused carousel container.
  root.addEventListener('keydown', (event: KeyboardEvent) => {
    if (activeLightbox) {
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSlide(prevIndex(activeIndex, total, loop));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSlide(nextIndex(activeIndex, total, loop));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setSlide(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setSlide(total - 1);
    } else if ((event.key === 'Enter' || event.key === ' ') && enableLightbox && event.target === root) {
      event.preventDefault();
      openLightbox(slides, activeIndex, loop, setSlide);
    }
  });

  // Pointer/touch horizontal swipe (>= 40px horizontal, ignoring vertical scrolls).
  let pointerStartX: number | null = null;
  let pointerStartY: number | null = null;
  const viewport = root.querySelector<HTMLElement>('.mdc-viewport');

  viewport?.addEventListener('pointerdown', (event: PointerEvent) => {
    pointerStartX = event.clientX;
    pointerStartY = event.clientY;
  });

  viewport?.addEventListener('pointerup', (event: PointerEvent) => {
    if (pointerStartX === null || pointerStartY === null) {
      return;
    }
    const dx = event.clientX - pointerStartX;
    const dy = event.clientY - pointerStartY;
    pointerStartX = null;
    pointerStartY = null;

    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) {
        setSlide(nextIndex(activeIndex, total, loop));
      } else {
        setSlide(prevIndex(activeIndex, total, loop));
      }
    }
  });

  setSlide(activeIndex);
}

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
