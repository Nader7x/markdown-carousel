import {
  attachScopedKeyboardHandler,
  attachSwipeHandler,
  clampIndex,
  nextIndex,
  openCarouselLightbox,
  preloadAdjacentSlides,
  prevIndex,
  renderPaginationDots,
  renderUnresolvedCard,
  type LightboxHandle,
} from '@markdown-carousel/core';

interface WindowWithMdcState extends Window {
  __mdcSlideState?: Record<string, number>;
}

const win = window as WindowWithMdcState;
if (!win.__mdcSlideState) {
  win.__mdcSlideState = {};
}
const slideState: Record<string, number> = win.__mdcSlideState;

let activeLightbox: LightboxHandle | null = null;

function openLightboxForCarousel(
  slides: HTMLElement[],
  startIndex: number,
  loop: boolean,
  onSync: (newIndex: number) => void,
): void {
  activeLightbox?.close();
  activeLightbox = openCarouselLightbox({
    slides,
    startIndex,
    loop,
    onSync,
    onClose: () => {
      activeLightbox = null;
    },
  });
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
      renderUnresolvedCard(slide, 'missing', img.getAttribute('src') ?? '');
    });
  });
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
  const saved =
    carouselId && typeof slideState[carouselId] === 'number'
      ? slideState[carouselId]
      : fallbackStart;
  const activeIndex = clampIndex(saved, total);
  return {
    slides,
    total,
    carouselId,
    loop,
    showCaptions,
    showCounter,
    enableLightbox,
    maxDots,
    activeIndex,
  };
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
    renderPaginationDots(
      dotsContainer,
      meta.total,
      activeIndex,
      meta.maxDots,
      (idx) => meta.slides[idx]?.getAttribute('data-mdc-caption') ?? '',
    );
  }

  preloadAdjacentSlides(meta.slides, activeIndex);
}

function bindCarousel(root: HTMLElement): void {
  const meta = getCarouselMeta(root);
  if (meta.total === 0) {
    return;
  }

  meta.slides.forEach((slide) => {
    attachImageErrorHandlers(slide);
  });

  if (root.dataset.mdcKeyBound !== 'true') {
    root.dataset.mdcKeyBound = 'true';
    attachScopedKeyboardHandler(root, {
      onPrev: () => {
        const m = getCarouselMeta(root);
        applyCarouselSlide(root, prevIndex(m.activeIndex, m.total, m.loop));
      },
      onNext: () => {
        const m = getCarouselMeta(root);
        applyCarouselSlide(root, nextIndex(m.activeIndex, m.total, m.loop));
      },
      onFirst: () => applyCarouselSlide(root, 0),
      onLast: () => {
        const m = getCarouselMeta(root);
        applyCarouselSlide(root, m.total - 1);
      },
      onExpand: () => {
        const m = getCarouselMeta(root);
        if (m.enableLightbox) {
          openLightboxForCarousel(m.slides, m.activeIndex, m.loop, (idx) =>
            applyCarouselSlide(root, idx),
          );
        }
      },
      isBlocked: () => activeLightbox !== null,
    });
  }

  const viewport = root.querySelector<HTMLElement>('.mdc-viewport');
  if (viewport && viewport.dataset.mdcSwipeBound !== 'true') {
    viewport.dataset.mdcSwipeBound = 'true';
    attachSwipeHandler(
      viewport,
      () => {
        const m = getCarouselMeta(root);
        applyCarouselSlide(root, nextIndex(m.activeIndex, m.total, m.loop));
      },
      () => {
        const m = getCarouselMeta(root);
        applyCarouselSlide(root, prevIndex(m.activeIndex, m.total, m.loop));
      },
    );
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
      openLightboxForCarousel(meta.slides, meta.activeIndex, meta.loop, (idx) =>
        applyCarouselSlide(root, idx),
      );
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
      openLightboxForCarousel(meta.slides, idx, meta.loop, (nextIdx) =>
        applyCarouselSlide(root, nextIdx),
      );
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
