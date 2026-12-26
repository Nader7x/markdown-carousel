import path from 'node:path';
import * as vscode from 'vscode';
import type { MarkdownIt } from 'markdown-it';
import { DEFAULT_CAROUSEL_CONFIG, type CarouselConfig } from './config.js';
import { createCarouselMarkdownItPlugin } from './markdownItPlugin.js';
import { LocalImageCache } from './pathResolver.js';

function readConfig(): CarouselConfig {
  const cfg = vscode.workspace.getConfiguration('markdownCarousel');
  return {
    loop: cfg.get<boolean>('loop', DEFAULT_CAROUSEL_CONFIG.loop),
    showCaptions: cfg.get<boolean>('showCaptions', DEFAULT_CAROUSEL_CONFIG.showCaptions),
    showCounter: cfg.get<boolean>('showCounter', DEFAULT_CAROUSEL_CONFIG.showCounter),
    enableLightbox: cfg.get<boolean>('enableLightbox', DEFAULT_CAROUSEL_CONFIG.enableLightbox),
    maxHeight: cfg.get<string>('maxHeight', DEFAULT_CAROUSEL_CONFIG.maxHeight),
    maxDots: cfg.get<number>('maxDots', DEFAULT_CAROUSEL_CONFIG.maxDots),
    resolveExternalLocalImages: cfg.get<boolean>(
      'resolveExternalLocalImages',
      DEFAULT_CAROUSEL_CONFIG.resolveExternalLocalImages,
    ),
    maxInlineImageSizeMB: cfg.get<number>(
      'maxInlineImageSizeMB',
      DEFAULT_CAROUSEL_CONFIG.maxInlineImageSizeMB,
    ),
    theme: cfg.get<CarouselConfig['theme']>('theme', DEFAULT_CAROUSEL_CONFIG.theme),
  };
}

function getDocDir(env: Record<string, unknown>): string | undefined {
  const currentDocument = env.currentDocument as { uri?: vscode.Uri; fsPath?: string } | undefined;
  if (currentDocument?.uri?.scheme === 'file' && currentDocument.uri.fsPath) {
    return path.dirname(currentDocument.uri.fsPath);
  }
  if (typeof currentDocument?.fsPath === 'string' && currentDocument.fsPath.length > 0) {
    return path.dirname(currentDocument.fsPath);
  }
  const activeUri = vscode.window.activeTextEditor?.document.uri;
  if (activeUri?.scheme === 'file' && activeUri.fsPath) {
    return path.dirname(activeUri.fsPath);
  }
  return undefined;
}

export function activate(context: vscode.ExtensionContext) {
  const cache = new LocalImageCache();

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('markdownCarousel')) {
        cache.clear();
        void vscode.commands.executeCommand('markdown.preview.refresh');
      }
    }),
  );

  context.subscriptions.push({
    dispose: () => cache.clear(),
  });

  const plugin = createCarouselMarkdownItPlugin({
    getConfig: readConfig,
    cache,
    getResolveContext: (env) => {
      const cfg = readConfig();
      const workspaceRoots = (vscode.workspace.workspaceFolders ?? [])
        .filter((folder) => folder.uri.scheme === 'file')
        .map((folder) => folder.uri.fsPath);

      return {
        docDir: getDocDir(env),
        workspaceRoots,
        isTrusted: vscode.workspace.isTrusted,
        resolveExternalLocalImages: cfg.resolveExternalLocalImages,
        maxInlineImageSizeMB: cfg.maxInlineImageSizeMB,
        cache,
      };
    },
  });

  return {
    extendMarkdownIt(md: MarkdownIt) {
      return plugin(md);
    },
  };
}

export function deactivate(): void {
  // No global state or lingering resources.
}
