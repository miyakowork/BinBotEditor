import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

function source(path) {
  const url = new URL(path, import.meta.url);
  return existsSync(url) ? readFileSync(url, 'utf8') : '';
}

const clientSource = source('../../src/ai/client.ts');
const storeSource = source('../../src/ai/vaultStore.ts');
const dialogSource = source('../../src/components/AiVaultDialog.tsx');
const appSource = source('../../src/App.tsx');
const settingsSource = source('../../src/components/Settings.tsx');
const newFileSource = source('../../src/components/NewFileDialog.tsx');
const editorSource = source('../../src/components/Editor.tsx');
const autoRenameSource = source('../../src/ai/autoRename.ts');
const cargoSource = source('../../src-tauri/Cargo.toml');
const secretsSource = source('../../src-tauri/src/ai/secrets.rs');

test('frontend client exposes vault lifecycle without exposing secret reads', () => {
  for (const command of [
    'ai_vault_status',
    'ai_vault_initialize',
    'ai_vault_unlock',
    'ai_vault_lock',
    'ai_vault_change_password',
    'ai_vault_reset',
  ]) {
    assert.match(clientSource, new RegExp(`invoke(?:<[^>]+>)?\\('${command}'`));
  }
  assert.doesNotMatch(clientSource, /ai_secret_get|getProviderSecret/);
});

test('one global vault dialog initializes or unlocks and is mounted by App', () => {
  assert.match(storeSource, /ensureAiVaultUnlocked/);
  assert.match(storeSource, /resolveUnlockPrompt/);
  assert.match(dialogSource, /创建 AI 保险库/);
  assert.match(dialogSource, /解锁 AI 保险库/);
  assert.match(dialogSource, /确认密码/);
  assert.match(dialogSource, /至少 8 个字符/);
  assert.match(dialogSource, /<DialogContent initialFocus=\{passwordRef\}/);
  assert.match(dialogSource, /<form onSubmit=\{handleSubmit\}/);
  assert.match(dialogSource, /type="submit"/);
  assert.match(dialogSource, /if \(!open && !busy\) resolveUnlockPrompt\(false\)/);
  assert.doesNotMatch(dialogSource, /onKeyDown=|onClick=\{[^}]*handleSubmit/);
  assert.match(appSource, /<AiVaultDialog\s*\/>/);
});

test('manual filename entry points unlock before sending AI requests', () => {
  assert.match(newFileSource, /ensureAiVaultUnlocked\(\)[\s\S]*?generateFilenameSuggestion/);
  assert.match(editorSource, /ensureAiVaultUnlocked\(\)[\s\S]*?generateFilenameSuggestion/);
});

test('closing a nested vault can restore a temporarily disabled filename field without stealing focus', () => {
  const sharedDialog = source('../../src/components/ui/dialog.tsx');
  assert.match(sharedDialog, /const \[previous\] = useState\([\s\S]*?document\.activeElement/);
  assert.match(sharedDialog, /props\.finalFocus === undefined/);
  assert.match(sharedDialog, /requestAnimationFrame\(\(\) => restoreDialogFocus\(previous, document\)\)/);
});

test('automatic naming skips a locked vault with a specific notice', () => {
  assert.match(autoRenameSource, /code === 'vault_locked'[^}]*AI 保险库未解锁，已跳过自动命名/s);
});

test('settings manages vault status and never describes keychain storage', () => {
  assert.match(settingsSource, /AI 保险库/);
  assert.match(settingsSource, /修改保险库密码/);
  assert.match(settingsSource, /锁定保险库/);
  assert.match(settingsSource, /重置保险库[\s\S]*确认重置/);
  assert.doesNotMatch(settingsSource, /系统凭据存储|钥匙串/);
});

test('Rust production code no longer depends on or calls the keyring crate', () => {
  assert.doesNotMatch(cargoSource, /^keyring\s*=/m);
  assert.doesNotMatch(secretsSource, /keyring::|KeyringSecretStore|KEYRING_SERVICE/);
});
