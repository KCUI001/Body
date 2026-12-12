const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

function previewVersion(
  pkg = require('../package.json'),
  lock = require('../package-lock.json'),
  { expo } = require('../app.json'),
) {
  const { version, android, ios } = expo;
  assert.match(version, /^\d+\.\d+\.\d+$/, 'app.json 请使用主版本.次版本.修订号');
  assert.equal(pkg.version, version, 'package.json 与 app.json 版本不一致');
  assert.equal(lock.version, version, '请同步 package-lock.json 的版本');
  assert.equal(lock.packages[''].version, version, '请同步锁文件里根包的版本');
  assert.ok(Number.isSafeInteger(android.versionCode) && android.versionCode > 0, 'Android 构建号应为正整数');
  assert.equal(ios.buildNumber, String(android.versionCode), '请同步 iOS 和 Android 构建号');
  return `${version}-preview.${android.versionCode}`;
}

function archiveApk(source, directory, version) {
  const bytes = fs.readFileSync(source);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const filename = path.join(directory, `Body-${version}-${sha256.slice(0, 12)}.apk`);
  fs.mkdirSync(directory, { recursive: true });
  if (fs.existsSync(filename)) {
    assert.ok(fs.readFileSync(filename).equals(bytes), '同名安装包内容不同，已保留原文件');
  } else {
    fs.writeFileSync(filename, bytes, { flag: 'wx' });
  }
  return { filename, sha256 };
}

if (require.main === module) console.log(`Body v${previewVersion()}`);
module.exports = { previewVersion, archiveApk };
