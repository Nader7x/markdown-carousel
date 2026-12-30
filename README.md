<p align="center">
  <img src="./assets/logo.svg" alt="Markdown Carousel logo" width="88" height="88" />
</p>

<h1 align="center">Markdown Carousel</h1>

<p align="center">
  <strong>Interactive image carousels, before/after split comparisons, video walkthroughs &amp; zoomable galleries natively in VS Code and Obsidian — with zero preview interference.</strong>
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=nader7x.markdown-carousel"><img src="https://vsmarketplacebadges.dev/version-short/nader7x.markdown-carousel.svg?label=VS%20Marketplace&color=007acc" alt="Visual Studio Marketplace Version" /></a>
  <a href="https://open-vsx.org/extension/nader7x/markdown-carousel"><img src="https://img.shields.io/open-vsx/v/nader7x/markdown-carousel?label=Open%20VSX&color=a855f7" alt="Open VSX Version" /></a>
  <a href="https://github.com/Nader7x/markdown-carousel/releases/latest"><img src="https://img.shields.io/github/v/release/Nader7x/markdown-carousel?label=Release&color=38bdf8" alt="Latest GitHub Release" /></a>
  <a href="https://github.com/Nader7x/markdown-carousel/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Nader7x/markdown-carousel/ci.yml?branch=main&label=CI" alt="CI Status" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/Nader7x/markdown-carousel?color=64748b" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=nader7x.markdown-carousel"><strong>Install on VS Code</strong></a> ·
  <a href="https://open-vsx.org/extension/nader7x/markdown-carousel"><strong>Open VSX (Cursor / Windsurf)</strong></a> ·
  <a href="https://github.com/Nader7x/markdown-carousel/releases/latest"><strong>Obsidian / BRAT</strong></a> ·
  <a href="https://nader7x.github.io/markdown-carousel/"><strong>Live Playground ↗</strong></a>
</p>

<p align="center">
  <img src="./assets/demo-hero.gif" alt="Markdown Carousel interactive demo showing Liquid Glass, Arabic RTL captions, Aurora theme, and Overview Grid" width="820" />
</p>

---

## Before vs. After

Stock VS Code and Obsidian render Antigravity/AI-agent `carousel` code fences as raw, unreadable text walls. **Markdown Carousel** turns them into sleek interactive galleries without replacing your preview, theme, or extensions.

| Stock VS Code / Obsidian (Raw Fence) | With Markdown Carousel |
| :--- | :--- |
| Displays a wall of raw `![01 — Home](...)` lines and `<!-- slide -->` HTML comments inside a code block | Renders an interactive gallery with `Previous` / `Next`, hover-zoom dots, Overview Grid (`G`), Lightbox zoom, and `compare` diffs |
| Windows `C:/...` and `file:///` paths fail to load | Smart workspace-relative rewriting + trust-gated read-only desktop loading |
| Mermaid, KaTeX, alerts & Live Preview risk breaking with custom editors | **Zero interference** — non-`carousel` Markdown renders byte-for-byte identically |

---

## Interactive Before / After Compare (`compare`)

Spot layout shifts and UI redesign changes effortlessly by dragging the split curtain (or focusing it and pressing `←` / `→`):

<p align="center">
  <img src="./assets/demo-compare.gif" alt="Interactive Before/After split compare slider demo" width="780" />
</p>

| Liquid Glass & Hover Dots | Fullscreen Lightbox (Pan & Zoom) |
| :---: | :---: |
| ![Markdown Carousel Liquid Glass Theme](./assets/screenshot-carousel.png) | ![Markdown Carousel Fullscreen Lightbox](./assets/screenshot-lightbox.png) |

---

## Feature Matrix (`0.3.0`)

| Feature | VS Code / Open VSX | Obsidian (Desktop & Mobile) |
| :--- | :---: | :---: |
| Fenced `carousel` rendering (3/4+ backticks & tildes) | ✅ | ✅ |
| **Zero interference** (Mermaid, KaTeX, callouts, themes untouched) | ✅ | ✅ |
| **Before / After split compare** (`compare` slider, keyboard + print) | ✅ | ✅ |
| **Side-by-side 2-Up layout** (`layout=2up` with `<720px` fallback) | ✅ | ✅ |
| **Video & animated slides** (`.mp4`, `.webm`, `.mov`, `.webp` + auto-pause) | ✅ | ✅ |
| **Per-slide directives** (`<!-- slide: title="..." caption="..." -->`) | ✅ | ✅ |
| **Overview Grid** (`⊞` / `G` shortcut) & **Filmstrip** (`filmstrip`) | ✅ | ✅ |
| **Pan & Zoom Lightbox** (Fit → 400%, wheel/pinch zoom, Copy Image, swipe-down dismiss) | ✅ | ✅ |
| **12 Scoped Themes** (`liquid-glass`, `dimmed-glass`, `aurora`, `sunset`, `nord`, etc.) | ✅ | ✅ (+ live preview) |
| **Autoplay** (`autoplay=4s`, respects reduced motion, hover/focus pause) | ✅ | ✅ |
| **Insert Carousel from Folder** command | ✅ | ✅ |
| **Reload-persistent slide position** (`rememberSlidePosition`) | ✅ | ✅ |
| **Fence IntelliSense, hover docs & `carousel4` snippet** | ✅ | — |
| **Mobile touch targets, safe-area Lightbox & GPU tuning** | — | ✅ |

---

## Installation

