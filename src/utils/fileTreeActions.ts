function normalizePath(path: string): string {
  const normalized = path.replace(/\\/g, '/');
  if (normalized === '/') return normalized;
  return normalized.replace(/\/+$/, '');
}

export function isPathAffected(
  candidatePath: string,
  targetPath: string,
  targetIsDirectory: boolean,
): boolean {
  const candidate = normalizePath(candidatePath);
  const target = normalizePath(targetPath);
  if (candidate === target) return true;
  return targetIsDirectory && candidate.startsWith(`${target}/`);
}
