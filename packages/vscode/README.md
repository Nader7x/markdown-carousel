<p align="center">
  <img src="https://raw.githubusercontent.com/Nader7x/markdown-carousel/main/assets/logo.png" alt="Markdown Carousel logo" width="88" height="88" />
</p>

<h1 align="center">Markdown Carousel for VS Code</h1>

<p align="center">
  <strong>Interactive image carousels, before/after split comparisons, video walkthroughs &amp; zoomable galleries natively in VS Code's built-in Markdown preview — zero interference.</strong>
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=nader7x.markdown-carousel"><img src="https://vsmarketplacebadges.dev/version-short/nader7x.markdown-carousel.svg?label=VS%20Marketplace&color=007acc" alt="Visual Studio Marketplace Version" /></a>
  <a href="https://marketplace.visualstudio.com/items?itemName=nader7x.markdown-carousel"><img src="https://vsmarketplacebadges.dev/installs-short/nader7x.markdown-carousel.svg?color=007acc" alt="VS Marketplace Installs" /></a>
  <a href="https://open-vsx.org/extension/nader7x/markdown-carousel"><img src="https://img.shields.io/open-vsx/v/nader7x/markdown-carousel?label=Open%20VSX&color=a855f7" alt="Open VSX Version" /></a>
  <a href="https://github.com/Nader7x/markdown-carousel/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Nader7x/markdown-carousel/ci.yml?branch=main&label=CI" alt="CI Status" /></a>
  <a href="https://github.com/Nader7x/markdown-carousel/blob/main/LICENSE"><img src="https://img.shields.io/github/license/Nader7x/markdown-carousel?color=64748b" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="https://nader7x.github.io/markdown-carousel/"><strong>Live Playground ↗</strong></a> ·
  <a href="https://open-vsx.org/extension/nader7x/markdown-carousel">Open VSX (Cursor / Windsurf)</a> ·
  <a href="https://github.com/Nader7x/markdown-carousel#obsidian">Also for Obsidian</a>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/Nader7x/markdown-carousel/main/assets/demo-hero.gif" alt="Markdown Carousel interactive demo showing Liquid Glass, Arabic RTL captions, Aurora theme, and Overview Grid" width="800" />
</p>

## Before vs. After

- **Stock VS Code**: Renders Antigravity/AI-agent `carousel` code blocks as raw text walls with broken Windows `C:/...` paths.
- **Markdown Carousel**: Renders interactive slideshows, **Before/After split diffs**, **video slides**, **Overview Grid (`G`)**, and **Pan & Zoom Lightbox** natively inside VS Code's built-in preview — leaving Mermaid, KaTeX, alerts, and scroll-sync 100% untouched.

## Interactive Before / After Compare (`compare`)

<p align="center">
  <img src="https://raw.githubusercontent.com/Nader7x/markdown-carousel/main/assets/demo-compare.gif" alt="Interactive Before/After split compare slider demo" width="760" />
</p>

## Screenshots

| Liquid Glass Theme & Dot Hover Zoom | Fullscreen Lightbox |
| :---: | :---: |
| ![Markdown Carousel Liquid Glass Theme](https://raw.githubusercontent.com/Nader7x/markdown-carousel/main/assets/screenshot-carousel.png) | ![Markdown Carousel Fullscreen Lightbox](https://raw.githubusercontent.com/Nader7x/markdown-carousel/main/assets/screenshot-lightbox.png) |

## Features (`0.3.0`)

- **Zero Interference**: Uses only `markdown.markdownItPlugins`, `markdown.previewStyles`, and `markdown.previewScripts`. Never replaces VS Code's preview or touches non-`carousel` fences.
- **Before / After Split Compare (`compare`)**: Draggable & keyboard-accessible split curtain with corner badges and print stacking.
- **Side-by-Side 2-Up (`layout=2up`)**: Responsive container-query pairing with automatic 1-up fallback on narrow split panes.
- **Video & Animated Slides**: `.mp4`, `.webm`, `.mov`, and animated `.webp` with automatic pause on slide switch and Workspace Trust gating.
- **Overview Grid (`G`) & Filmstrip (`filmstrip`)**: Instant jump across large screenshot galleries.
- **Pan & Zoom Lightbox**: Fit → 400% zoom, `Ctrl`/`Cmd`+wheel zoom, drag-to-pan, and offline **Copy Image**.
- **Per-Slide Directives & Autoplay**: `<!-- slide: title="..." caption="..." -->`, `height=`, `fit=cover|contain`, and `autoplay=4s`.
- **Authoring Intelligence**: Fence info-string IntelliSense, hover docs, `carousel4` snippet, and **Insert Carousel from Folder** command (Command Palette + Explorer context menu).
- **12 Scoped Themes**: `auto`, `minimal`, `glass`, `liquid-glass`, `dimmed-glass`, `midnight`, `aurora`, `sunset`, `forest`, `warm`, `nord`, and `contrast`.

## Try in 10 Seconds

`````markdown
````carousel theme=liquid-glass loop
![01 — Desktop Capture](./screenshots/01-desktop.png)
<!-- slide: title="02 — Mobile Capture" -->
![02 — Mobile Capture](./screenshots/02-mobile.png)
<!-- slide -->
### Rich Markdown Slide
Supports tables, callouts, lists, and nested 3-backtick code fences inside a 4-backtick carousel fence.
````
`````

## Settings

| Setting | Default | Description |
| :--- | :--- | :--- |
| `markdownCarousel.theme` | `"auto"` | Preview pane theme preset |
| `markdownCarousel.loop` | `false` | Wrap from last slide to first (and vice versa) |
| `markdownCarousel.showCaptions` | `true` | Show slide captions in the footer |
| `markdownCarousel.showCounter` | `true` | Show compact slide counter (`1 / N` or `1–2 / N`) |
| `markdownCarousel.showFilmstrip` | `false` | Show horizontal thumbnail filmstrip below viewport |
| `markdownCarousel.enableLightbox` | `true` | Enable Pan & Zoom Lightbox |
| `markdownCarousel.rememberSlidePosition` | `true` | Persist active slide positions across reloads |
| `markdownCarousel.maxHeight` | `"72vh"` | Maximum CSS height for slide media |
| `markdownCarousel.maxDots` | `16` | Max pagination dots before sliding window activates |
| `markdownCarousel.resolveExternalLocalImages` | `true` | Inline allowlisted external local images when workspace is trusted |
| `markdownCarousel.maxInlineImageSizeMB` | `15` | Max file size (MB) for inlined external local images |

## Links

- **Live Playground**: [nader7x.github.io/markdown-carousel](https://nader7x.github.io/markdown-carousel/)
- **Source & Issues**: [Nader7x/markdown-carousel](https://github.com/Nader7x/markdown-carousel)
- **Obsidian Companion Plugin**: [GitHub Releases / BRAT](https://github.com/Nader7x/markdown-carousel/releases/latest)
- **License**: [MIT](https://github.com/Nader7x/markdown-carousel/blob/main/LICENSE)
