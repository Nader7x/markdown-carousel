import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, 'dist');
fs.mkdirSync(outDir, { recursive: true });

await Promise.all([
  // Extension host bundle (CommonJS, vscode external)
  esbuild.build({
    entryPoints: [path.join(__dirname, 'src/extension.ts')],
    outfile: path.join(outDir, 'extension.js'),
    bundle: true,
    format: 'cjs',
    platform: 'node',
    target: 'node18',
    external: ['vscode'],
    minify: true,
    sourcemap: false,
    logLevel: 'info',
  }),

  // Preview script bundle (browser IIFE, zero global leaks except window.__mdcSlideState)
  esbuild.build({
    entryPoints: [path.join(__dirname, 'src/preview/index.ts')],
    outfile: path.join(outDir, 'preview.js'),
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    minify: true,
    sourcemap: false,
    logLevel: 'info',
  }),

  // Scoped preview stylesheet (bundles core carousel.css + VS Code theme token mapping)
  esbuild.build({
    entryPoints: [path.join(__dirname, 'src/preview/styles.css')],
    outfile: path.join(outDir, 'preview.css'),
    bundle: true,
    minify: true,
    sourcemap: false,
    logLevel: 'info',
  }),
]);
