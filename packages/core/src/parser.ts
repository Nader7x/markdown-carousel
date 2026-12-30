import { isVideoExtensionAllowed } from './paths.js';

export type CarouselTheme =
  | 'auto'
  | 'minimal'
  | 'glass'
  | 'liquid-glass'
  | 'dimmed-glass'
  | 'midnight'
  | 'aurora'
  | 'sunset'
  | 'forest'
  | 'warm'
  | 'nord'
  | 'contrast';

export const CAROUSEL_THEMES: readonly CarouselTheme[] = [
  'auto',
  'minimal',
  'glass',
  'liquid-glass',
  'dimmed-glass',
  'midnight',
  'aurora',
  'sunset',
  'forest',
  'warm',
  'nord',
  'contrast',
] as const;

export type CarouselLayout = 'single' | '2up';
export type CarouselFit = 'contain' | 'cover';

export interface CarouselInfoFlags {
  /** Override loop setting if specified in the fence info string. */
  loop?: boolean;
  /** Override caption visibility if specified in the fence info string (e.g. `caption=off`). */
  showCaptions?: boolean;
  /** Optional 0-based initial slide index parsed from `start=N` (1-based in Markdown). */
  startIndex?: number;
  /** Optional per-carousel theme override parsed from `theme=<name>`. */
  theme?: CarouselTheme;
  /** Optional slide layout mode (`single` default or `2up` side-by-side). */
  layout?: CarouselLayout;
  /** Optional filmstrip thumbnail bar visibility (`filmstrip`, `filmstrip=on|off`). */
  showFilmstrip?: boolean;
  /** Optional interactive Before/After split compare mode (`compare`). */
  compare?: boolean;
  /** Optional per-carousel max height override (e.g. `height=480px`, `height=60vh`). */
  height?: string;
  /** Optional image/video fit mode (`fit=contain` | `fit=cover`). */
  fit?: CarouselFit;
  /** Optional autoplay interval in seconds (e.g. `autoplay=4s`). */
  autoplaySeconds?: number;
}

export interface SlideDirectiveMeta {
  title?: string;
  caption?: string;
}

export interface ParsedSlide {
  /** 0-based index within the carousel. */
  index: number;
  /** Raw slide Markdown with trailing/leading blank lines trimmed. */
  content: string;
  /** True when the slide consists solely of a single Markdown image or Obsidian wikilink embed. */
  isSingleImage: boolean;
  /** True when the slide consists solely of a single video embed (`.mp4`, `.webm`, `.mov`). */
  isSingleVideo?: boolean;
  /** Derived caption (directive caption/title, image alt text, wikilink alias, or first heading). */
  caption: string;
  /** Optional explicit title from `<!-- slide: title="..." -->`. */
  directiveTitle?: string;
  /** Image target when `isSingleImage` is true. */
  imageTarget?: string;
  /** Image syntax kind when `isSingleImage` is true. */
  imageKind?: 'markdown' | 'wikilink';
  /** Video target when `isSingleVideo` is true. */
  videoTarget?: string;
  /** Video syntax kind when `isSingleVideo` is true. */
  videoKind?: 'markdown' | 'wikilink';
}

export interface ParsedCarousel {
  flags: CarouselInfoFlags;
  slides: ParsedSlide[];
  isEmpty: boolean;
}

const SLIDE_DELIMITER_RE = /^\s*<!--\s*slide(?:\s*:\s*([\s\S]*?))?\s*-->\s*$/i;
const OPENING_FENCE_RE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const HEADING_RE = /^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$/;

/**
 * Validates a CSS length value suitable for `--mdc-max-height`.
 */
