import { isClosingFence, matchOpeningFence } from './parser.js';

export type PathKind =
  | 'remote'
  | 'wikilink'
  | 'relative'
  | 'file-uri'
  | 'windows-absolute'
  | 'posix-absolute';

const REMOTE_SCHEME_RE = /^(?:https?|data|blob|vscode-resource|vscode-webview-resource|app|capacitor):/i;
const WINDOWS_DRIVE_RE = /^[A-Za-z]:[\\/]/;
const WINDOWS_UNC_RE = /^\\\\[^\\]+\\/;

const ALLOWED_IMAGE_MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
};

const ALLOWED_VIDEO_MIME_TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

/**
 * Classifies an image target found inside Markdown slide content.
 */
export function classifyPath(rawTarget: string): PathKind {
  const trimmed = rawTarget.trim();
  if (!trimmed) {
    return 'relative';
  }
  if (trimmed.startsWith('![[') && trimmed.endsWith(']]')) {
    return 'wikilink';
  }
  if (/^file:/i.test(trimmed)) {
    return 'file-uri';
  }
  if (REMOTE_SCHEME_RE.test(trimmed)) {
    return 'remote';
  }
  if (WINDOWS_DRIVE_RE.test(trimmed) || WINDOWS_UNC_RE.test(trimmed)) {
    return 'windows-absolute';
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return 'posix-absolute';
  }
  return 'relative';
}

/**
 * Safely decodes URI percent-encoding without throwing on malformed sequences.
 */
