import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGeneratedFileName,
  clampFilenameMaxChars,
  conflictCandidate,
  normalizeGeneratedBaseName,
  sampleFilenameContent,
} from '../../src/ai/filename.ts';

test('samples only the first N Unicode characters', () => {
  assert.equal(sampleFilenameContent('甲乙丙丁tail', 3), '甲乙丙');
});

test('clamps the character setting', () => {
  assert.equal(clampFilenameMaxChars(undefined), 1024);
  assert.equal(clampFilenameMaxChars(1), 128);
  assert.equal(clampFilenameMaxChars(99999), 16384);
});

test('normalizes by language and rejects empty output', () => {
  assert.equal(normalizeGeneratedBaseName('User Service.java', 'java'), 'UserService');
  assert.equal(normalizeGeneratedBaseName('user service', 'python'), 'user_service');
  assert.equal(normalizeGeneratedBaseName('../', 'markdown'), null);
});

test('preserves the current extension and increments conflicts', () => {
  assert.equal(buildGeneratedFileName('user_service.py', 'untitled.py'), 'user_service.py');
  assert.equal(conflictCandidate('user_service.py', 2), 'user_service-2.py');
});

test('reserves basename space for the conflict suffix', () => {
  const base = 'a'.repeat(80);
  assert.equal(conflictCandidate(`${base}.ts`, 2), `${'a'.repeat(78)}-2.ts`);
});
