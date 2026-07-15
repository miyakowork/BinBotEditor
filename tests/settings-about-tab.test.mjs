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

const APP_VERSION = '0.1.0-beta.2';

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
  assert.match(settingsSource, />版本 0\.1\.0-beta\.2</);
  assert.match(settingsSource, /一款支持语法高亮与多标签页的现代代码编辑器/);
  assert.match(settingsSource, />BinBot</);
  assert.doesNotMatch(settingsSource, /许可证/);
});

test('all app-owned version metadata is synchronized', () => {
  assert.equal(packageJson.version, APP_VERSION);
  assert.equal(packageLock.version, APP_VERSION);
  assert.equal(packageLock.packages[''].version, APP_VERSION);
  assert.equal(tauriConfig.version, APP_VERSION);
  assert.match(cargoToml, /^version = "0\.1\.0-beta\.2"$/m);
  assert.match(
    cargoLock,
    /name = "binbot-editor"\nversion = "0\.1\.0-beta\.2"/,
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
