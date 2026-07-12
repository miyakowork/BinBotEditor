import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { cacheNeedsRebuild } from '../../scripts/prepare-ktfmt.mjs';

const prepareSource = readFileSync(
  new URL('../../scripts/prepare-ktfmt.mjs', import.meta.url),
  'utf8',
);

const expectedManifest = {
  version: '0.64',
  jarSha1: 'abc123',
  architecture: 'arm64',
  modules: ['java.base'],
};

const validCache = {
  manifest: expectedManifest,
  expectedManifest,
  actualJarSha1: 'abc123',
  publishedJarSha1: 'abc123',
  runtimeFilesPresent: true,
  javaVersionOk: true,
  smokeFormatOk: true,
  resourceTreePackagable: true,
};

test('accepts a cache only after digest, runtime, Java, and ktfmt checks pass', () => {
  assert.equal(cacheNeedsRebuild(validCache), false);
});

test('pins the ktfmt digest so valid cached resources can be verified offline', () => {
  assert.match(
    prepareSource,
    /const KTFMT_JAR_SHA1 = '[a-f0-9]{40}';/,
  );
  assert.doesNotMatch(prepareSource, /\.sha1`/);
});

test('rebuilds corrupt or incomplete caches instead of trusting the manifest', () => {
  assert.equal(
    cacheNeedsRebuild({ ...validCache, actualJarSha1: 'tampered' }),
    true,
  );
  assert.equal(
    cacheNeedsRebuild({ ...validCache, publishedJarSha1: 'different' }),
    true,
  );
  assert.equal(
    cacheNeedsRebuild({ ...validCache, runtimeFilesPresent: false }),
    true,
  );
  assert.equal(
    cacheNeedsRebuild({ ...validCache, resourceTreePackagable: false }),
    true,
  );
  assert.equal(
    cacheNeedsRebuild({ ...validCache, smokeFormatOk: false }),
    true,
  );
  assert.equal(
    cacheNeedsRebuild({
      ...validCache,
      manifest: { ...expectedManifest, architecture: 'x64' },
    }),
    true,
  );
  assert.equal(cacheNeedsRebuild({ ...validCache, manifest: null }), true);
});
