import { describe, expect, it } from 'vitest';
import {
  classifyPath,
  computeCarouselFingerprint,
  encodeRelativePathForMarkdown,
  getImageMimeType,
  isImageExtensionAllowed,
  normalizeToFsPath,
  rewriteMarkdownImageTargets,
} from '../src/paths.js';

describe('classifyPath', () => {
  it('classifies all supported path kinds', () => {
    expect(classifyPath('https://example.com/a.png')).toBe('remote');
    expect(classifyPath('http://example.com/a.png')).toBe('remote');
    expect(classifyPath('data:image/png;base64,abc')).toBe('remote');
    expect(classifyPath('blob:https://example.com/123')).toBe('remote');
    expect(classifyPath('![[shot.png]]')).toBe('wikilink');
    expect(classifyPath('file:///C:/Users/example/a.png')).toBe('file-uri');
    expect(classifyPath('file:///Users/example/a.png')).toBe('file-uri');
    expect(classifyPath('C:/Users/example/a.png')).toBe('windows-absolute');
    expect(classifyPath('C:\\Users\\example\\a.png')).toBe('windows-absolute');
    expect(classifyPath('\\\\server\\share\\a.png')).toBe('windows-absolute');
    expect(classifyPath('/Users/example/a.png')).toBe('posix-absolute');
    expect(classifyPath('./assets/slide-1.svg')).toBe('relative');
    expect(classifyPath('../assets/slide-1.svg')).toBe('relative');
    expect(classifyPath('assets/slide-1.svg')).toBe('relative');
  });
});

describe('normalizeToFsPath', () => {
  it('decodes file URIs on Windows and POSIX', () => {
    expect(normalizeToFsPath('file:///C:/Users/Jane%20Doe/shot.png', 'win32')).toBe(
      'C:\\Users\\Jane Doe\\shot.png',
    );
    expect(normalizeToFsPath('file:///Users/Jane%20Doe/shot.png', 'darwin')).toBe(
      '/Users/Jane Doe/shot.png',
    );
    expect(normalizeToFsPath('C:/Users/example/shot.png', 'win32')).toBe(
      'C:\\Users\\example\\shot.png',
    );
  });
});

describe('image MIME allowlist', () => {
  it('allows standard raster and vector image types and rejects others', () => {
    expect(isImageExtensionAllowed('foo/bar.png')).toBe(true);
    expect(getImageMimeType('foo/bar.JPG?v=1')).toBe('image/jpeg');
    expect(getImageMimeType('foo/bar.svg')).toBe('image/svg+xml');
    expect(getImageMimeType('foo/bar.webp')).toBe('image/webp');
    expect(getImageMimeType('foo/bar.avif')).toBe('image/avif');
    expect(isImageExtensionAllowed('foo/bar.html')).toBe(false);
    expect(isImageExtensionAllowed('foo/bar.exe')).toBe(false);
  });
});

describe('encodeRelativePathForMarkdown', () => {
  it('encodes spaces and special characters without encoding slashes or dots', () => {
    expect(encodeRelativePathForMarkdown('../my shots/04 هودي.png')).toBe(
      '../my%20shots/04%20%D9%87%D9%88%D8%AF%D9%8A.png',
    );
  });
});

describe('rewriteMarkdownImageTargets', () => {
  it('rewrites image targets outside code fences and skips nested code blocks', () => {
    const md = [
      '![One](C:/a/one.png)',
      '```markdown',
      '![DoNotTouch](C:/a/example.png)',
      '```',
      'Text ![Two](<C:/a/two file.png> "Caption") end',
    ].join('\n');

    const rewritten = rewriteMarkdownImageTargets(md, (m) => {
      if (m.rawTarget.startsWith('C:/')) {
        return `./mapped/${m.rawTarget.split('/').pop()}`;
      }
      return null;
    });

    expect(rewritten).toContain('![One](./mapped/one.png)');
    expect(rewritten).toContain('![DoNotTouch](C:/a/example.png)');
    expect(rewritten).toContain('![Two](<./mapped/two file.png> "Caption")');
  });
});

describe('computeCarouselFingerprint', () => {
  it('is deterministic and differs by content or ordinal', () => {
    const fp1 = computeCarouselFingerprint('![A](./a.png)', 0);
    const fp2 = computeCarouselFingerprint('![A](./a.png)\r\n', 0);
    const fp3 = computeCarouselFingerprint('![A](./a.png)', 1);
    const fp4 = computeCarouselFingerprint('![B](./b.png)', 0);

    expect(fp1).toBe(fp2);
    expect(fp1).not.toBe(fp3);
    expect(fp1).not.toBe(fp4);
  });
});
