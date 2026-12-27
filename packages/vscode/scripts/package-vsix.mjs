import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgDir = path.resolve(__dirname, '..');
const rootDir = path.resolve(pkgDir, '../..');
const pkgPath = path.join(pkgDir, 'package.json');
const rootChangelogPath = path.join(rootDir, 'CHANGELOG.md');
const pkgChangelogPath = path.join(pkgDir, 'CHANGELOG.md');
const rawPkg = fs.readFileSync(pkgPath, 'utf8');
const pkg = JSON.parse(rawPkg);
const require = createRequire(import.meta.url);

// VS Code Marketplace requires `name` without an npm scope, while the pnpm workspace
// uses `@markdown-carousel/vscode` (required by CI/release workflows). Temporarily swap
// to `markdown-carousel` only during `vsce package` and restore `package.json` afterward.
const originalName = pkg.name;
const vsixSafeName = originalName.startsWith('@markdown-carousel/')
  ? 'markdown-carousel'
  : originalName.includes('/')
    ? originalName.split('/').pop()
    : originalName;
const vsixPath = path.join(pkgDir, `${vsixSafeName}-${pkg.version}.vsix`);

let copiedChangelog = false;

try {
  if (originalName !== vsixSafeName) {
    pkg.name = vsixSafeName;
    fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
  }

  if (fs.existsSync(rootChangelogPath) && !fs.existsSync(pkgChangelogPath)) {
    fs.copyFileSync(rootChangelogPath, pkgChangelogPath);
    copiedChangelog = true;
  }

  const vscePkgJsonPath = require.resolve('@vscode/vsce/package.json', { paths: [pkgDir] });
  const vscePkg = JSON.parse(fs.readFileSync(vscePkgJsonPath, 'utf8'));
  const binRel = typeof vscePkg.bin === 'string' ? vscePkg.bin : vscePkg.bin.vsce;
  const vsceEntry = path.resolve(path.dirname(vscePkgJsonPath), binRel);

  execFileSync(
    process.execPath,
    [vsceEntry, 'package', '--no-dependencies', '--allow-missing-repository', '-o', vsixPath],
    {
      cwd: pkgDir,
      stdio: 'inherit',
    },
  );
} finally {
  fs.writeFileSync(pkgPath, rawPkg, 'utf8');
  if (copiedChangelog && fs.existsSync(pkgChangelogPath)) {
    fs.unlinkSync(pkgChangelogPath);
  }
}
