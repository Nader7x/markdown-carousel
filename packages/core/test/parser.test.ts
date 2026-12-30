import { describe, expect, it } from 'vitest';
import {
  detectSingleImage,
  extractHeadingCaption,
  isCarouselFenceInfo,
  parseCarouselInfo,
  parseCarouselSource,
  splitSlidesFenceAware,
} from '../src/parser.js';

describe('isCarouselFenceInfo', () => {
  it('matches carousel case-insensitively with optional flags', () => {
    expect(isCarouselFenceInfo('carousel')).toBe(true);
    expect(isCarouselFenceInfo('CAROUSEL')).toBe(true);
    expect(isCarouselFenceInfo('  Carousel loop caption=off ')).toBe(true);
  });

  it('rejects non-carousel languages', () => {
    expect(isCarouselFenceInfo('')).toBe(false);
    expect(isCarouselFenceInfo(undefined)).toBe(false);
    expect(isCarouselFenceInfo('mermaid')).toBe(false);
    expect(isCarouselFenceInfo('carousel-extra')).toBe(false);
    expect(isCarouselFenceInfo('ts carousel')).toBe(false);
  });
});

describe('parseCarouselInfo', () => {
  it('parses loop, caption, and start flags', () => {
    expect(parseCarouselInfo('carousel loop caption=off start=3')).toEqual({
      loop: true,
      showCaptions: false,
      startIndex: 2,
    });
    expect(parseCarouselInfo('carousel noloop caption=on start=0')).toEqual({
      loop: false,
      showCaptions: true,
    });
    expect(parseCarouselInfo('carousel unknownFlag')).toEqual({});
  });
});

describe('splitSlidesFenceAware', () => {
  it('splits on standard slide delimiters with flexible spacing and casing', () => {
    const source = [
      '![One](./1.png)',
      '<!-- slide -->',
      '  <!--SLIDE-->  ',
      '![Two](./2.png)',
      '<!--   slide   -->',
      '![Three](./3.png)',
    ].join('\n');

    expect(splitSlidesFenceAware(source)).toEqual([
      '![One](./1.png)',
      '',
      '![Two](./2.png)',
      '![Three](./3.png)',
    ]);
  });

  it('does NOT split on <!-- slide --> inside nested backtick or tilde code fences', () => {
    const source = [
      '### Slide A',
      '<!-- slide -->',
      '### Slide B',
      '```markdown',
      '![Example](./img.png)',
      '<!-- slide -->',
      '![Second](./img2.png)',
      '```',
      'Still Slide B',
      '<!-- slide -->',
      '### Slide C',
      '~~~html',
      '<!-- slide -->',
      '~~~',
      'Still Slide C',
    ].join('\n');

    const chunks = splitSlidesFenceAware(source);
    expect(chunks).toHaveLength(3);
    expect(chunks[1]).toContain('<!-- slide -->');
    expect(chunks[1]).toContain('Still Slide B');
    expect(chunks[2]).toContain('~~~html');
    expect(chunks[2]).toContain('Still Slide C');
  });

  it('handles Windows CRLF line endings cleanly', () => {
    const source = 'Slide 1\r\n<!-- slide -->\r\nSlide 2\r\n';
    expect(splitSlidesFenceAware(source)).toEqual(['Slide 1', 'Slide 2\n']);
  });
});

describe('detectSingleImage', () => {
  it('detects standard Markdown images including spaces in angle brackets and RTL alt text', () => {
    expect(detectSingleImage('![01 — Mall Home (EN LTR)](C:/Users/example/01.png)')).toEqual({
      kind: 'markdown',
      alt: '01 — Mall Home (EN LTR)',
      target: 'C:/Users/example/01.png',
    });

    expect(
      detectSingleImage('![04 — البحث /ar/search?q=هودي](<./my shots/04 ar.png> "Title")'),
    ).toEqual({
      kind: 'markdown',
      alt: '04 — البحث /ar/search?q=هودي',
      target: './my shots/04 ar.png',
      title: 'Title',
    });
  });

  it('detects balanced parentheses in image URLs', () => {
    expect(detectSingleImage('![Wiki](https://example.com/a_(b).png)')).toEqual({
      kind: 'markdown',
      alt: 'Wiki',
      target: 'https://example.com/a_(b).png',
    });
  });

  it('detects Obsidian wikilink embeds and ignores pure dimension aliases for captions', () => {
    expect(detectSingleImage('![[01-mall-home.png|Mall Home]]')).toEqual({
      kind: 'wikilink',
      alt: 'Mall Home',
      target: '01-mall-home.png',
    });

    expect(detectSingleImage('![[01-mall-home.png|600x400]]')).toEqual({
      kind: 'wikilink',
      alt: '',
      target: '01-mall-home.png',
    });
  });

  it('returns null for multi-line or rich Markdown slides', () => {
    expect(detectSingleImage('![One](./1.png)\nCaption text')).toBeNull();
    expect(detectSingleImage('### Heading')).toBeNull();
    expect(detectSingleImage('![One](./1.png) and ![Two](./2.png)')).toBeNull();
  });
});

describe('extractHeadingCaption', () => {
  it('extracts first heading outside code fences', () => {
    const md = ['```bash', '# Not a heading', '```', '### Real Heading', 'Body'].join('\n');
    expect(extractHeadingCaption(md)).toBe('Real Heading');
  });
});

describe('parseCarouselSource', () => {
  it('trims empty leading/trailing slides and extracts captions', () => {
    const source = [
      '<!-- slide -->',
      '![First Capture](./a.png)',
      '<!-- slide -->',
      '',
      '<!-- slide -->',
      '### Rich Slide Title\n\nSome text.',
      '<!-- slide -->',
    ].join('\n');

    const parsed = parseCarouselSource(source, 'carousel loop');
    expect(parsed.isEmpty).toBe(false);
    expect(parsed.flags.loop).toBe(true);
    expect(parsed.slides).toHaveLength(2);
    expect(parsed.slides[0]).toMatchObject({
      index: 0,
      isSingleImage: true,
      caption: 'First Capture',
      imageTarget: './a.png',
      imageKind: 'markdown',
    });
    expect(parsed.slides[1]).toMatchObject({
      index: 1,
      isSingleImage: false,
      caption: 'Rich Slide Title',
    });
  });

  it('handles empty carousel body safely', () => {
    const parsed = parseCarouselSource('   \n  \n');
    expect(parsed.isEmpty).toBe(true);
    expect(parsed.slides).toEqual([]);
  });
});
