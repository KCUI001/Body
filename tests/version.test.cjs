const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { previewVersion, archiveApk } = require('../scripts/preview-version.cjs');

test('预览标签跟随构建号，版本或构建号不一致时停止打包', () => {
  const pkg = { version: '0.2.0' };
  const lock = { ...pkg, packages: { '': { ...pkg } } };
  const app = { expo: { ...pkg, android: { versionCode: 3 }, ios: { buildNumber: '3' } } };
  assert.equal(previewVersion(pkg, lock, app), '0.2.0-preview.3');
  assert.throws(() => previewVersion({ version: '0.3.0' }, lock, app), /package.json/);
  assert.throws(() => previewVersion(pkg, { ...lock, version: '0.1.0' }, app), /package-lock/);
  app.expo.ios.buildNumber = '2';
  assert.throws(() => previewVersion(pkg, lock, app), /构建号/);
});

test('同一构建号重复打包时，保留不同内容的 APK，复用相同内容的 APK', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'body-preview-'));
  const source = path.join(dir, 'app.apk');
  const outputs = new Set([source]);
  t.after(() => {
    for (const file of outputs) fs.rmSync(file, { force: true });
    fs.rmdirSync(dir);
  });
  const pack = () => archiveApk(source, dir, '0.2.0-preview.3');
  fs.writeFileSync(source, 'first');
  const first = pack();
  outputs.add(first.filename);
  assert.deepEqual(pack(), first);
  fs.writeFileSync(source, 'second');
  const second = pack();
  outputs.add(second.filename);
  assert.notEqual(first.filename, second.filename);
  assert.equal(fs.readFileSync(first.filename, 'utf8'), 'first');
  assert.equal(fs.readFileSync(second.filename, 'utf8'), 'second');
  fs.writeFileSync(second.filename, 'preserve');
  assert.throws(pack, /保留原文件/);
  assert.equal(fs.readFileSync(second.filename, 'utf8'), 'preserve');
});
