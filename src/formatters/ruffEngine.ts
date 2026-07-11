import initializeRuff, {
  PositionEncoding,
  Workspace,
} from '@astral-sh/ruff-wasm-web';

interface RuffWorkspace {
  format(text: string): string;
}

interface RuffDependencies {
  initialize: () => Promise<unknown>;
  Workspace: new (options: unknown, positionEncoding: PositionEncoding) => RuffWorkspace;
  positionEncoding: PositionEncoding;
}

export interface RuffEngine {
  format(text: string): string;
}

const browserDependencies: RuffDependencies = {
  initialize: initializeRuff,
  Workspace,
  positionEncoding: PositionEncoding.Utf16,
};

export async function createRuffEngine(
  dependencies: RuffDependencies = browserDependencies,
): Promise<RuffEngine> {
  await dependencies.initialize();
  const workspace = new dependencies.Workspace(
    {
      'line-length': 88,
      'indent-width': 4,
      format: {
        'indent-style': 'space',
        'quote-style': 'double',
      },
    },
    dependencies.positionEncoding,
  );

  return {
    format: (text) => workspace.format(text),
  };
}
