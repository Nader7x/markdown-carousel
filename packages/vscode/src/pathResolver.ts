import fs from 'node:fs';
import path from 'node:path';
import {
  classifyPath,
  encodeRelativePathForMarkdown,
  getImageMimeType,
  getVideoMimeType,
  normalizeToFsPath,
} from '@markdown-carousel/core';

export type UnresolvedReason = 'missing' | 'untrusted' | 'too-large' | 'disabled' | 'unsupported';

export interface ImageResolutionResult {
  src: string;
  unresolvedReason?: UnresolvedReason;
  originalPath?: string;
}

export interface ResolveContext {
  docDir?: string;
  workspaceRoots: string[];
  isTrusted: boolean;
  resolveExternalLocalImages: boolean;
  maxInlineImageSizeMB: number;
  cache?: LocalImageCache;
  platform?: string;
}

interface CacheEntry {
  key: string;
  dataUri: string;
  byteSize: number;
}

/**
 * Mtime-keyed LRU cache for inlined external local images so live-editing a gallery
 * does not re-read dozens of screenshots from disk on every keystroke.
 */
export class LocalImageCache {
  private readonly entries = new Map<string, CacheEntry>();
  private totalBytes = 0;

  constructor(private readonly maxBytes = 128 * 1024 * 1024) {}

  get(absPath: string, mtimeMs: number): string | undefined {
    const key = `${absPath}::${mtimeMs}`;
    const existing = this.entries.get(key);
    if (!existing) {
      return undefined;
    }
    // Refresh recency
    this.entries.delete(key);
    this.entries.set(key, existing);
    return existing.dataUri;
  }

  set(absPath: string, mtimeMs: number, dataUri: string): void {
    const byteSize = dataUri.length;
    if (byteSize > this.maxBytes) {
      return;
    }
    const key = `${absPath}::${mtimeMs}`;
    const prev = this.entries.get(key);
    if (prev) {
      this.totalBytes -= prev.byteSize;
      this.entries.delete(key);
    }

    while (this.totalBytes + byteSize > this.maxBytes && this.entries.size > 0) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      const oldest = this.entries.get(oldestKey);
      if (oldest) {
        this.totalBytes -= oldest.byteSize;
      }
      this.entries.delete(oldestKey);
    }

    this.entries.set(key, { key, dataUri, byteSize });
    this.totalBytes += byteSize;
  }

  clear(): void {
    this.entries.clear();
    this.totalBytes = 0;
  }
}

function normalizeForComparison(filePath: string, isWin: boolean): string {
  const resolved = path.resolve(filePath);
  return isWin ? resolved.toLowerCase() : resolved;
}

function isPathInsideRoot(candidate: string, root: string, isWin: boolean): boolean {
  const normCandidate = normalizeForComparison(candidate, isWin);
  const normRoot = normalizeForComparison(root, isWin);
  if (normCandidate === normRoot) {
    return true;
  }
  const sep = normRoot.endsWith(path.sep) ? '' : path.sep;
  return normCandidate.startsWith(`${normRoot}${sep}`);
}

/**
 * Resolves a Markdown image target inside a carousel slide according to workspace trust
 * and path location.
 */
export function resolveImageTarget(
  rawTarget: string,
  ctx: ResolveContext,
): ImageResolutionResult {
  const kind = classifyPath(rawTarget);
  if (kind === 'remote' || kind === 'relative' || kind === 'wikilink') {
    return { src: rawTarget };
  }

  const platform = ctx.platform ?? process.platform;
  const isWin = platform === 'win32';
  const absPath = normalizeToFsPath(rawTarget, platform);

  // Path A: Inside docDir or any open workspace folder -> rewrite to POSIX relative path.
  if (ctx.docDir) {
    const allowedRoots = [ctx.docDir, ...ctx.workspaceRoots];
    const insideAllowed = allowedRoots.some((root) => isPathInsideRoot(absPath, root, isWin));
    if (insideAllowed) {
      const rel = path.relative(ctx.docDir, absPath).split(path.sep).join('/');
      if (rel) {
        return { src: encodeRelativePathForMarkdown(rel) };
      }
    }
  }

  // Path B: Outside workspace -> strictly gated by Workspace Trust + user setting.
  if (!ctx.isTrusted) {
    return { src: rawTarget, unresolvedReason: 'untrusted', originalPath: absPath };
  }

  if (!ctx.resolveExternalLocalImages) {
    return { src: rawTarget, unresolvedReason: 'disabled', originalPath: absPath };
  }

  const mime = getImageMimeType(absPath);
  if (!mime) {
    return { src: rawTarget, unresolvedReason: 'unsupported', originalPath: absPath };
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(absPath);
  } catch {
    return { src: rawTarget, unresolvedReason: 'missing', originalPath: absPath };
  }

  if (!stat.isFile()) {
    return { src: rawTarget, unresolvedReason: 'missing', originalPath: absPath };
  }

  const maxBytes = Math.max(1, ctx.maxInlineImageSizeMB) * 1024 * 1024;
  if (stat.size > maxBytes) {
    return { src: rawTarget, unresolvedReason: 'too-large', originalPath: absPath };
  }

  const cached = ctx.cache?.get(absPath, stat.mtimeMs);
  if (cached) {
    return { src: cached };
  }

  try {
    const buffer = fs.readFileSync(absPath);
    const dataUri = `data:${mime};base64,${buffer.toString('base64')}`;
    ctx.cache?.set(absPath, stat.mtimeMs, dataUri);
    return { src: dataUri };
  } catch {
    return { src: rawTarget, unresolvedReason: 'missing', originalPath: absPath };
  }
}

/**
 * Resolves a video slide target (`.mp4`, `.webm`, `.mov`) safely without base64-inlining
 * large videos or reading external files in untrusted workspaces.
 */
export function resolveVideoTarget(
  rawTarget: string,
  ctx: ResolveContext,
): ImageResolutionResult {
  const kind = classifyPath(rawTarget);
  if (kind === 'remote' || kind === 'relative' || kind === 'wikilink') {
    return { src: rawTarget };
  }

  const platform = ctx.platform ?? process.platform;
  const isWin = platform === 'win32';
  const absPath = normalizeToFsPath(rawTarget, platform);

  if (ctx.docDir) {
    const allowedRoots = [ctx.docDir, ...ctx.workspaceRoots];
    const insideAllowed = allowedRoots.some((root) => isPathInsideRoot(absPath, root, isWin));
    if (insideAllowed) {
      const rel = path.relative(ctx.docDir, absPath).split(path.sep).join('/');
      if (rel) {
        return { src: encodeRelativePathForMarkdown(rel) };
      }
    }
  }

  if (!ctx.isTrusted) {
    return { src: rawTarget, unresolvedReason: 'untrusted', originalPath: absPath };
  }

  if (!ctx.resolveExternalLocalImages) {
    return { src: rawTarget, unresolvedReason: 'disabled', originalPath: absPath };
  }

  if (!getVideoMimeType(absPath)) {
    return { src: rawTarget, unresolvedReason: 'unsupported', originalPath: absPath };
  }

  return { src: rawTarget, originalPath: absPath, unresolvedReason: 'too-large' };
}
