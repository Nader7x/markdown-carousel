import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { LocalImageCache, resolveImageTarget } from '../src/pathResolver.js';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('resolveImageTarget', () => {
  it('leaves remote and relative paths untouched', () => {
    expect(
      resolveImageTarget('https://example.com/a.png', {
        workspaceRoots: [],
        isTrusted: false,
        resolveExternalLocalImages: true,
        maxInlineImageSizeMB: 15,
      }),
    ).toEqual({ src: 'https://example.com/a.png' });

    expect(
      resolveImageTarget('./assets/slide-1.svg', {
        workspaceRoots: [],
        isTrusted: false,
        resolveExternalLocalImages: true,
        maxInlineImageSizeMB: 15,
      }),
    ).toEqual({ src: './assets/slide-1.svg' });
  });

  it('rewrites absolute paths inside the workspace to POSIX relative paths', () => {
    const workspace = makeTempDir('mdc-ws-');
    const docDir = path.join(workspace, 'docs');
    const imgDir = path.join(workspace, 'shots');
    fs.mkdirSync(docDir, { recursive: true });
    fs.mkdirSync(imgDir, { recursive: true });
    const imgPath = path.join(imgDir, 'my shot.png');
    fs.writeFileSync(imgPath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));

    const result = resolveImageTarget(imgPath, {
      docDir,
      workspaceRoots: [workspace],
      isTrusted: false,
      resolveExternalLocalImages: false,
      maxInlineImageSizeMB: 15,
    });

    expect(result.src).toBe('../shots/my%20shot.png');
    expect(result.unresolvedReason).toBeUndefined();
  });

  it('blocks external local paths in untrusted workspaces', () => {
    const ext = makeTempDir('mdc-ext-');
    const imgPath = path.join(ext, 'secret.png');
    fs.writeFileSync(imgPath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));

    const result = resolveImageTarget(imgPath, {
      workspaceRoots: [],
      isTrusted: false,
      resolveExternalLocalImages: true,
      maxInlineImageSizeMB: 15,
    });

    expect(result.unresolvedReason).toBe('untrusted');
    expect(result.src).toBe(imgPath);
  });

  it('inlines external allowlisted images as data URIs when trusted and caches by mtime', () => {
    const ext = makeTempDir('mdc-ext-');
    const imgPath = path.join(ext, 'shot.png');
    const payload = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    fs.writeFileSync(imgPath, payload);

    const cache = new LocalImageCache();
    const res1 = resolveImageTarget(imgPath, {
      workspaceRoots: [],
      isTrusted: true,
      resolveExternalLocalImages: true,
      maxInlineImageSizeMB: 15,
      cache,
    });

    expect(res1.src).toBe(`data:image/png;base64,${payload.toString('base64')}`);
    expect(res1.unresolvedReason).toBeUndefined();

    // Second read should succeed from cache
    const res2 = resolveImageTarget(imgPath, {
      workspaceRoots: [],
      isTrusted: true,
      resolveExternalLocalImages: true,
      maxInlineImageSizeMB: 15,
      cache,
    });
    expect(res2.src).toBe(res1.src);
  });

  it('reports missing, disabled, and unsupported external local images', () => {
    const ext = makeTempDir('mdc-ext-');
    const txtPath = path.join(ext, 'note.txt');
    fs.writeFileSync(txtPath, 'hello');

    expect(
      resolveImageTarget(path.join(ext, 'nope.png'), {
        workspaceRoots: [],
        isTrusted: true,
        resolveExternalLocalImages: true,
        maxInlineImageSizeMB: 15,
      }).unresolvedReason,
    ).toBe('missing');

    expect(
      resolveImageTarget(path.join(ext, 'nope.png'), {
        workspaceRoots: [],
        isTrusted: true,
        resolveExternalLocalImages: false,
        maxInlineImageSizeMB: 15,
      }).unresolvedReason,
    ).toBe('disabled');

    expect(
      resolveImageTarget(txtPath, {
        workspaceRoots: [],
        isTrusted: true,
        resolveExternalLocalImages: true,
        maxInlineImageSizeMB: 15,
      }).unresolvedReason,
    ).toBe('unsupported');
  });
});
