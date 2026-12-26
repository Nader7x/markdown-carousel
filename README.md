# Markdown Carousel (VS Code + Obsidian)

Render Antigravity-style fenced `carousel` Markdown blocks natively inside **VS Code's built-in Markdown Preview** and **Obsidian (Reading View & Live Preview)** — with **zero interference** to existing Markdown previews, themes, or plugins.

## Why This Exists

Tools like Antigravity generate rich visual gallery artifacts using fenced `carousel` blocks:

`````markdown
````carousel
![01 — Mall Home (EN LTR)](./screenshots/01-mall-home-en.png)
<!-- slide -->
![02 — Mall Home (AR RTL)](./screenshots/02-mall-home-ar.png)
<!-- slide -->
### Arbitrary Markdown Slide
Supports **tables**, callouts, lists, and even nested 3-backtick code blocks inside a 4-backtick carousel fence.
````
`````

Outside Antigravity's desktop artifact preview pane, those blocks render as raw code text, making visual artifacts unusable in VS Code or Obsidian.

**Markdown Carousel** solves this surgically:

- **Zero Interference (VS Code)**: Uses only VS Code's official composable contribution points (`markdown.markdownItPlugins`, `markdown.previewStyles`, `markdown.previewScripts`). Never registers a custom editor, never overrides `workbench.editorAssociations`, and never touches any fence language other than `carousel`. Mermaid, KaTeX, GitHub Alerts, Markdown All in One, Markdown Preview GitHub Styling, and scroll-sync continue working out of the box.
- **Zero Interference (Obsidian)**: Uses only `registerMarkdownCodeBlockProcessor('carousel', ...)` + native `MarkdownRenderer.render(...)` inside a `MarkdownRenderChild`. Wikilinks (`![[...]]`), callouts, Mermaid, LaTeX, Dataview, themes, Live Preview, and Reading View remain completely untouched.
- **Antigravity UX Parity**: Top navigation bar with `Previous` / `Next` controls, pill-style active pagination dots, auto-captions from image alt text (with RTL support), keyboard/swipe navigation, click-to-zoom lightbox, lazy loading for 60+ slide galleries, and smart Windows/POSIX absolute local path resolution.

## Monorepo Structure

```text
markdown-carousel/
├── packages/
│   ├── core/          # Shared slide parser, fence-aware splitter, path normalizer, CSS tokens
│   ├── vscode/        # VS Code extension (markdown-it plugin + preview script + scoped CSS)
│   └── obsidian/      # Obsidian plugin (code block processor + Reading View & Live Preview)
├── fixtures/          # Real-world sample galleries, edge cases, and local SVG assets
├── PLAN.md            # Complete architectural & implementation specification
├── AGENT_PROMPT.md    # Comprehensive prompt to bootstrap an AI coding agent
├── AGENTS.md          # Repo engineering rules & zero-interference guardrails
├── CLAUDE.md          # Entry pointer for Claude Code
└── GEMINI.md          # Entry pointer for Gemini CLI / Antigravity
```

## Getting Started (For Contributors & Coding Agents)

1. Read [`AGENTS.md`](./AGENTS.md) for strict zero-interference and security invariants.
2. Read [`PLAN.md`](./PLAN.md) for the full technical architecture, UI/UX spec, and path resolution rules.
3. Follow [`AGENT_PROMPT.md`](./AGENT_PROMPT.md) and the open GitHub Issues (#1–#4) to implement, test, and package all three workspace packages.

## License

MIT — see [`LICENSE`](./LICENSE).
