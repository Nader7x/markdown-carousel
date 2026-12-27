# Changelog

All notable changes to **Markdown Carousel** (VS Code + Obsidian) are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) (strict `X.Y.Z` tags without a leading `v`, as required by Obsidian & BRAT).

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
