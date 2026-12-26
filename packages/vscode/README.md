<p align="center">
  <img src="https://raw.githubusercontent.com/Nader7x/markdown-carousel/main/assets/logo.png" alt="Markdown Carousel logo" width="96" height="96" />
</p>

<h1 align="center">Markdown Carousel for VS Code</h1>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=nader7x.markdown-carousel"><img src="https://img.shields.io/visual-studio-marketplace/v/nader7x.markdown-carousel?label=VS%20Marketplace&color=007acc" alt="Visual Studio Marketplace Version" /></a>
  <a href="https://marketplace.visualstudio.com/items?itemName=nader7x.markdown-carousel"><img src="https://img.shields.io/visual-studio-marketplace/i/nader7x.markdown-carousel?color=007acc" alt="VS Marketplace Installs" /></a>
  <a href="https://open-vsx.org/extension/nader7x/markdown-carousel"><img src="https://img.shields.io/open-vsx/v/nader7x/markdown-carousel?label=Open%20VSX&color=a855f7" alt="Open VSX Version" /></a>
  <a href="https://github.com/Nader7x/markdown-carousel/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Nader7x/markdown-carousel/ci.yml?branch=main&label=CI" alt="CI Status" /></a>
  <a href="https://github.com/Nader7x/markdown-carousel/blob/main/LICENSE"><img src="https://img.shields.io/github/license/Nader7x/markdown-carousel?color=64748b" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=nader7x.markdown-carousel">VS Code Marketplace</a> ·
  <a href="https://open-vsx.org/extension/nader7x/markdown-carousel">Open VSX (Cursor / Windsurf / VSCodium)</a> ·
  <a href="https://github.com/Nader7x/markdown-carousel#obsidian">Also for Obsidian</a>
</p>

Render Antigravity-style fenced `carousel` Markdown blocks natively inside **VS Code's built-in Markdown Preview** — with **zero interference** to existing previews, themes, or extensions.

## Screenshots

### Liquid Glass Theme & Dot Hover Zoom
![Markdown Carousel Liquid Glass Theme](https://raw.githubusercontent.com/Nader7x/markdown-carousel/main/assets/screenshot-carousel.png)

### Fullscreen Lightbox
![Markdown Carousel Fullscreen Lightbox](https://raw.githubusercontent.com/Nader7x/markdown-carousel/main/assets/screenshot-lightbox.png)

## Features

- **Zero Interference**: Uses only VS Code's official `markdown.markdownItPlugins`, `markdown.previewStyles`, and `markdown.previewScripts` contribution points. Never registers custom editors or touches non-`carousel` code fences (Mermaid, KaTeX, TypeScript, alerts, scroll-sync keep working unchanged).
- **Antigravity UX Parity**: `Previous` / `Next` controls, pill-active/dot-inactive pagination with hover zoom and sliding overflow window, auto-captions (`dir="auto"` for Arabic RTL & English LTR), slide counter, and click-to-zoom lightbox.
- **12 Scoped Themes**: `auto`, `minimal`, `glass`, `liquid-glass`, `dimmed-glass`, `midnight`, `aurora`, `sunset`, `forest`, `warm`, `nord`, and `contrast` — configurable globally or per block (`theme=liquid-glass`).
- **Smart Local Path Resolution**: Rewrites in-workspace Windows/POSIX/`file:///` paths to relative paths automatically; inlines external local images only when the workspace is trusted (`vscode.workspace.isTrusted`) with an mtime-keyed LRU cache.
- **Keyboard, Swipe & Print Ready**: Scoped keyboard navigation when focused (`←` / `→` / `Home` / `End` / `Enter`), touch/pointer horizontal swipe, lazy loading + adjacent preloading, and vertical expansion under `@media print`.

## Syntax

`````markdown
````carousel theme=liquid-glass loop
![01 — Desktop Capture](./screenshots/01-desktop.png)
<!-- slide -->
![02 — Mobile Capture](./screenshots/02-mobile.png)
<!-- slide -->
### Rich Markdown Slide
Supports tables, callouts, lists, and nested 3-backtick code fences inside a 4-backtick carousel fence.
````
`````

| Flag | Description |
| :--- | :--- |
| `loop` / `noloop` | Override wrap-around navigation for this carousel |
| `caption=on` / `caption=off` | Show or hide the footer caption for this carousel |
| `start=N` | Initial 1-based slide index (e.g. `start=2`) |
| `theme=<name>` | Override the preview theme for this carousel |

## Settings

| Setting | Default | Description |
| :--- | :--- | :--- |
| `markdownCarousel.theme` | `"auto"` | Visual theme preset (`auto`, `minimal`, `glass`, `liquid-glass`, `dimmed-glass`, `midnight`, `aurora`, `sunset`, `forest`, `warm`, `nord`, `contrast`) |
| `markdownCarousel.loop` | `false` | Wrap from last slide to first (and vice versa) |
| `markdownCarousel.showCaptions` | `true` | Show slide captions in the footer |
| `markdownCarousel.showCounter` | `true` | Show compact `1 / N` counter in the footer |
| `markdownCarousel.enableLightbox` | `true` | Enable click-to-zoom full-viewport lightbox |
| `markdownCarousel.maxHeight` | `"72vh"` | Maximum CSS height for slide images |
| `markdownCarousel.maxDots` | `16` | Max pagination dots before sliding window activates |
| `markdownCarousel.resolveExternalLocalImages` | `true` | Inline allowlisted external local images when workspace is trusted |
| `markdownCarousel.maxInlineImageSizeMB` | `15` | Max file size (MB) for inlined external local images |

## Links

- Source & issues: [Nader7x/markdown-carousel](https://github.com/Nader7x/markdown-carousel)
- License: [MIT](https://github.com/Nader7x/markdown-carousel/blob/main/LICENSE)
