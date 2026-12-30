import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const CSS_FILES = [
  'packages/core/src/styles/carousel.css',
  'packages/vscode/src/preview/styles.css',
  'packages/obsidian/src/styles.css',
  'packages/obsidian/styles.css',
];

const ALLOWED_ROOT_PREFIXES = ['.mdc-carousel', '.mdc-lightbox', '.mdc-settings-preview-'];

const FORBIDDEN_PATTERNS = [
  { name: '!important', regex: /!important\b/i },
  {
    name: 'ui-monospace (Obsidian 1.4.5 extended-system-fonts warning)',
    regex: /\bui-monospace\b/i,
  },
  {
    name: 'break-inside (Obsidian 1.4.5 multicolumn warning)',
    regex: /(^|[;\s{])break-inside\s*:/i,
  },
];

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '));
}

function splitSelectors(selectorText) {
  const parts = [];
  let current = '';
  let parenDepth = 0;
  let bracketDepth = 0;

  for (const ch of selectorText) {
    if (ch === '(') parenDepth += 1;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '[') bracketDepth += 1;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);

    if (ch === ',' && parenDepth === 0 && bracketDepth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) {
    parts.push(current.trim());
  }
  return parts;
}

function checkFile(relPath) {
  const fullPath = path.join(rootDir, relPath);
  if (!fs.existsSync(fullPath)) {
    return [`Missing CSS file: ${relPath}`];
  }

  const raw = fs.readFileSync(fullPath, 'utf8');
  const cleaned = stripComments(raw);
  const errors = [];

  for (const rule of FORBIDDEN_PATTERNS) {
    const match = cleaned.match(rule.regex);
    if (match && match.index !== undefined) {
      const line = cleaned.slice(0, match.index).split('\n').length;
      errors.push(`${relPath}:${line}: forbidden ${rule.name}`);
    }
  }

  // Walk blocks to validate every style rule selector starts with an allowed `.mdc-` scope.
  let i = 0;
  const atRuleStack = [];

  while (i < cleaned.length) {
    const nextOpen = cleaned.indexOf('{', i);
    const nextClose = cleaned.indexOf('}', i);

    if (nextClose !== -1 && (nextOpen === -1 || nextClose < nextOpen)) {
      atRuleStack.pop();
      i = nextClose + 1;
      continue;
    }

    if (nextOpen === -1) {
      break;
    }

    const header = cleaned.slice(i, nextOpen).trim();
    const lastSemi = header.lastIndexOf(';');
    const prelude = (lastSemi >= 0 ? header.slice(lastSemi + 1) : header).trim();
    const line = cleaned.slice(0, nextOpen).split('\n').length;

    if (prelude.startsWith('@')) {
      atRuleStack.push(prelude.toLowerCase());
      i = nextOpen + 1;
      continue;
    }

    // Inside @keyframes, preludes are `from`, `to`, `50%`, etc.
    const inKeyframes = atRuleStack.some((r) => r.startsWith('@keyframes'));
    if (prelude && !inKeyframes) {
      for (const selector of splitSelectors(prelude)) {
        const isScoped = ALLOWED_ROOT_PREFIXES.some((prefix) => selector.startsWith(prefix));
        if (!isScoped) {
          errors.push(
            `${relPath}:${line}: unscoped selector "${selector}" (must start with ${ALLOWED_ROOT_PREFIXES.join(' | ')})`,
          );
        }
      }
    }

    atRuleStack.push('__rule__');
    i = nextOpen + 1;
  }

  return errors;
}

const allErrors = [];
for (const relPath of CSS_FILES) {
  allErrors.push(...checkFile(relPath));
}

if (allErrors.length > 0) {
  console.error('CSS guardrail check failed:');
  for (const err of allErrors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(`CSS guardrails passed (${CSS_FILES.length} files checked).`);
