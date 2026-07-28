import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('release builds rebuild the embedded frontend when Vite refreshes dist', () => {
  const buildScript = readFileSync(resolve(repoRoot, 'src-tauri/build.rs'), 'utf8');

  assert.match(
    buildScript,
    /cargo:rerun-if-changed=\.\.\/dist/,
    'Cargo must treat the root Vite output as an input to Tauri asset embedding',
  );
});
