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
  const photoFront = `data:image/webp;base64,${fs.readFileSync(path.join(rootDir, 'docs/assets/photos/img/m44931831-1200.webp')).toString('base64')}`;
  const photoBack = `data:image/webp;base64,${fs.readFileSync(path.join(rootDir, 'docs/assets/photos/img/m113462760-1200.webp')).toString('base64')}`;

  await page.setContent(
    `<!doctype html>
<html><head><meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Red+Hat+Display:wght@500;600;700&family=Red+Hat+Text:wght@400;500&family=IBM+Plex+Mono:wght@500&display=swap" rel="stylesheet" />
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0; width: 1280px; height: 640px; overflow: hidden;
    font-family: "Red Hat Text", system-ui, sans-serif;
    color: #111111;
    background:
      radial-gradient(circle at 86% 16%, rgba(26, 75, 224, 0.14), transparent 42%),
      radial-gradient(circle at 72% 88%, rgba(56, 130, 246, 0.1), transparent 45%),
      #ffffff;
    display: flex; align-items: center; justify-content: space-between; padding: 64px 72px;
  }
  .left { max-width: 530px; }
  .brand { display: flex; align-items: center; gap: 14px; margin-bottom: 26px; }
  .brand img { width: 56px; height: 56px; border-radius: 11px; flex: none; }
  .kicker {
    display: inline-flex; align-items: center; gap: 8px;
    font-family: "IBM Plex Mono", monospace;
    font-size: 13px; font-weight: 500; color: #52525b;
    padding: 6px 12px; border: 1px solid #e4e4e7; border-radius: 4px; background: #f4f4f5;
  }
  .kicker-dot { width: 7px; height: 7px; border-radius: 999px; background: #1a4be0; }
  h1 {
    margin: 0 0 18px;
    font-family: "Red Hat Display", system-ui, sans-serif;
    font-weight: 600;
    font-size: 58px; line-height: 1.03; letter-spacing: -0.03em;
    color: #111111;
  }
  p {
    margin: 0 0 30px;
    font-size: 21px; line-height: 1.48; color: #52525b;
  }
  .chips { display: flex; flex-wrap: wrap; gap: 10px; }
  .chip {
    padding: 8px 14px; border-radius: 4px;
    font-family: "IBM Plex Mono", monospace;
    font-size: 13.5px; font-weight: 500;
    background: #f4f4f5; border: 1px solid #d4d4d8; color: #111111;
  }
  .chip--accent {
    background: #1a4be0; border-color: #1a4be0; color: #ffffff;
  }
  .right { position: relative; width: 560px; height: 420px; }
  .frame-back {
    position: absolute; top: 0; right: 0; width: 390px; height: 260px;
    border-radius: 8px; overflow: hidden;
    border: 1px solid rgba(17, 17, 17, 0.14);
    background: #14161a;
    box-shadow: 0 20px 50px rgba(17, 17, 17, 0.12);
    opacity: 0.92;
  }
  .frame-back img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .carousel-card {
    position: absolute; bottom: 0; left: 0; width: 470px;
    border-radius: 10px; overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: #14161a;
    box-shadow: 0 30px 70px rgba(17, 17, 17, 0.28);
    display: flex; flex-direction: column;
  }
  .c-head {
    display: flex; align-items: center; justify-content: space-between;
    padding: 10px 14px;
    background: #14171d;
    border-bottom: 1px solid rgba(255, 255, 255, 0.12);
  }
  .c-btn {
    padding: 5px 12px; border-radius: 4px;
    border: 1px solid rgba(255, 255, 255, 0.24);
    background: #1d2129; color: #f4f4f5;
    font-size: 12.5px; font-weight: 500;
  }
  .c-dots { display: flex; align-items: center; gap: 7px; }
  .c-dot { width: 7px; height: 7px; border-radius: 999px; background: rgba(255, 255, 255, 0.3); }
  .c-dot.active { width: 22px; background: #1a4be0; }
  .c-img { display: block; width: 100%; height: 270px; object-fit: cover; }
  .c-foot {
    display: flex; align-items: center; justify-content: space-between;
    padding: 9px 14px;
    background: #14171d;
    border-top: 1px solid rgba(255, 255, 255, 0.12);
    color: #e4e4e7; font-size: 12.5px;
    font-family: "IBM Plex Mono", monospace;
  }
  .c-icons { display: flex; align-items: center; gap: 8px; }
  .c-icon {
    width: 24px; height: 24px; border-radius: 4px;
    display: inline-flex; align-items: center; justify-content: center;
    background: #1d2129; border: 1px solid rgba(255, 255, 255, 0.2);
    color: #f4f4f5; font-size: 12px;
  }
</style></head><body>
  <div class="left">
    <div class="brand">
      <img src="${logoData}" alt="Markdown Carousel logo" />
      <span class="kicker"><span class="kicker-dot"></span>VS Code · Open VSX · Obsidian</span>
    </div>
    <h1>Markdown Carousel</h1>
    <p>Interactive carousels, before/after split diffs, and video decks inside your native Markdown preview.</p>
    <div class="chips">
      <span class="chip chip--accent">12 Themes</span>
      <span class="chip">Split Compare</span>
      <span class="chip">Zero Interference</span>
    </div>
  </div>
  <div class="right">
    <div class="frame-back"><img src="${photoBack}" alt="" /></div>
    <div class="carousel-card">
      <div class="c-head">
        <span class="c-btn">Previous</span>
        <div class="c-dots"><span class="c-dot active"></span><span class="c-dot"></span><span class="c-dot"></span></div>
        <span class="c-btn">Next</span>
      </div>
      <img class="c-img" src="${photoFront}" alt="" />
      <div class="c-foot">
        <span>theme=liquid-glass</span>
        <div class="c-icons"><span>1 / 3</span><span class="c-icon">⊞</span><span class="c-icon">⤢</span></div>
      </div>
    </div>
  </div>
</body></html>`,
    { waitUntil: 'networkidle' },
  );
  await page.evaluate(() => document.fonts.ready);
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

const socialOnly = process.argv.includes('--social-only');
try {
  await generateSocialBanner(browser);
  if (!socialOnly) {
    await generateHeroGif(browser);
    await generateCompareGif(browser);
  }
} finally {
  await browser.close();
}
console.log('All growth assets generated cleanly.');
