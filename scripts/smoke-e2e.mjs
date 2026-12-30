import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const vscodeRequire = Module.createRequire(path.join(rootDir, 'packages/vscode/package.json'));
const MarkdownIt = vscodeRequire('markdown-it');

function findSystemChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);

  return candidates.find((p) => fs.existsSync(p));
}

async function runExtensionActivationSmoke() {
  const originalLoad = Module._load;
  const mockVscode = {
    workspace: {
      isTrusted: false,
      workspaceFolders: [],
      getConfiguration: () => ({
        get: (_key, fallback) => fallback,
      }),
      onDidChangeConfiguration: () => ({ dispose() {} }),
    },
    window: {
      activeTextEditor: undefined,
    },
    commands: {
      executeCommand: async () => undefined,
      registerCommand: () => ({ dispose() {} }),
    },
    languages: {
      registerCompletionItemProvider: () => ({ dispose() {} }),
      registerHoverProvider: () => ({ dispose() {} }),
    },
  };

  Module._load = function (request, parent, isMain) {
    if (request === 'vscode') {
      return mockVscode;
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  let ext;
  try {
    const extPath = path.join(rootDir, 'packages/vscode/dist/extension.js');
    const req = Module.createRequire(import.meta.url);
    ext = req(extPath);
  } finally {
    Module._load = originalLoad;
  }

  assert.equal(typeof ext.activate, 'function', 'extension.js must export activate()');
  const disposables = [];
  const api = ext.activate({ subscriptions: disposables });
  assert.equal(typeof api?.extendMarkdownIt, 'function', 'activate() must return extendMarkdownIt');

  const md = new MarkdownIt({ html: true });
  api.extendMarkdownIt(md);

  const sampleMd = fs.readFileSync(path.join(rootDir, 'fixtures/sample-carousel.md'), 'utf8');
  const stressMd = fs.readFileSync(path.join(rootDir, 'fixtures/gallery-stress-test.md'), 'utf8');
  const sampleHtml = md.render(sampleMd);
  const stressHtml = md.render(stressMd);
  const compareHtml = md.render(
    '````carousel compare\n![Before](./assets/slide-1.svg)\n<!-- slide -->\n![After](./assets/slide-2.svg)\n````',
  );

  assert.ok(sampleHtml.includes('data-mdc-carousel'), 'sample-carousel.md must render carousels');
  assert.ok(sampleHtml.includes('<code class="language-ts">'), 'TS fence must stay untouched');
  assert.ok(stressHtml.includes('data-mdc-slide-count="22"'), '22-slide carousel must render');
  assert.ok(stressHtml.includes('mdc-dot-ellipsis'), 'overflow dot window must render');
  assert.ok(compareHtml.includes('data-mdc-compare-handle'), 'compare slider must render');

  // Also test liquid-glass rendering by replacing auto -> liquid-glass theme attr for showcase check.
  const themedSampleHtml = sampleHtml.replace(
    'data-mdc-carousel',
    'data-mdc-carousel data-mdc-theme="liquid-glass"',
  );

  for (const d of disposables) {
    d?.dispose?.();
  }

  console.log('Extension host activation smoke check passed.');
  return { sampleHtml: themedSampleHtml, stressHtml };
}

function inlineFixtureSvgs(bodyHtml) {
  let out = bodyHtml;
  for (const name of ['slide-1.svg', 'slide-2.svg', 'slide-3.svg']) {
    const svgPath = path.join(rootDir, 'fixtures/assets', name);
    const dataUri = `data:image/svg+xml;base64,${fs.readFileSync(svgPath).toString('base64')}`;
    out = out.replaceAll(`./assets/${name}`, dataUri);
  }
  return out;
}

function buildHtmlDocument(bodyHtml, css, js, hostTheme) {
  const hostVars =
    hostTheme === 'light'
      ? '--vscode-editor-background:#ffffff;--vscode-editor-foreground:#1f2937;--vscode-descriptionForeground:#4b5563;--vscode-sideBar-background:#f3f4f6;--vscode-panel-border:#d1d5db;--vscode-focusBorder:#2563eb;'
      : '--vscode-editor-background:#0f172a;--vscode-editor-foreground:#f1f5f9;--vscode-descriptionForeground:#94a3b8;--vscode-sideBar-background:#1e293b;--vscode-panel-border:#334155;--vscode-focusBorder:#38bdf8;';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <style>
    :root { ${hostVars} }
    body {
      margin: 0;
      padding: 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: var(--vscode-editor-background);
      color: var(--vscode-editor-foreground);
      overflow-x: hidden;
    }
    pre, table { max-width: 100%; overflow-x: auto; display: block; }
    ${css}
  </style>
</head>
<body>
  ${inlineFixtureSvgs(bodyHtml)}
  <script>${js}</script>
</body>
</html>`;
}

async function runPlaywrightSmoke(sampleHtml, stressHtml) {
  const previewCss = fs.readFileSync(
    path.join(rootDir, 'packages/vscode/dist/preview.css'),
    'utf8',
  );
  const previewJs = fs.readFileSync(path.join(rootDir, 'packages/vscode/dist/preview.js'), 'utf8');

  const executablePath = findSystemChrome();
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const scenarios = [
    {
      name: 'desktop-dark-sample',
      html: sampleHtml,
      theme: 'dark',
      width: 1200,
      height: 750,
      allowFakePaths: false,
    },
    {
      name: 'desktop-light-stress',
      html: stressHtml,
      theme: 'light',
      width: 1200,
      height: 750,
      allowFakePaths: true,
    },
    {
      name: 'split-pane-420',
      html: sampleHtml,
      theme: 'dark',
      width: 420,
      height: 700,
      allowFakePaths: false,
    },
    {
      name: 'mobile-390-stress',
      html: stressHtml,
      theme: 'dark',
      width: 390,
      height: 844,
      allowFakePaths: true,
    },
    {
      name: 'mobile-360-stress',
      html: stressHtml,
      theme: 'dark',
      width: 360,
      height: 800,
      allowFakePaths: true,
    },
  ];

  try {
    for (const s of scenarios) {
      const page = await browser.newPage({ viewport: { width: s.width, height: s.height } });
      const errors = [];
      page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          const text = msg.text();
          // gallery-stress-test.md intentionally includes fake C:/Users/example/ paths
          // to verify unresolved-image diagnostic cards (parsed as unknown scheme `c:` on Linux).
          if (
            s.allowFakePaths &&
            (text.includes('C:/Users/example/') || text.includes('ERR_UNKNOWN_URL_SCHEME'))
          ) {
            return;
          }
          errors.push(`console.error: ${text}`);
        }
      });

      const doc = buildHtmlDocument(s.html, previewCss, previewJs, s.theme);
      await page.setContent(doc, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-mdc-carousel]');

      // Verify zero horizontal overflow across page & every carousel root.
      const overflowInfo = await page.evaluate(() => {
        const carousels = Array.from(document.querySelectorAll('[data-mdc-carousel]'));
        const bad = [];
        for (const c of carousels) {
          if (c.scrollWidth > c.clientWidth + 2) {
            bad.push({ id: c.getAttribute('data-mdc-id'), sw: c.scrollWidth, cw: c.clientWidth });
          }
        }
        return {
          docOverflow:
            document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
          badCarousels: bad,
          count: carousels.length,
        };
      });

      assert.ok(overflowInfo.count > 0, `${s.name}: expected rendered carousels`);
      assert.equal(
        overflowInfo.docOverflow,
        false,
        `${s.name}: document horizontal overflow detected`,
      );
      assert.deepEqual(
        overflowInfo.badCarousels,
        [],
        `${s.name}: carousel horizontal overflow: ${JSON.stringify(overflowInfo.badCarousels)}`,
      );

      // Verify navigation & Lightbox on desktop scenario.
      if (s.name === 'desktop-dark-sample') {
        const firstCarousel = page.locator('[data-mdc-carousel]').first();
        assert.equal(await firstCarousel.locator('[data-mdc-counter]').textContent(), '1 / 3');
        await firstCarousel.locator('[data-mdc-next]').click();
        assert.equal(await firstCarousel.locator('[data-mdc-counter]').textContent(), '2 / 3');
        await firstCarousel.locator('[data-mdc-expand]').click();
        await page.waitForSelector('.mdc-lightbox');
        assert.equal(await page.locator('.mdc-lightbox-counter').textContent(), '2 / 3');
        await page.keyboard.press('ArrowRight');
        assert.equal(await page.locator('.mdc-lightbox-counter').textContent(), '3 / 3');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.mdc-lightbox').count(), 0);
      }

      // Check Arabic RTL caption slide is present in sample fixture.
      if (s.name === 'desktop-dark-sample') {
        const rtlCount = await page.locator('[dir="auto"]').count();
        assert.ok(rtlCount >= 3, 'Expected dir="auto" captions for RTL support');
      }

      assert.deepEqual(errors, [], `${s.name}: browser errors: ${errors.join('; ')}`);
      await page.close();
      console.log(`  ✓ Playwright scenario passed: ${s.name}`);
    }
  } finally {
    await browser.close();
  }
}

const { sampleHtml, stressHtml } = await runExtensionActivationSmoke();
await runPlaywrightSmoke(sampleHtml, stressHtml);
console.log('All Playwright & activation smoke checks passed.');
