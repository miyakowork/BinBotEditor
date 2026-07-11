import { createHash } from 'node:crypto';
import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const KTFMT_VERSION = '0.64';
const JAR_NAME = `ktfmt-${KTFMT_VERSION}-with-dependencies.jar`;
const MAVEN_BASE = `https://repo1.maven.org/maven2/com/facebook/ktfmt/${KTFMT_VERSION}`;
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');
const RESOURCE_DIR = path.join(
  PROJECT_ROOT,
  'src-tauri',
  'resources',
  'formatters',
  'ktfmt',
);
const JAR_PATH = path.join(RESOURCE_DIR, JAR_NAME);
const RUNTIME_PATH = path.join(RESOURCE_DIR, 'jre');
const MANIFEST_PATH = path.join(RESOURCE_DIR, 'manifest.json');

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

async function installVerifiedJar() {
  const temporaryJar = path.join(
    RESOURCE_DIR,
    `.${JAR_NAME}.${process.pid}.download`,
  );
  try {
    const [jarBytes, publishedDigestBytes] = await Promise.all([
      download(`${MAVEN_BASE}/${JAR_NAME}`),
      download(`${MAVEN_BASE}/${JAR_NAME}.sha1`),
    ]);
    const publishedDigest = publishedDigestBytes.toString('utf8').trim().toLowerCase();
    if (!/^[a-f0-9]{40}$/.test(publishedDigest)) {
      fail(`Maven Central returned an invalid SHA-1 for ${JAR_NAME}`);
    }
    const actualDigest = createHash('sha1').update(jarBytes).digest('hex');
    if (actualDigest !== publishedDigest) {
      fail(
        `SHA-1 mismatch for ${JAR_NAME}: expected ${publishedDigest}, received ${actualDigest}`,
      );
    }
    await writeFile(temporaryJar, jarBytes, { flag: 'wx' });
    await rename(temporaryJar, JAR_PATH);
    return actualDigest;
  } finally {
    await rm(temporaryJar, { force: true });
  }
}

function requiredModules(jdeps, jarPath) {
  const output = run(jdeps, [
    '--print-module-deps',
    '--ignore-missing-deps',
    '--multi-release',
    '17',
    jarPath,
  ]);
  const modules = [...new Set(output.split(',').map((module) => module.trim()).filter(Boolean))]
    .sort();
  if (modules.length === 0) {
    fail('jdeps did not report any Java runtime modules for ktfmt');
  }
  return modules;
}

async function prepare() {
  const javaHome = resolveJavaHome();
  const jdeps = path.join(javaHome, 'bin', process.platform === 'win32' ? 'jdeps.exe' : 'jdeps');
  const jlink = path.join(javaHome, 'bin', process.platform === 'win32' ? 'jlink.exe' : 'jlink');
  for (const tool of [jdeps, jlink]) {
    if (!(await exists(tool))) {
      fail(`Required Java tool is absent: ${tool}`);
    }
  }

  await mkdir(RESOURCE_DIR, { recursive: true });
  const jarWasCached = await exists(JAR_PATH);
  const digest = jarWasCached ? await sha1(JAR_PATH) : await installVerifiedJar();
  const modules = requiredModules(jdeps, JAR_PATH);
  const expectedManifest = {
    version: KTFMT_VERSION,
    jarSha1: digest,
    architecture: process.arch,
    modules,
  };

  const manifestExists = await exists(MANIFEST_PATH);
  const runtimeJava = path.join(
    RUNTIME_PATH,
    'bin',
    process.platform === 'win32' ? 'java.exe' : 'java',
  );
  if (jarWasCached || manifestExists) {
    let manifest;
    try {
      manifest = JSON.parse(await readFile(MANIFEST_PATH, 'utf8'));
    } catch (error) {
      fail(`Cached ktfmt manifest is absent or invalid: ${error.message}`);
    }
    if (
      JSON.stringify(manifest) !== JSON.stringify(expectedManifest)
      || !(await exists(runtimeJava))
    ) {
      fail('Cached ktfmt resources do not match manifest.json');
    }
    console.log(`ktfmt ${KTFMT_VERSION} resources are already prepared for ${process.arch}`);
    return;
  }

  const temporaryRuntime = path.join(RESOURCE_DIR, `.jre.${process.pid}.tmp`);
  try {
    await rm(temporaryRuntime, { recursive: true, force: true });
    run(jlink, [
      '--strip-debug',
      '--no-header-files',
      '--no-man-pages',
      '--add-modules',
      modules.join(','),
      '--output',
      temporaryRuntime,
    ]);
    await rename(temporaryRuntime, RUNTIME_PATH);
    await writeFile(MANIFEST_PATH, `${JSON.stringify(expectedManifest, null, 2)}\n`, {
      flag: 'wx',
    });
  } finally {
    await rm(temporaryRuntime, { recursive: true, force: true });
  }

  console.log(`Prepared ktfmt ${KTFMT_VERSION} resources for ${process.arch}`);
}

prepare().catch((error) => {
  console.error(`prepare:ktfmt failed: ${error.message}`);
  process.exitCode = 1;
});
