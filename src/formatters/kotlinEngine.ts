import { invoke } from '@tauri-apps/api/core';

export type KotlinInvoke = (
  command: string,
  args?: Record<string, unknown>,
) => Promise<string>;

export function formatKotlin(
  text: string,
  invokeCommand: KotlinInvoke = invoke,
): Promise<string> {
  return invokeCommand('format_kotlin', { text });
}
