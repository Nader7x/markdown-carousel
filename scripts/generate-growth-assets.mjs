import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const assetsDir = path.join(rootDir, 'assets');
const docsUrl = pathToFileURL(path.join(rootDir, 'docs', 'index.html')).href;

function findSystemChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

function framesToGif(frameDir, outGif, fps = 4, width = 900) {
  const pattern = path.join(frameDir, 'frame-%03d.png');
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-framerate',
      String(fps),
      '-i',
      pattern,
      '-vf',
      `scale=${width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer`,
      outGif,
    ],
    { stdio: 'pipe' },
  );
  const sizeKb = Math.round(fs.statSync(outGif).size / 1024);
  console.log(`Generated ${path.basename(outGif)} (${sizeKb} KB)`);
}

function framesToMp4(frameDir, outMp4, fps = 10) {
  const pattern = path.join(frameDir, 'frame-%03d.png');
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-framerate',
      String(fps),
      '-i',
      pattern,
      '-vf',
      'scale=1280:-2:flags=lanczos,format=yuv420p',
      '-c:v',
      'libx264',
      '-movflags',
      '+faststart',
      '-crf',
      '23',
      outMp4,
    ],
    { stdio: 'pipe' },
  );
  const sizeKb = Math.round(fs.statSync(outMp4).size / 1024);
  console.log(`Generated ${path.basename(outMp4)} (${sizeKb} KB)`);
}

async function generateSocialBanner(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 640 } });
  const logoData = `data:image/svg+xml;base64,${fs.readFileSync(path.join(rootDir, 'assets/logo.svg')).toString('base64')}`;
  const s1Data = `data:image/svg+xml;base64,${fs.readFileSync(path.join(rootDir, 'fixtures/assets/slide-1.svg')).toString('base64')}`;
  const s2Data = `data:image/svg+xml;base64,${fs.readFileSync(path.join(rootDir, 'fixtures/assets/slide-2.svg')).toString('base64')}`;

  await page.setContent(`<!doctype html>
<html><head><meta charset="utf-8" /><style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0; width: 1280px; height: 640px; overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
    color: #f8fafc;
    background:
      radial-gradient(circle at 18% 22%, rgba(56, 189, 248, 0.34), transparent 44%),
      radial-gradient(circle at 82% 76%, rgba(129, 140, 248, 0.34), transparent 46%),
      linear-gradient(135deg, #0b1120 0%, #0f172a 55%, #1e1b4b 100%);
    display: flex; align-items: center; justify-content: space-between; padding: 64px 72px;
  }
  .left { max-width: 560px; }
  .brand { display: flex; align-items: center; gap: 18px; margin-bottom: 24px; }
  .brand img { width: 72px; height: 72px; border-radius: 16px; }
  .tag { font-size: 15px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: #7dd3fc; }
  h1 { margin: 0 0 18px; font-size: 56px; line-height: 1.05; letter-spacing: -0.03em; }
  p { margin: 0 0 28px; font-size: 22px; line-height: 1.45; color: #cbd5e1; }
  .pills { display: flex; flex-wrap: wrap; gap: 10px; }
  .pill { padding: 8px 16px; border-radius: 999px; font-size: 15px; font-weight: 500;
    background: rgba(255,255,255,0.09); border: 1px solid rgba(255,255,255,0.22); color: #e2e8f0; }
  .right { position: relative; width: 510px; height: 390px; }
  .card { position: absolute; border-radius: 16px; overflow: hidden;
    border: 1px solid rgba(255,255,255,0.28); background: rgba(15,23,42,0.7);
    box-shadow: 0 22px 60px rgba(0,0,0,0.5); }
  .card-back { width: 360px; top: 0; right: 0; opacity: 0.72; transform: rotate(3deg); }
  .card-front { width: 410px; bottom: 0; left: 0; transform: rotate(-1.5deg); }
  .card img { display: block; width: 100%; height: auto; }
  .dots { display: flex; justify-content: center; gap: 8px; padding: 12px;
    background: rgba(255,255,255,0.1); border-bottom: 1px solid rgba(255,255,255,0.16); }
  .dot { width: 8px; height: 8px; border-radius: 999px; background: rgba(255,255,255,0.35); }
  .dot.active { width: 28px; background: linear-gradient(90deg,#38bdf8,#818cf8); }
</style></head><body>
  <div class="left">
    <div class="brand"><img src="${logoData}" /><span class="tag">VS Code · Open VSX · Obsidian</span></div>
    <h1>Markdown Carousel</h1>
    <p>Interactive image galleries, before/after split diffs, video slides &amp; zoomable lightbox — with zero preview interference.</p>
    <div class="pills">
      <span class="pill">12 Themes</span>
      <span class="pill">Overview Grid</span>
      <span class="pill">Compare Slider</span>
      <span class="pill">Mobile Touch</span>
    </div>
  </div>
  <div class="right">
    <div class="card card-back"><img src="${s2Data}" /></div>
    <div class="card card-front">
      <div class="dots"><span class="dot"></span><span class="dot active"></span><span class="dot"></span><span class="dot"></span></div>
      <img src="${s1Data}" />
    </div>
  </div>
</body></html>`);
  const out = path.join(assetsDir, 'social-preview.png');
  await page.screenshot({ path: out });
  console.log(`Generated social-preview.png (${Math.round(fs.statSync(out).size / 1024)} KB)`);
  await page.close();
}