function safeDecodeUri(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Converts a `file:///`, Windows drive, UNC, or POSIX absolute path into a normalized
 * filesystem path suitable for Node `fs` APIs.
 */
export function normalizeToFsPath(rawTarget: string, platform?: string): string {
  const trimmed = rawTarget.trim().replace(/^<|>$/g, '');
  const kind = classifyPath(trimmed);

  if (kind === 'file-uri') {
    let rest = trimmed.replace(/^file:\/\//i, '');
    // Handle `file://localhost/...`
    if (/^localhost\//i.test(rest)) {
      rest = rest.slice('localhost'.length);
    }
    const decoded = safeDecodeUri(rest);
    // Strip leading slash before Windows drive letter: `/C:/Users/...` -> `C:/Users/...`
    if (/^\/[A-Za-z]:[\\/]/.test(decoded)) {
      const winPath = decoded.slice(1);
      return platform === 'win32' ? winPath.replace(/\//g, '\\') : winPath;
    }
    // Check if host part is non-empty (UNC file URI: `file://server/share/file.png`)
    if (!decoded.startsWith('/')) {
      const unc = `\\\\${decoded.replace(/\//g, '\\')}`;
      return platform === 'win32' ? unc : decoded;
    }
    return decoded;
  }

  if (kind === 'windows-absolute') {
    const decoded = trimmed;
    if (platform === 'win32') {
      return decoded.replace(/\//g, '\\');
    }
    return decoded;
  }

  if (kind === 'posix-absolute') {
    return safeDecodeUri(trimmed);
  }

  return trimmed;
}

/**
 * Returns the lowercase file extension (including leading dot) for a path, ignoring query/hash.
 */
export function getFileExtension(filePath: string): string {
  const withoutQuery = filePath.split(/[?#]/, 1)[0] ?? '';
  const lastSlash = Math.max(withoutQuery.lastIndexOf('/'), withoutQuery.lastIndexOf('\\'));
  const baseName = lastSlash >= 0 ? withoutQuery.slice(lastSlash + 1) : withoutQuery;
  const dotIdx = baseName.lastIndexOf('.');
  if (dotIdx <= 0) {
    return '';
  }
  return baseName.slice(dotIdx).toLowerCase();
}

/**
 * Returns the allowlisted image MIME type for a path, or `null` if not an allowed image type.
 */
export function getImageMimeType(filePath: string): string | null {
  const ext = getFileExtension(filePath);
  return ALLOWED_IMAGE_MIME_TYPES[ext] ?? null;
}

/**
 * Returns true if the file extension is in the allowlisted raster/vector image set.
 */
export function isImageExtensionAllowed(filePath: string): boolean {
  return getImageMimeType(filePath) !== null;
}

/**
 * Returns the allowlisted video MIME type for a path, or `null` if not an allowed video type.
 */
export function getVideoMimeType(filePath: string): string | null {
  const ext = getFileExtension(filePath);
  return ALLOWED_VIDEO_MIME_TYPES[ext] ?? null;
}

/**
 * Returns true if the file extension is in the allowlisted video set (`.mp4`, `.webm`, `.mov`).
 */
export function isVideoExtensionAllowed(filePath: string): boolean {
  return getVideoMimeType(filePath) !== null;
}

/**
 * Returns true if the path is an allowlisted image or video file.
 */
export function isMediaExtensionAllowed(filePath: string): boolean {
  return isImageExtensionAllowed(filePath) || isVideoExtensionAllowed(filePath);
}

/**
 * Encodes a POSIX relative path for safe use inside a Markdown image destination
 * without double-encoding already valid path separators.
 */
export function encodeRelativePathForMarkdown(posixPath: string): string {
  return posixPath
    .split('/')
    .map((segment) => {
      if (segment === '.' || segment === '..' || segment === '') {
        return segment;
      }
      return encodeURIComponent(segment);
    })
    .join('/');
}

export interface MarkdownImageMatch {
  fullMatch: string;
  alt: string;
  rawTarget: string;
  title?: string;
  angleBracketed: boolean;
}

/**
 * Rewrites standard Markdown image destinations (`![alt](target "title")`) in a line,
 * handling angle-bracketed destinations (`<...>`), spaces, and balanced parentheses.
 */
function rewriteImagesInLine(
  line: string,
  replacer: (match: MarkdownImageMatch) => string | null | undefined,
): string {
  let result = '';
  let i = 0;

  while (i < line.length) {
    const startIdx = line.indexOf('![', i);
    if (startIdx === -1) {
      result += line.slice(i);
      break;
    }

    result += line.slice(i, startIdx);

    // Find closing `]` for alt text
    let altEnd = startIdx + 2;
    let bracketDepth = 0;
    while (altEnd < line.length) {
      const ch = line[altEnd];
      if (ch === '\\' && altEnd + 1 < line.length) {
        altEnd += 2;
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
      altEnd += 1;
    }

    if (altEnd >= line.length || line[altEnd] !== ']' || line[altEnd + 1] !== '(') {
      result += line.slice(startIdx, startIdx + 2);
      i = startIdx + 2;
      continue;
    }

    const alt = line.slice(startIdx + 2, altEnd);
    let pos = altEnd + 2;

    while (pos < line.length && (line[pos] === ' ' || line[pos] === '\t')) {
      pos += 1;
    }

    let rawTarget = '';
    let angleBracketed = false;
    let valid = true;

    if (line[pos] === '<') {
      const endAngle = line.indexOf('>', pos + 1);
      if (endAngle === -1) {
        valid = false;
      } else {
        angleBracketed = true;
        rawTarget = line.slice(pos + 1, endAngle);
        pos = endAngle + 1;
      }
    } else {
      let parenDepth = 0;
      const targetStart = pos;
      while (pos < line.length) {
        const ch = line[pos];
        if (ch === '\\' && pos + 1 < line.length) {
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
        } else if (ch === ' ' || ch === '\t') {
          if (parenDepth === 0) {
            break;
          }
        }
        pos += 1;
      }
      rawTarget = line.slice(targetStart, pos);
    }

    if (!valid || !rawTarget) {
      result += line.slice(startIdx, startIdx + 2);
      i = startIdx + 2;
      continue;
    }

    const afterTargetWsStart = pos;
    while (pos < line.length && (line[pos] === ' ' || line[pos] === '\t')) {
      pos += 1;
    }
    const titleWs = line.slice(afterTargetWsStart, pos);

    let title: string | undefined;
    let titleQuote = '';
    if (line[pos] === '"' || line[pos] === "'") {
      titleQuote = line[pos] ?? '';
      const titleStart = pos + 1;
      pos += 1;
      while (pos < line.length) {
        const ch = line[pos];
        if (ch === '\\' && pos + 1 < line.length) {
          pos += 2;
          continue;
        }
        if (ch === titleQuote) {
          break;
        }
        pos += 1;
      }
      if (pos >= line.length || line[pos] !== titleQuote) {
        result += line.slice(startIdx, startIdx + 2);
        i = startIdx + 2;
        continue;
      }
      title = line.slice(titleStart, pos);
      pos += 1;
      while (pos < line.length && (line[pos] === ' ' || line[pos] === '\t')) {
        pos += 1;
      }
    }

    if (line[pos] !== ')') {
      result += line.slice(startIdx, startIdx + 2);
      i = startIdx + 2;
      continue;
    }

    const endIdx = pos + 1;
    const fullMatch = line.slice(startIdx, endIdx);
    const replacement = replacer({
      fullMatch,
      alt,
      rawTarget,
      ...(title !== undefined ? { title } : {}),
      angleBracketed,
    });

    if (replacement === null || replacement === undefined || replacement === rawTarget) {
      result += fullMatch;
    } else {
      const formattedTarget =
        /\s/.test(replacement) && !replacement.startsWith('<') && !replacement.startsWith('data:')
          ? `<${replacement}>`
          : replacement;
      const titleSuffix = title !== undefined ? `${titleWs || ' '}${titleQuote}${title}${titleQuote}` : '';
      result += `![${alt}](${formattedTarget}${titleSuffix})`;
    }

    i = endIdx;
  }

  return result;
}

/**
 * Rewrites Markdown image targets across slide Markdown while skipping nested fenced code blocks.
 * If `replacer` returns `null` or `undefined`, the original image syntax is left untouched.
 */
export function rewriteMarkdownImageTargets(
  markdown: string,
  replacer: (match: MarkdownImageMatch) => string | null | undefined,
): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  let activeFence: { char: '`' | '~'; length: number } | null = null;

  const rewritten = lines.map((line) => {
    if (activeFence !== null) {
      if (isClosingFence(line, activeFence)) {
        activeFence = null;
      }
      return line;
    }

    const opening = matchOpeningFence(line);
    if (opening !== null) {
      activeFence = opening;
      return line;
    }

    if (!line.includes('![')) {
      return line;
    }

    return rewriteImagesInLine(line, replacer);
  });

  return rewritten.join('\n');
}

/**
 * Computes a stable, deterministic fingerprint for a carousel block based on its source
 * and document ordinal so active slide state survives live preview re-renders.
 */
export function computeCarouselFingerprint(source: string, ordinal: number): string {
  const normalized = source.replace(/\r\n?/g, '\n').trim();
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return `mdc-${ordinal}-${hex}`;
}