export function sanitizeCarouselHeight(raw: string | undefined, fallback = '72vh'): string {
  if (!raw) {
    return fallback;
  }
  const trimmed = raw.trim();
  if (/^[0-9.]+(?:px|vh|vw|rem|em|%|dvh|svh)$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

/**
 * Parses optional key/value metadata from a slide delimiter directive:
 * e.g. `title="Checkout Quote (Cairo)" caption="Custom note"`
 * Malformed fragments are ignored gracefully without throwing.
 */
export function parseSlideDirective(rawAttrs: string | undefined): SlideDirectiveMeta {
  const meta: SlideDirectiveMeta = {};
  if (!rawAttrs?.trim()) {
    return meta;
  }
  const attrRe = /([a-zA-Z_][\w-]*)\s*=\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^\s"']+))/g;
  let match: RegExpExecArray | null = attrRe.exec(rawAttrs);
  while (match !== null) {
    const key = match[1]?.toLowerCase();
    const rawVal = match[2] ?? match[3] ?? match[4] ?? '';
    const value = rawVal.replace(/\\(["'\\])/g, '$1').trim();
    if (value) {
      if (key === 'title') {
        meta.title = value;
      } else if (key === 'caption') {
        meta.caption = value;
      }
    }
    match = attrRe.exec(rawAttrs);
  }
  return meta;
}

/**
 * Returns true if the first whitespace-delimited token in a fence info string is `carousel`
 * (case-insensitive).
 */
export function isCarouselFenceInfo(info?: string): boolean {
  if (!info) {
    return false;
  }
  const trimmed = info.trim();
  if (!trimmed) {
    return false;
  }
  const firstToken = trimmed.split(/\s+/, 1)[0];
  return firstToken !== undefined && firstToken.toLowerCase() === 'carousel';
}

/**
 * Parses optional metadata flags from a carousel fence info string.
 * Examples:
 * - `carousel`
 * - `carousel loop`
 * - `carousel caption=off start=2`
 */
export function parseCarouselInfo(info?: string): CarouselInfoFlags {
  const flags: CarouselInfoFlags = {};
  if (!info) {
    return flags;
  }
  const tokens = info.trim().split(/\s+/).slice(1);
  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (lower === 'loop' || lower === 'loop=true' || lower === 'loop=on') {
      flags.loop = true;
    } else if (lower === 'noloop' || lower === 'loop=false' || lower === 'loop=off') {
      flags.loop = false;
    } else if (
      lower === 'caption=off' ||
      lower === 'caption=false' ||
      lower === 'captions=off' ||
      lower === 'captions=false'
    ) {
      flags.showCaptions = false;
    } else if (
      lower === 'caption=on' ||
      lower === 'caption=true' ||
      lower === 'captions=on' ||
      lower === 'captions=true'
    ) {
      flags.showCaptions = true;
    } else if (lower.startsWith('start=')) {
      const parsed = Number.parseInt(lower.slice('start='.length), 10);
      if (Number.isFinite(parsed) && parsed >= 1) {
        flags.startIndex = parsed - 1;
      }
    } else if (lower.startsWith('theme=')) {
      const themeCandidate = lower.slice('theme='.length) as CarouselTheme;
      if ((CAROUSEL_THEMES as readonly string[]).includes(themeCandidate)) {
        flags.theme = themeCandidate;
      }
    } else if (lower.startsWith('layout=')) {
      const layoutCandidate = lower.slice('layout='.length);
      if (layoutCandidate === '2up' || layoutCandidate === 'single') {
        flags.layout = layoutCandidate;
      }
    } else if (lower === 'filmstrip' || lower === 'filmstrip=on' || lower === 'filmstrip=true') {
      flags.showFilmstrip = true;
    } else if (
      lower === 'filmstrip=off' ||
      lower === 'filmstrip=false' ||
      lower === 'nofilmstrip'
    ) {
      flags.showFilmstrip = false;
    } else if (lower === 'compare' || lower === 'compare=on' || lower === 'compare=true') {
      flags.compare = true;
    } else if (lower === 'compare=off' || lower === 'compare=false') {
      flags.compare = false;
    } else if (lower.startsWith('height=')) {
      const candidate = token.slice('height='.length).trim();
      if (/^[0-9.]+(?:px|vh|vw|rem|em|%|dvh|svh)$/.test(candidate)) {
        flags.height = candidate;
      }
    } else if (lower === 'fit=cover' || lower === 'fit=contain') {
      flags.fit = lower.slice('fit='.length) as CarouselFit;
    } else if (lower.startsWith('autoplay=')) {
      const rawAuto = lower.slice('autoplay='.length).replace(/s$/, '');
      const seconds = Number.parseFloat(rawAuto);
      if (Number.isFinite(seconds) && seconds >= 1 && seconds <= 60) {
        flags.autoplaySeconds = seconds;
      }
    }
  }
  return flags;
}

interface FenceState {
  char: '`' | '~';
  length: number;
}

/**
 * Matches a CommonMark closing code fence for the given opening fence state.
 */
export function isClosingFence(line: string, state: FenceState): boolean {
  const match = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
  if (!match) {
    return false;
  }
  const marker = match[1];
  if (!marker) {
    return false;
  }
  return marker[0] === state.char && marker.length >= state.length;
}

/**
 * Matches a CommonMark opening code fence line.
 * Per CommonMark, backtick fence info strings cannot contain backticks.
 */
export function matchOpeningFence(line: string): FenceState | null {
  const match = line.match(OPENING_FENCE_RE);
  if (!match) {
    return null;
  }
  const marker = match[1];
  const rest = match[2] ?? '';
  if (!marker) {
    return null;
  }
  const char = marker[0] as '`' | '~';
  if (char === '`' && rest.includes('`')) {
    return null;
  }
  return { char, length: marker.length };
}

export interface SlideChunkWithMeta {
  content: string;
  meta: SlideDirectiveMeta;
}

/**
 * Splits carousel body text on `<!-- slide -->` or `<!-- slide: ... -->` lines while
 * ignoring delimiters that appear inside nested fenced code blocks (backtick or tilde).
 */
export function splitSlidesWithMetaFenceAware(source: string): SlideChunkWithMeta[] {
  const normalized = source.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const chunks: SlideChunkWithMeta[] = [];
  let currentLines: string[] = [];
  let currentMeta: SlideDirectiveMeta = {};
  let activeFence: FenceState | null = null;

  for (const line of lines) {
    if (activeFence !== null) {
      currentLines.push(line);
      if (isClosingFence(line, activeFence)) {
        activeFence = null;
      }
      continue;
    }

    const delimMatch = line.match(SLIDE_DELIMITER_RE);
    if (delimMatch) {
      chunks.push({ content: currentLines.join('\n'), meta: currentMeta });
      currentLines = [];
      currentMeta = parseSlideDirective(delimMatch[1]);
      continue;
    }

    const opening = matchOpeningFence(line);
    if (opening !== null) {
      activeFence = opening;
    }
    currentLines.push(line);
  }

  chunks.push({ content: currentLines.join('\n'), meta: currentMeta });
  return chunks;
}

/**
 * Splits carousel body text on `<!-- slide -->` lines while ignoring delimiters
 * that appear inside nested fenced code blocks (backtick or tilde fences).
 */
export function splitSlidesFenceAware(source: string): string[] {
  return splitSlidesWithMetaFenceAware(source).map((chunk) => chunk.content);
}

export interface SingleImageInfo {
  kind: 'markdown' | 'wikilink';
  alt: string;
  target: string;
  title?: string;
}

/**
 * Parses a single Obsidian wikilink image embed if the trimmed input is solely `![[...]]`.
 */
function parseSingleWikilinkImage(trimmed: string): SingleImageInfo | null {
  const match = trimmed.match(/^!\[\[([^[\]\r\n]+)\]\]$/);
  if (!match) {
    return null;
  }
  const inner = (match[1] ?? '').trim();
  if (!inner) {
    return null;
  }
  const pipeIdx = inner.indexOf('|');
  const rawTarget = pipeIdx >= 0 ? inner.slice(0, pipeIdx).trim() : inner;
  const rawAlias = pipeIdx >= 0 ? inner.slice(pipeIdx + 1).trim() : '';
  if (!rawTarget) {
    return null;
  }
  // Ignore pure dimension aliases like `![[img.png|600]]` or `![[img.png|600x400]]` for caption text
  const isDimensionAlias = /^\d+(?:x\d+)?$/i.test(rawAlias);
  const alt = rawAlias && !isDimensionAlias ? rawAlias : '';
  return {
    kind: 'wikilink',
    alt,
    target: rawTarget,
  };
}

/**
 * Parses a single standard Markdown image destination starting right after `![alt](`.
 * Returns null if the image doesn't cleanly span to the end of `trimmed`.
 */
function parseSingleMarkdownImage(trimmed: string): SingleImageInfo | null {
  if (!trimmed.startsWith('![')) {
    return null;
  }

  // Find the matching closing `]` for alt text (handling escaped chars and nested brackets).
  let i = 2;
  let bracketDepth = 0;
  while (i < trimmed.length) {
    const ch = trimmed[i];
    if (ch === '\\' && i + 1 < trimmed.length) {
      i += 2;
      continue;
    }
    if (ch === '[') {
      bracketDepth += 1;
    } else if (ch === ']') {
      if (bracketDepth === 0) {
        break;
      }
      bracketDepth -= 1;
    }
    i += 1;
  }

  if (i >= trimmed.length || trimmed[i] !== ']' || trimmed[i + 1] !== '(') {
    return null;
  }

  const alt = trimmed
    .slice(2, i)
    .replace(/\\([\\[\]])/g, '$1')
    .trim();
  let pos = i + 2;

  // Skip leading whitespace inside (...)
  while (pos < trimmed.length && (trimmed[pos] === ' ' || trimmed[pos] === '\t')) {
    pos += 1;
  }

  let target = '';
  if (trimmed[pos] === '<') {
    const endAngle = trimmed.indexOf('>', pos + 1);
    if (endAngle === -1) {
      return null;
    }
    target = trimmed.slice(pos + 1, endAngle).trim();
    pos = endAngle + 1;
  } else {
    let parenDepth = 0;
    const start = pos;
    while (pos < trimmed.length) {
      const ch = trimmed[pos];
      if (ch === '\\' && pos + 1 < trimmed.length) {
        pos += 2;
        continue;
      }
      if (ch === '(') {
        parenDepth += 1;
      } else if (ch === ')') {
        if (parenDepth === 0) {
          break;
        }
        parenDepth -= 1;
      } else if (ch === ' ' || ch === '\t' || ch === '\n') {
        if (parenDepth === 0) {
          break;
        }
      }
      pos += 1;
    }
    target = trimmed.slice(start, pos).trim();
  }

  if (!target) {
    return null;
  }

  // Skip optional whitespace before title
  while (pos < trimmed.length && (trimmed[pos] === ' ' || trimmed[pos] === '\t')) {
    pos += 1;
  }

  let title: string | undefined;
  const quote = trimmed[pos];
  if (quote === '"' || quote === "'") {
    const titleStart = pos + 1;
    pos += 1;
    while (pos < trimmed.length) {
      const ch = trimmed[pos];
      if (ch === '\\' && pos + 1 < trimmed.length) {
        pos += 2;
        continue;
      }
      if (ch === quote) {
        break;
      }
      pos += 1;
    }
    if (pos >= trimmed.length || trimmed[pos] !== quote) {
      return null;
    }
    title = trimmed.slice(titleStart, pos);
    pos += 1;
    while (pos < trimmed.length && (trimmed[pos] === ' ' || trimmed[pos] === '\t')) {
      pos += 1;
    }
  }

  if (pos !== trimmed.length - 1 || trimmed[pos] !== ')') {
    return null;
  }

  return {
    kind: 'markdown',
    alt,
    target,
    ...(title !== undefined ? { title } : {}),
  };
}

/**
 * Checks if a slide's trimmed Markdown content is strictly a single image
 * (standard Markdown `![alt](target)` or Obsidian wikilink `![[target|alias]]`).
 */
export function detectSingleImage(slideMarkdown: string): SingleImageInfo | null {
  const trimmed = slideMarkdown.trim();
  if (!trimmed || trimmed.includes('\n')) {
    return null;
  }
  return parseSingleWikilinkImage(trimmed) ?? parseSingleMarkdownImage(trimmed);
}

/**
 * Extracts the first Markdown heading outside fenced code blocks as a fallback caption.
 */
export function extractHeadingCaption(slideMarkdown: string): string {
  const lines = slideMarkdown.replace(/\r\n?/g, '\n').split('\n');
  let activeFence: FenceState | null = null;

  for (const line of lines) {
    if (activeFence !== null) {
      if (isClosingFence(line, activeFence)) {
        activeFence = null;
      }
      continue;
    }
    const opening = matchOpeningFence(line);
    if (opening !== null) {
      activeFence = opening;
      continue;
    }
    const match = line.match(HEADING_RE);
    if (match?.[1]) {
      return match[1].trim();
    }
  }

  return '';
}

/**
 * Extracts the first Markdown/wikilink image alt text anywhere in a rich slide
 * (outside code fences) when no heading is present.
 */
function extractFirstImageAlt(slideMarkdown: string): string {
  const lines = slideMarkdown.replace(/\r\n?/g, '\n').split('\n');
  let activeFence: FenceState | null = null;

  for (const line of lines) {
    if (activeFence !== null) {
      if (isClosingFence(line, activeFence)) {
        activeFence = null;
      }
      continue;
    }
    const opening = matchOpeningFence(line);
    if (opening !== null) {
      activeFence = opening;
      continue;
    }
    const imgMatch = line.match(/!\[([^\]]+)\]\(/);
    if (imgMatch?.[1]) {
      return imgMatch[1].trim();
    }
  }
  return '';
}

/**
 * Parses a fenced `carousel` code block body (and optional info string) into structured slides.
 */
export function parseCarouselSource(source: string, info?: string): ParsedCarousel {
  const flags = parseCarouselInfo(info);
  const rawChunks = splitSlidesWithMetaFenceAware(source);

  const nonEmptyChunks = rawChunks
    .map((chunk) => ({ content: chunk.content.trim(), meta: chunk.meta }))
    .filter((chunk) => chunk.content.length > 0);

  const slides: ParsedSlide[] = nonEmptyChunks.map(({ content, meta }, index) => {
    const directiveCaption = meta.caption || meta.title || '';
    const single = detectSingleImage(content);
    if (single) {
      if (isVideoExtensionAllowed(single.target)) {
        return {
          index,
          content,
          isSingleImage: false,
          isSingleVideo: true,
          caption: directiveCaption || single.alt,
          ...(meta.title ? { directiveTitle: meta.title } : {}),
          videoTarget: single.target,
          videoKind: single.kind,
        };
      }
      return {
        index,
        content,
        isSingleImage: true,
        caption: directiveCaption || single.alt,
        ...(meta.title ? { directiveTitle: meta.title } : {}),
        imageTarget: single.target,
        imageKind: single.kind,
      };
    }

    const caption =
      directiveCaption || extractHeadingCaption(content) || extractFirstImageAlt(content);
    return {
      index,
      content,
      isSingleImage: false,
      caption,
      ...(meta.title ? { directiveTitle: meta.title } : {}),
    };
  });

  return {
    flags,
    slides,
    isEmpty: slides.length === 0,
  };
}