async function generateHeroGif(browser) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdc-hero-'));
  const page = await browser.newPage({ viewport: { width: 1020, height: 680 } });
  await page.goto(docsUrl, { waitUntil: 'networkidle' });

  const hero = page.locator('#pg-hero-carousel');
  await hero.scrollIntoViewIfNeeded();
  const box = await hero.boundingBox();
  const clip = {
    x: Math.max(0, box.x - 16),
    y: Math.max(0, box.y - 16),
    width: Math.min(1020, box.width + 32),
    height: Math.min(680, box.height + 32),
  };

  let idx = 0;
  const snap = async (count = 1) => {
    for (let i = 0; i < count; i += 1) {
      idx += 1;
      await page.screenshot({
        path: path.join(tmpDir, `frame-${String(idx).padStart(3, '0')}.png`),
        clip,
      });
    }
  };

  // Frame sequence: Slide 1 (liquid-glass) -> Slide 2 (RTL) -> aurora theme -> Overview Grid -> back to Slide 3
  await snap(4);
  await hero.locator('[data-mdc-next]').click();
  await page.waitForTimeout(180);
  await snap(4);
  await page.locator('[data-theme="aurora"]').click();
  await page.waitForTimeout(160);
  await snap(3);
  await hero.locator('[data-mdc-next]').click();
  await page.waitForTimeout(180);
  await snap(3);
  await hero.locator('[data-mdc-grid-toggle]').click();
  await page.waitForTimeout(200);
  await snap(5);
  await hero.locator('[data-mdc-thumb="0"]').click();
  await page.waitForTimeout(180);
  await page.locator('[data-theme="liquid-glass"]').click();
  await snap(3);

  await page.close();
  framesToGif(tmpDir, path.join(assetsDir, 'demo-hero.gif'), 3, 860);
  framesToMp4(tmpDir, path.join(assetsDir, 'demo-launch.mp4'), 3);
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

async function generateCompareGif(browser) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdc-cmp-'));
  const page = await browser.newPage({ viewport: { width: 1020, height: 680 } });
  await page.goto(docsUrl, { waitUntil: 'networkidle' });

  const cmp = page.locator('[data-mdc-id="pg-compare"]');
  await cmp.scrollIntoViewIfNeeded();
  const box = await cmp.boundingBox();
  const clip = {
    x: Math.max(0, box.x - 16),
    y: Math.max(0, box.y - 16),
    width: Math.min(1020, box.width + 32),
    height: Math.min(680, box.height + 32),
  };

  const handle = cmp.locator('[data-mdc-compare-handle]');
  await handle.focus();

  let idx = 0;
  const snap = async () => {
    idx += 1;
    await page.screenshot({
      path: path.join(tmpDir, `frame-${String(idx).padStart(3, '0')}.png`),
      clip,
    });
  };

  // Smooth sweep: 50% -> 15% -> 85% -> 50% using Shift+Arrow (10% steps)
  await snap();
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('Shift+ArrowLeft');
    await snap();
  }
  for (let i = 0; i < 7; i += 1) {
    await page.keyboard.press('Shift+ArrowRight');
    await snap();
  }
  for (let i = 0; i < 3; i += 1) {
    await page.keyboard.press('Shift+ArrowLeft');
    await snap();
  }

  await page.close();
  framesToGif(tmpDir, path.join(assetsDir, 'demo-compare.gif'), 4, 860);
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

const executablePath = findSystemChrome();
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox'],
});

try {
  await generateSocialBanner(browser);
  await generateHeroGif(browser);
  await generateCompareGif(browser);
} finally {
  await browser.close();
}
console.log('All growth assets generated cleanly.');
