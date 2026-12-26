import { describe, expect, it } from 'vitest';
import MarkdownIt from 'markdown-it';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_CAROUSEL_CONFIG } from '../src/config.js';
import { createCarouselMarkdownItPlugin } from '../src/markdownItPlugin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.resolve(__dirname, '../../../fixtures');

function createPair() {
  const baseline = new MarkdownIt({ html: true });
  const withPlugin = new MarkdownIt({ html: true });
  createCarouselMarkdownItPlugin({
    getConfig: () => DEFAULT_CAROUSEL_CONFIG,
    getResolveContext: () => ({
      workspaceRoots: [],
      isTrusted: false,
      resolveExternalLocalImages: true,
      maxInlineImageSizeMB: 15,
    }),
  })(withPlugin);
  return { baseline, withPlugin };
}

describe('Zero-interference contract', () => {
  it('renders non-carousel Markdown byte-for-byte identically to baseline markdown-it', () => {
    const { baseline, withPlugin } = createPair();
    const md = [
      '# Heading',
      '',
      '> [!NOTE]',
      '> Alert content',
      '',
      '| A | B |',
      '| --- | --- |',
      '| 1 | 2 |',
      '',
      '```ts',
      'export const untouched = true;',
      '```',
      '',
      '```mermaid',
      'graph LR',
      '  A --> B',
      '```',
      '',
      '~~~json',
      '{"hello": "world"}',
      '~~~',
      '',
      '```',
      'plain fence',
      '```',
    ].join('\n');

    expect(withPlugin.render(md)).toBe(baseline.render(md));
  });
});

describe('Carousel rendering', () => {
  it('renders accessible markup with data-line preserved and handles nested fences', () => {
    const { withPlugin } = createPair();
    const fixture = fs.readFileSync(path.join(fixturesDir, 'sample-carousel.md'), 'utf8');
    const html = withPlugin.render(fixture);

    expect(html).toContain('role="region"');
    expect(html).toContain('aria-roledescription="carousel"');
    expect(html).toContain('data-mdc-carousel');
    expect(html).toContain('data-line="');
    // Fixture 2 has 3 slides (nested <!-- slide --> inside ```markdown must NOT split!)
    expect(html).toContain('data-mdc-slide-count="3"');
    // Fixture 3 has 1 slide
    expect(html).toContain('data-mdc-slide-count="1"');
    // Non-carousel fences remain standard code blocks
    expect(html).toContain('<code class="language-ts">');
    expect(html).toContain('<code class="language-mermaid">');
  });

  it('guards against nested carousel recursion', () => {
    const { withPlugin } = createPair();
    const md = [
      '`````carousel',
      '````carousel',
      '![Inner](./inner.png)',
      '````',
      '`````',
    ].join('\n');

    const html = withPlugin.render(md);
    const regionMatches = html.match(/data-mdc-carousel/g) ?? [];
    expect(regionMatches).toHaveLength(1);
    expect(html).toContain('<code class="language-carousel">');
  });

  it('handles empty carousel block cleanly', () => {
    const { withPlugin } = createPair();
    const html = withPlugin.render('```carousel\n\n```');
    expect(html).toContain('Empty carousel');
    expect(html).toContain('data-mdc-slide-count="0"');
  });

  it('renders gallery-stress-test.md with independent carousels and windowed dots', () => {
    const { withPlugin } = createPair();
    const stress = fs.readFileSync(path.join(fixturesDir, 'gallery-stress-test.md'), 'utf8');
    const html = withPlugin.render(stress);

    expect(html).toContain('data-mdc-slide-count="5"');
    expect(html).toContain('data-mdc-slide-count="22"');
    expect(html).toContain('mdc-dot-ellipsis');
    // External Windows paths in untrusted context are annotated cleanly
    expect(html).toContain('data-mdc-unresolved-reason="untrusted"');
  });
});
