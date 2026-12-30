import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const SEMVER_RE = /^\d+\.\d+\.\d+$/;

const PACKAGE_JSON_FILES = [
  'package.json',
  'packages/core/package.json',
  'packages/vscode/package.json',
  'packages/obsidian/package.json',
];

const MANIFEST_FILES = ['manifest.json', 'packages/obsidian/manifest.json'];
const VERSIONS_FILES = ['versions.json', 'packages/obsidian/versions.json'];

function readJson(relPath) {
  const fullPath = path.join(rootDir, relPath);
  const raw = fs.readFileSync(fullPath, 'utf8');
  return { fullPath, raw, data: JSON.parse(raw) };
}

function writeJson(fullPath, data) {
  fs.writeFileSync(fullPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function checkParity() {
  const errors = [];
  const pkgInfos = PACKAGE_JSON_FILES.map((rel) => ({ rel, ...readJson(rel) }));
  const manifestInfos = MANIFEST_FILES.map((rel) => ({ rel, ...readJson(rel) }));
  const versionsInfos = VERSIONS_FILES.map((rel) => ({ rel, ...readJson(rel) }));

  const expectedVersion = manifestInfos[0].data.version;
  if (!SEMVER_RE.test(expectedVersion)) {
    errors.push(`manifest.json version "${expectedVersion}" is not strict semver X.Y.Z`);
  }

  for (const info of pkgInfos) {
    if (info.data.version !== expectedVersion) {
      errors.push(`${info.rel} version "${info.data.version}" !== "${expectedVersion}"`);
    }
  }

  if (manifestInfos[0].raw.trim() !== manifestInfos[1].raw.trim()) {
    errors.push('manifest.json and packages/obsidian/manifest.json are not byte-identical');
  }

  if (versionsInfos[0].raw.trim() !== versionsInfos[1].raw.trim()) {
    errors.push('versions.json and packages/obsidian/versions.json are not byte-identical');
  }

  const minAppVersion = manifestInfos[0].data.minAppVersion;
  if (versionsInfos[0].data[expectedVersion] !== minAppVersion) {
    errors.push(
      `versions.json must map "${expectedVersion}" -> "${minAppVersion}" (got "${versionsInfos[0].data[expectedVersion]}")`,
    );
  }

  if (errors.length > 0) {
    console.error('Version parity check failed:');
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(`Version parity OK: ${expectedVersion} (Obsidian minAppVersion: ${minAppVersion})`);
}

function bumpVersion(nextVersion) {
  if (!SEMVER_RE.test(nextVersion)) {
    console.error(
      `Invalid version "${nextVersion}". Expected strict semver X.Y.Z (no leading "v").`,
    );
    process.exit(1);
  }

  for (const rel of PACKAGE_JSON_FILES) {
    const { fullPath, data } = readJson(rel);
    data.version = nextVersion;
    writeJson(fullPath, data);
  }

  const rootManifest = readJson('manifest.json');
  const minAppVersion = rootManifest.data.minAppVersion;
  rootManifest.data.version = nextVersion;
  for (const rel of MANIFEST_FILES) {
    writeJson(path.join(rootDir, rel), rootManifest.data);
  }

  const rootVersions = readJson('versions.json');
  rootVersions.data[nextVersion] = minAppVersion;
  for (const rel of VERSIONS_FILES) {
    writeJson(path.join(rootDir, rel), rootVersions.data);
  }

  console.log(`Bumped all workspace packages, manifests, and versions.json to ${nextVersion}`);
  checkParity();
}

const arg = process.argv[2];
if (!arg) {
  console.error('Usage: node scripts/bump-version.mjs <X.Y.Z | --check>');
  process.exit(1);
}

if (arg === '--check') {
  checkParity();
} else {
  bumpVersion(arg);
}
