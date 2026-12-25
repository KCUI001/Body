// Local preview only. Run in a disposable Expo worktree with npm ci.
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { previewVersion, archiveApk } = require('./preview-version.cjs');
const { checkBuildHistory, verifyBuild } = require('./android-upgrade.cjs');
process.chdir(path.resolve(__dirname, '..'));
process.env.NODE_ENV = 'production';
process.env.CI = '1';

function run(file, args, cwd = '.') {
  const result = spawnSync(file, args, {
    cwd,
    stdio: 'inherit',
    shell: file.endsWith('.bat'),
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error('Android preview failed (' + result.status + ')');
}

const manifest = fs.readFileSync('package.json', 'utf8');
const pkg = JSON.parse(manifest);
const version = previewVersion();
const { expo } = require('../app.json');
const previousFile = process.argv[2];
checkBuildHistory(expo, previousFile);
if (pkg.dependencies.expo !== '~51.0.0') throw Error('Recheck SDK 36 compatibility before upgrading Expo');
try {
  run(process.execPath, ['node_modules/expo/bin/cli', 'prebuild', '-p', 'android', '--no-install']);
} finally {
  // Expo rewrites the npm start scripts, which should still launch Metro in this repo.
  const generated = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  generated.scripts.android = pkg.scripts.android;
  generated.scripts.ios = pkg.scripts.ios;
  if (JSON.stringify(pkg) === JSON.stringify(generated)) fs.writeFileSync('package.json', manifest);
}

const permissions =
  'node_modules/expo-modules-core/android/src/main/java/expo/modules/adapters/react/permissions/PermissionsService.kt';
const reanimatedCmake = 'node_modules/react-native-reanimated/android/CMakeLists.txt';
const gradle = 'android/build.gradle';
const root = fs.readFileSync(gradle, 'utf8');
const source = fs.readFileSync(permissions, 'utf8');
const reanimatedSource = fs.existsSync(reanimatedCmake) ? fs.readFileSync(reanimatedCmake, 'utf8') : null;
const sdk36 = `

// Use the installed Android SDK for this local verification build.
subprojects { sub ->
    ['com.android.library', 'com.android.application'].each { pluginId ->
        sub.plugins.withId(pluginId) {
            sub.androidComponents.finalizeDsl { dsl ->
                dsl.buildToolsVersion = '35.0.0'
                dsl.compileSdk = 36
                dsl.ndkVersion = '27.1.12297006'
            }
        }
    }
}
`;
try {
  // API 36 declares PackageInfo.requestedPermissions nullable. Missing permissions grant nothing.
  fs.writeFileSync(
    permissions,
    source.replace(
      'requestedPermissions.contains(permission)',
      'requestedPermissions.orEmpty().contains(permission)',
    ),
  );
  // NDK 27 (Clang 18) promotes new C++20 warnings under Reanimated 3.10.x's -Werror.
  if (reanimatedSource !== null) {
    fs.writeFileSync(reanimatedCmake, reanimatedSource.replace('-Wall -Werror', '-Wall'));
  }
  fs.writeFileSync(
    gradle,
    root.replace('26.1.10909125', '27.1.12297006') + (root.includes('verification build') ? '' : sdk36),
  );
  const launcher = process.env.BODY_GRADLE || (process.platform === 'win32' ? 'gradlew.bat' : './gradlew');
  run(
    launcher,
    [
      ':app:assembleRelease',
      ...(process.env.BODY_OFFLINE === '1' ? ['--offline'] : []),
      '--max-workers=4',
      '-Pandroid.builder.sdkDownload=false',
      '-Pandroid.compileSdkVersion=36',
      '-Pandroid.buildToolsVersion=35.0.0',
      '-Pandroid.suppressUnsupportedCompileSdk=36',
      '-PreactNativeArchitectures=arm64-v8a,x86_64',
      '--console=plain',
    ],
    'android',
  );
} finally {
  fs.writeFileSync(gradle, root);
  fs.writeFileSync(permissions, source);
  if (reanimatedSource !== null) fs.writeFileSync(reanimatedCmake, reanimatedSource);
}
const apk = 'android/app/build/outputs/apk/release/app-release.apk';
verifyBuild(apk, expo, previousFile);
const { filename, sha256 } = archiveApk(apk, 'release', version);
console.log(filename, 'SHA-256', sha256);
