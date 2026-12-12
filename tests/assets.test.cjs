const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const { transformSync } = require('@babel/core');
const { prepareWeb } = require('../scripts/web-assets.cjs');

test('icon imports resolve actual modules, preserve aliases and leave helpers alone', () => {
  const transform = (code) =>
    transformSync(code, {
      plugins: [require('../scripts/lucide-imports.cjs')],
      configFile: false,
      babelrc: false,
    }).code;
  const output = transform("import { Clock3 as Clock, House } from 'lucide-react-native';");
  assert.match(output, /import Clock from .*icons\/clock-3\.js/);
  assert.match(output, /import House from .*icons\/house\.js/);
  for (const [, source] of output.matchAll(/from ["']([^"']+)/g)) assert.ok(require.resolve(source));
  assert.match(
    transform("import { createLucideIcon } from 'lucide-react-native';"),
    /import { createLucideIcon }/,
  );
  assert.match(transform("import * as all from 'lucide-react-native';"), /import \* as all/);
});

test('web export preserves plain JS and preloads exactly one matching font URL', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'body-assets-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, '_expo/static/js/web');
  fs.mkdirSync(dir, { recursive: true });
  const js = path.join(dir, 'AppEntry-test.js');
  const index = path.join(root, 'index.html');
  const hash = '1'.repeat(32);
  fs.writeFileSync(index, '<head></head>');
  fs.writeFileSync(js, 'console.log(123)');
  fs.mkdirSync(path.join(root, 'assets'));
  fs.writeFileSync(path.join(root, 'assets', 'Manrope_800ExtraBold.' + hash + '.ttf'), 'test');
  prepareWeb(root);
  prepareWeb(root);
  assert.deepEqual(gunzipSync(fs.readFileSync(js + '.gz')), fs.readFileSync(js));
  const html = fs.readFileSync(index, 'utf8');
  assert.equal(html.match(/rel="preload"/g).length, 1);
  assert.ok(html.includes('/assets/Manrope_800ExtraBold.' + hash + '.ttf?platform=web&amp;hash=' + hash));
});
