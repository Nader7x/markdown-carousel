# Architectural & Implementation Plan — Markdown Carousel

## 1. Executive Summary

Build a lightweight, open-source monorepo that brings Antigravity's interactive Markdown `carousel` code blocks to both **Visual Studio Code** and **Obsidian**, sharing a zero-dependency parsing/path/design core while guaranteeing **100% non-interference** with built-in Markdown previews, themes, and third-party Markdown extensions/plugins.

---

## 2. Syntax Specification (Antigravity Compatibility)

A carousel block is a standard CommonMark fenced code block whose info string language is `carousel` (case-insensitive):

- **Supported fence delimiters**:
  - 3 backticks: ```carousel ... ```
  - 4+ backticks: ````carousel ... ```` (Antigravity default, allowing nested 3-backtick code fences inside slides!)
  - 3+ tildes: `~~~` / `~~~~`
- **Slide delimiter**:
  - HTML comment on its own line: `<!-- slide -->`
  - Tolerant matching: optional leading/trailing whitespace and flexible inner spacing, case-insensitive: `/^\s*<!--\s*slide\s*-->\s*$/i`
  - **CRITICAL — Fence-Aware Splitting**: The slide splitter MUST track nested fenced code blocks (```, ~~~) inside the carousel body so a literal `<!-- slide -->` inside a nested Markdown/HTML code example is **NOT** treated as a slide break!
- **Optional info-string metadata** (future-proof, ignored gracefully if absent):
  - e.g. `carousel` or `carousel loop` or `carousel caption=off` — info string language is always `info.trim().split(/\s+/)[0].toLowerCase() === 'carousel'`.
- **Slide content types**:
  1. **Single-image slide** (most common in Antigravity artifacts):
     `![01 — Mall Home (EN LTR)](C:/Users/.../01-mall-home-en.png)`
     or Obsidian wikilink `![[01-mall-home-en.png]]` or `![[01-mall-home-en.png|Caption]]`
     - Detected by `core` so the renderer can apply clean centered image presentation + display the `alt` text as a crisp caption underneath (matching Antigravity's UI).
  2. **Rich / Mixed Markdown slide**:
     Headings, paragraphs, lists, tables, blockquotes, GitHub/Obsidian callouts (`> [!NOTE]`), nested fenced code blocks, inline math, Mermaid diagrams, or multiple images.
- **Edge cases**:
  - Single slide (no `<!-- slide -->` delimiter): renders cleanly with 1 slide and disabled/hidden navigation buttons.
  - Leading/trailing empty slides from accidental delimiters: trimmed cleanly.
  - Empty carousel block: renders a subtle empty-state message without throwing.
  - Nested `carousel` inside a `carousel`: recursion depth capped (max depth = 1) so inner `carousel` falls back to standard fenced code rendering.
  - Multiple carousels in a single document (e.g., 12 carousels / 64 slides): fully independent state, IDs, and lazy loading.

---

## 3. UI / UX Design Specification (Antigravity Parity + Polish)

Inspired directly by Antigravity's artifact preview carousel, adapted cleanly to both VS Code and Obsidian light/dark themes:

### 3.1 Layout Anatomy
```text
┌──────────────────────────────────────────────────────────────────────┐
│  [ Previous ]              ●  ━  ●  ●  ●  ●               [ Next ]   │  <- Top Nav Bar
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│                     [  Rendered Slide Content  ]                     │  <- Viewport
│                      (Image / Markdown / Code)                       │
│                                                                      │
├──────────────────────────────────────────────────────────────────────┤
│  01 — Mall Home (EN LTR)                                 1 / 11  [⤢] │  <- Caption & Meta Footer
└──────────────────────────────────────────────────────────────────────┘
```

### 3.2 Visual Design Rules
- **Top Control Bar (`.mdc-header`)**:
  - Left: `Previous` button (pill/compact button, clearly disabled on slide 0 unless `loop` is enabled).
  - Center: Pagination indicators (`.mdc-dots`):
    - Active indicator: elongated horizontal pill (e.g. `20px × 6px`, high-contrast foreground/accent).
    - Inactive indicators: circular dots (`6px × 6px`, muted foreground at ~30% opacity, hover at ~65%).
    - Every dot is a clickable `<button>` with `aria-label="Go to slide N of M"` and a `title` tooltip showing the slide caption/heading if available.
    - **Overflow handling**: When `slideCount > maxDots` (default `16`), render a sliding dot window so narrow panes never wrap or overflow awkwardly.
  - Right: `Next` button (disabled on last slide unless `loop` is enabled).
- **Slide Viewport (`.mdc-viewport`)**:
  - Renders active slide with `data-active="true"` and inactive slides with `hidden` so inactive slides do not bloat layout height or interfere with scroll sync.
  - **Image Sizing**:
    - Landscape desktop screenshots (`1440×900`) and tall mobile screenshots (`390×844 @ 2x`) both fit comfortably within the pane: `max-width: 100%; max-height: var(--mdc-max-height, 72vh); width: auto; height: auto; object-fit: contain; display: block; margin: 0 auto;`.
    - Subtle `1px solid` hairline border around image frames so white-background screenshots stand out crisply on both light and dark themes.
  - **Caption Bar (`.mdc-footer`)**:
    - Automatically displays single-image `alt` text on the left with `dir="auto"` (critical for Arabic RTL captions like `04 — Dedicated Search /ar/search?q=هودي (AR RTL)`).
    - Right side shows compact `1 / 11` counter and a subtle Lightbox / Expand button (`[⤢]`) when the active slide contains an image.
- **Interactions**:
  - Click `Previous` / `Next` buttons or pagination dots.
  - Keyboard navigation **when the carousel container has focus** (`tabindex="0"`):
    - `ArrowLeft` / `ArrowRight`: previous / next slide
    - `Home` / `End`: first / last slide
    - `Enter` or `Space` on focused image/expand button: open Lightbox
  - Touch / pointer horizontal swipe (threshold >= 40px horizontal, ignoring vertical scroll gestures).
  - **Lightbox Modal** (clicking the image or expand button):
    - Full-viewport overlay showing the crisp full-resolution image, caption, slide counter, Prev/Next arrows (allowing arrow-key browsing right inside the lightbox), zoom toggle (Fit vs. 100% actual size), and `Escape` / backdrop-click to close.
  - **Lazy Image Loading**:
    - Non-active slides set `loading="lazy"` and `decoding="async"`.
    - When slide `i` becomes active, proactively ensure `i - 1` and `i + 1` are eager-ready for instant switching.
  - **Reduced Motion**:
    - Respect `@media (prefers-reduced-motion: reduce)` by disabling transitions.
  - **Print / Export to PDF**:
    - Under `@media print`, hide navigation controls and stack all slides vertically with captions and `break-inside: avoid` so PDF exports include every slide instead of only slide 1.

---

## 4. Deep Dive: Local & Absolute Media Path Resolution

Antigravity artifacts frequently emit **Windows absolute paths** inside Markdown images, e.g.:
`![01 — Mall Home (EN LTR)](C:/Users/Nader/.gemini/antigravity/brain/<uuid>/screenshots/v2/web/01-mall-home-en.png)`

Both VS Code's Markdown Preview and Obsidian struggle with raw Windows drive paths (`C:/...`) out of the box because CommonMark/markdown-it interprets `C:` as a URI scheme and webview security policies restrict `file://` outside workspace/vault roots.

### 4.1 Core Path Classifier (`packages/core/src/paths.ts`)
Pure functions to parse and classify image targets inside slide Markdown:
- `remote`: `http://`, `https://`, `data:`, `blob:`, `vscode-resource:`, `app:`
- `wikilink`: Obsidian `![[...]]`
- `relative`: `./...`, `../...`, `screenshots/...`
- `file-uri`: `file:///C:/...` or `file:///Users/...` -> decode cleanly to OS path
- `windows-absolute`: `^[A-Za-z]:[\\/]` or UNC `^\\\\`
- `posix-absolute`: `^/(?!/)`

### 4.2 VS Code Resolution Pipeline (`packages/vscode/src/pathResolver.ts`)
Runs inside the extension host when rendering a `carousel` fence:
1. Determine the active Markdown document's directory (`docDir`) and workspace folders (`vscode.workspace.workspaceFolders`).
2. For each Markdown image target inside a slide:
   - If `remote` or `relative`: leave untouched (VS Code's built-in preview resolves them natively).
   - If `windows-absolute`, `posix-absolute`, or `file-uri`:
     - Normalize to an OS filesystem path `absPath`.
     - **Path A — Inside `docDir` or an open workspace folder**:
       Compute POSIX-normalized relative path from `docDir` to `absPath` (properly URL-encoding spaces/special chars without double-encoding). Rewrite the image target to that relative path. VS Code's native preview webview serves it directly with zero memory overhead.
     - **Path B — Outside `docDir` & workspace** (e.g., artifact copied into a project repo while screenshots remain in `~/.gemini/antigravity/brain/...`), AND `vscode.workspace.isTrusted === true`, AND setting `markdownCarousel.resolveExternalLocalImages === true`:
       - Check extension against allowlist (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg`, `.avif`).
       - `fs.statSync(absPath)` -> verify file exists and `size <= maxInlineImageSizeMB * 1024 * 1024` (default 15 MB).
       - Check in-memory LRU cache keyed by `${absPath}::${mtimeMs}` (max cache budget e.g. 128 MB) to avoid re-reading 64 screenshots on every keystroke.
       - Return `data:<mime>;base64,...`.
     - **Path C — Missing file or Restricted Mode**:
       Preserve original path and annotate with `data-mdc-unresolved-reason="missing|untrusted|too-large"` so the preview script renders a helpful diagnostic card instead of a cryptic broken icon.

### 4.3 Obsidian Resolution Pipeline (`packages/obsidian/src/pathResolver.ts`)
Runs inside `CarouselRenderChild`:
1. Vault-relative links & `![[wikilinks]]`: passed directly to `MarkdownRenderer.render(app, slideMd, el, ctx.sourcePath, child)` — Obsidian resolves them natively (desktop & mobile).
2. Absolute OS paths (`C:/...`, `/Users/...`, `file:///...`) on **Desktop** (`Platform.isDesktopApp`):
   - If the absolute path lies inside the current vault root (`adapter.getBasePath()`): convert to vault-relative path so `MarkdownRenderer.render` resolves it natively.
   - If outside the vault and setting `resolveExternalLocalImages` is enabled (default `true` on desktop):
     - Pre-process absolute image targets in slide Markdown OR post-process rendered `<img>` elements in the slide DOM.
     - Read the file asynchronously via Node `fs.promises.readFile` (lazy: only when slide is active or adjacent `i ± 1`), create a `Blob` + `URL.createObjectURL(blob)`, attach to `img.src`, and track the object URL on the `CarouselRenderChild` so `onunload()` calls `URL.revokeObjectURL(url)` for every created blob (zero memory leaks, works across all Electron/Obsidian CSP policies).
   - On Mobile (`!Platform.isDesktopApp`): skip external filesystem reads gracefully.

---

## 5. Package-by-Package Architecture

### 5.1 `packages/core`
Zero runtime dependencies. Exported as pure TypeScript / ESM + CJS declarations.
- `src/parser.ts`:
  - `parseCarouselSource(source: string, info?: string): ParsedCarousel`
  - Fence-aware splitter ignoring `<!-- slide -->` inside nested ``` or ~~~ code blocks.
  - Detects single-image slides vs. rich Markdown slides and extracts default caption (from image alt text, wikilink alias/filename, or first Markdown heading).
  - Parses optional info-string flags (e.g. `loop`, `start=2`, `caption=off`).
- `src/paths.ts`:
  - `classifyPath(rawTarget: string)`
  - `normalizeToFsPath(rawTarget: string, platform?: NodeJS.Platform)`
  - `rewriteSlideImageTargets(markdown: string, replacer: (match: ImageMatch) => string)` (fence-aware so code examples aren't rewritten).
  - `computeCarouselFingerprint(source: string, ordinal: number): string` (stable hash for preserving active slide index across live edits).
- `src/state.ts`:
  - Pure slide index clamping/looping/windowed-dots pagination calculator (`getVisibleDotWindow(total, active, maxDots)`).
- `src/styles/carousel.css`:
  - Canonical shared design tokens & `.mdc-carousel` stylesheet using CSS custom properties with host-overridable theme variables.

### 5.2 `packages/vscode`
- `package.json`:
  - `name`: `markdown-carousel`
  - `publisher`: `nader7x`
  - `engines.vscode`: `^1.85.0`
  - `activationEvents`: `[]` (lazy activation when Markdown preview loads via `markdown.markdownItPlugins`)
  - `contributes`:
    - `markdown.markdownItPlugins`: `true`
    - `markdown.previewStyles`: `["./dist/preview.css"]`
    - `markdown.previewScripts`: `["./dist/preview.js"]`
    - `configuration`:
      - `markdownCarousel.loop` (boolean, default `false`)
      - `markdownCarousel.showCaptions` (boolean, default `true`)
      - `markdownCarousel.showCounter` (boolean, default `true`)
      - `markdownCarousel.enableLightbox` (boolean, default `true`)
      - `markdownCarousel.maxHeight` (string, default `"72vh"`)
      - `markdownCarousel.maxDots` (number, default `16`)
      - `markdownCarousel.resolveExternalLocalImages` (boolean, default `true`)
      - `markdownCarousel.maxInlineImageSizeMB` (number, default `15`)
- `src/extension.ts`:
  - Exports `activate(context)` returning `{ extendMarkdownIt(md) }`.
  - Watches configuration changes to trigger preview refresh cleanly (`vscode.commands.executeCommand('markdown.preview.refresh')`).
- `src/markdownItPlugin.ts`:
  - Surgical `fence` rule wrapper.
  - Passes through any non-`carousel` fence untouched.
  - Renders semantic accessible HTML (`role="region"`, `aria-roledescription="carousel"`, `data-mdc-carousel`, `data-mdc-id`, `data-line`).
  - Delegates each slide body to `md.render(rewrittenSlideMd, childEnv)` so nested code highlighting, callouts, math, Mermaid, etc. all work natively.
- `src/preview/index.ts`:
  - Lightweight vanilla TypeScript IIFE bundled to `dist/preview.js`.
  - Hydrates `[data-mdc-carousel]` on `DOMContentLoaded` and on `vscode.markdown.updateContent`.
  - Preserves active slide index across re-renders using `window.__mdcSlideState` (keyed by `data-mdc-id` / ordinal).
  - Handles Previous/Next clicks, dot navigation, focused keyboard navigation, pointer/touch swipe, broken-image diagnostic fallback, and Lightbox overlay.
- `src/preview/styles.css`:
  - Imports `@markdown-carousel/core` CSS and maps `--mdc-*` tokens to `--vscode-*` variables.

### 5.3 `packages/obsidian`
- `manifest.json`:
  - `id`: `markdown-carousel`
  - `name`: `Markdown Carousel`
  - `minAppVersion`: `1.5.0`
  - `isDesktopOnly`: `false` (works on both Desktop and Mobile; external OS path resolution gracefully desktop-only)
- `src/main.ts`:
  - Extends `Plugin`, loads settings, registers `CarouselSettingTab`, registers ONLY `this.registerMarkdownCodeBlockProcessor('carousel', ...)`.
- `src/CarouselView.ts`:
  - `CarouselRenderChild extends MarkdownRenderChild`.
  - Builds identical `.mdc-carousel` DOM structure as VS Code.
  - Lazily renders slides via `MarkdownRenderer.render(this.app, slideMd, slideEl, ctx.sourcePath, this)`.
  - Supports **Live Preview** and **Reading View** cleanly: clicking controls never inadvertently kicks the cursor into source mode; Obsidian's native "edit this block" button remains functional.
  - Preserves active slide index per `sourcePath + carouselId` in a lightweight Map on the plugin instance during the session so switching between Reading View and Live Preview keeps your slide position.
  - Full Lightbox modal appended to `document.body` and removed on close or `onunload()`.
- `src/settings.ts`:
  - Native `PluginSettingTab` matching VS Code settings: Loop, Show Captions, Show Slide Counter, Enable Lightbox, Max Slide Height, Max Dots, Resolve External Local Images (Desktop Only).
- `styles.css`:
  - Maps `--mdc-*` tokens to Obsidian CSS variables (`--background-primary`, `--background-secondary`, `--text-normal`, `--text-muted`, `--interactive-accent`, `--background-modifier-border`, `--font-monospace`).

---

## 6. Testing & Verification Strategy

1. **Unit Tests (`packages/core`) — Vitest**:
   - Splitting slides with 3-backtick, 4-backtick, and tilde fences.
   - Ignoring `<!-- slide -->` inside nested ```html``` or ```markdown``` blocks.
   - Extracting single-image alt captions (including Arabic RTL & special characters) vs. multi-block slides.
   - Windows (`C:/...`, `C:\\...\\`), POSIX (`/Users/...`), `file:///`, relative, remote, and Obsidian `![[...]]` path classification.
   - Dot window pagination math for 1, 5, 11, 16, 33, and 100 slides.
   - Fingerprint stability across edits.
2. **VS Code Extension Tests (`packages/vscode`)**:
   - Unit tests for `markdownItPlugin` verifying:
     - Non-carousel fences (`ts`, `mermaid`, `json`, plain) produce **byte-for-byte identical HTML** with and without the plugin installed.
     - `carousel` fences render valid, accessible HTML with `data-line` preserved.
     - Recursion guard stops nested carousels safely.
     - Path resolver rewrites in-workspace Windows paths to relative paths, inlines external paths only when trusted + enabled + under size limit, and never reads files in untrusted workspaces.
   - Preview DOM controller tests (using `happy-dom` or `jsdom`): Prev/Next clicks, dot jumps, loop mode, keyboard scoping (does NOT react when unfocused), `vscode.markdown.updateContent` state preservation, lightbox open/navigate/close.
   - Packaging test: `vsce package` builds a clean `.vsix` under ~200 KB with zero stray `node_modules`.
3. **Obsidian Plugin Tests (`packages/obsidian`)**:
   - Unit tests mocking Obsidian's `MarkdownRenderer`, `MarkdownRenderChild`, and `Vault` verifying lifecycle cleanup (`onunload` revokes blob URLs & removes listeners), slide switching, and path resolution.
   - Build test producing clean `main.js`, `manifest.json`, and `styles.css` ready to drop into `.obsidian/plugins/markdown-carousel/` or submit to Obsidian Community Plugins / BRAT.
4. **CI Workflow (`.github/workflows/ci.yml`)**:
   - Runs on push & PR: install, typecheck, lint, test, build all packages, package `.vsix` & Obsidian release assets.

---

## 7. Distribution & Release Plan

- **VS Code**: Package via `@vscode/vsce` (`.vsix`) for direct local install, Visual Studio Marketplace, and Open VSX Registry (so it also works in Cursor, Windsurf, VSCodium, and Positron).
- **Obsidian**: GitHub Releases publishing `main.js`, `manifest.json`, and `styles.css` directly as release assets (100% compatible with **BRAT** immediately and ready for Obsidian Community Plugins PR).
