import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const docsDir = path.join(rootDir, 'docs');
const outMp4 = path.join(rootDir, 'assets', 'demo-launch.mp4');

const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 30;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

function findSystemChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

function startStaticServer(root) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let filePath = path.join(root, decodeURIComponent(urlPath === '/' ? '/index.html' : urlPath));
      if (!filePath.startsWith(root)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/index.html` });
    });
  });
}

async function injectCursor(page) {
  await page.evaluate(() => {
    if (document.getElementById('mdc-demo-cursor')) return;
    const style = document.createElement('style');
    style.textContent = `
      #mdc-demo-cursor {
        position: fixed;
        top: 0;
        left: 0;
        width: 22px;
        height: 22px;
        margin: -11px 0 0 -11px;
        border-radius: 999px;
        background: rgba(17, 17, 17, 0.88);
        border: 2.5px solid #ffffff;
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.34);
        pointer-events: none;
        z-index: 999999;
        transform: translate3d(-100px, -100px, 0) scale(1);
        will-change: transform;
      }
      #mdc-demo-ripple {
        position: fixed;
        top: 0;
        left: 0;
        width: 44px;
        height: 44px;
        margin: -22px 0 0 -22px;
        border-radius: 999px;
        border: 2.5px solid #1a4be0;
        background: rgba(26, 75, 224, 0.16);
        pointer-events: none;
        z-index: 999998;
        opacity: 0;
        transform: translate3d(-100px, -100px, 0) scale(0.4);
      }
    `;
    document.head.appendChild(style);
    const cursor = document.createElement('div');
    cursor.id = 'mdc-demo-cursor';
    const ripple = document.createElement('div');
    ripple.id = 'mdc-demo-ripple';
    document.body.append(ripple, cursor);

    window.__mdcDemoCursor = {
      set(x, y, scale = 1) {
        cursor.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
      },
      ripple(x, y, progress) {
        if (progress <= 0 || progress >= 1) {
          ripple.style.opacity = '0';
          return;
        }
        const s = 0.45 + progress * 1.15;
        ripple.style.opacity = String((1 - progress) * 0.9);
        ripple.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s})`;
      },
    };
  });
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdc-launch-1080p-'));
  const { server, url } = await startStaticServer(docsDir);
  const executablePath = findSystemChrome();

  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });

  let frameCount = 0;
  let cursorX = WIDTH * 0.56;
  let cursorY = HEIGHT * 0.44;

  try {
    const context = await browser.newContext({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    // Disable smooth scroll interference while choreographing deterministic scroll frames
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(async () => {
      document.documentElement.style.scrollBehavior = 'auto';
      await document.fonts.ready;
      await Promise.all(
        Array.from(document.images)
          .filter((img) => !img.complete)
          .map(
            (img) =>
              new Promise((resolve) => {
                img.addEventListener('load', resolve, { once: true });
                img.addEventListener('error', resolve, { once: true });
              }),
          ),
      );
    });
    await page.waitForTimeout(750);
    await injectCursor(page);
    await page.evaluate(({ x, y }) => window.__mdcDemoCursor?.set(x, y, 1), {
      x: cursorX,
      y: cursorY,
    });

    const captureFrame = async (delayMs = 0) => {
      if (delayMs > 0) {
        await page.waitForTimeout(delayMs);
      }
      frameCount += 1;
      await page.screenshot({
        path: path.join(tmpDir, `frame-${String(frameCount).padStart(4, '0')}.png`),
        type: 'png',
        animations: 'allow',
      });
    };

    const snapFrames = async (count, delayMs = 0) => {
      if (delayMs > 0) {
        for (let i = 0; i < count; i += 1) {
          await captureFrame(delayMs);
        }
        return;
      }
      // Capture one crisp frame and duplicate on disk for static holds (faster & deterministic)
      frameCount += 1;
      const firstPath = path.join(tmpDir, `frame-${String(frameCount).padStart(4, '0')}.png`);
      await page.screenshot({ path: firstPath, type: 'png', animations: 'allow' });
      for (let i = 1; i < count; i += 1) {
        frameCount += 1;
        fs.copyFileSync(
          firstPath,
          path.join(tmpDir, `frame-${String(frameCount).padStart(4, '0')}.png`),
        );
      }
    };

    const moveCursorTo = async (x, y, frames = 14) => {
      const startX = cursorX;
      const startY = cursorY;
      for (let i = 1; i <= frames; i += 1) {
        const p = easeInOutCubic(i / frames);
        const nx = startX + (x - startX) * p;
        const ny = startY + (y - startY) * p;
        await page.evaluate(({ cx, cy }) => window.__mdcDemoCursor?.set(cx, cy, 1), {
          cx: nx,
          cy: ny,
        });
        await captureFrame();
      }
      cursorX = x;
      cursorY = y;
    };

    const centerOf = async (selector) => {
      const box = await page.locator(selector).first().boundingBox();
      if (!box) throw new Error(`Element not found for video choreography: ${selector}`);
      return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
    };

    const clickAt = async (selector, holdFrames = 14, glideFrames = 14) => {
      const { x, y } = await centerOf(selector);
      await moveCursorTo(x, y, glideFrames);
      // Press & trigger real click
      await page.evaluate(
        ({ cx, cy }) => {
          window.__mdcDemoCursor?.set(cx, cy, 0.82);
          window.__mdcDemoCursor?.ripple(cx, cy, 0.12);
        },
        { cx: x, cy: y },
      );
      await page.locator(selector).first().click();
      await captureFrame(24);
      // Animate ripple expanding out while UI updates
      for (let i = 1; i <= 6; i += 1) {
        const rp = 0.12 + (i / 6) * 0.88;
        const scale = i <= 2 ? 0.88 + i * 0.06 : 1;
        await page.evaluate(
          ({ cx, cy, s, r }) => {
            window.__mdcDemoCursor?.set(cx, cy, s);
            window.__mdcDemoCursor?.ripple(cx, cy, r);
          },
          { cx: x, cy: y, s: scale, r: rp },
        );
        await captureFrame(24);
      }
      await page.evaluate(
        ({ cx, cy }) => {
          window.__mdcDemoCursor?.set(cx, cy, 1);
          window.__mdcDemoCursor?.ripple(cx, cy, 0);
        },
        { cx: x, cy: y },
      );
      const remaining = Math.max(1, holdFrames - 7);
      await snapFrames(remaining);
    };

    const smoothScrollTo = async (selector, frames = 26) => {
      const targetY = await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        if (!el) return 0;
        const rect = el.getBoundingClientRect();
        return Math.max(0, Math.round(window.scrollY + rect.top));
      }, selector);
      const startY = await page.evaluate(() => window.scrollY);
      for (let i = 1; i <= frames; i += 1) {
        const p = easeInOutCubic(i / frames);
        const y = startY + (targetY - startY) * p;
        await page.evaluate((ny) => window.scrollTo(0, ny), y);
        await captureFrame();
      }
    };

    const dragCompare = async (handleSel, containerSel, stops, segFrames) => {
      const container = await centerOf(containerSel);
      const handle = await centerOf(handleSel);
      await moveCursorTo(handle.x, handle.y, 16);
      await page.evaluate(
        ({ cx, cy }) => {
          window.__mdcDemoCursor?.set(cx, cy, 0.86);
        },
        { cx: handle.x, cy: handle.y },
      );

      await page.mouse.move(handle.x, handle.y);
      await page.mouse.down();

      for (let s = 0; s < stops.length - 1; s += 1) {
        const fromPct = stops[s];
        const toPct = stops[s + 1];
        const frames = segFrames[s] ?? 24;
        for (let i = 1; i <= frames; i += 1) {
          const p = easeInOutCubic(i / frames);
          const pct = fromPct + (toPct - fromPct) * p;
          const nx = container.box.x + (container.box.width * pct) / 100;
          const ny = handle.y;
          await page.mouse.move(nx, ny);
          await page.evaluate(({ cx, cy }) => window.__mdcDemoCursor?.set(cx, cy, 0.86), {
            cx: nx,
            cy: ny,
          });
          await captureFrame();
          cursorX = nx;
          cursorY = ny;
        }
      }

      await page.mouse.up();
      await page.evaluate(
        ({ cx, cy }) => {
          window.__mdcDemoCursor?.set(cx, cy, 1);
        },
        { cx: cursorX, cy: cursorY },
      );
    };

    console.log('Recording Act 1: Hero & live carousel...');
    await snapFrames(20);
    await clickAt('#hero-carousel [data-mdc-next]', 18, 16);
    await clickAt('#hero-carousel [data-mdc-next]', 18, 10);
    await clickAt('#hero-carousel [data-mdc-grid-toggle]', 24, 14);
    await clickAt('#hero-carousel [data-mdc-thumb="0"]', 16, 12);

    console.log('Recording Act 2: Editor app-frame & live themes...');
    await smoothScrollTo('#preview', 26);
    await snapFrames(10);
    await clickAt('#theme-swatches [data-theme="aurora"]', 16, 14);
    await clickAt('#theme-swatches [data-theme="sunset"]', 16, 10);
    await clickAt('#theme-swatches [data-theme="nord"]', 16, 10);
    await clickAt('#theme-swatches [data-theme="minimal"]', 14, 10);
    await clickAt('#theme-swatches [data-theme="liquid-glass"]', 14, 12);

    console.log('Recording Act 3: Before/After split compare...');
    await smoothScrollTo('#compare', 26);
    await snapFrames(10);
    await dragCompare(
      '#compare-carousel [data-mdc-compare-handle]',
      '#compare-carousel [data-mdc-compare-container]',
      [50, 14, 86, 50],
      [22, 32, 20],
    );
    await snapFrames(12);

    console.log('Recording Act 4: Zero-interference pulsing architecture diagram...');
    await smoothScrollTo('#architecture', 26);
    // Real-time captures so the pulsing signal travels visibly across all 3 lanes
    await snapFrames(54, 33);

    console.log('Recording Act 5: Closing install CTA...');
    await smoothScrollTo('#install', 26);
    const cta = await centerOf('#install .btn--primary');
    await moveCursorTo(cta.x, cta.y, 18);
    await snapFrames(34);

    console.log(
      `Captured ${frameCount} frames (${(frameCount / FPS).toFixed(1)}s at ${FPS} fps). Encoding MP4...`,
    );

    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-framerate',
        String(FPS),
        '-i',
        path.join(tmpDir, 'frame-%04d.png'),
        '-vf',
        `scale=${WIDTH}:${HEIGHT}:flags=lanczos,format=yuv420p`,
        '-c:v',
        'libx264',
        '-profile:v',
        'high',
        '-level',
        '4.2',
        '-preset',
        'slow',
        '-crf',
        '18',
        '-movflags',
        '+faststart',
        outMp4,
      ],
      { stdio: 'pipe' },
    );

    const sizeMB = (fs.statSync(outMp4).size / (1024 * 1024)).toFixed(2);
    console.log(
      `Done: ${outMp4} (${WIDTH}x${HEIGHT}, ${FPS}fps, ${(frameCount / FPS).toFixed(1)}s, ${sizeMB} MB)`,
    );
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

await main();
