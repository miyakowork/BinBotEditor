export type DeleteProviderSecret = (providerId: string) => Promise<void>;
export type UpdateAutoFilenameSetting = (key: 'aiAutoFilename', value: boolean) => void;

import { DEEPSEEK_PROVIDER_ID } from './providers.ts';

export async function deleteProviderCredential(
  deleteSecret: DeleteProviderSecret,
  updateSetting: UpdateAutoFilenameSetting,
  providerId = DEEPSEEK_PROVIDER_ID,
): Promise<void> {
  await deleteSecret(providerId);
  updateSetting('aiAutoFilename', false);
}
