# Changelog

All notable changes to **Markdown Carousel** (VS Code + Obsidian) are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) (strict `X.Y.Z` tags without a leading `v`, as required by Obsidian & BRAT).

## [0.3.1] - 2026-12-30

### Fixed
- Aligned Obsidian `minAppVersion` to `1.8.7` for vault-scoped `app.loadLocalStorage` / `app.saveLocalStorage`, switched folder insertion to `app.fileManager.generateMarkdownLink`, defaulted external local image loading in Obsidian to opt-in (`false`), and resolved TypeScript unsafe `any` warnings flagged by Obsidian's community plugin scanner.
- Synced live theme updates across Obsidian popout windows via `app.workspace.iterateAllLeaves`.
- Updated the brand logo mark (`assets/logo.svg`, `assets/logo.png`, `packages/vscode/icon.png`) and linked the official Obsidian Community Plugins listing on the docs site.

## [0.3.0] - 2026-12-30

### Added
- Interactive **Before/After split compare mode** (`compare` flag) with draggable & keyboard-accessible split curtain (`role="slider"`), corner caption badges, and stacked `@media print` export.
- **Video & animated walkthrough slides** (`.mp4`, `.webm`, `.mov`, plus animated `.webp`) with `<video controls playsinline preload="metadata">`, automatic pause on slide switch, trust gating in VS Code, and 50 MB desktop streaming Blob URL cap in Obsidian.
- **VS Code fence authoring intelligence**: `CompletionItemProvider` & `HoverProvider` strictly scoped to `carousel` opening fence lines (synced directly with `CAROUSEL_THEMES`), plus `carousel` / `carousel4` and `slide` Markdown snippets.
- **Per-slide metadata directives** (`<!-- slide: title="..." caption="..." -->`) with full backward compatibility for `<!-- slide -->`, plus `height=`, `fit=contain|cover`, and `autoplay=<N>s` overrides (play/pause toggle, pauses on hover/focus/hidden tab/`prefers-reduced-motion: reduce`, timer cleanup in `onunload()`).
- Zero-install **Interactive Web Demo Playground** (`docs/` + GitHub Pages workflow) with live theme switcher, Compare slider, 2-Up layout, and live Markdown sandbox.
- Animated **Hero demo GIF**, **Before/After Compare demo GIF**, silent launch MP4, and `1280×640` OpenGraph social preview banner, plus broadened ASO metadata & Feature Matrix in both READMEs.

## [0.2.2] - 2026-12-27

### Fixed
- Fixed squashed Overview Grid cards in Obsidian caused by Obsidian's global `<button>` height and `white-space: nowrap` styles.
- Refreshed open Overview Grid thumbnails live in Obsidian as async external local `blob:` images finish loading (eliminates placeholder numbers on slides 3+).
- Improved thumbnail framing (`168px` min card width, `object-position: top center`) so tall screenshots show headers/hero regions cleanly in both VS Code and Obsidian.

## [0.2.1] - 2026-12-27

### Added
- Added `CONTRIBUTING.md` documenting local development, guardrails, and release conventions.

