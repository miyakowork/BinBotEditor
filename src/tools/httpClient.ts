import { invoke } from '@tauri-apps/api/core';
import type { HttpResponseData } from '../types.ts';
import type { HttpRequestPayload } from './httpRequest.ts';

export function sendHttpRequest(request: HttpRequestPayload): Promise<HttpResponseData> {
  return invoke<HttpResponseData>('http_request_send', { request });
}
