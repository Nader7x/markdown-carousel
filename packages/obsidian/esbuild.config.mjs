import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const coreCssPath = path.resolve(__dirname, '../core/src/styles/carousel.css');
const obsidianCssPath = path.join(__dirname, 'src/styles.css');
const outCssPath = path.join(__dirname, 'styles.css');

await esbuild.build({
  entryPoints: [path.join(__dirname, 'src/main.ts')],
  outfile: path.join(__dirname, 'main.js'),
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: 'es2020',
  external: [
    'obsidian',
    'electron',
    '@codemirror/autocomplete',
    '@codemirror/collab',
    '@codemirror/commands',
    '@codemirror/language',
    '@codemirror/lint',
    '@codemirror/search',
    '@codemirror/state',
    '@codemirror/view',
    '@lezer/common',
    '@lezer/highlight',
    '@lezer/lr',
    'fs',
    'fs/promises',
    'path',
    'node:fs',
    'node:fs/promises',
    'node:path',
  ],
  minify: true,
  sourcemap: false,
  logLevel: 'info',
});

// Concatenate shared core stylesheet with Obsidian variable mappings.
const combinedCss = [
  fs.readFileSync(coreCssPath, 'utf8'),
  '',
  fs.readFileSync(obsidianCssPath, 'utf8'),
].join('\n');
fs.writeFileSync(outCssPath, combinedCss, 'utf8');
