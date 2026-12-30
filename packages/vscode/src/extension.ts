import fs from 'node:fs';
import path from 'node:path';
import * as vscode from 'vscode';
import type { MarkdownIt } from 'markdown-it';
import { buildCarouselMarkdownFromFiles } from '@markdown-carousel/core';
import { createCarouselCompletionProvider, createCarouselHoverProvider } from './authoring.js';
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
    showFilmstrip: cfg.get<boolean>('showFilmstrip', DEFAULT_CAROUSEL_CONFIG.showFilmstrip),
    rememberSlidePosition: cfg.get<boolean>(
      'rememberSlidePosition',
      DEFAULT_CAROUSEL_CONFIG.rememberSlidePosition,
    ),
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

  // Zero-interference authoring helpers scoped strictly to markdown carousel fence lines.
  context.subscriptions.push(
    vscode.languages.registerCompletionItemProvider(
      { language: 'markdown' },
      createCarouselCompletionProvider(),
      ' ',
      '=',
    ),
    vscode.languages.registerHoverProvider({ language: 'markdown' }, createCarouselHoverProvider()),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand(
      'markdownCarousel.insertFromFolder',
      async (folderUri?: vscode.Uri) => {
        const editor = vscode.window.activeTextEditor;
        if (editor?.document.languageId !== 'markdown') {
          void vscode.window.showWarningMessage(
            'Open a Markdown file first to insert a carousel block.',
          );
          return;
        }

        let targetFolder = folderUri;
        if (!targetFolder) {
          const picked = await vscode.window.showOpenDialog({
            canSelectFiles: false,
            canSelectFolders: true,
            canSelectMany: false,
            openLabel: 'Insert Carousel from Folder',
            defaultUri:
              editor.document.uri.scheme === 'file'
                ? vscode.Uri.file(path.dirname(editor.document.uri.fsPath))
                : undefined,
          });
          targetFolder = picked?.[0];
        }

        if (targetFolder?.scheme !== 'file') {
          return;
        }

        const folderPath = targetFolder.fsPath;
        const docDir =
          editor.document.uri.scheme === 'file'
            ? path.dirname(editor.document.uri.fsPath)
            : undefined;

        let entries: fs.Dirent[];
        try {
          entries = fs.readdirSync(folderPath, { withFileTypes: true });
        } catch (err) {
          void vscode.window.showErrorMessage(`Failed to read folder: ${String(err)}`);
          return;
        }

        const items = entries
          .filter((e) => e.isFile())
          .map((e) => {
            const fullPath = path.join(folderPath, e.name);
            let target = fullPath.split(path.sep).join('/');
            if (docDir) {
              const rel = path.relative(docDir, fullPath).split(path.sep).join('/');
              target = rel.startsWith('.') ? rel : `./${rel}`;
            }
            return { name: e.name, target };
          });

        const markdown = buildCarouselMarkdownFromFiles(items);
        if (!markdown) {
          void vscode.window.showInformationMessage(
            'No supported image files found in that folder.',
          );
          return;
        }

        await editor.edit((editBuilder) => {
          editBuilder.insert(editor.selection.active, `${markdown}\n`);
        });
      },
    ),
  );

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
