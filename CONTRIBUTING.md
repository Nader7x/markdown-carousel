# Contributing to Markdown Carousel

Thank you for contributing to **Markdown Carousel**!

## Core Invariants (Non-Negotiable)

Before submitting a pull request, read [`AGENTS.md`](./AGENTS.md):

- **Zero Interference (VS Code)**: Only handle fenced `carousel` blocks via `markdown.markdownItPlugins`, `markdown.previewStyles`, and `markdown.previewScripts`. Never register custom editors or modify non-`carousel` fences.
- **Zero Interference (Obsidian)**: Only register `registerMarkdownCodeBlockProcessor('carousel', ...)` and clean up all listeners, Lightbox overlays, and `blob:` URLs in `onunload()`.
- **CSS Isolation**: Every selector must be scoped under `.mdc-carousel`, `.mdc-lightbox`, or `.mdc-settings-preview-*`, with zero `!important`, `break-inside`, or `ui-monospace`.
- **Zero Telemetry / Zero Network Calls**: Keep all parsing, rendering, theming, and clipboard operations strictly local.

## Local Development

Requires **Node.js 26+** and **pnpm 12+**.

```bash
pnpm install
pnpm run release:check
pnpm run check:css
pnpm run lint
pnpm run typecheck
pnpm run test
pnpm run build
pnpm run test:e2e
pnpm run package:vscode
```

## Commits & Versioning

- Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`).
- Bump versions atomically across all packages, root `manifest.json`, and `versions.json` with:
  ```bash
  pnpm run release:bump <X.Y.Z>
  ```
- Release tags must be strict semver **`X.Y.Z`** without a leading `v` (required by Obsidian & BRAT).
