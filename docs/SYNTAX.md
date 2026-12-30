# Markdown Carousel — Syntax Reference

Markdown Carousel uses standard CommonMark fenced code blocks with language **`carousel`** (case-insensitive). Every non-`carousel` fence (`ts`, `mermaid`, `json`, plain, etc.) passes straight through to the host renderer untouched.

---

## 1. Basic Block Structure

Both **backtick** (3+) and **tilde** (3+) fences are supported. Prefer **4 backticks** (```` ````carousel ````) whenever a slide contains nested 3-backtick code examples:

`````markdown
````carousel
![01 — Mall Home (EN LTR)](./assets/slide-1.svg)
<!-- slide -->
![02 — Light Surface Contrast](./assets/slide-2.svg)
<!-- slide -->
![03 — Mobile Portrait 390×844](./assets/slide-3.svg)
````
`````

### Slide Delimiter Rules
- Put `<!-- slide -->` **on its own line** (whitespace and case-insensitive: `<!--SLIDE-->`, `  <!-- slide -->  `).
- **Fence-aware splitting**: Any `<!-- slide -->` inside a nested ```` ``` ```` or `~~~` code block is **never** treated as a slide break.
- Leading, trailing, and consecutive empty slides are trimmed cleanly.
- An empty `carousel` block renders a friendly empty-state message without throwing.
- Nested `carousel` blocks inside a `carousel` fall back safely to standard code block rendering (recursion depth capped at 1).

---

## 2. Per-Slide Metadata Directives

Attach optional `title` and/or `caption` metadata directly to a slide delimiter (100% backward compatible with `<!-- slide -->`):

````markdown
````carousel
### Intro Slide
Body text without an image.
<!-- slide: title="Checkout Quote (Cairo)" -->
```ts
export const totalEgp = 1150;
```
<!-- slide: caption="Custom footer note (العربية)" -->
![Ignored alt text](./assets/slide-2.svg)
````
````

- Supports double quotes (`"..."`), single quotes (`'...'`), escaped quotes (`\"`), and RTL Unicode text.
- Directive `caption` / `title` takes precedence over extracted image `alt` text or headings.
- Malformed attributes are ignored gracefully without breaking rendering.
- All captions render with `dir="auto"` and `unicode-bidi: plaintext` for crisp Arabic RTL and English LTR alignment.

---

## 3. Info-String Flags

Append space-separated flags after `carousel` on the opening fence line. In VS Code, IntelliSense (`Ctrl+Space`) and hover documentation work automatically on any `carousel` opening line.

| Flag | Values / Example | Default | Behavior |
| :--- | :--- | :--- | :--- |
| `theme=` | `theme=liquid-glass` | global setting (`auto`) | Override visual theme for this block |
| `layout=` | `layout=single`, `layout=2up` | `single` | Show two consecutive slides side by side on panes ≥ 720px (auto-falls back to 1-up on narrow panes) |
| `compare` | `compare`, `compare=on\|off` | off | Interactive Before/After draggable split curtain for exactly 2 single-image slides |
| `filmstrip` | `filmstrip`, `filmstrip=on\|off` | global setting (`false`) | Display horizontal thumbnail strip below viewport |
| `loop` / `noloop` | `loop`, `noloop` | global setting (`false`) | Wrap around at first/last slide |
| `caption=` | `caption=on`, `caption=off` | global setting (`true`) | Show or hide footer caption |
| `start=` | `start=2` | `1` | Initial 1-based slide index |
| `height=` | `height=480px`, `height=60vh` | global setting (`72vh`) | Override `--mdc-max-height` (`px`, `vh`, `vw`, `rem`, `em`, `%`, `dvh`, `svh`) |
| `fit=` | `fit=contain`, `fit=cover` | `contain` | Media `object-fit` mode inside viewport |
| `autoplay=` | `autoplay=4s` (1–60s) | off | Auto-advance slides with Play/Pause toggle; pauses on hover, focus, hidden tab, or `prefers-reduced-motion: reduce` |

Flags can be combined freely:

````markdown
````carousel theme=aurora layout=2up loop height=520px filmstrip
...
````
````

Unknown flags are ignored safely so documents remain forward-compatible.

---

## 4. Visual Themes (12 Presets)

All themes are 100% scoped under `.mdc-carousel[data-mdc-theme="..."]`:

