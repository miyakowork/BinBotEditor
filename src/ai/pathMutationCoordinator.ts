export function renameDestinationPath(sourcePath: string, newName: string): string {
  const separatorIndex = Math.max(sourcePath.lastIndexOf('/'), sourcePath.lastIndexOf('\\'));
  return separatorIndex < 0 ? newName : `${sourcePath.slice(0, separatorIndex + 1)}${newName}`;
}

export function createPathMutationCoordinator() {
  interface Lineage {
    currentPath: string;
    pending: number;
    paths: Set<string>;
  }
  interface DestinationReservation {
    lineage: Lineage;
    conflicted: boolean;
  }

  const activePaths = new Map<string, Lineage>();
  const destinations = new Map<string, DestinationReservation>();
  let diskTail = Promise.resolve();

  const acquire = (path: string): Lineage => {
    const active = activePaths.get(path);
    if (active) {
      active.pending++;
      return active;
    }
    const lineage: Lineage = { currentPath: path, pending: 1, paths: new Set([path]) };
    activePaths.set(path, lineage);
    return lineage;
  };

  const bind = (lineage: Lineage, path: string) => {
    lineage.paths.add(path);
    activePaths.set(path, lineage);
  };

  const releaseLineage = (lineage: Lineage) => {
    lineage.pending--;
    if (lineage.pending !== 0) return;
    for (const knownPath of lineage.paths) {
      if (activePaths.get(knownPath) === lineage) activePaths.delete(knownPath);
    }
  };

  // The global queue intentionally covers only the short, real disk mutation.
  // It also orders directory renames against descendant writes without keeping
  // AI requests, conflict probing, or tree refresh in the critical section.
  const exclusiveDiskMutation = async <T>(operation: () => Promise<T>): Promise<T> => {
    const previous = diskTail;
    let release!: () => void;
    const current = new Promise<void>((done) => { release = done; });
    diskTail = previous.catch(() => undefined).then(() => current);
    await previous.catch(() => undefined);
    try { return await operation(); }
    finally { release(); }
  };

  return {
    write<T>(path: string, content: string, writer: (resolvedPath: string, content: string) => Promise<T>) {
      const destination = destinations.get(path);
      if (destination) destination.conflicted = true;
      const lineage = acquire(path);
      return exclusiveDiskMutation(() => writer(lineage.currentPath, content))
        .finally(() => releaseLineage(lineage));
    },

    rename(
      sourcePath: string,
      destinationPath: string,
      renamer: (resolvedSourcePath: string, resolvedDestinationPath: string) => Promise<string | null>,
    ) {
      const lineage = acquire(sourcePath);
      const existingDestination = activePaths.get(destinationPath);
      const existingReservation = destinations.get(destinationPath);
      if (existingReservation && existingReservation.lineage !== lineage) {
        existingReservation.conflicted = true;
      }
      const reservation: DestinationReservation = {
        lineage,
        conflicted: Boolean(
          (existingDestination && existingDestination !== lineage)
          || (existingReservation && existingReservation.lineage !== lineage)
        ),
      };
      destinations.set(destinationPath, reservation);

      return exclusiveDiskMutation(async () => {
        if (reservation.conflicted) {
          throw new Error(`Rename destination has an active mutation: ${destinationPath}`);
        }
        const oldPath = lineage.currentPath;
        const newPath = await renamer(oldPath, destinationPath);
        if (newPath === null) return null;
        lineage.currentPath = newPath;
        bind(lineage, sourcePath);
        bind(lineage, oldPath);
        bind(lineage, newPath);
        return newPath;
      }).finally(() => {
        if (destinations.get(destinationPath) === reservation) destinations.delete(destinationPath);
        releaseLineage(lineage);
      });
    },
  };
}

export const pathMutationCoordinator = createPathMutationCoordinator();
