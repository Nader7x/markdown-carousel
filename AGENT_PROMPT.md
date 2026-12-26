# Master Implementation Prompt — Markdown Carousel (VS Code + Obsidian)

Use this prompt directly with your coding agent (Claude Code, Gemini CLI, Codex, Cursor, or Antigravity) inside a local clone of `Nader7x/markdown-carousel`.

---

```markdown
You are building **Markdown Carousel** (`Nader7x/markdown-carousel`), a TypeScript monorepo providing two surgical, zero-interference extensions — one for **Visual Studio Code** and one for **Obsidian** — that render Antigravity-style fenced `carousel` Markdown blocks (````carousel ... <!-- slide --> ... ````) into an interactive slide viewer.

Before writing any code, read these repository files completely:
1. `AGENTS.md` (non-negotiable zero-interference & security invariants)
2. `PLAN.md` (full architecture, UI/UX spec, path resolution, and testing plan)
3. `fixtures/sample-carousel.md` and `fixtures/gallery-stress-test.md`

## Non-Negotiable Core Requirement: Zero Interference
- The extensions must **ONLY** handle fenced `carousel` blocks.
- **VS Code**: Use ONLY `markdown.markdownItPlugins`, `markdown.previewStyles`, and `markdown.previewScripts`. Do NOT create custom editors, do NOT replace VS Code's built-in preview, and do NOT touch any non-`carousel` fence (`mermaid`, `ts`, `math`, etc.). Verify via automated tests that non-`carousel` Markdown renders byte-for-byte identically with and without our plugin.
- **Obsidian**: Use ONLY `registerMarkdownCodeBlockProcessor('carousel', ...)` + `MarkdownRenderer.render(...)` inside a `MarkdownRenderChild`. Do NOT patch Obsidian views, global post-processors, or global CSS.
- **CSS**: Prefix 100% of classes and custom properties with `mdc-`, scope every selector under `.mdc-carousel` / `.mdc-lightbox`, and map all colors/typography to native VS Code (`--vscode-*`) and Obsidian (`--background-*`, `--text-*`, `--interactive-accent`, `--font-monospace`) CSS variables.

## Execution Plan (Complete All Milestones Sequentially)

### Milestone 1: Monorepo & `packages/core`
1. Initialize a clean workspace (`pnpm-workspace.yaml`, root `package.json`, `tsconfig.base.json`, `vitest`, `esbuild`).
2. Implement `packages/core` with **zero runtime dependencies**:
   - `src/parser.ts`:
     - `parseCarouselSource(source: string, info?: string)`: fence-aware splitting on `<!-- slide -->` (must NOT split on `<!-- slide -->` inside nested ``` or ~~~ code blocks!), trims empty leading/trailing slides, parses optional info flags (`loop`, `caption=off`), detects single-image slides vs. rich Markdown slides, extracts slide caption (image `alt` text, wikilink alias, or first heading).
   - `src/paths.ts`:
     - `classifyPath(target)`, `normalizeToFsPath(target, platform)`, `rewriteMarkdownImageTargets(markdown, replacer)` (fence-aware, handles standard `![alt](path "title")` including paths with spaces in `<...>` or parentheses, and skips code blocks), and `computeCarouselFingerprint(source, ordinal)`.
   - `src/state.ts`:
     - Slide index navigation helpers (`nextIndex`, `prevIndex`, `clampIndex`) and `getDotWindow(total, active, maxDots)` for clean pagination when carousels have 20+ slides.
   - `src/styles/carousel.css`:
     - Crisp, minimal, Antigravity-matching stylesheet:
       - Top nav bar with `Previous` button (left), pill-active/dot-inactive indicators (center), `Next` button (right).
       - Centered responsive viewport (`max-height: var(--mdc-max-height, 72vh)`, `object-fit: contain`) that handles both `1440x900` desktop and tall `390x844` mobile captures cleanly.
       - Caption footer with `dir="auto"` (for Arabic RTL + English LTR captions), `N / M` counter, and expand/lightbox button.
       - Built-in Lightbox modal styles, broken-image diagnostic card styles, `prefers-reduced-motion`, and `@media print` (expands all slides vertically for PDF export).
3. Write comprehensive unit tests in `packages/core/test/` covering every parser edge case, nested fences, Windows/POSIX/`file:///`/relative/wikilink paths, RTL captions, and dot windowing.

### Milestone 2: VS Code Extension (`packages/vscode`)
1. Configure `packages/vscode/package.json` with:
   - `contributes["markdown.markdownItPlugins"]: true`
   - `contributes["markdown.previewStyles"]: ["./dist/preview.css"]`
   - `contributes["markdown.previewScripts"]: ["./dist/preview.js"]`
   - All configuration properties defined in `PLAN.md` §5.2.
