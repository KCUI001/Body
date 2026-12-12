const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  latestBuild,
  checkBuildNumber,
  parseApk,
  checkIdentity,
  checkUpgrade,
} = require('../scripts/android-upgrade.cjs');

const signer = 'fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c';
const installed = { id: 'com.body.app', code: 2, version: '0.2.0', signer };
const next = { ...installed, code: 3, version: '0.2.1' };
const expo = { android: { package: 'com.body.app', versionCode: 3 }, version: '0.2.1' };

test('构建号以已发版本、本地标签和 APK 中的最大值为准', () => {
  assert.equal(latestBuild([], []), 2);
  const tags = ['v0.2.0-preview.4', 'android-v0.2.1-preview.10', 'other-preview.99'];
  assert.equal(latestBuild(tags, ['Body-0.2.1-preview.9-0123456789ab.apk']), 10);
  assert.equal(latestBuild(tags, ['Body-0.2.1-preview.11-0123456789ab.apk']), 11);
  checkBuildNumber(expo, 2);
  assert.throws(() => checkBuildNumber(expo, 3), /递增/);
  assert.throws(() => checkBuildNumber(expo, 4), /递增/);
  assert.throws(() => checkBuildNumber({ android: { package: 'com.body.fork', versionCode: 3 } }, 2), /包名/);
});

test('读取 Android 工具实际输出，证书缺失、多签或清单不完整时拒绝出包', () => {
  const pkg = "package: name='com.body.app' versionCode='3' versionName='0.2.1' compileSdkVersion='36'\r\n";
  const cert = 'Signer #1 certificate SHA-256 digest: ' + signer.toUpperCase() + '\r\n';
  assert.deepEqual(parseApk(pkg, cert + 'Signer #1 public key SHA-256 digest: ' + signer), next);
  assert.throws(() => parseApk('', cert), /包名/);
  assert.throws(() => parseApk(pkg, ''), /签名/);
  assert.throws(() => parseApk(pkg, cert + cert.replace('#1', '#2')), /签名/);
});

test('仅接受原包名和签名的高构建号，原生版本必须与配置一致', () => {
  checkIdentity(next, expo);
  checkUpgrade(next, installed);
  assert.throws(() => checkUpgrade(installed, installed), /构建号/);
  assert.throws(() => checkUpgrade(installed, next), /构建号/);
  assert.throws(() => checkUpgrade({ ...next, signer: '0'.repeat(64) }, installed), /签名/);
  assert.throws(() => checkUpgrade(next, { ...installed, id: 'com.body.other' }), /包名/);
  assert.throws(() => checkIdentity(installed, expo), /原生构建号/);
  assert.throws(() => checkIdentity({ ...next, version: '0.2.0' }, expo), /原生版本/);
});
