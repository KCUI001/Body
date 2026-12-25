const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Design-system guardrail per expo-design-system audit rubric.
// Screens & feature modules must draw colors, radii, and typography from src/theme & src/components/ui.
const root = path.resolve(__dirname, '../src');
const exemptDirs = ['theme', path.join('components', 'ui')];
const exemptFiles = new Set([
  'ui.tsx',
  path.join('components', 'Avatars.tsx'),
  path.join('components', 'Bowl.tsx'),
  path.join('components', 'Brand.tsx'),
  path.join('metrics', 'Trend.tsx'),
]);

const allowedFontSizes = new Set([12, 13, 14, 15, 16, 17, 18, 20, 22, 24, 28, 30, 32, 34, 36]);
const allowedRadii = new Set([0, 3, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 999, 9999]);

function walk(dir, list = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, list);
    else if (/\.(ts|tsx)$/.test(entry.name)) list.push(full);
  }
  return list;
}

function runAudit({ strict = process.argv.includes('--strict') } = {}) {
  const files = walk(root);
  let sloc = 0;
  const hexEscapes = [];
  const fontEscapes = [];
  const radiusEscapes = [];

  for (const file of files) {
    const rel = path.relative(root, file);
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split(/\r?\n/);
    sloc += lines.length;

    if (exemptFiles.has(rel) || exemptDirs.some((d) => rel === d || rel.startsWith(d + path.sep))) {
      continue;
    }

    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;

      const hexMatch = line.match(/#[0-9a-fA-F]{3,8}\b/g);
      if (hexMatch && !line.includes('design-token-ok')) {
        hexEscapes.push(`${rel}:${idx + 1} (${hexMatch.join(', ')})`);
      }

      if (file.endsWith('.tsx')) {
        for (const m of line.matchAll(/fontSize\s*:\s*(\d+)/g)) {
          const size = Number(m[1]);
          if (!allowedFontSizes.has(size)) {
            fontEscapes.push(`${rel}:${idx + 1} (fontSize: ${size})`);
          }
        }
        for (const m of line.matchAll(/borderRadius\s*:\s*(\d+)/g)) {
          const r = Number(m[1]);
          if (!allowedRadii.has(r)) {
            radiusEscapes.push(`${rel}:${idx + 1} (borderRadius: ${r})`);
          }
        }
      }
    });
  }

  const score = (count) => Number(((count / Math.max(sloc, 1)) * 100).toFixed(2));
  const summary = {
    sloc,
    hexEscapes: hexEscapes.length,
    hexScore: score(hexEscapes.length),
    fontEscapes: fontEscapes.length,
    radiusEscapes: radiusEscapes.length,
  };

  if (strict) {
    assert.equal(
      hexEscapes.length,
      0,
      `发现未收归 src/theme/colors.ts 的硬编码色值 (${hexEscapes.length} 处):\n` +
        hexEscapes.slice(0, 15).join('\n'),
    );
    assert.equal(
      fontEscapes.length,
      0,
      `发现非标字号 (${fontEscapes.length} 处):\n` + fontEscapes.slice(0, 15).join('\n'),
    );
    assert.equal(
      radiusEscapes.length,
      0,
      `发现非标圆角 (${radiusEscapes.length} 处):\n` + radiusEscapes.slice(0, 15).join('\n'),
    );
  }
  return summary;
}

if (require.main === module) {
  const result = runAudit();
  console.log('Design token audit:', JSON.stringify(result));
}

module.exports = { runAudit };
