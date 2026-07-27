import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CRYPTO_ENVELOPE_VERSION,
  PBKDF2_ITERATIONS,
  decryptText,
  digestText,
  encryptText,
  transformText,
} from '../src/tools/cryptoTools.ts';

test('encodes and decodes UTF-8 text without treating encodings as encryption', () => {
  const input = 'BinBot 中文 + /?';
  const base64 = transformText(input, 'encode', 'base64');
  assert.equal(base64, 'QmluQm90IOS4reaWhyArIC8/');
  assert.equal(transformText(base64, 'decode', 'base64'), input);
  assert.equal(transformText(transformText(input, 'encode', 'base64url'), 'decode', 'base64url'), input);
  assert.equal(transformText(transformText(input, 'encode', 'hex'), 'decode', 'hex'), input);
  assert.equal(transformText(transformText(input, 'encode', 'url'), 'decode', 'url'), input);
  assert.throws(() => transformText('not hex', 'decode', 'hex'), /无效的 Hex/);
});

test('calculates SHA-2 digests as lowercase hexadecimal', async () => {
  assert.equal(
    await digestText('abc', 'SHA-256'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
  assert.equal((await digestText('abc', 'SHA-512')).length, 128);
});

test('encrypts with a versioned AES-GCM envelope and decrypts only with the same password', async () => {
  const plaintext = 'only in memory: 密文测试';
  const password = 'correct horse battery staple';
  const encrypted = await encryptText(plaintext, password);
  const envelope = JSON.parse(encrypted);

  assert.equal(envelope.v, CRYPTO_ENVELOPE_VERSION);
  assert.equal(envelope.alg, 'AES-GCM-256');
  assert.equal(envelope.kdf, 'PBKDF2-HMAC-SHA-256');
  assert.equal(envelope.iterations, PBKDF2_ITERATIONS);
  assert.doesNotMatch(encrypted, /only in memory|密文测试|correct horse/);
  assert.equal(await decryptText(encrypted, password), plaintext);
  await assert.rejects(decryptText(encrypted, 'wrong password'), /无法解密：密码不正确或数据已损坏/);
});

test('rejects unsupported envelopes before attempting a decrypt', async () => {
  await assert.rejects(
    decryptText('{"v":2,"alg":"AES-GCM-256"}', 'password'),
    /不支持的密文格式/,
  );
});
