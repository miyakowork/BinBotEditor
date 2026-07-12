import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

function readSource(relativePath: string): string {
  return readFileSync(new URL(relativePath, import.meta.url), 'utf8');
}

test('browser shell formatter constructs processor from the public WASM API', () => {
  const adapter = readSource('../../src/formatters/shSyntaxBrowser.ts');

  assert.match(adapter, /import \{ getProcessor \} from 'sh-syntax'/);
  assert.match(adapter, /import wasmUrl from 'sh-syntax\/main\.wasm\?url'/);
  assert.match(adapter, /import 'sh-syntax\/vendors\/wasm_exec\.cjs'/);
  assert.match(adapter, /export \{ LangVariant \} from 'sh-syntax'/);
  assert.match(adapter, /export const processor = getProcessor\(\(\) => fetch\(wasmUrl\)\)/);
});

test('Vite redirects only prettier-plugin-sh bare sh-syntax imports', () => {
  const config = readSource('../../vite.config.ts');

  assert.match(config, /source !== 'sh-syntax'/);
  assert.match(config, /const shSyntaxBrowserRuntime = 'sh-syntax\/vendors\/wasm_exec\.cjs'/);
  assert.match(config, /source === shSyntaxBrowserRuntime/);
  assert.match(config, /prettier-plugin-sh/);
  assert.match(config, /shSyntaxBrowser\.ts/);
  assert.match(config, /moduleSideEffects: true/);
  assert.match(
    config,
    /worker:\s*\{[\s\S]*?plugins:\s*\(\)\s*=>\s*\[shSyntaxBrowserCompatibility\(\)\]/,
  );
  assert.match(config, /worker:\s*\{[\s\S]*?format:\s*'es'/);
  assert.doesNotMatch(config, /alias:[\s\S]*?sh-syntax/);
});

test('Vite dev optimization leaves prettier-plugin-sh on the scoped resolver path', () => {
  const config = readSource('../../vite.config.ts');

  assert.match(
    config,
    /optimizeDeps:\s*\{[\s\S]*?exclude:\s*\['prettier-plugin-sh'\][\s\S]*?\}/,
  );
});
