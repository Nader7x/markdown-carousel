import * as vscode from 'vscode';
import { CAROUSEL_THEMES } from '@markdown-carousel/core';

interface FlagDoc {
  label: string;
  insertText: string;
  detail: string;
  documentation: string;
}

const CAROUSEL_FLAG_DOCS: FlagDoc[] = [
  {
    label: 'theme=',
    insertText: 'theme=',
    detail: 'Preview theme preset',
    documentation: `Override the carousel visual theme (${CAROUSEL_THEMES.join(', ')}).`,
  },
  {
    label: 'loop',
    insertText: 'loop',
    detail: 'Enable wrap-around navigation',
    documentation: 'Wrap from the last slide back to the first (and vice versa).',
  },
  {
    label: 'noloop',
    insertText: 'noloop',
    detail: 'Disable wrap-around navigation',
    documentation: 'Stop at the first and last slides regardless of global setting.',
  },
  {
    label: 'caption=on',
    insertText: 'caption=on',
    detail: 'Show footer captions',
    documentation: 'Force showing slide captions in the carousel footer.',
  },
  {
    label: 'caption=off',
    insertText: 'caption=off',
    detail: 'Hide footer captions',
    documentation: 'Hide slide captions in the carousel footer for this block.',
  },
  {
    label: 'start=',
    insertText: 'start=1',
    detail: 'Initial 1-based slide',
    documentation: 'Start this carousel on a specific 1-based slide number (e.g. `start=2`).',
  },
  {
    label: 'layout=2up',
    insertText: 'layout=2up',
    detail: 'Side-by-side 2-Up layout',
    documentation: 'Show two consecutive slides side by side on wide viewports (≥ 720px).',
  },
  {
    label: 'layout=single',
    insertText: 'layout=single',
    detail: 'Single-slide layout',
    documentation: 'Show one slide at a time (default).',
  },
  {
    label: 'filmstrip',
    insertText: 'filmstrip',
    detail: 'Show thumbnail filmstrip',
    documentation: 'Display a horizontal thumbnail strip below the viewport.',
  },
  {
    label: 'compare',
    insertText: 'compare',
    detail: 'Before/After split compare',
    documentation: 'Render an interactive Before/After draggable split curtain for 2 image slides.',
  },
  {
    label: 'height=',
    insertText: 'height=60vh',
    detail: 'Override max slide height',
    documentation: 'Set a custom CSS height limit (e.g. `height=480px`, `height=60vh`).',
  },
  {
    label: 'fit=contain',
    insertText: 'fit=contain',
    detail: 'Fit entire media (default)',
    documentation: 'Keep the full image or video visible inside the viewport.',
  },
  {
    label: 'fit=cover',
    insertText: 'fit=cover',
    detail: 'Crop to fill viewport',
    documentation: 'Fill the slide viewport width cleanly (`object-fit: cover`).',
  },
  {
    label: 'autoplay=',
    insertText: 'autoplay=4s',
    detail: 'Auto-advance slides',
    documentation:
      'Advance every 1–60 seconds (e.g. `autoplay=4s`). Pauses on hover, focus, hidden tab, or reduced motion.',
  },
];

const CAROUSEL_HEADER_RE = /^ {0,3}(?:`{3,}|~{3,})\s*carousel\b/i;

/**
 * Returns true when `lineText` is an opening `carousel` fenced code block line
 * and `character` is positioned after the `carousel` language token.
 */
export function isCursorInCarouselHeader(lineText: string, character: number): boolean {
  const match = lineText.match(CAROUSEL_HEADER_RE);
  if (!match) {
    return false;
  }
  return character >= match[0].length;
}

export function createCarouselCompletionProvider(): vscode.CompletionItemProvider {
  return {
    provideCompletionItems(document, position) {
      const lineText = document.lineAt(position.line).text;
      if (!isCursorInCarouselHeader(lineText, position.character)) {
        return undefined;
      }

      const before = lineText.slice(0, position.character);
      if (/\btheme=[\w-]*$/i.test(before)) {
        return CAROUSEL_THEMES.map((theme) => {
          const item = new vscode.CompletionItem(theme, vscode.CompletionItemKind.Value);
          item.detail = `Carousel theme: ${theme}`;
          item.documentation = new vscode.MarkdownString(
            `Apply the \`${theme}\` preview pane theme to this carousel block.`,
          );
          return item;
        });
      }

      return CAROUSEL_FLAG_DOCS.map((flag) => {
        const item = new vscode.CompletionItem(flag.label, vscode.CompletionItemKind.Property);
        item.insertText = flag.insertText;
        item.detail = flag.detail;
        item.documentation = new vscode.MarkdownString(flag.documentation);
        return item;
      });
    },
  };
}

export function createCarouselHoverProvider(): vscode.HoverProvider {
  return {
    provideHover(document, position) {
      const lineText = document.lineAt(position.line).text;
      if (!isCursorInCarouselHeader(lineText, lineText.length)) {
        return undefined;
      }

      const wordRange = document.getWordRangeAtPosition(position, /[a-zA-Z0-9_=-]+/);
      if (!wordRange) {
        return undefined;
      }
      const token = document.getText(wordRange).toLowerCase();

      if (token.startsWith('theme=')) {
        const themeName = token.slice('theme='.length);
        if ((CAROUSEL_THEMES as readonly string[]).includes(themeName)) {
          return new vscode.Hover(
            new vscode.MarkdownString(`**Markdown Carousel theme**: \`${themeName}\``),
            wordRange,
          );
        }
      }

      const flag = CAROUSEL_FLAG_DOCS.find(
        (f) => f.label.toLowerCase() === token || token.startsWith(f.label.toLowerCase()),
      );
      if (flag) {
        return new vscode.Hover(
          new vscode.MarkdownString(
            `**\`${flag.label}\`** — ${flag.detail}\n\n${flag.documentation}`,
          ),
          wordRange,
        );
      }

      return undefined;
    },
  };
}