### Fixed
- Replaced `vault.getAllFolders(true)` (Obsidian 1.8+) with `vault.getAllLoadedFiles().filter(...)` to eliminate the `obsidianmd/no-unsupported-api` risk against `minAppVersion: 1.5.0`.
- Replaced `fetch(src)` inside Lightbox **Copy Image** with an offline canvas `toBlob()` conversion so the plugin makes **zero** network calls (`0` network disclosures on Obsidian's scorecard).
- Replaced duplicate `max-height` declaration in `carousel.css` with an `@supports (height: 100dvh)` block to clear CSS lint duplicate warnings.

## [0.2.0] - 2026-12-27

### Added
- Toggleable **Overview Grid** (`⊞` button + `G` shortcut) and optional **Thumbnail Filmstrip** (`filmstrip` flag / `showFilmstrip` setting).
- Upgraded **Lightbox** with **Fit / 150% / 200% / 300% / 400% zoom**, `Ctrl`/`Cmd`+wheel zoom, click-and-drag panning, keyboard shortcuts (`+`, `-`, `0`), and **Copy Image** quick action.
- Mobile touch Lightbox upgrades: two-finger **pinch-to-zoom**, **double-tap zoom**, **vertical swipe-down-to-dismiss**, and Android/browser **Back-gesture** dismissal via history state.
- Responsive side-by-side **2-Up slide layout** (`layout=2up`) with automatic 1-up container-query fallback below `720px` and `1–2 / N` range counter.
- **Insert Carousel from Folder** command in both VS Code (Command Palette + Explorer folder context menu) and Obsidian (fuzzy vault folder picker respecting link preferences).
- Reload-persistent slide position (`rememberSlidePosition` setting, bounded 200-entry LRU store in VS Code `sessionStorage` and Obsidian `localStorage`).

### Fixed
- Replaced `aria-label` on `.mdc-slide` with `aria-labelledby` + `.mdc-sr-only` text to eliminate Obsidian's native floating blue `Slide X of Y` hover tooltip over images while keeping full screen-reader support.
- Added mobile GPU tuning (`contain: layout style` and lighter `backdrop-filter: blur(10px)` on glass themes) for smooth scrolling across large multi-carousel notes.

## [0.1.2] - 2026-12-27

### Added
- Shared DOM & interaction controller extracted into `@markdown-carousel/core/src/controller/` (`mountCarousel`, dot window rendering, scoped keyboard navigation, swipe recognizer, Lightbox, and unresolved-image diagnostic card).
- Atomic version bump & parity check script (`scripts/bump-version.mjs`, `pnpm run release:bump`, `pnpm run release:check`).
- Biome linting/formatting config (`biome.json`) and automated CSS isolation / Obsidian scanner guardrails (`scripts/check-css-guardrails.mjs`) in CI.
- Playwright visual smoke tests across Light/Dark, `auto`/`liquid-glass`, desktop, mobile portrait, Arabic RTL captions, and Lightbox, plus VS Code extension activation smoke test.
- GitHub issue templates for bug reports and feature requests.
- `CHANGELOG.md` included inside the packaged VS Code `.vsix`.

### Changed
- Refactored `packages/vscode/src/preview/index.ts` and `packages/obsidian/src/CarouselView.ts` to thin adapters over `@markdown-carousel/core`'s shared controller.
- Mapped `@markdown-carousel/core` to source in `tsconfig.base.json` so typechecking and linting work cleanly on fresh clones without prebuilt `dist/`.
- Replaced `document.createElement` calls in Obsidian's `CarouselView.ts` Lightbox with Obsidian `createEl`/`createDiv`/`createSpan` helpers.
- Added `15 MB` `fs.promises.stat` size cap to Obsidian Desktop's read-only external image loader.
- Documented **External Local Images & Privacy** in `README.md`.

### Fixed
- Obsidian Mobile narrow-screen header overflow (container-query compact controls + accessible coarse-pointer touch targets).
- Sticky dot hover magnification on touch devices (gated behind `@media (hover: hover) and (pointer: fine)`).
- Touch swipe reliability (`touch-action: pan-y`, `pointercancel` cleanup, `!event.isPrimary` filtering, drawer conflict suppression) and Lightbox horizontal swipe.
- Obsidian Lightbox safe-area insets (`env(safe-area-inset-*)`), compact phone padding, and `dvh` viewport height handling.
- Hidden desktop-only `Resolve external local images` toggle on Obsidian Mobile, touch-friendly preview copy, and actionable mobile diagnostic card for synced absolute desktop paths.
- Switched Open VSX publishing in `release.yml` to OIDC Trusted Publishing (`environment: production`, zero long-lived tokens).

## [0.1.1] - 2026-12-26

### Fixed
- Replaced `img.style.display = 'none'` with scoped `.mdc-hidden-img` class to resolve Obsidian's `obsidianmd/no-static-styles-assignment` review error.
- Removed all `!important`, `break-inside: avoid`, and `ui-monospace` rules from `carousel.css` to clear Obsidian CSS lint warnings.
- Removed unnecessary regex escape in `packages/core/src/parser.ts` and unused `globalThis` / `node:fs/promises` fallback in `packages/obsidian/src/CarouselView.ts`.
- Published to both Visual Studio Marketplace (OIDC) and Open VSX Registry.

## [0.1.0] - 2026-12-26

### Added
- Initial monorepo release: `@markdown-carousel/core`, `@markdown-carousel/vscode`, and `@markdown-carousel/obsidian`.
- Zero-interference fenced `carousel` rendering (VS Code `markdown.markdownItPlugins`, Obsidian `registerMarkdownCodeBlockProcessor`).
- Fence-aware `<!-- slide -->` splitting, info-string flags (`loop`, `caption=off`, `start=N`, `theme=<name>`), RTL captions (`dir="auto"`), sliding dot pagination with hover zoom, click-to-zoom Lightbox, print/PDF expansion, and smart Windows/POSIX/`file:///` path resolution.
- 12 scoped preview pane themes including `liquid-glass`, `dimmed-glass`, `aurora`, `sunset`, `forest`, and `nord`, plus live theme preview and instant switching in Obsidian Settings.
- Dual-platform CI & release automation on Node 26 and pnpm 12.18.0 with SLSA provenance attestations.
