# Engineering Rules & Zero-Interference Contract

Every contributor and AI coding agent working in `Nader7x/markdown-carousel` **MUST** obey these invariants.

## 1. Strict Zero-Interference Invariants (Non-Negotiable)

### VS Code (`packages/vscode`)
1. **ONLY** hook into VS Code's built-in Markdown preview pipeline via:
   - `contributes["markdown.markdownItPlugins"]: true`
   - `contributes["markdown.previewStyles"]: ["./dist/preview.css"]`
   - `contributes["markdown.previewScripts"]: ["./dist/preview.js"]`
2. **NEVER** register `customEditors`, **NEVER** replace VS Code's Markdown preview webview, and **NEVER** modify `workbench.editorAssociations`.
3. In `extendMarkdownIt(md)`, wrap `md.renderer.rules.fence` strictly:
   - If the fence info language (first whitespace-delimited token, case-insensitive) is **not** `carousel`, immediately delegate to the original `defaultFence(tokens, idx, options, env, self)` without mutating tokens, options, or env.
   - Always guard against infinite recursion (e.g. `env.__mdcDepth`) when calling `md.render(slideMarkdown, childEnv)`.
   - Always preserve `data-line` from `token.map[0]` on the outer carousel container so VS Code scroll sync and double-click-to-source keep working.
4. **CSS Isolation**:
   - Every selector **MUST** be prefixed with `.mdc-` and scoped under `.mdc-carousel` (or `.mdc-lightbox`).
   - Never style global elements (`img`, `button`, `p`, `pre`, `code`, `body`, `.markdown-body`).
   - Always derive colors/typography from VS Code theme CSS variables (`--vscode-*`) with sensible dark/light fallbacks.
5. **JS Isolation**:
   - Bundle `preview.js` as an IIFE with zero global variable leaks (except a single namespaced state map `window.__mdcSlideState`).
   - Query **only** `[data-mdc-carousel]`.
   - Handle `vscode.markdown.updateContent` idempotently (skip already-bound nodes via `dataset.mdcBound`).
   - Attach keyboard handlers **only** to focused carousel roots (`tabindex="0"`), never `window`/`document` globally (except `Escape` / arrows while the carousel's own lightbox is open).

### Obsidian (`packages/obsidian`)
1. **ONLY** register `this.registerMarkdownCodeBlockProcessor("carousel", ...)`.
2. **NEVER** monkey-patch Obsidian internals, workspace views, or global Markdown post-processors.
3. Always attach a dedicated `MarkdownRenderChild` via `ctx.addChild(child)` and clean up all listeners, observers, Lightbox overlays, and created `blob:` URLs inside `onunload()`.
4. Render slide Markdown using Obsidian's native `MarkdownRenderer.render(this.app, slideContent, slideEl, ctx.sourcePath, child)` so wikilinks, embeds, callouts, math, Mermaid, and community plugins work inside slides natively.
5. **CSS Isolation**: Scope 100% of `styles.css` under `.mdc-carousel` / `.mdc-lightbox` using Obsidian CSS variables (`--background-*`, `--text-*`, `--interactive-accent`, `--font-monospace`, `--background-modifier-border`).

## 2. Security & Workspace Trust
- In VS Code, reading external local image files outside the workspace/document folder **MUST** be gated by `vscode.workspace.isTrusted` and configurable via `markdownCarousel.resolveExternalLocalImages`.
- Only inline allowlisted raster/vector image MIME types (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg`, `.avif`) under a configurable max file size limit (default 15 MB) with an LRU cache keyed by `path + mtimeMs`.
- Never execute scripts or inject unsanitized HTML beyond what the host renderer permits.
- Zero telemetry, zero external network requests, zero CDN assets.

## 3. Code Quality & Tooling
- TypeScript `strict: true`, ESM-first source bundled via `esbuild` for fast, zero-bloat extension bundles.
- `packages/core` must have **zero runtime dependencies** and comprehensive unit test coverage on slide parsing, nested-fence handling, alt-caption extraction, and path classification.
- Verify every change with:
  - Typecheck (`typecheck`)
  - Unit tests (`vitest`)
  - Full production build of `core`, `vscode` (including `.vsix` packaging check), and `obsidian` (`main.js`, `manifest.json`, `styles.css`).
