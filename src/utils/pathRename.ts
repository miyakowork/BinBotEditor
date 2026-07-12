export function validatePathName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return '名称不能为空';
  if (trimmed === '.' || trimmed === '..') return '名称不能是 . 或 ..';
  if (name.includes('/') || name.includes('\\')) return '名称不能包含路径分隔符';
  return null;
}

function trimTrailingSeparators(path: string): string {
  if (path === '/' || /^[A-Za-z]:[\\/]$/.test(path)) return path;
  return path.replace(/[\\/]+$/, '');
}

function normalized(path: string): string {
  return trimTrailingSeparators(path).replace(/\\/g, '/');
}

export function migrateRenamedPath(
  candidatePath: string,
  oldPath: string,
  newPath: string,
  renamedDirectory: boolean,
): string | null {
  const candidate = normalized(candidatePath);
  const oldTarget = normalized(oldPath);
  const newTarget = trimTrailingSeparators(newPath);
  if (candidate === oldTarget) return newTarget;
  if (!renamedDirectory || !candidate.startsWith(`${oldTarget}/`)) return null;

  const suffix = candidate.slice(oldTarget.length + 1);
  const separator = newTarget.includes('\\') && !newTarget.includes('/') ? '\\' : '/';
  return `${newTarget}${separator}${suffix.split('/').join(separator)}`;
}
