import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractSection(markdown, version) {
  const normalized = markdown.replace(/\r\n?/g, '\n');
  const headingRe = new RegExp(`^## \\[${escapeRegExp(version)}\\](?:\\s+-\\s+.*)?$`, 'm');
  const match = headingRe.exec(normalized);
  if (!match) {
    return null;
  }

  const afterHeading = normalized.slice(match.index + match[0].length);
  const nextSectionMatch = /^## \[(?<prev>[^\]]+)\]/m.exec(afterHeading);
  const body = (
    nextSectionMatch ? afterHeading.slice(0, nextSectionMatch.index) : afterHeading
  ).trim();
  const prevVersion = nextSectionMatch?.groups?.prev;

  if (!body) {
    return null;
  }

  return { body, prevVersion };
}

const version = process.argv[2];
const outPath = process.argv[3];

if (!version) {
  console.error('Usage: node scripts/extract-changelog.mjs <version> [outPath]');
  process.exit(1);
}

const changelogPath = path.join(rootDir, 'CHANGELOG.md');
const markdown = fs.readFileSync(changelogPath, 'utf8');
const extracted = extractSection(markdown, version);

if (!extracted) {
  console.error(`No CHANGELOG.md section found for version "${version}".`);
  process.exit(1);
}

const repo = process.env.GITHUB_REPOSITORY || 'Nader7x/markdown-carousel';
const compareLine = extracted.prevVersion
  ? `\n\n**Full Changelog**: https://github.com/${repo}/compare/${extracted.prevVersion}...${version}`
  : '';
const fullNotes = `${extracted.body}${compareLine}\n`;

if (outPath) {
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(outPath, fullNotes, 'utf8');
  console.log(`Wrote release notes for ${version} to ${outPath}`);
} else {
  process.stdout.write(fullNotes);
}
