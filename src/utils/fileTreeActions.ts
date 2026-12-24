import { belongsToFolder, samePath } from './filePath.ts';

export function isPathAffected(
  candidatePath: string,
  targetPath: string,
  targetIsDirectory: boolean,
): boolean {
  return targetIsDirectory
    ? belongsToFolder(candidatePath, targetPath)
    : samePath(candidatePath, targetPath);
}
