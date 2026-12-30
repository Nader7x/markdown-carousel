import type { MarkdownIt } from 'markdown-it';
import type { Token } from 'markdown-it';
import {
  clampIndex,
  computeCarouselFingerprint,
  getDotWindow,
  isCarouselFenceInfo,
  parseCarouselSource,
  rewriteMarkdownImageTargets,
  sanitizeCarouselHeight,
} from '@markdown-carousel/core';
import { DEFAULT_CAROUSEL_CONFIG, type CarouselConfig } from './config.js';
import {
  LocalImageCache,
  resolveImageTarget,
  resolveVideoTarget,
  type ResolveContext,
  type UnresolvedReason,
} from './pathResolver.js';

export interface CarouselPluginOptions {
  getConfig: () => CarouselConfig;
  getResolveContext: (env: Record<string, unknown>) => ResolveContext;
  cache?: LocalImageCache;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fallbackFence(
  tokens: Token[],
  idx: number,
  _options: MarkdownIt['options'],
  _self: { renderToken: (tokens: Token[], idx: number, options: MarkdownIt['options']) => string },
): string {
  const token = tokens[idx];
  if (!token) {
    return '';
  }
  const escaped = escapeHtml(token.content);
  const langName = token.info.trim().split(/\s+/, 1)[0] ?? '';
  const langClass = langName ? ` class="language-${escapeHtml(langName)}"` : '';
  return `<pre><code${langClass}>${escaped}</code></pre>\n`;
}

/**
 * Installs the surgical `carousel` fence renderer onto a markdown-it instance.
 * Every non-`carousel` fence delegates straight through to the original fence rule
 * with zero mutation to tokens, options, or env.
 */
export function createCarouselMarkdownItPlugin(
  pluginOptions: CarouselPluginOptions,
): (md: MarkdownIt) => MarkdownIt {
  const sharedCache = pluginOptions.cache ?? new LocalImageCache();
  const ordinalByEnv = new WeakMap<object, number>();

  return (md: MarkdownIt): MarkdownIt => {
    const defaultFence = md.renderer.rules.fence?.bind(md.renderer.rules);

    md.renderer.rules.fence = (tokens, idx, options, env, self) => {
      const token = tokens[idx];
      if (!token || !isCarouselFenceInfo(token.info)) {
        return defaultFence
          ? defaultFence(tokens, idx, options, env, self)
          : fallbackFence(tokens, idx, options, self);
      }

      const mdEnv = (env && typeof env === 'object' ? env : {}) as Record<string, unknown>;
      const depth = typeof mdEnv.__mdcDepth === 'number' ? mdEnv.__mdcDepth : 0;
      if (depth >= 1) {
        return defaultFence
          ? defaultFence(tokens, idx, options, env, self)
          : fallbackFence(tokens, idx, options, self);
      }

      const ordinal = ordinalByEnv.get(mdEnv) ?? 0;
      ordinalByEnv.set(mdEnv, ordinal + 1);

      const config = pluginOptions.getConfig();
      const parsed = parseCarouselSource(token.content, token.info);
      const carouselId = computeCarouselFingerprint(token.content, ordinal);

      const loop = parsed.flags.loop ?? config.loop;
      const showCaptions = parsed.flags.showCaptions ?? config.showCaptions;
      const showCounter = config.showCounter;
      const enableLightbox = config.enableLightbox;
      const showFilmstrip = parsed.flags.showFilmstrip ?? config.showFilmstrip;
      const rememberPosition = config.rememberSlidePosition;
      const layout = parsed.flags.layout ?? 'single';
      const theme = parsed.flags.theme ?? config.theme ?? 'auto';
      const themeAttr = theme && theme !== 'auto' ? ` data-mdc-theme="${escapeHtml(theme)}"` : '';
      const layoutAttr = layout === '2up' ? ' data-mdc-layout="2up"' : '';
      const filmstripAttr = showFilmstrip ? ' data-mdc-filmstrip="true"' : '';
      const rememberAttr = ` data-mdc-remember="${rememberPosition ? 'true' : 'false'}"`;
      const maxDots = Math.max(3, Math.trunc(config.maxDots || DEFAULT_CAROUSEL_CONFIG.maxDots));
      const maxHeight = sanitizeCarouselHeight(
        parsed.flags.height ?? config.maxHeight,
        DEFAULT_CAROUSEL_CONFIG.maxHeight,
      );
      const fitAttr = parsed.flags.fit === 'cover' ? ' data-mdc-fit="cover"' : '';
      const autoplayMs = parsed.flags.autoplaySeconds
        ? Math.round(parsed.flags.autoplaySeconds * 1000)
        : 0;
      const autoplayAttr = autoplayMs >= 1000 ? ` data-mdc-autoplay-ms="${autoplayMs}"` : '';
      const dataLineAttr =
        Array.isArray(token.map) && typeof token.map[0] === 'number'
          ? ` data-line="${token.map[0]}"`
          : '';

      if (parsed.isEmpty) {
        return [
          `<section class="mdc-carousel" role="region" aria-roledescription="carousel" aria-label="Empty carousel" tabindex="0" data-mdc-carousel data-mdc-id="${escapeHtml(carouselId)}" data-mdc-slide-count="0" style="--mdc-max-height: ${escapeHtml(maxHeight)}"${dataLineAttr}>`,
          `<div class="mdc-viewport"><div class="mdc-empty">Empty carousel — add Markdown slides separated by <code>&lt;!-- slide --&gt;</code>.</div></div>`,
          `</section>\n`,
        ].join('');
      }

      const total = parsed.slides.length;
      const initialIndex = clampIndex(parsed.flags.startIndex ?? 0, total);
      const baseResolveCtx = pluginOptions.getResolveContext(mdEnv);
      const resolveCtx: ResolveContext = {
        ...baseResolveCtx,
        cache: baseResolveCtx.cache ?? sharedCache,
      };

      const childEnv: Record<string, unknown> = {
        ...mdEnv,
        __mdcDepth: depth + 1,
      };

      // Before/After split compare mode (when compare flag is set on 2 single-image slides).
      const isCompareMode =
        parsed.flags.compare === true &&
        total === 2 &&
        Boolean(parsed.slides[0]?.isSingleImage && parsed.slides[1]?.isSingleImage);

      if (isCompareMode && parsed.slides[0] && parsed.slides[1]) {
        const beforeSlide = parsed.slides[0];
        const afterSlide = parsed.slides[1];
        const beforeRes = resolveImageTarget(beforeSlide.imageTarget ?? '', resolveCtx);
        const afterRes = resolveImageTarget(afterSlide.imageTarget ?? '', resolveCtx);
        const beforeLabel = beforeSlide.caption || 'Before';
        const afterLabel = afterSlide.caption || 'After';
        const footerHtml =
          showCaptions || enableLightbox
            ? `<div class="mdc-footer"><span class="mdc-caption" dir="auto">${escapeHtml(beforeLabel)} ↔ ${escapeHtml(afterLabel)}</span></div>`
            : '';

        return [
          `<section class="mdc-carousel" role="region" aria-roledescription="carousel" aria-label="Before and after comparison" tabindex="0"`,
          ` data-mdc-carousel data-mdc-id="${escapeHtml(carouselId)}" data-mdc-compare="true" data-mdc-slide-count="2"`,
          `${themeAttr}${fitAttr} style="--mdc-max-height: ${escapeHtml(maxHeight)}"${dataLineAttr}>`,
          `<div class="mdc-viewport">`,
          `<div class="mdc-compare" data-mdc-compare-container>`,
          `<div class="mdc-compare-layer"><img class="mdc-compare-img" src="${escapeHtml(beforeRes.src)}" alt="${escapeHtml(beforeLabel)}" decoding="async" /><span class="mdc-compare-badge mdc-compare-badge-before" dir="auto">${escapeHtml(beforeLabel)}</span></div>`,
          `<div class="mdc-compare-layer mdc-compare-after"><img class="mdc-compare-img" src="${escapeHtml(afterRes.src)}" alt="${escapeHtml(afterLabel)}" decoding="async" /><span class="mdc-compare-badge mdc-compare-badge-after" dir="auto">${escapeHtml(afterLabel)}</span></div>`,
          `<div class="mdc-compare-handle" data-mdc-compare-handle role="slider" tabindex="0" aria-label="Before and after split slider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"></div>`,
          `</div></div>`,
          footerHtml,
          `</section>\n`,
        ].join('');
      }

      const slidesHtml: string[] = [];
      const slideCaptions: string[] = [];

      for (let i = 0; i < total; i += 1) {
        const slide = parsed.slides[i];
        if (!slide) {
          continue;
        }
        let firstUnresolvedReason: UnresolvedReason | undefined;
        let firstUnresolvedPath: string | undefined;

        let renderedSlide: string;
        if (slide.isSingleVideo && slide.videoTarget) {
          const resolved = resolveVideoTarget(slide.videoTarget, resolveCtx);
          if (resolved.unresolvedReason) {
            firstUnresolvedReason = resolved.unresolvedReason;
            firstUnresolvedPath = resolved.originalPath ?? slide.videoTarget;
            renderedSlide = `<p><video controls playsinline preload="metadata" src=""></video></p>`;
          } else {
            renderedSlide = `<p><video controls playsinline preload="metadata" src="${escapeHtml(resolved.src)}" aria-label="${escapeHtml(slide.caption || 'Video slide')}"></video></p>`;
          }
        } else {
          const rewrittenMd = rewriteMarkdownImageTargets(slide.content, (match) => {
            const resolved = resolveImageTarget(match.rawTarget, resolveCtx);
            if (resolved.unresolvedReason && !firstUnresolvedReason) {
              firstUnresolvedReason = resolved.unresolvedReason;
              firstUnresolvedPath = resolved.originalPath ?? match.rawTarget;
            }
            return resolved.src;
          });

          renderedSlide = md.render(rewrittenMd, childEnv);
          // Ensure non-active slides use lazy loading + async decoding on initial paint.
          const isInitial = i === initialIndex;
          if (!isInitial) {
            renderedSlide = renderedSlide.replace(
              /<img\b(?![^>]*\bloading=)/gi,
              '<img loading="lazy" decoding="async"',
            );
          } else {
            renderedSlide = renderedSlide.replace(
              /<img\b(?![^>]*\bdecoding=)/gi,
              '<img decoding="async"',
            );
          }
        }

        const isInitial = i === initialIndex;
        const slideClasses =
          slide.isSingleImage || slide.isSingleVideo
            ? 'mdc-slide mdc-slide-image'
            : 'mdc-slide mdc-slide-rich';
        const captionAttr = slide.caption ? ` data-mdc-caption="${escapeHtml(slide.caption)}"` : '';
        const unresolvedAttrs =
          firstUnresolvedReason && firstUnresolvedPath
            ? ` data-mdc-unresolved-reason="${escapeHtml(firstUnresolvedReason)}" data-mdc-original-src="${escapeHtml(firstUnresolvedPath)}"`
            : '';
        const hiddenAttr = isInitial ? '' : ' hidden';
        const activeAttr = isInitial ? 'true' : 'false';

        slideCaptions.push(slide.caption);
        const labelId = `${carouselId}-sl-${i}`;
        slidesHtml.push(
          `<div class="${slideClasses}" role="group" aria-roledescription="slide" aria-labelledby="${escapeHtml(labelId)}" data-mdc-slide="${i}" data-active="${activeAttr}"${captionAttr}${unresolvedAttrs}${hiddenAttr}><span id="${escapeHtml(labelId)}" class="mdc-sr-only">Slide ${i + 1} of ${total}</span>${renderedSlide}</div>`,
        );
      }

      const prevDisabled = total <= 1 || (!loop && initialIndex === 0) ? ' disabled' : '';
      const nextDisabled = total <= 1 || (!loop && initialIndex === total - 1) ? ' disabled' : '';
      const dotWindow = getDotWindow(total, initialIndex, maxDots);

      const dotsHtml: string[] = [];
      if (dotWindow.hasLeadingOverflow) {
        dotsHtml.push(`<span class="mdc-dot-ellipsis" aria-hidden="true">…</span>`);
      }
      for (const dotIdx of dotWindow.indices) {
        const isActive = dotIdx === initialIndex;
        const caption = slideCaptions[dotIdx] ?? '';
        const title = caption ? `Slide ${dotIdx + 1}: ${caption}` : `Slide ${dotIdx + 1}`;
        const activeClass = isActive ? ' mdc-dot-active' : '';
        const ariaCurrent = isActive ? ' aria-current="true"' : '';
        dotsHtml.push(
          `<button type="button" class="mdc-dot${activeClass}" data-mdc-dot="${dotIdx}" aria-label="Go to slide ${dotIdx + 1} of ${total}" title="${escapeHtml(title)}"${ariaCurrent}></button>`,
        );
      }
      if (dotWindow.hasTrailingOverflow) {
        dotsHtml.push(`<span class="mdc-dot-ellipsis" aria-hidden="true">…</span>`);
      }

      const initialCaption = slideCaptions[initialIndex] ?? '';
      const showFooter = showCaptions || showCounter || enableLightbox;
      const autoplayBtnHtml =
        autoplayMs >= 1000 && total > 1
          ? `<button type="button" class="mdc-expand-btn" data-mdc-autoplay-toggle aria-label="Toggle autoplay" title="Toggle autoplay">⏸</button>`
          : '';
      const gridBtnHtml =
        total > 1
          ? `<button type="button" class="mdc-expand-btn" data-mdc-grid-toggle aria-label="Toggle overview grid (G)" title="Overview grid (G)">⊞</button>`
          : '';
      const expandBtnHtml = enableLightbox
        ? `<button type="button" class="mdc-expand-btn" data-mdc-expand aria-label="Open slide image in lightbox" title="Expand image">⤢</button>`
        : '';
      const counterHtml = showCounter
        ? `<span class="mdc-counter" data-mdc-counter>${initialIndex + 1} / ${total}</span>`
        : '';
      const captionHtml = showCaptions
        ? `<span class="mdc-caption" data-mdc-caption-display dir="auto">${escapeHtml(initialCaption)}</span>`
        : `<span class="mdc-caption" data-mdc-caption-display dir="auto"></span>`;

      const headerHtml = [
        `<div class="mdc-header">`,
        `<button type="button" class="mdc-nav-btn" data-mdc-prev aria-label="Previous slide"${prevDisabled}>Previous</button>`,
        `<div class="mdc-dots" data-mdc-dots role="tablist" aria-label="Slide pagination">${dotsHtml.join('')}</div>`,
        `<button type="button" class="mdc-nav-btn" data-mdc-next aria-label="Next slide"${nextDisabled}>Next</button>`,
        `</div>`,
      ].join('');

      const footerHtml = showFooter
        ? [
            `<div class="mdc-footer">`,
            captionHtml,
            `<div class="mdc-meta">${counterHtml}${autoplayBtnHtml}${gridBtnHtml}${expandBtnHtml}</div>`,
            `</div>`,
          ].join('')
        : '';

      return [
        `<section class="mdc-carousel" role="region" aria-roledescription="carousel" aria-label="Markdown carousel (${total} ${total === 1 ? 'slide' : 'slides'})" tabindex="0"`,
        ` data-mdc-carousel`,
        ` data-mdc-id="${escapeHtml(carouselId)}"`,
        ` data-mdc-slide-count="${total}"`,
        ` data-mdc-initial-index="${initialIndex}"`,
        ` data-mdc-loop="${loop ? 'true' : 'false'}"`,
        ` data-mdc-show-captions="${showCaptions ? 'true' : 'false'}"`,
        ` data-mdc-show-counter="${showCounter ? 'true' : 'false'}"`,
        ` data-mdc-enable-lightbox="${enableLightbox ? 'true' : 'false'}"`,
        ` data-mdc-max-dots="${maxDots}"`,
        `${themeAttr}`,
        `${layoutAttr}`,
        `${filmstripAttr}`,
        `${fitAttr}`,
        `${autoplayAttr}`,
        `${rememberAttr}`,
        ` style="--mdc-max-height: ${escapeHtml(maxHeight)}"`,
        `${dataLineAttr}>`,
        headerHtml,
        `<div class="mdc-viewport">${slidesHtml.join('')}</div>`,
        `<div class="mdc-overview-grid" data-mdc-grid hidden></div>`,
        `<div class="mdc-filmstrip" data-mdc-filmstrip${showFilmstrip ? '' : ' hidden'}></div>`,
        footerHtml,
        `</section>\n`,
      ].join('');
    };

    return md;
  };
}
