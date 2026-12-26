# Markdown Carousel — Functional & Edge-Case Fixture

This file tests standard Markdown features alongside `carousel` blocks to confirm **zero interference** and full Antigravity syntax compatibility.

> [!NOTE]
> Standard callouts, tables, and code fences outside `carousel` must render identically whether Markdown Carousel is installed or disabled.

## 1. Standard 4-Backtick Image Carousel (Local Relative Assets)

````carousel
![01 — Desktop Landscape Capture](./assets/slide-1.svg)
<!-- slide -->
![02 — Light Surface Contrast (EN LTR)](./assets/slide-2.svg)
<!-- slide -->
![03 — Mobile Portrait Capture 390×844](./assets/slide-3.svg)
````

---

## 2. Mixed Rich Markdown + Nested Code Fence (Fence-Aware Splitter Test)

The second slide below contains a literal `<!-- slide -->` **inside** a nested 3-backtick code block. The parser MUST NOT split on it.

````carousel
### Slide A — Rich Markdown Table

| Feature | VS Code | Obsidian |
| --- | --- | --- |
| Built-in preview preserved | Yes | Yes |
| Nested Markdown rendering | `md.render` | `MarkdownRenderer.render` |
| Zero global CSS leakage | `.mdc-carousel` | `.mdc-carousel` |
<!-- slide -->
### Slide B — Nested Code Block Containing a Literal Slide Comment

```markdown
![Example](./img.png)
<!-- slide -->
![Second Example](./img2.png)
```

Because `<!-- slide -->` above is inside a fenced code block, this entire section must remain **Slide B**.
<!-- slide -->
### Slide C — RTL Caption & Arabic Text (العربية)

![04 — البحث المتقدم /ar/search?q=هودي (AR RTL)](./assets/slide-2.svg)
````

---

## 3. Single-Slide Carousel Edge Case

```carousel
![Only Slide — Navigation controls should disable gracefully](./assets/slide-1.svg)
```

---

## 4. Non-Carousel Fences (Zero-Interference Control Group)

```ts
// This TypeScript fence must pass through completely untouched.
export const untouched = true;
```

```mermaid
graph LR
  A[Markdown] --> B{Info == carousel?}
  B -- Yes --> C[Carousel Renderer]
  B -- No --> D[Default Host Renderer]
```
