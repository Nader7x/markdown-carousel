import {
  attachAutoplayController,
  attachCompareSlider,
  attachScopedKeyboardHandler,
  attachSwipeHandler,
  clampIndex,
  formatSlideCounter,
  getEffectivePageSize,
  loadPersistedSlideState,
  nextIndex,
  openCarouselLightbox,
  pauseInactiveVideos,
  preloadAdjacentSlides,
  prevIndex,
  renderPaginationDots,
  renderThumbnailStrip,
  renderUnresolvedCard,
  savePersistedSlideState,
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

// Safe persistence: never call acquireVsCodeApi() because VS Code's built-in Markdown
// preview webview already owns it. Use bounded sessionStorage with graceful fallback.
function getSafeSessionStorage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

const persistedStore = loadPersistedSlideState(getSafeSessionStorage());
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
  const showFilmstrip = root.getAttribute('data-mdc-filmstrip') === 'true';
  const rememberPosition = root.getAttribute('data-mdc-remember') !== 'false';
  const layout = root.getAttribute('data-mdc-layout');
  const maxDots = Number.parseInt(root.getAttribute('data-mdc-max-dots') ?? '16', 10) || 16;
  const fallbackStart =
    Number.parseInt(root.getAttribute('data-mdc-initial-index') ?? '0', 10) || 0;
  const pageSize = getEffectivePageSize(root, layout);

  let saved: number | undefined;
  if (carouselId && typeof slideState[carouselId] === 'number') {
    saved = slideState[carouselId];
  } else if (carouselId && rememberPosition) {
    saved = persistedStore.get(carouselId);
  }
  const activeIndex = clampIndex(saved ?? fallbackStart, total);

  return {
    slides,
    total,
    carouselId,
    loop,
    showCaptions,
    showCounter,
    enableLightbox,
    showFilmstrip,
    rememberPosition,
    layout,
    pageSize,
    maxDots,
    activeIndex,
  };
}

function toggleOverviewGrid(root: HTMLElement, forceState?: boolean): void {
  const gridEl = root.querySelector<HTMLElement>('[data-mdc-grid]');
  const viewport = root.querySelector<HTMLElement>('.mdc-viewport');
  if (!gridEl || !viewport) {
    return;
  }
  const show = forceState ?? gridEl.hidden;
  gridEl.hidden = !show;
  viewport.hidden = show;
  if (show) {
    const meta = getCarouselMeta(root);
    renderThumbnailStrip(
      gridEl,
      meta.slides,
      meta.activeIndex,
      (idx) => meta.slides[idx]?.getAttribute('data-mdc-caption') ?? '',
      {
        mode: 'grid',
        onSelect: (idx) => {
          applyCarouselSlide(root, idx);
          toggleOverviewGrid(root, false);
        },
      },
    );
  }
}

