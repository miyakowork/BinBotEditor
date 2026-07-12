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
    path: string;
    subtree: boolean;
    kind: 'create' | 'rename';
    lineage?: Lineage;
    conflicted: boolean;
  }

  interface DeleteReservation {
    path: string;
  }

  const activePaths = new Map<string, Lineage>();
  const destinations = new Set<DestinationReservation>();
  const deletes = new Set<DeleteReservation>();
  let diskTail = Promise.resolve();

  const pathKey = (path: string) => path.replace(/\\/g, '/');

  const acquire = (path: string): Lineage => {
    const active = activePaths.get(pathKey(path));
    if (active) {
      active.pending++;
      return active;
    }
    const lineage: Lineage = { currentPath: path, pending: 1, paths: new Set([path]) };
    activePaths.set(pathKey(path), lineage);
    return lineage;
  };

  const bind = (lineage: Lineage, path: string) => {
    lineage.paths.add(path);
    activePaths.set(pathKey(path), lineage);
  };

  const isSameOrDescendant = (path: string, ancestor: string) => {
    const candidate = pathKey(path);
    const root = pathKey(ancestor);
    return candidate === root || candidate.startsWith(`${root}/`);
  };

  const overlapsReservation = (reservation: DestinationReservation, path: string, subtree: boolean) => (
    (reservation.subtree && isSameOrDescendant(path, reservation.path))
    || (subtree && isSameOrDescendant(reservation.path, path))
    || pathKey(reservation.path) === pathKey(path)
  );

  const activeDestinationConflict = (path: string, subtree: boolean, lineage?: Lineage) => (
    [...activePaths.entries()].some(([activePath, activeLineage]) => (
      activeLineage !== lineage
      && (subtree ? isSameOrDescendant(activePath, path) : pathKey(activePath) === pathKey(path))
    ))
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
      const key = pathKey(knownPath);
      if (activePaths.get(key) === lineage) activePaths.delete(key);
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
      for (const destination of destinations) {
        if (overlapsReservation(destination, path, false)) destination.conflicted = true;
      }
      const lineage = acquire(path);
      return exclusiveDiskMutation(() => {
        if (blockedByDelete) throw new Error(`Path was deleted before this queued write: ${path}`);
        return writer(lineage.currentPath, content);
      })
        .finally(() => releaseLineage(lineage));
    },

    create<T>(path: string, creator: (path: string) => Promise<T>) {
      const blockedByDelete = pendingDeleteFor(path);
      const existingReservations = [...destinations].filter((reservation) => overlapsReservation(reservation, path, false));
      for (const existing of existingReservations) {
        if (existing.kind === 'rename') existing.conflicted = true;
      }
      const reservation: DestinationReservation = {
        path,
        subtree: false,
        kind: 'create',
        conflicted: activeDestinationConflict(path, false)
          || existingReservations.some((existing) => existing.kind === 'create'),
      };
      destinations.add(reservation);
      return exclusiveDiskMutation(() => {
        if (blockedByDelete) throw new Error(`Path was deleted before this queued create: ${path}`);
        if (reservation.conflicted) throw new Error(`Create destination has an active mutation: ${path}`);
        return creator(path);
      }).finally(() => {
        destinations.delete(reservation);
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
      options: { isDirectory?: boolean } = {},
    ) {
      const blockedByDelete = pendingDeleteFor(sourcePath) ?? pendingDeleteFor(destinationPath);
      const lineage = acquire(sourcePath);
      const subtree = options.isDirectory === true;
      const existingReservations = [...destinations].filter((existing) => (
        existing.lineage !== lineage && overlapsReservation(existing, destinationPath, subtree)
      ));
      for (const existing of existingReservations) {
        if (existing.kind === 'rename'
          && existing.subtree
          && isSameOrDescendant(destinationPath, existing.path)
          && pathKey(destinationPath) !== pathKey(existing.path)) {
          existing.conflicted = true;
        }
      }
      const reservation: DestinationReservation = {
        path: destinationPath,
        subtree,
        kind: 'rename',
        lineage,
        conflicted: activeDestinationConflict(destinationPath, subtree, lineage)
          || existingReservations.some((existing) => (
            existing.kind === 'create'
            || !existing.subtree
            || pathKey(existing.path) === pathKey(destinationPath)
          )),
      };
      destinations.add(reservation);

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
        if (subtree) migrateDescendantLineages(oldPath, newPath);
        return newPath;
      }).finally(() => {
        destinations.delete(reservation);
        releaseLineage(lineage);
      });
    },
  };
}

export const pathMutationCoordinator = createPathMutationCoordinator();
