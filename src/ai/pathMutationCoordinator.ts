export function createPathMutationCoordinator() {
  interface Lineage {
    currentPath: string;
    pending: number;
    tail: Promise<void>;
    paths: Set<string>;
  }
  const activePaths = new Map<string, Lineage>();

  const acquire = (path: string): Lineage => {
    const active = activePaths.get(path);
    if (active) {
      active.pending++;
      return active;
    }
    const lineage: Lineage = {
      currentPath: path,
      pending: 1,
      tail: Promise.resolve(),
      paths: new Set([path]),
    };
    activePaths.set(path, lineage);
    return lineage;
  };

  const bind = (lineage: Lineage, path: string) => {
    lineage.paths.add(path);
    activePaths.set(path, lineage);
  };

  const exclusive = async <T>(lineage: Lineage, operation: () => Promise<T>): Promise<T> => {
    const previous = lineage.tail;
    let release!: () => void;
    const current = new Promise<void>((done) => { release = done; });
    lineage.tail = previous.then(() => current);
    await previous;
    try { return await operation(); }
    finally {
      release();
      lineage.pending--;
      if (lineage.pending === 0) {
        for (const knownPath of lineage.paths) {
          if (activePaths.get(knownPath) === lineage) activePaths.delete(knownPath);
        }
      }
    }
  };
  return {
    write<T>(path: string, content: string, writer: (resolvedPath: string, content: string) => Promise<T>) {
      const lineage = acquire(path);
      return exclusive(lineage, () => writer(lineage.currentPath, content));
    },
    rename(path: string, renamer: (resolvedPath: string) => Promise<string | null>) {
      const lineage = acquire(path);
      return exclusive(lineage, async () => {
        const oldPath = lineage.currentPath;
        const newPath = await renamer(oldPath);
        if (newPath === null) return null;
        lineage.currentPath = newPath;
        bind(lineage, path);
        bind(lineage, oldPath);
        bind(lineage, newPath);
        return newPath;
      });
    },
  };
}

export const pathMutationCoordinator = createPathMutationCoordinator();
