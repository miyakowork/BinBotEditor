export type DeleteProviderSecret = (providerId: string) => Promise<void>;

export interface DeleteProviderCredentialDependencies {
  deleteSecret: DeleteProviderSecret;
}

export async function deleteProviderCredential(
  providerId: string,
  { deleteSecret }: DeleteProviderCredentialDependencies,
): Promise<void> {
  await deleteSecret(providerId);
}
