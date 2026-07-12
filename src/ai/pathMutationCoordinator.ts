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
    lineage?: Lineage;
    conflicted: boolean;
  }

  interface DeleteReservation {
    path: string;
  }

  const activePaths = new Map<string, Lineage>();
  const destinations = new Map<string, DestinationReservation>();
  const deletes = new Set<DeleteReservation>();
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

  const isSameOrDescendant = (path: string, ancestor: string) => (
    path === ancestor
    || (path.startsWith(ancestor) && (path[ancestor.length] === '/' || path[ancestor.length] === '\\'))
  );

  const pendingDeleteFor = (path: string) => (
    [...deletes].find((reservation) => isSameOrDescendant(path, reservation.path))
  );

  const migrateDescendantLineages = (sourcePath: string, destinationPath: string) => {
    const lineages = new Set(activePaths.values());
    for (const descendant of lineages) {
      const oldPath = descendant.currentPath;
      if (!isSameOrDescendant(oldPath, sourcePath) || oldPath === sourcePath) continue;
      const migratedPath = `${destinationPath}${oldPath.slice(sourcePath.length)}`;
      descendant.currentPath = migratedPath;
      bind(descendant, oldPath);
      bind(descendant, migratedPath);
    }
  };

  const releaseLineage = (lineage: Lineage) => {
    lineage.pending--;
    if (lineage.pending !== 0) return;
    for (const knownPath of lineage.paths) {
      if (activePaths.get(knownPath) === lineage) activePaths.delete(knownPath);
    }
  };

  // The singleton queue covers only each short, real disk mutation: create,
  // write, rename, or delete. AI requests, conflict probes, reads, and tree/UI
  // refreshes remain outside this global critical section.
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
      const blockedByDelete = pendingDeleteFor(path);
      const destination = destinations.get(path);
      if (destination) destination.conflicted = true;
      const lineage = acquire(path);
      return exclusiveDiskMutation(() => {
        if (blockedByDelete) throw new Error(`Path was deleted before this queued write: ${path}`);
        return writer(lineage.currentPath, content);
      })
        .finally(() => releaseLineage(lineage));
    },

    create<T>(path: string, creator: (path: string) => Promise<T>) {
      const blockedByDelete = pendingDeleteFor(path);
      const existingReservation = destinations.get(path);
      if (existingReservation) existingReservation.conflicted = true;
      const reservation: DestinationReservation = {
        conflicted: Boolean(activePaths.get(path)),
      };
      destinations.set(path, reservation);
      return exclusiveDiskMutation(() => {
        if (blockedByDelete) throw new Error(`Path was deleted before this queued create: ${path}`);
        if (reservation.conflicted) throw new Error(`Create destination has an active mutation: ${path}`);
        return creator(path);
      }).finally(() => {
        if (destinations.get(path) === reservation) destinations.delete(path);
      });
    },

    delete<T>(path: string, deleter: (path: string) => Promise<T>) {
      const reservation: DeleteReservation = { path };
      deletes.add(reservation);
      return exclusiveDiskMutation(() => deleter(path)).finally(() => {
        deletes.delete(reservation);
      });
    },

    rename(
      sourcePath: string,
      destinationPath: string,
      renamer: (resolvedSourcePath: string, resolvedDestinationPath: string) => Promise<string | null>,
    ) {
      const blockedByDelete = pendingDeleteFor(sourcePath) ?? pendingDeleteFor(destinationPath);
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
        if (blockedByDelete) throw new Error(`Path was deleted before this queued rename: ${sourcePath}`);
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
        migrateDescendantLineages(oldPath, newPath);
        return newPath;
      }).finally(() => {
        if (destinations.get(destinationPath) === reservation) destinations.delete(destinationPath);
        releaseLineage(lineage);
      });
    },
  };
}

export const pathMutationCoordinator = createPathMutationCoordinator();
