<p align="center">
  <img src="./assets/logo.svg" alt="Markdown Carousel logo" width="96" height="96" />
</p>

<h1 align="center">Markdown Carousel (VS Code + Obsidian)</h1>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=nader7x.markdown-carousel"><img src="https://vsmarketplacebadges.dev/version-short/nader7x.markdown-carousel.svg?label=VS%20Marketplace&color=007acc" alt="Visual Studio Marketplace Version" /></a>
  <a href="https://open-vsx.org/extension/nader7x/markdown-carousel"><img src="https://img.shields.io/open-vsx/v/nader7x/markdown-carousel?label=Open%20VSX&color=a855f7" alt="Open VSX Version" /></a>
  <a href="https://github.com/Nader7x/markdown-carousel/releases/latest"><img src="https://img.shields.io/github/v/release/Nader7x/markdown-carousel?label=Release&color=38bdf8" alt="Latest GitHub Release" /></a>
  <a href="https://github.com/Nader7x/markdown-carousel/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Nader7x/markdown-carousel/ci.yml?branch=main&label=CI" alt="CI Status" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/Nader7x/markdown-carousel?color=64748b" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=nader7x.markdown-carousel">Install on VS Code</a> ·
  <a href="https://open-vsx.org/extension/nader7x/markdown-carousel">Install on Open VSX</a> ·
  <a href="https://github.com/Nader7x/markdown-carousel/releases/latest">Obsidian / BRAT Release</a>
</p>

Render Antigravity-style fenced `carousel` Markdown blocks natively inside **VS Code's built-in Markdown Preview** and **Obsidian (Reading View & Live Preview)** — with **zero interference** to existing Markdown previews, themes, or plugins.

## Screenshots

| Liquid Glass Theme & Dot Hover Zoom | Fullscreen Lightbox |
| :---: | :---: |
| ![Markdown Carousel Liquid Glass Theme](./assets/screenshot-carousel.png) | ![Markdown Carousel Fullscreen Lightbox](./assets/screenshot-lightbox.png) |

## Why This Exists

Tools like Antigravity generate rich visual gallery artifacts using fenced `carousel` blocks:

`````markdown
````carousel
![01 — Mall Home (EN LTR)](./fixtures/assets/slide-1.svg)
<!-- slide -->
![02 — Mall Home (AR RTL)](./fixtures/assets/slide-2.svg)
<!-- slide -->
### Arbitrary Markdown Slide
Supports **tables**, callouts, lists, and even nested 3-backtick code blocks inside a 4-backtick carousel fence.
````
`````

Outside Antigravity's desktop artifact preview pane, those blocks render as raw code text. **Markdown Carousel** fixes this surgically:

- **Zero Interference (VS Code)**: Uses only VS Code's official composable contribution points (`markdown.markdownItPlugins`, `markdown.previewStyles`, `markdown.previewScripts`). Never registers a custom editor, never overrides `workbench.editorAssociations`, and never touches any fence language other than `carousel`. Mermaid, KaTeX, GitHub Alerts, scroll-sync, and double-click-to-source continue working unchanged.
- **Zero Interference (Obsidian)**: Uses only `registerMarkdownCodeBlockProcessor('carousel', ...)` + native `MarkdownRenderer.render(...)` inside a `MarkdownRenderChild`. Wikilinks (`![[...]]`), callouts, Mermaid, LaTeX, Dataview, themes, Live Preview, and Reading View remain completely untouched.
- **Antigravity UX Parity**: Top navigation bar with `Previous` / `Next` controls, pill-style active pagination dots (with sliding window overflow), auto-captions from image alt text (with `dir="auto"` RTL support), focused keyboard & swipe navigation, click-to-zoom lightbox, lazy loading + adjacent preloading, print/PDF vertical expansion, and smart Windows/POSIX/`file:///` local path resolution.

## Installation

### Visual Studio Code

1. **From a `.vsix` release (or local build)**:
   ```bash
   code --install-extension packages/vscode/markdown-carousel-0.1.0.vsix
   ```
   Or in VS Code: **Extensions** → `...` → **Install from VSIX...**
2. **From source (development / F5)**:
   ```bash
   pnpm install
   pnpm run build
   ```
   Open `packages/vscode` in VS Code and press `F5` to launch an Extension Development Host, then open `fixtures/sample-carousel.md` and toggle Markdown Preview (`Ctrl+Shift+V` / `Cmd+Shift+V`).

### Obsidian

