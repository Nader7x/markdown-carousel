import type { CarouselTheme } from '@markdown-carousel/core';

export interface CarouselConfig {
  loop: boolean;
  showCaptions: boolean;
  showCounter: boolean;
  enableLightbox: boolean;
  maxHeight: string;
  maxDots: number;
  resolveExternalLocalImages: boolean;
  maxInlineImageSizeMB: number;
  theme: CarouselTheme;
  showFilmstrip: boolean;
  rememberSlidePosition: boolean;
}

export const DEFAULT_CAROUSEL_CONFIG: CarouselConfig = {
  loop: false,
  showCaptions: true,
  showCounter: true,
  enableLightbox: true,
  maxHeight: '72vh',
  maxDots: 16,
  resolveExternalLocalImages: true,
  maxInlineImageSizeMB: 15,
  theme: 'auto',
  showFilmstrip: false,
  rememberSlidePosition: true,
};