function applyCarouselSlide(root: HTMLElement, newIndex: number): void {
  const meta = getCarouselMeta(root);
  if (meta.total === 0) {
    return;
  }

  const activeIndex = clampIndex(newIndex, meta.total);
  if (meta.carouselId) {
    slideState[meta.carouselId] = activeIndex;
    if (meta.rememberPosition) {
      persistedStore.set(meta.carouselId, activeIndex);
      savePersistedSlideState(getSafeSessionStorage(), persistedStore);
    }
  }

  const viewport = root.querySelector<HTMLElement>('.mdc-viewport');
  const is2Up = meta.pageSize === 2;
  viewport?.classList.toggle('mdc-viewport-2up', is2Up);

  const activeIndices: number[] = [];
  meta.slides.forEach((slide, idx) => {
    const isVisible = is2Up
      ? idx === activeIndex || (idx === activeIndex + 1 && idx < meta.total)
      : idx === activeIndex;
    slide.hidden = !isVisible;
    slide.setAttribute('data-active', isVisible ? 'true' : 'false');
    if (isVisible) {
      activeIndices.push(idx);
    }
  });
  pauseInactiveVideos(meta.slides, activeIndices);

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
  const filmstripEl = root.querySelector<HTMLElement>('[data-mdc-filmstrip]');

  if (prevBtn) {
    prevBtn.disabled = meta.total <= 1 || (!meta.loop && activeIndex === 0);
  }
  if (nextBtn) {
    const atEnd = is2Up ? activeIndex + 2 >= meta.total : activeIndex >= meta.total - 1;
    nextBtn.disabled = meta.total <= 1 || (!meta.loop && atEnd);
  }
  if (captionEl && meta.showCaptions) {
    captionEl.textContent = is2Up ? '' : (activeSlide?.getAttribute('data-mdc-caption') ?? '');
  }
  if (counterEl && meta.showCounter) {
    counterEl.textContent = formatSlideCounter(activeIndex, meta.total, meta.pageSize);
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
  if (filmstripEl && meta.showFilmstrip) {
    filmstripEl.hidden = false;
    renderThumbnailStrip(
      filmstripEl,
      meta.slides,
      activeIndex,
      (idx) => meta.slides[idx]?.getAttribute('data-mdc-caption') ?? '',
      {
        mode: 'filmstrip',
        onSelect: (idx) => applyCarouselSlide(root, idx),
      },
    );
  }

  preloadAdjacentSlides(meta.slides, activeIndex);
}

function stepSlide(root: HTMLElement, dir: 1 | -1): void {
  const m = getCarouselMeta(root);
  if (m.pageSize === 2) {
    const target = dir === 1 ? m.activeIndex + 2 : m.activeIndex - 2;
    if (dir === 1 && target >= m.total) {
      applyCarouselSlide(root, m.loop ? 0 : Math.max(0, m.total - 2));
    } else if (dir === -1 && target < 0) {
      applyCarouselSlide(root, m.loop ? Math.max(0, m.total - 2) : 0);
    } else {
      applyCarouselSlide(root, target);
    }
    return;
  }
  applyCarouselSlide(
    root,
    dir === 1
      ? nextIndex(m.activeIndex, m.total, m.loop)
      : prevIndex(m.activeIndex, m.total, m.loop),
  );
}

function bindCarousel(root: HTMLElement): void {
  const compareContainer = root.querySelector<HTMLElement>('[data-mdc-compare-container]');
  if (compareContainer) {
    if (compareContainer.dataset.mdcCompareBound !== 'true') {
      compareContainer.dataset.mdcCompareBound = 'true';
      attachCompareSlider(compareContainer);
    }
    return;
  }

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
      onPrev: () => stepSlide(root, -1),
      onNext: () => stepSlide(root, 1),
      onFirst: () => applyCarouselSlide(root, 0),
      onLast: () => applyCarouselSlide(root, getCarouselMeta(root).total - 1),
      onToggleGrid: () => toggleOverviewGrid(root),
      onEscape: () => toggleOverviewGrid(root, false),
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
      () => stepSlide(root, 1),
      () => stepSlide(root, -1),
    );
  }

  if (root.dataset.mdcBound !== 'true') {
    root.dataset.mdcBound = 'true';
    applyCarouselSlide(root, meta.activeIndex);
  }

  const autoplayMs = Number.parseInt(root.getAttribute('data-mdc-autoplay-ms') ?? '0', 10);
  if (autoplayMs >= 1000 && meta.total > 1 && root.dataset.mdcAutoplayBound !== 'true') {
    root.dataset.mdcAutoplayBound = 'true';
    const toggleBtn = root.querySelector<HTMLButtonElement>('[data-mdc-autoplay-toggle]');
    attachAutoplayController(root, autoplayMs, () => stepSlide(root, 1), toggleBtn);
  }
}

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
    stepSlide(root, -1);
    return;
  }

  if (target.closest('[data-mdc-next]')) {
    event.preventDefault();
    event.stopPropagation();
    stepSlide(root, 1);
    return;
  }

  if (target.closest('[data-mdc-grid-toggle]')) {
    event.preventDefault();
    event.stopPropagation();
    toggleOverviewGrid(root);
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
