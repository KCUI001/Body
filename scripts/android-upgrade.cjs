const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

// The two distributed development APKs share this certificate. Do not silently switch keys.
const applicationId = 'com.body.app';
const certificate = 'fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c';

function latestBuild(tags, filenames) {
  let latest = 2; // Body-0.2.0-preview.apk predates the numbered archive filenames.
  for (const tag of tags) {
    const match = /^(?:android-)?v\d+\.\d+\.\d+-preview\.(\d+)$/.exec(tag);
    if (match) latest = Math.max(latest, Number(match[1]));
  }
  for (const file of filenames) {
    const match = /^Body-\d+\.\d+\.\d+-preview\.(\d+)(?:-[a-f0-9]{12})?\.apk$/i.exec(file);
    if (match) latest = Math.max(latest, Number(match[1]));
  }
  return latest;
}

function checkBuildNumber(expo, latest) {
  assert.equal(expo.android.package, applicationId, '更改包名后无法覆盖已安装的 Body');
  assert.ok(
    Number.isSafeInteger(expo.android.versionCode) && expo.android.versionCode > latest,
    '已有构建 ' + latest + '，请递增 app.json 的 android.versionCode 和 ios.buildNumber',
  );
}

function checkBuildHistory(expo, previousFile) {
  const tags = fs.existsSync('.git')
    ? execFileSync('git', ['tag', '--list', '*-preview.*'], { encoding: 'utf8' }).split(/\r?\n/)
    : [];
  const files = fs.existsSync('release') ? fs.readdirSync('release') : [];
  let latest = latestBuild(tags, files);
  if (previousFile) {
    const previous = inspectApk(previousFile);
    checkIdentity(previous);
    latest = Math.max(latest, previous.code);
  }
  checkBuildNumber(expo, latest);
}

function parseApk(badging, signatures) {
  const pkg = /^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/m.exec(badging);
  assert.ok(pkg, '无法读取 APK 包名和版本');
  const signers = [...signatures.matchAll(/^Signer #\d+ certificate SHA-256 digest: ([a-f0-9]{64})\s*$/gim)];
  assert.equal(signers.length, 1, 'APK 应仅有一个签名证书');
  return { id: pkg[1], code: Number(pkg[2]), version: pkg[3], signer: signers[0][1].toLowerCase() };
}

function inspectApk(file) {
  const home = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  assert.ok(home, '请设置 ANDROID_HOME');
  const tools = path.join(home, 'build-tools', '35.0.0');
  const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
  const apk = path.resolve(file);
  const options = { encoding: 'utf8', windowsHide: true };
  // A failed cryptographic verification must stop the build, even if a certificate was printed.
  const signatures = execFileSync(
    java,
    ['-jar', path.join(tools, 'lib', 'apksigner.jar'), 'verify', '--print-certs', apk],
    options,
  );
  const badging = execFileSync(path.join(tools, 'aapt'), ['dump', 'badging', apk], options);
  return parseApk(badging, signatures);
}

function checkIdentity(apk, expo) {
  assert.equal(apk.id, applicationId, 'APK 的实际包名与 Body 不一致');
  assert.equal(apk.signer, certificate, '签名证书与已发布的 Body 预览版不同，请恢复原签名');
  if (expo) {
    assert.equal(apk.code, expo.android.versionCode, '原生构建号与 app.json 不一致');
    assert.equal(apk.version, expo.version, '原生版本与 app.json 不一致');
  }
}

function checkUpgrade(candidate, previous) {
  checkIdentity(previous);
  checkIdentity(candidate);
  assert.ok(candidate.code > previous.code, '新 APK 的构建号必须高于旧 APK');
}

function verifyBuild(file, expo, previousFile) {
  checkBuildHistory(expo, previousFile);
  const apk = inspectApk(file);
  checkIdentity(apk, expo);
  return apk;
}

if (require.main === module) {
  const [before, after] = process.argv.slice(2);
  assert.ok(before && after, '用法：npm run verify:upgrade -- 旧版.apk 新版.apk');
  const previous = inspectApk(before);
  const candidate = inspectApk(after);
  checkUpgrade(candidate, previous);
  console.log('APK 签名、包名和构建号检查通过', previous, candidate);
}

module.exports = {
  latestBuild,
  checkBuildNumber,
  checkBuildHistory,
  parseApk,
  checkIdentity,
  checkUpgrade,
  verifyBuild,
};
