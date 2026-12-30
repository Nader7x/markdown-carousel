import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const docsAssetsDir = path.join(rootDir, 'docs', 'assets');

fs.mkdirSync(docsAssetsDir, { recursive: true });

const copies = [
  ['packages/core/src/styles/carousel.css', 'carousel.css'],
  ['packages/vscode/dist/preview.js', 'preview.js'],
  ['assets/logo.svg', 'logo.svg'],
  ['fixtures/assets/slide-1.svg', 'slide-1.svg'],
  ['fixtures/assets/slide-2.svg', 'slide-2.svg'],
  ['fixtures/assets/slide-3.svg', 'slide-3.svg'],
];

for (const [srcRel, destName] of copies) {
  const src = path.join(rootDir, srcRel);
  const dest = path.join(docsAssetsDir, destName);
  fs.copyFileSync(src, dest);
}

console.log(`Playground assets synced to docs/assets/ (${copies.length} files).`);
