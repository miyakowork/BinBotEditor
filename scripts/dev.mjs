import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const tauri = require('@tauri-apps/cli/main.js');

export function buildTauriDevArgs(platform, extraArgs = []) {
  const args = ['dev'];

  if (platform === 'darwin') {
    args.push('--runner', fileURLToPath(new URL('tauri-dev-cargo.sh', import.meta.url)));
  }

  return args.concat(extraArgs);
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';

if (invokedPath === import.meta.url) {
  tauri.run(buildTauriDevArgs(process.platform, process.argv.slice(2)), 'npm run dev').catch((error) => {
    tauri.logError(error.message);
    process.exitCode = 1;
  });
}
