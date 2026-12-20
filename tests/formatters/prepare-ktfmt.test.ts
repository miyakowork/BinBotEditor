import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { jarDigestMatches } from '../../scripts/prepare-ktfmt.mjs';

const prepareSource = readFileSync(
  new URL('../../scripts/prepare-ktfmt.mjs', import.meta.url),
  'utf8',
);

test('pins the ktfmt jar digest so the cached formatter can be verified offline', () => {
  assert.match(prepareSource, /const KTFMT_JAR_SHA1 = '[a-f0-9]{40}';/);
  assert.doesNotMatch(prepareSource, /\.sha1`/);
  assert.equal(jarDigestMatches('abc123', 'abc123'), true);
  assert.equal(jarDigestMatches('tampered', 'abc123'), false);
});

test('only bundles the platform-independent jar and uses system Java at runtime', () => {
  assert.doesNotMatch(prepareSource, /jlink/);
  assert.doesNotMatch(prepareSource, /jdeps/);
  assert.doesNotMatch(prepareSource, /process\.env\.JAVA_HOME|resolveJavaHome/);
  assert.doesNotMatch(prepareSource, /runtimeJava/);
  assert.match(prepareSource, /removeLegacyRuntime/);
  assert.match(prepareSource, /rm\(path\.join\(RESOURCE_DIR, 'jre'\)/);
});