1. **BRAT (Beta Reviewer's Auto-update Tool)**:
   Add `Nader7x/markdown-carousel` as a beta plugin in BRAT. (Release tags follow strict semver without a leading `v`, e.g. `0.1.0`.)
2. **Manual Vault Install**:
   Copy the three release assets into `<your-vault>/.obsidian/plugins/markdown-carousel/`:
   - `packages/obsidian/main.js`
   - `packages/obsidian/manifest.json`
   - `packages/obsidian/styles.css`
   Then enable **Markdown Carousel** in **Settings → Community plugins**.

## Supported Syntax & Optional Flags

Use a 3- or 4+ backtick (or tilde) fenced block with language `carousel`:

````markdown
```carousel loop start=2 caption=on
![Slide 1](./fixtures/assets/slide-1.svg)
<!-- slide -->
![Slide 2](./fixtures/assets/slide-2.svg)
<!-- slide -->
### Slide 3 — Rich Markdown
Nested code fences containing literal slide delimiter comments are safely ignored.
```
````

| Flag | Description |
| :--- | :--- |
| `loop` / `noloop` | Override wrap-around navigation for this carousel |
| `caption=on` / `caption=off` | Show or hide the footer caption for this carousel |
| `start=N` | Initial 1-based slide index (e.g. `start=2` opens on slide 2) |

## Configuration Reference

### VS Code (`settings.json`)

| Setting | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `markdownCarousel.loop` | `boolean` | `false` | Wrap from last slide to first (and vice versa) |
| `markdownCarousel.showCaptions` | `boolean` | `true` | Show slide captions in the footer |
| `markdownCarousel.showCounter` | `boolean` | `true` | Show `1 / N` counter in the footer |
| `markdownCarousel.enableLightbox` | `boolean` | `true` | Enable click-to-zoom full-viewport lightbox |
| `markdownCarousel.maxHeight` | `string` | `"72vh"` | Maximum CSS height for slide images |
| `markdownCarousel.maxDots` | `number` | `16` | Max pagination dots before sliding window activates |
| `markdownCarousel.resolveExternalLocalImages` | `boolean` | `true` | Inline allowlisted external local images as data URIs when workspace is trusted |
| `markdownCarousel.maxInlineImageSizeMB` | `number` | `15` | Max file size (MB) for inlined external local images |

Obsidian exposes the matching options (excluding `maxInlineImageSizeMB`) under **Settings → Markdown Carousel**. External absolute OS paths on Obsidian Desktop are lazily loaded via `Blob` URLs and automatically revoked on unload.

## External Local Images & Privacy

- **Strictly read-only**: Neither extension ever writes, modifies, or deletes local files.
- **Zero telemetry / zero external network calls**: All parsing, rendering, theming, and Lightbox interactions run 100% locally.
- **Allowlisted & size-capped**: Only raster/vector image extensions (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg`, `.avif`) up to **15 MB** are loaded.
- **VS Code**: External local paths outside the workspace are strictly gated behind `vscode.workspace.isTrusted` and `markdownCarousel.resolveExternalLocalImages`.
- **Obsidian**: Node `fs` reads run exclusively on Desktop (`Platform.isDesktopApp`), never on Mobile (which hides the toggle and displays a clear diagnostic card suggesting vault-relative links or `![[wikilinks]]`), and can be disabled anytime in Settings.

## Development & Verification

```bash
pnpm install
pnpm run typecheck
pnpm run test
pnpm run build
pnpm run package:vscode
```

## Monorepo Structure

```text
markdown-carousel/
├── packages/
│   ├── core/          # Zero-dependency parser, fence-aware splitter, path normalizer, CSS tokens
│   ├── vscode/        # VS Code extension (markdown-it plugin + preview IIFE + scoped CSS)
│   └── obsidian/      # Obsidian plugin (code block processor + Reading View & Live Preview)
├── fixtures/          # Functional, edge-case, and stress-test Markdown galleries + SVG assets
├── manifest.json      # Root Obsidian manifest (byte-identical to packages/obsidian/manifest.json)
├── versions.json      # Root Obsidian version map (byte-identical to packages/obsidian/versions.json)
├── PLAN.md            # Complete architectural & implementation specification
├── AGENT_PROMPT.md    # Milestone-by-milestone implementation prompt
├── AGENTS.md          # Repo engineering rules & zero-interference invariants
└── RELEASING.md       # CI & dual-platform release guide
```

## License

MIT — see [`LICENSE`](./LICENSE).
