/// <reference types="vite/client" />

import { getProcessor } from 'sh-syntax';
import wasmUrl from 'sh-syntax/main.wasm?url';

export { LangVariant } from 'sh-syntax';

export const processor = getProcessor(() => fetch(wasmUrl));
