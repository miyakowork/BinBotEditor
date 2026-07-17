export type DeleteProviderSecret = (providerId: string) => Promise<void>;

export interface DeleteProviderCredentialDependencies {
  deleteSecret: DeleteProviderSecret;
}

export interface SaveProviderCredentialInput {
  providerId: string;
  modelId: string;
  apiKey: string;
}

export interface SaveProviderCredentialDependencies {
  ensureUnlocked: () => Promise<boolean>;
  validateAndSet: (providerId: string, modelId: string, apiKey: string) => Promise<void>;
}

export async function saveValidatedProviderCredential(
  input: SaveProviderCredentialInput,
  dependencies: SaveProviderCredentialDependencies,
): Promise<'saved' | 'cancelled'> {
  if (!await dependencies.ensureUnlocked()) return 'cancelled';
  await dependencies.validateAndSet(input.providerId, input.modelId, input.apiKey);
  return 'saved';
}

export async function deleteProviderCredential(
  providerId: string,
  { deleteSecret }: DeleteProviderCredentialDependencies,
): Promise<void> {
  await deleteSecret(providerId);
}
