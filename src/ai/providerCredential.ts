export type DeleteProviderSecret = (providerId: string) => Promise<void>;
export type UpdateAutoFilenameSetting = (key: 'aiAutoFilename', value: boolean) => void;

export async function deleteProviderCredential(
  deleteSecret: DeleteProviderSecret,
  updateSetting: UpdateAutoFilenameSetting,
  providerId = 'deepseek',
): Promise<void> {
  await deleteSecret(providerId);
  updateSetting('aiAutoFilename', false);
}