### Visual Studio Code / Cursor / Windsurf / VSCodium
- **VS Code Marketplace**: [Install `nader7x.markdown-carousel`](https://marketplace.visualstudio.com/items?itemName=nader7x.markdown-carousel)
- **Open VSX Registry**: [Install for Cursor / Windsurf / VSCodium](https://open-vsx.org/extension/nader7x/markdown-carousel)
- **Manual `.vsix`**:
  ```bash
  code --install-extension markdown-carousel-0.3.0.vsix
  ```

### Obsidian
- **Community Plugins / BRAT**: Search **Markdown Carousel** or add `Nader7x/markdown-carousel` in BRAT (strict semver tags without a leading `v`).
- **Manual Vault Install**: Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/Nader7x/markdown-carousel/releases/latest) into `<vault>/.obsidian/plugins/markdown-carousel/`.

---

## Try in 10 Seconds

Paste this into any Markdown file and open Preview (`Ctrl+Shift+V` in VS Code or Reading View in Obsidian):

`````markdown
````carousel theme=liquid-glass loop
![01 — Dark Desktop](./fixtures/assets/slide-1.svg)
<!-- slide: title="02 — Arabic RTL Caption (العربية)" -->
![02 — البحث المتقدم](./fixtures/assets/slide-2.svg)
<!-- slide -->
![03 — Mobile Portrait](./fixtures/assets/slide-3.svg)
````
`````

### Supported Info-String Flags

| Flag | Example | Description |
| :--- | :--- | :--- |
| `theme=<name>` | `theme=liquid-glass` | Override theme (`auto`, `minimal`, `glass`, `liquid-glass`, `dimmed-glass`, `midnight`, `aurora`, `sunset`, `forest`, `warm`, `nord`, `contrast`) |
| `layout=<mode>` | `layout=2up` | `single` (default) or side-by-side `2up` on wide panes (≥ 720px) |
| `compare` | `compare` | Interactive Before/After split curtain for 2 image slides |
| `filmstrip` | `filmstrip` | Show horizontal thumbnail strip below viewport |
| `loop` / `noloop` | `loop` | Override wrap-around navigation |
| `caption=on\|off` | `caption=off` | Show or hide footer captions |
| `start=<N>` | `start=2` | Initial 1-based slide index |
| `height=<len>` | `height=60vh` | Per-block max height override |
| `fit=contain\|cover` | `fit=cover` | Media framing mode |
| `autoplay=<Ns>` | `autoplay=4s` | Auto-advance every 1–60s (pauses on hover, focus, hidden tab, reduced motion) |

---

## Configuration Reference

| Setting | Default | Description |
| :--- | :--- | :--- |
| `markdownCarousel.theme` | `"auto"` | Global preview pane theme preset |
| `markdownCarousel.loop` | `false` | Wrap from last slide to first (and vice versa) |
| `markdownCarousel.showCaptions` | `true` | Show slide captions in footer (`dir="auto"`) |
| `markdownCarousel.showCounter` | `true` | Show compact slide counter (`1 / N` or `1–2 / N`) |
| `markdownCarousel.showFilmstrip` | `false` | Show thumbnail filmstrip below viewport |
| `markdownCarousel.enableLightbox` | `true` | Enable Pan & Zoom Lightbox |
| `markdownCarousel.rememberSlidePosition` | `true` | Persist active slide across reloads (bounded 200-entry store) |
| `markdownCarousel.maxHeight` | `"72vh"` | Maximum CSS height for slide media |
| `markdownCarousel.maxDots` | `16` | Max pagination dots before sliding window activates |
| `markdownCarousel.resolveExternalLocalImages` | `true` | Read allowlisted external local media (VS Code trusted workspaces / Obsidian Desktop) |
| `markdownCarousel.maxInlineImageSizeMB` | `15` | VS Code inline image size cap (MB) |

## External Local Images & Privacy

- **Strictly read-only**: Neither extension ever writes, modifies, or deletes local files.
- **Zero telemetry / zero external network calls**: All parsing, rendering, theming, Lightbox, and Clipboard operations run 100% locally.
- **Allowlisted & size-capped**: Images (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg`, `.avif`) capped at **15 MB**; videos (`.mp4`, `.webm`, `.mov`) streamed natively inside workspaces/vaults and capped at **50 MB** for external Desktop Blob URLs in Obsidian.
- **VS Code**: External paths outside the workspace are gated behind `vscode.workspace.isTrusted`.
- **Obsidian**: Node `fs` reads run exclusively on Desktop (`Platform.isDesktopApp`), never on Mobile (which hides the toggle and displays a clear diagnostic card suggesting vault-relative links or `![[wikilinks]]`).

## Development & Contributing

See [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`AGENTS.md`](./AGENTS.md). Requires Node.js 26+ and pnpm 12+.

```bash
pnpm install
pnpm run release:check && pnpm run check:css && pnpm run lint
pnpm run typecheck && pnpm run test && pnpm run build
pnpm run test:e2e && pnpm run package:vscode
```

---

<p align="center">
  <a href="https://nader7x.github.io/markdown-carousel/"><strong>Try the Live Playground</strong></a> ·
  <a href="./docs/SYNTAX.md"><strong>Syntax Reference</strong></a> ·
  <a href="./llms.txt"><strong>llms.txt</strong></a> ·
  <a href="https://github.com/Nader7x/markdown-carousel"><strong>Star on GitHub</strong></a> ·
  <a href="https://github.com/Nader7x/markdown-carousel/issues"><strong>Report an Issue</strong></a> ·
  MIT License
</p>
