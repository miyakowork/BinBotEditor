/// <reference types="vite/client" />

import { getProcessor } from 'sh-syntax';
import wasmUrl from 'sh-syntax/main.wasm?url';
import 'sh-syntax/vendors/wasm_exec.cjs';

export { LangVariant } from 'sh-syntax';

// wasm_exec installs a browser process shim without `versions`. Supplying an
// empty versions map keeps browser-only dependencies from mistaking it for Node.
const runtimeProcess = (globalThis as typeof globalThis & {
  process?: { versions?: Record<string, string> };
}).process;
if (runtimeProcess && runtimeProcess.versions === undefined) {
  runtimeProcess.versions = {};
}

export const processor = getProcessor(() => fetch(wasmUrl));
