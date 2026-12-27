export {
  CAROUSEL_THEMES,
  isCarouselFenceInfo,
  parseCarouselInfo,
  matchOpeningFence,
  isClosingFence,
  splitSlidesFenceAware,
  detectSingleImage,
  extractHeadingCaption,
  parseCarouselSource,
  type CarouselTheme,
  type CarouselLayout,
  type CarouselInfoFlags,
  type ParsedSlide,
  type ParsedCarousel,
  type SingleImageInfo,
} from './parser.js';

export {
  classifyPath,
  normalizeToFsPath,
  getFileExtension,
  getImageMimeType,
  isImageExtensionAllowed,
  encodeRelativePathForMarkdown,
  rewriteMarkdownImageTargets,
  computeCarouselFingerprint,
  type PathKind,
  type MarkdownImageMatch,
} from './paths.js';

export {
  clampIndex,
  nextIndex,
  prevIndex,
  getDotWindow,
  type DotWindow,
} from './state.js';

export {
  UNRESOLVED_MESSAGES,
  defaultCreateElement,
  renderUnresolvedCard,
  getEffectivePageSize,
  formatSlideCounter,
  renderPaginationDots,
  renderThumbnailStrip,
  preloadAdjacentSlides,
  attachSwipeHandler,
  attachScopedKeyboardHandler,
  clampZoomScale,
  openCarouselLightbox,
  type UnresolvedReason,
  type UnresolvedMeta,
  type ElementCreateOptions,
  type DomElementFactory,
  type SwipeOptions,
  type ScopedKeyboardHandlers,
  type LightboxOptions,
  type LightboxHandle,
} from './controller/index.js';

export {
  naturalCompareFilenames,
  filenameToCaption,
  buildCarouselMarkdownFromFiles,
  type CarouselFolderItem,
  type BuildCarouselMarkdownOptions,
} from './folder.js';

export {
  DEFAULT_MAX_PERSISTED_ENTRIES,
  DEFAULT_STORAGE_KEY,
  BoundedSlideStateStore,
  loadPersistedSlideState,
  savePersistedSlideState,
  clearPersistedSlideState,
  type StorageLike,
} from './persistence.js';
