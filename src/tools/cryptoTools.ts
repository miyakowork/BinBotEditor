import type { CryptoDigestAlgorithm, CryptoEncoding, CryptoTransformDirection } from '../types.ts';

export const PBKDF2_ITERATIONS = 600_000;
export const CRYPTO_ENVELOPE_VERSION = 1;

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

interface CryptoEnvelope {
  v: number;
  alg: 'AES-GCM-256';
  kdf: 'PBKDF2-HMAC-SHA-256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

function cryptoApi(): Crypto {
  if (!globalThis.crypto?.subtle) throw new Error('当前运行环境不支持 Web Crypto。');
  return globalThis.crypto;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const normalized = value.trim().replace(/-/g, '+').replace(/_/g, '/');
  if (!normalized || !/^[A-Za-z0-9+/]*={0,2}$/.test(normalized) || normalized.length % 4 === 1) {
    throw new Error('无效的 Base64 内容。');
  }

  let binary: string;
  try {
    binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='));
  } catch {
    throw new Error('无效的 Base64 内容。');
  }
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(value: string): Uint8Array {
  const normalized = value.trim();
  if (!normalized || normalized.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(normalized)) {
    throw new Error('无效的 Hex 内容。');
  }
  const bytes = new Uint8Array(normalized.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(normalized.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

function decodeUtf8(bytes: Uint8Array): string {
  try {
    return decoder.decode(bytes);
  } catch {
    throw new Error('内容不是有效的 UTF-8 文本。');
  }
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function deriveAesKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const api = cryptoApi();
  return api.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey'])
    .then((material) => api.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt: toArrayBuffer(salt), iterations: PBKDF2_ITERATIONS },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    ));
}

function parseEnvelope(input: string): CryptoEnvelope {
  let candidate: unknown;
  try {
    candidate = JSON.parse(input);
  } catch {
    throw new Error('密文格式无效。');
  }
  if (!candidate || typeof candidate !== 'object') throw new Error('密文格式无效。');
  const envelope = candidate as Partial<CryptoEnvelope>;
  if (
    envelope.v !== CRYPTO_ENVELOPE_VERSION
    || envelope.alg !== 'AES-GCM-256'
    || envelope.kdf !== 'PBKDF2-HMAC-SHA-256'
    || envelope.iterations !== PBKDF2_ITERATIONS
    || typeof envelope.salt !== 'string'
    || typeof envelope.iv !== 'string'
    || typeof envelope.ciphertext !== 'string'
  ) {
    throw new Error('不支持的密文格式。');
  }
  return envelope as CryptoEnvelope;
}

export function transformText(
  input: string,
  direction: CryptoTransformDirection,
  encoding: CryptoEncoding,
): string {
  if (direction === 'encode') {
    if (encoding === 'base64') return bytesToBase64(encoder.encode(input));
    if (encoding === 'base64url') return bytesToBase64Url(encoder.encode(input));
    if (encoding === 'hex') return bytesToHex(encoder.encode(input));
    return encodeURIComponent(input);
  }

  if (encoding === 'base64' || encoding === 'base64url') return decodeUtf8(base64ToBytes(input));
  if (encoding === 'hex') return decodeUtf8(hexToBytes(input));
  try {
    return decodeURIComponent(input);
  } catch {
    throw new Error('无效的 URL 编码内容。');
  }
}

export async function digestText(input: string, algorithm: CryptoDigestAlgorithm): Promise<string> {
  const digest = await cryptoApi().subtle.digest(algorithm, encoder.encode(input));
  return bytesToHex(new Uint8Array(digest));
}

export async function encryptText(input: string, password: string): Promise<string> {
  if (!password) throw new Error('请输入加密密码。');
  const api = cryptoApi();
  const salt = api.getRandomValues(new Uint8Array(16));
  const iv = api.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt);
  const ciphertext = await api.subtle.encrypt({ name: 'AES-GCM', iv: toArrayBuffer(iv), tagLength: 128 }, key, encoder.encode(input));
  const envelope: CryptoEnvelope = {
    v: CRYPTO_ENVELOPE_VERSION,
    alg: 'AES-GCM-256',
    kdf: 'PBKDF2-HMAC-SHA-256',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64Url(salt),
    iv: bytesToBase64Url(iv),
    ciphertext: bytesToBase64Url(new Uint8Array(ciphertext)),
  };
  return JSON.stringify(envelope, null, 2);
}

export async function decryptText(input: string, password: string): Promise<string> {
  if (!password) throw new Error('请输入解密密码。');
  const envelope = parseEnvelope(input);
  try {
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    if (salt.length !== 16 || iv.length !== 12) throw new Error('invalid envelope');
    const key = await deriveAesKey(password, salt);
    const plaintext = await cryptoApi().subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv), tagLength: 128 },
      key,
      toArrayBuffer(base64ToBytes(envelope.ciphertext)),
    );
    return decodeUtf8(new Uint8Array(plaintext));
  } catch {
    throw new Error('无法解密：密码不正确或数据已损坏。');
  }
}