2. Implement `src/pathResolver.ts`:
   - Resolves active document path reliably.
   - Rewrites Windows/POSIX/`file:///` absolute image paths inside the document folder or workspace into POSIX relative paths so VS Code serves them natively.
   - For absolute paths **outside** the workspace (e.g., Antigravity artifacts copied to a repo while screenshots remain in `~/.gemini/antigravity/brain/...`), when `vscode.workspace.isTrusted` AND `markdownCarousel.resolveExternalLocalImages` are true, reads allowlisted image types up to `maxInlineImageSizeMB` with an mtime-keyed LRU cache and converts to `data:<mime>;base64,...`.
   - Never reads external files in Restricted Mode.
3. Implement `src/markdownItPlugin.ts`:
   - Wraps `md.renderer.rules.fence` strictly for `carousel`.
   - Preserves `data-line` from `token.map[0]`.
   - Guards recursion depth (`env.__mdcDepth`).
   - Renders each slide with `md.render(slideMd, childEnv)` so every other Markdown extension works inside slides too.
   - Emits accessible markup (`role="region"`, `aria-roledescription="carousel"`, `tabindex="0"`).
4. Implement `src/preview/index.ts` + `src/preview/styles.css`:
   - Vanilla TypeScript IIFE bundled with `esbuild` to `dist/preview.js`.
   - Hydrates `[data-mdc-carousel]` on load and on `vscode.markdown.updateContent`.
   - Preserves active slide index per carousel across live edits via `window.__mdcSlideState`.
   - Implements Prev/Next, dot clicks, focused keyboard navigation (`ArrowLeft`/`ArrowRight`/`Home`/`End`), horizontal swipe, lazy image loading + adjacent preloading, broken-image fallback diagnostics, and full Lightbox modal (with keyboard navigation & zoom toggle).
   - Maps `--mdc-*` tokens to `--vscode-*` theme variables.
5. Write tests verifying:
   - Byte-for-byte identity on non-`carousel` Markdown (including `mermaid`, `ts`, alerts, tables).
   - Full carousel HTML rendering, recursion guard, and path resolver security/trust rules.
   - Preview DOM controller interaction tests (using `happy-dom`/`jsdom`).
6. Verify `esbuild` bundle + `vsce package` succeeds cleanly.

### Milestone 3: Obsidian Plugin (`packages/obsidian`)
1. Create `packages/obsidian/manifest.json`, `versions.json`, `package.json`, and `esbuild.config.mjs` following official Obsidian plugin conventions (`external: ["obsidian", "electron", ...]`, outputting `main.js`, `manifest.json`, `styles.css`).
2. Implement `src/main.ts`, `src/settings.ts`, `src/pathResolver.ts`, and `src/CarouselView.ts`:
   - Registers ONLY `this.registerMarkdownCodeBlockProcessor('carousel', ...)`.
   - Uses `CarouselRenderChild extends MarkdownRenderChild` registered via `ctx.addChild(child)`.
   - Uses native `MarkdownRenderer.render(this.app, slideMd, slideEl, ctx.sourcePath, this)` so wikilinks (`![[...]]`), callouts, Mermaid, LaTeX, and community plugins work inside slides.
   - Handles both **Reading View** and **Live Preview** seamlessly (stop propagation on control clicks so clicking Next/Prev doesn't disrupt Live Preview cursor state).
   - Preserves active slide index per note/carousel across Live Preview ↔ Reading View toggles during the session.
   - On Desktop (`Platform.isDesktopApp`), resolves absolute OS paths (`C:/...`, `/Users/...`, `file:///...`) inside the vault to vault-relative paths, and outside the vault (when setting enabled) via lazy `fs.promises.readFile` -> `Blob` -> `URL.createObjectURL` with guaranteed `URL.revokeObjectURL` cleanup in `onunload()`.
   - Full Lightbox modal + clean Settings tab + Obsidian CSS variable mapping in `styles.css`.
3. Write unit tests mocking Obsidian APIs to verify rendering, navigation, state retention, path resolution, and `onunload()` cleanup.

### Milestone 4: CI, Documentation & Packaging
1. Add `.github/workflows/ci.yml` to run install, typecheck, unit tests, production builds, VS Code `.vsix` packaging, and Obsidian release asset bundling on every push and PR.
2. Add `.github/workflows/release.yml` (tag-triggered `v*`) to publish GitHub Releases with:
   - `markdown-carousel-<version>.vsix` (VS Code / Open VSX)
   - `main.js`, `manifest.json`, `styles.css` (Obsidian Community Plugins & BRAT compatible)
3. Update `README.md` with exact installation instructions (VS Code `.vsix` + dev F5 launch, Obsidian BRAT / manual vault install), configuration reference, and supported syntax examples.

## Definition of Done
Run and report the exact output of:
1. Full workspace typecheck (0 errors)
2. Full workspace test suite (all passing)
3. Production build of `packages/core`, `packages/vscode`, and `packages/obsidian`
4. `vsce package` check confirming a clean, minimal `.vsix`
5. Verification against `fixtures/sample-carousel.md` and `fixtures/gallery-stress-test.md`
```
