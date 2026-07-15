type Cleanup = () => void;

export function createAsyncListenerRegistry() {
  const cleanups = new Set<Cleanup>();
  let disposed = false;

  const add = async (registration: Promise<Cleanup>): Promise<void> => {
    const cleanup = await registration;
    if (disposed) {
      cleanup();
      return;
    }
    cleanups.add(cleanup);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    cleanups.forEach((cleanup) => cleanup());
    cleanups.clear();
  };

  return { add, dispose };
}
