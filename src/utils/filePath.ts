// Keep the original path for I/O. Only drive-absolute and UNC paths use
// Windows comparison rules; a backslash in a POSIX filename is literal.
const windowsPath = /^(?:[a-z]:[\\/]|[\\/]{2}[^\\/])/i;

function comparablePath(path: string): string {
  if (!windowsPath.test(path)) {
    const normalized = path.replace(/\/{2,}/g, '/');
    return normalized === '/' ? normalized : normalized.replace(/\/$/, '');
  }

  // Tauri may return an extended-length path for an ordinary drive or share.
  const normal = path.replace(/\\/g, '/')
    .replace(/^\/\/\?\/UNC\//i, '//')
    .replace(/^\/\/\?\/(?=[a-z]:\/)/i, '');
  const unc = normal.startsWith('//');
  const parts = normal.split('/').filter(Boolean);
  const root = unc ? `//${parts.splice(0, 2).join('/')}` : parts.shift()!;
  const names: string[] = [];
  for (const part of parts) {
    if (part === '..') names.pop();
    else if (part !== '.') names.push(part);
  }
  return unc && !names.length ? root : `${root}/${names.join('/')}`;
}

export function pathKey(path: string): string {
  const normalized = comparablePath(path);
  return windowsPath.test(path) ? normalized.toLowerCase() : normalized;
}

type OptionalPath = string | null | undefined;

export function samePath(a: OptionalPath, b: OptionalPath): boolean {
  return Boolean(a && b && (a === b || pathKey(a) === pathKey(b)));
}

/** Compare two snapshots of an already identified tab, including an unsaved draft. */
export function sameTabPath(a: string | null, b: string | null): boolean {
  return a === b || samePath(a, b);
}

export function belongsToFolder(path: string, folder: string): boolean {
  if (!path || !folder || windowsPath.test(path) !== windowsPath.test(folder)) return false;
  const key = pathKey(path);
  const base = pathKey(folder);
  return key === base || key.startsWith(base.endsWith('/') ? base : `${base}/`);
}

/** A case-preserving descendant path, '' for the folder itself, null outside. */
export function relativeToFolder(path: string, folder: string): string | null {
  if (!belongsToFolder(path, folder)) return null;
  const depth = comparablePath(folder).split('/').filter(Boolean).length;
  return comparablePath(path).split('/').filter(Boolean).slice(depth).join('/');
}

export function joinPath(directory: string, name: string): string {
  if (!directory) return name;
  if (windowsPath.test(directory)) {
    return `${directory.replace(/[\\/]+$/, '')}\\${name}`.replace(/\//g, '\\');
  }
  return `${directory.replace(/\/+$/, '')}/${name}`;
}

export function directoryOf(path: string): string {
  const separator = windowsPath.test(path)
    ? Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
    : path.lastIndexOf('/');
  if (separator < 0) return '';
  const parent = path.slice(0, separator);
  return !parent || /^(?:[\\/]{2}\?[\\/])?[a-z]:$/i.test(parent) ? path.slice(0, separator + 1) : parent;
}
