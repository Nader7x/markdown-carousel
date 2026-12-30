import {
  classifyPath,
  getImageMimeType,
  getVideoMimeType,
  normalizeToFsPath,
} from '@markdown-carousel/core';

export interface ObsidianPathResolution {
  /** Action to take for this image target. */
  action: 'passthrough' | 'vault-relative' | 'external-blob' | 'skip';
  /** Rewritten vault-relative path when action is `vault-relative`. */
  vaultRelativePath?: string;
  /** Normalized OS filesystem path when action is `external-blob`. */
  externalFsPath?: string;
  /** Allowlisted MIME type when action is `external-blob`. */
  mimeType?: string;
}

function normalizeSlashes(p: string): string {
  return p.replace(/\\/g, '/').replace(/\/+$/, '');
}

/**
 * Classifies and resolves an image target for Obsidian without touching Node APIs,
 * making it safe across Desktop, Mobile, and unit tests.
 */
export function resolveObsidianImageTarget(
  rawTarget: string,
  options: {
    vaultBasePath?: string;
    isDesktopApp: boolean;
    resolveExternalLocalImages: boolean;
    platform?: string;
  },
): ObsidianPathResolution {
  const kind = classifyPath(rawTarget);
  if (kind === 'remote' || kind === 'relative' || kind === 'wikilink') {
    return { action: 'passthrough' };
  }

  const absPath = normalizeToFsPath(rawTarget, options.platform);

  // If the absolute path sits inside the current vault root, rewrite to a vault-relative path
  // so Obsidian's native MarkdownRenderer handles it cleanly.
  if (options.vaultBasePath) {
    const isWin = options.platform === 'win32' || /^[A-Za-z]:[\\/]/.test(options.vaultBasePath);
    const normRoot = normalizeSlashes(options.vaultBasePath);
    const normTarget = normalizeSlashes(absPath);

    const cmpRoot = isWin ? normRoot.toLowerCase() : normRoot;
    const cmpTarget = isWin ? normTarget.toLowerCase() : normTarget;

    if (cmpTarget.startsWith(`${cmpRoot}/`)) {
      const rel = normTarget.slice(normRoot.length + 1);
      if (rel) {
        return { action: 'vault-relative', vaultRelativePath: rel };
      }
    }
  }

  if (!options.isDesktopApp || !options.resolveExternalLocalImages) {
    return { action: 'skip' };
  }

  const mimeType = getImageMimeType(absPath) ?? getVideoMimeType(absPath);
  if (!mimeType) {
    return { action: 'skip' };
  }

  return {
    action: 'external-blob',
    externalFsPath: absPath,
    mimeType,
  };
}
