import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const settingsSource = readFileSync(
  new URL('../src/components/Settings.tsx', import.meta.url),
  'utf8',
);
const packageJson = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);
const packageLock = JSON.parse(
  readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'),
);
const tauriConfig = JSON.parse(
  readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'),
);
const cargoToml = readFileSync(
  new URL('../src-tauri/Cargo.toml', import.meta.url),
  'utf8',
);
const cargoLock = readFileSync(
  new URL('../src-tauri/Cargo.lock', import.meta.url),
  'utf8',
);
const splashSource = readFileSync(
  new URL('../splash.html', import.meta.url),
  'utf8',
);
const macosDevInfoPlist = readFileSync(
  new URL('../scripts/macos-dev-Info.plist', import.meta.url),
  'utf8',
);

const APP_VERSION = '0.10.3';
const APP_VERSION_PATTERN = APP_VERSION.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('settings navigation includes an About tab after shortcuts', () => {
  assert.match(settingsSource, /type Category = [^;]*'about'/);
  assert.match(
    settingsSource,
    /\{ id: 'shortcuts',[\s\S]*?\{ id: 'about', label: '关于'/,
  );
  assert.match(settingsSource, /category === 'about'/);
});

test('About tab shows the approved product information and existing app icon', () => {
  assert.match(
    settingsSource,
    /new URL\('\.\.\/\.\.\/icon-source\.svg', import\.meta\.url\)\.href/,
  );
  assert.match(settingsSource, />BinBot Editor</);
  assert.match(settingsSource, new RegExp(`>版本 ${APP_VERSION_PATTERN}<`));
  assert.match(settingsSource, /一款支持语法高亮与多标签页的现代代码编辑器/);
  assert.match(settingsSource, />BinBot</);
  assert.doesNotMatch(settingsSource, /许可证/);
});

test('all app-owned version metadata is synchronized', () => {
  assert.equal(packageJson.version, APP_VERSION);
  assert.equal(packageLock.version, APP_VERSION);
  assert.equal(packageLock.packages[''].version, APP_VERSION);
  assert.equal(tauriConfig.version, APP_VERSION);
  assert.match(cargoToml, new RegExp(`^version = "${APP_VERSION_PATTERN}"$`, 'm'));
  assert.match(
    cargoLock,
    new RegExp(`name = "binbot-editor"\\nversion = "${APP_VERSION_PATTERN}"`),
  );
  assert.match(splashSource, new RegExp(`class="version">v${APP_VERSION}<`));
  assert.match(
    macosDevInfoPlist,
    new RegExp(`<key>CFBundleShortVersionString</key>\\s*<string>${APP_VERSION}</string>`),
  );
  assert.match(
    macosDevInfoPlist,
    new RegExp(`<key>CFBundleVersion</key>\\s*<string>${APP_VERSION}</string>`),
  );
});

test('macOS release bundles use a complete ad-hoc signature without a certificate', () => {
  assert.equal(tauriConfig.bundle.macOS.signingIdentity, '-');
});

test('release packaging includes the app version in the public DMG filename', () => {
  assert.equal(
    packageJson.scripts['prepare:release-asset'],
    'cp "src-tauri/target/release/bundle/dmg/BinBot Editor_${npm_package_version}_aarch64.dmg" "src-tauri/target/release/bundle/dmg/BinBotEditor-${npm_package_version}-macOS-arm64.dmg"',
  );
});
