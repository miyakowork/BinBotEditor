import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('Tauri menu listeners unregister even when StrictMode cleanup wins the registration race', () => {
  const effect = appSource.match(
    /\/\/ ---- Register Tauri menu event listeners ----[\s\S]*?\n  }, \[\]\);/,
  )?.[0] ?? '';

  assert.match(
    appSource,
    /import \{ createAsyncListenerRegistry \} from '\.\/utils\/asyncListenerRegistry';/,
  );
  assert.match(effect, /const listeners = createAsyncListenerRegistry\(\)/);
  assert.match(effect, /listeners\.add\(listen\('menu-new-file'/);
  assert.match(effect, /return \(\) => listeners\.dispose\(\)/);
  assert.doesNotMatch(effect, /unlistenFns|const register = async/);
});