| Theme ID | Style |
| :--- | :--- |
| `auto` | Follows active VS Code or Obsidian theme variables |
| `minimal` | Clean hairline borders and monochrome dots |
| `glass` | Classic frosted translucent glass |
| `liquid-glass` | Layered specular sheen, `blur(22px) saturate(185%)`, inner rim highlights, pill controls |
| `dimmed-glass` | Smoked dark translucent glass, calm low-glare contrast |
| `midnight` | Deep slate with sky-blue accent |
| `aurora` | Deep indigo with teal-to-violet gradient sheen |
| `sunset` | Warm dusk plum-to-amber gradient tint |
| `forest` | Deep pine green with sage/emerald accent |
| `warm` | Soft sepia paper with warm amber accent |
| `nord` | Cool arctic slate-blue palette |
| `contrast` | High-contrast obsidian black with crisp borders & gold accent |

*(On Obsidian Mobile / coarse pointers, glass themes automatically tune blur radius and apply `contain: layout style` for smooth scrolling.)*

---

## 5. Slide Content Types

### Single-Image Slide
```markdown
![01 — Mall Home (EN LTR)](./assets/slide-1.svg)
![02 — Spaces in path](<./my shots/02 home.png> "Optional title")
![[03-obsidian-wikilink.png|Custom Caption]]
```
Allowlisted image extensions: `.png`, `.jpg`, `.jpeg`, `.webp` (including animated recordings), `.gif`, `.svg`, `.avif`.

### Video Slide
```markdown
![Checkout Walkthrough](./recordings/checkout-demo.mp4)
```
Allowlisted video extensions: `.mp4`, `.webm`, `.mov`.
- Rendered with `<video controls playsinline preload="metadata">`.
- Automatically **pauses** when navigating away from the slide or unloading the view.

### Before / After Split Compare (`compare`)
```markdown
````carousel compare theme=midnight
![Before (v1)](./assets/slide-1.svg)
<!-- slide -->
![After (v2)](./assets/slide-2.svg)
````
```
- Draggable pointer handle + keyboard `ArrowLeft` / `ArrowRight` (`Shift` for 10% steps) / `Home` / `End`.
- Falls back cleanly to standard slide mode if fewer/more than 2 slides or if slides are non-image Markdown.
- Under `@media print`, both images unclip and stack vertically with visible corner badges.

### Rich / Mixed Markdown Slides
Any combination of headings, paragraphs, bold/italic, tables, blockquotes, callouts (`> [!NOTE]`), Mermaid diagrams, inline/block math, lists, multiple images, and nested fenced code blocks.

---

## 6. Path Resolution & Security

| Path Type | Example | VS Code | Obsidian |
| :--- | :--- | :--- | :--- |
| Relative | `./assets/a.png` | Native host resolution | Native `MarkdownRenderer` |
| Wikilink | `![[a.png\|Caption]]` | Passed through | Native Obsidian embed |
| Remote | `https://...`, `data:...` | Native host resolution | Native host resolution |
| Absolute inside workspace/vault | `C:/repo/docs/a.png` | Rewritten to POSIX relative path | Rewritten to vault-relative path |
| Absolute outside workspace/vault | `C:/Users/.../a.png` | Read-only base64 inline (requires `isTrusted` + setting, 15 MB cap, LRU cache) | Desktop-only lazy read-only `Blob` URL (15 MB images / 50 MB videos, revoked in `onunload()`) |

Unresolved images render a clear diagnostic card explaining the reason (`missing`, `untrusted`, `disabled`, `too-large`, `unsupported`, or `mobile-external` on iOS/Android).

---

## 7. Keyboard Shortcuts & Touch Gestures

When a **carousel container** has focus:
- `ArrowLeft` / `ArrowRight` — Previous / Next slide (or page in `layout=2up`)
- `Home` / `End` — First / Last slide
- `G` — Toggle **Overview Grid**
- `Enter` / `Space` — Open **Lightbox** (or click any image / `⤢` button)
- `Escape` — Close Overview Grid

When the **Lightbox** is open:
- `ArrowLeft` / `ArrowRight` — Previous / Next image
- `+` / `-` / `0` — Zoom in / out / reset to Fit (also `Ctrl`/`Cmd` + mouse wheel, double-click, or double-tap on touch)
- Drag to pan when zoomed beyond Fit
- **Mobile**: Two-finger pinch-to-zoom, horizontal swipe prev/next, vertical swipe-down to dismiss, Android Back closes Lightbox
- `Escape` — Close Lightbox and restore focus

---

## 8. Print / PDF Export

Under `@media print`, navigation headers, counters, and buttons hide automatically, and **every slide expands vertically** with `page-break-inside: avoid` and captions underneath so PDF exports capture the full gallery.
