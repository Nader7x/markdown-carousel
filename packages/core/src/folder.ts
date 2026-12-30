import { encodeRelativePathForMarkdown, isImageExtensionAllowed } from './paths.js';

const NATURAL_COLLATOR = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

/**
 * Compares two filenames using natural numeric ordering (e.g. `2.png` before `10.png`,
 * `06.png` before `06b.png` before `06c.png`).
 */
export function naturalCompareFilenames(a: string, b: string): number {
  return NATURAL_COLLATOR.compare(a, b);
}

/**
 * Converts an image filename into a clean, human-readable caption.
 * Examples:
 * - `01-mall-home-en.png` -> `01 — Mall Home EN`
 * - `06b_storefront_preview.webp` -> `06b — Storefront Preview`
 * - `hero.jpg` -> `Hero`
 */
export function filenameToCaption(filename: string): string {
  const base = filename.split(/[\\/]/).pop() ?? filename;
  const withoutExt = base.replace(/\.[^.]+$/, '');
  const trimmed = withoutExt.trim();
  if (!trimmed) {
    return base;
  }

  const ACRONYMS = new Set([
    'en',
    'ar',
    'rtl',
    'ltr',
    'ui',
    'ux',
    'api',
    'id',
    'pdp',
    'plp',
    'ios',
    'sso',
    'kpi',
    'qa',
    'v2',
    'v3',
    'hdr',
  ]);
  const formatWords = (segment: string): string =>
    segment
      .split(/[-_\s]+/)
      .filter(Boolean)
      .map((word) => {
        const lower = word.toLowerCase();
        if (ACRONYMS.has(lower)) {
          return lower.toUpperCase();
        }
        return word.charAt(0).toUpperCase() + word.slice(1);
      })
      .join(' ');

  // Preserve leading numeric/alphanumeric slide prefixes like `01-`, `06b_`, `12 `
  const prefixMatch = trimmed.match(/^(\d+[a-zA-Z]?)[-_\s]+(.+)$/);
  if (prefixMatch?.[1] && prefixMatch[2]) {
    return `${prefixMatch[1]} — ${formatWords(prefixMatch[2])}`;
  }

  return formatWords(trimmed);
}

export interface CarouselFolderItem {
  /** Display filename used for sorting and caption generation. */
  name: string;
  /** Target path inserted into the Markdown image link (relative path or vault path). */
  target: string;
}

export interface BuildCarouselMarkdownOptions {
  /** Use Obsidian wikilink syntax (`![[target|caption]]`) instead of standard Markdown. */
  useWikilinks?: boolean;
  /** Optional fence info flags appended after `carousel` (e.g. `layout=2up`). */
  infoFlags?: string;
}

/**
 * Filters allowlisted image files, naturally sorts them, and generates a clean
 * 4-backtick fenced `carousel` Markdown block.
 */
export function buildCarouselMarkdownFromFiles(
  items: CarouselFolderItem[],
  options?: BuildCarouselMarkdownOptions,
): string {
  const allowed = items
    .filter((item) => isImageExtensionAllowed(item.name))
    .slice()
    .sort((a, b) => naturalCompareFilenames(a.name, b.name));

  if (allowed.length === 0) {
    return '';
  }

  const info = options?.infoFlags?.trim() ? `carousel ${options.infoFlags.trim()}` : 'carousel';

  const slides = allowed.map((item) => {
    const caption = filenameToCaption(item.name);
    if (options?.useWikilinks) {
      return `![[${item.target}|${caption}]]`;
    }
    const encoded = encodeRelativePathForMarkdown(item.target.replace(/\\/g, '/'));
    return `![${caption}](${encoded})`;
  });

  return [`\`\`\`\`${info}`, slides.join('\n<!-- slide -->\n'), '````'].join('\n');
}
