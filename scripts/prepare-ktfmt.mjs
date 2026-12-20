import { createHash } from 'node:crypto';
import {
  access,
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const KTFMT_VERSION = '0.64';
const KTFMT_JAR_SHA1 = 'fb55016d1e328fa7523a15585a37806dfaa8992e';
const JAR_NAME = `ktfmt-${KTFMT_VERSION}-with-dependencies.jar`;
const MAVEN_BASE = `https://repo1.maven.org/maven2/com/facebook/ktfmt/${KTFMT_VERSION}`;
const SCRIPT_PATH = fileURLToPath(import.meta.url);
const PROJECT_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
const FORMATTERS_DIR = path.join(
  PROJECT_ROOT,
  'src-tauri',
  'resources',
  'formatters',
);
const RESOURCE_DIR = path.join(FORMATTERS_DIR, 'ktfmt');
const SMOKE_INPUT = 'class A{val x=1}';
const SMOKE_OUTPUT = 'class A {\n    val x = 1\n}\n';

function fail(message) {
  throw new Error(message);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  });
  if (result.error) {
    fail(`Unable to run ${command}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const diagnostics = (result.stderr || result.stdout || '').trim();
    fail(`${command} failed${diagnostics ? `: ${diagnostics}` : ''}`);
  }
  return result.stdout.trim();
}

async function exists(target) {
  try {
    await access(target, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function resolveJavaHome() {
  if (process.env.JAVA_HOME) {
    return path.resolve(process.env.JAVA_HOME);
  }
  if (process.platform === 'darwin') {
    return run('/usr/libexec/java_home', []);
  }
  fail('JAVA_HOME is required to prepare the bundled Kotlin formatter runtime');
}

async function sha1(target) {
  return createHash('sha1').update(await readFile(target)).digest('hex');
}

async function download(url) {
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok) {
    fail(`Download failed (${response.status} ${response.statusText}): ${url}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

function requiredModules(jdeps, jarPath) {
  const output = run(jdeps, [
    '--print-module-deps',
    '--ignore-missing-deps',
    '--multi-release',
    '17',
    jarPath,
  ]);
  const modules = [
    ...new Set(output.split(',').map((module) => module.trim()).filter(Boolean)),
  ].sort();
  if (modules.length === 0) {
    fail('jdeps did not report any Java runtime modules for ktfmt');
  }
  return modules;
}

function manifestFor(jarSha1, modules) {
  return {
    version: KTFMT_VERSION,
    jarSha1,
    architecture: process.arch,
    modules,
  };
}

export function cacheNeedsRebuild({
  manifest,
  expectedManifest,
  actualJarSha1,
  publishedJarSha1,
  runtimeFilesPresent,
  javaVersionOk,
  smokeFormatOk,
  resourceTreePackagable,
}) {
  return (
    JSON.stringify(manifest) !== JSON.stringify(expectedManifest)
    || actualJarSha1 !== publishedJarSha1
    || expectedManifest.jarSha1 !== publishedJarSha1
    || !runtimeFilesPresent
    || !javaVersionOk
    || !smokeFormatOk
    || !resourceTreePackagable
  );
}

export async function normalizeResourceTree(target) {
  const metadata = await lstat(target);
  if (metadata.isSymbolicLink()) {
    const followed = await stat(target);
    const contents = await readFile(target);
    await unlink(target);
    await writeFile(target, contents, { mode: (followed.mode & 0o777) | 0o200 });
    return;
  }
  if (metadata.isDirectory()) {
    const dirBits = process.platform === 'win32' ? 0o200 : 0o300;
    await chmod(target, (metadata.mode & 0o777) | dirBits);
    for (const entry of await readdir(target)) {
      await normalizeResourceTree(path.join(target, entry));
    }
    return;
  }
  if (metadata.isFile()) {
    await chmod(target, (metadata.mode & 0o777) | 0o200);
  }
}

async function resourceTreeIsPackagable(target) {
  let metadata;
  try {
    metadata = await lstat(target);
  } catch {
    return false;
  }
  if (metadata.isSymbolicLink()) {
    return false;
  }
  if (metadata.isDirectory()) {
    const dirBits = process.platform === 'win32' ? 0o200 : 0o300;
    if ((metadata.mode & dirBits) !== dirBits) {
      return false;
    }
    for (const entry of await readdir(target)) {
      if (!(await resourceTreeIsPackagable(path.join(target, entry)))) {
        return false;
      }
    }
    return true;
  }
  return !metadata.isFile() || (metadata.mode & 0o200) === 0o200;
}

function pathsFor(resourceDir) {
  const runtimeJava = path.join(
    resourceDir,
    'jre',
    'bin',
    process.platform === 'win32' ? 'java.exe' : 'java',
  );
  return {
    jar: path.join(resourceDir, JAR_NAME),
    manifest: path.join(resourceDir, 'manifest.json'),
    runtimeJava,
    runtimeRelease: path.join(resourceDir, 'jre', 'release'),
  };
}

async function smokeFormat(runtimeJava, jar) {
  const smokeDir = await mkdtemp(path.join(os.tmpdir(), 'binbot-ktfmt-smoke-'));
  const input = path.join(smokeDir, 'Smoke.kt');
  try {
    await writeFile(input, SMOKE_INPUT);
    run(runtimeJava, ['-jar', jar, '--kotlinlang-style', input]);
    // Windows JVM output may use CRLF; compare normalized line endings so the
    // smoke gate verifies formatting rather than the host line separator.
    const formatted = (await readFile(input, 'utf8')).replace(/\r\n/g, '\n');
    if (formatted !== SMOKE_OUTPUT) {
      throw new Error(`unexpected smoke output: ${JSON.stringify(formatted.slice(0, 120))}`);
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    await rm(smokeDir, { recursive: true, force: true });
  }
}

async function cacheValidationIssues(resourceDir, digest, jdeps) {
  const issues = [];
  const paths = pathsFor(resourceDir);
  const runtimeFilesPresent =
    (await exists(paths.jar))
    && (await exists(paths.manifest))
    && (await exists(paths.runtimeJava))
    && (await exists(paths.runtimeRelease));
  if (!runtimeFilesPresent) {
    issues.push('runtime files are missing');
    return issues;
  }

  let manifest;
  let actualJarSha1;
  try {
    manifest = JSON.parse(await readFile(paths.manifest, 'utf8'));
    actualJarSha1 = await sha1(paths.jar);
  } catch (error) {
    issues.push(`manifest or jar is unreadable: ${error instanceof Error ? error.message : error}`);
    return issues;
  }
  if (actualJarSha1 !== digest) {
    issues.push('jar SHA-1 mismatch');
  }

  let modules = null;
  try {
    modules = requiredModules(jdeps, paths.jar);
  } catch (error) {
    issues.push(`jdeps failed: ${error instanceof Error ? error.message : error}`);
  }
  const expectedManifest = modules ? manifestFor(digest, modules) : null;
  const javaVersionOk = spawnSync(paths.runtimeJava, ['-version'], {
    stdio: 'ignore',
  }).status === 0;
  if (!javaVersionOk) {
    issues.push('bundled java -version failed');
  }
  let smokeFormatOk = false;
  if (javaVersionOk) {
    const smoke = await smokeFormat(paths.runtimeJava, paths.jar);
    smokeFormatOk = smoke.ok;
    if (!smoke.ok) {
      issues.push(`smoke format failed: ${smoke.error}`);
    }
  }
  const resourceTreePackagable = await resourceTreeIsPackagable(resourceDir);
  if (!resourceTreePackagable) {
    issues.push('resource tree is not packagable');
  }
  const needsRebuild = cacheNeedsRebuild({
    manifest,
    expectedManifest,
    actualJarSha1,
    publishedJarSha1: digest,
    runtimeFilesPresent,
    javaVersionOk,
    smokeFormatOk,
    resourceTreePackagable,
  });
  if (needsRebuild && expectedManifest && JSON.stringify(manifest) !== JSON.stringify(expectedManifest)) {
    issues.push(`manifest mismatch: ${JSON.stringify(manifest)} != ${JSON.stringify(expectedManifest)}`);
  }
  return issues;
}

async function cacheIsValid(resourceDir, digest, jdeps) {
  return (await cacheValidationIssues(resourceDir, digest, jdeps)).length === 0;
}

async function buildCandidate(candidateDir, digest, jdeps, jlink) {
  const paths = pathsFor(candidateDir);
  const jarBytes = await download(`${MAVEN_BASE}/${JAR_NAME}`);
  const downloadedDigest = createHash('sha1').update(jarBytes).digest('hex');
  if (downloadedDigest !== digest) {
    fail(
      `SHA-1 mismatch for ${JAR_NAME}: expected ${digest}, received ${downloadedDigest}`,
    );
  }
  await writeFile(paths.jar, jarBytes, { flag: 'wx' });

  const modules = requiredModules(jdeps, paths.jar);
  run(jlink, [
    '--strip-debug',
    '--no-header-files',
    '--no-man-pages',
    '--add-modules',
    modules.join(','),
    '--output',
    path.join(candidateDir, 'jre'),
  ]);
  await writeFile(
    paths.manifest,
    `${JSON.stringify(manifestFor(digest, modules), null, 2)}\n`,
    { flag: 'wx' },
  );
  // jlink legal notices are not needed by the offline runtime, and its
  // read-only linked files cannot be copied repeatedly by Tauri on macOS.
  await rm(path.join(candidateDir, 'jre', 'legal'), {
    recursive: true,
    force: true,
  });
  await normalizeResourceTree(candidateDir);

  const issues = await cacheValidationIssues(candidateDir, digest, jdeps);
  if (issues.length > 0) {
    fail(`Generated ktfmt candidate failed runtime validation: ${issues.join('; ')}`);
  }
}

async function replaceCache(candidateDir) {
  const backupDir = path.join(
    FORMATTERS_DIR,
    `.ktfmt-backup-${process.pid}-${Date.now()}`,
  );
  const hadExistingCache = await exists(RESOURCE_DIR);
  if (hadExistingCache) {
    await rename(RESOURCE_DIR, backupDir);
  }
  try {
    await rename(candidateDir, RESOURCE_DIR);
  } catch (error) {
    if (hadExistingCache && await exists(backupDir)) {
      await rename(backupDir, RESOURCE_DIR);
    }
    throw error;
  }
  if (hadExistingCache) {
    await rm(backupDir, { recursive: true, force: true });
  }
}

async function prepare() {
  const javaHome = resolveJavaHome();
  const executable = (name) => path.join(
    javaHome,
    'bin',
    process.platform === 'win32' ? `${name}.exe` : name,
  );
  const jdeps = executable('jdeps');
  const jlink = executable('jlink');
  for (const tool of [jdeps, jlink]) {
    if (!(await exists(tool))) {
      fail(`Required Java tool is absent: ${tool}`);
    }
  }

  await mkdir(FORMATTERS_DIR, { recursive: true });
  const digest = KTFMT_JAR_SHA1;
  if (await cacheIsValid(RESOURCE_DIR, digest, jdeps)) {
    console.log(`ktfmt ${KTFMT_VERSION} resources are verified for ${process.arch}`);
    return;
  }

  const candidateDir = await mkdtemp(path.join(FORMATTERS_DIR, '.ktfmt-candidate-'));
  let installed = false;
  try {
    await buildCandidate(candidateDir, digest, jdeps, jlink);
    await replaceCache(candidateDir);
    installed = true;
  } finally {
    if (!installed) {
      await rm(candidateDir, { recursive: true, force: true });
    }
  }
  console.log(`Prepared and verified ktfmt ${KTFMT_VERSION} resources for ${process.arch}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) {
  prepare().catch((error) => {
    console.error(`prepare:ktfmt failed: ${error.message}`);
    process.exitCode = 1;
  });
}
