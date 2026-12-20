import { createHash } from 'node:crypto';
import {
  access,
  mkdir,
  readFile,
  rename,
  rm,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import path from 'node:path';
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
const JAR_PATH = path.join(RESOURCE_DIR, JAR_NAME);

function fail(message) {
  throw new Error(message);
}

async function exists(target) {
  try {
    await access(target, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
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

/** 校验已缓存的 ktfmt jar 与锁定摘要是否一致。 */
export function jarDigestMatches(actualJarSha1, publishedJarSha1 = KTFMT_JAR_SHA1) {
  return actualJarSha1 === publishedJarSha1;
}

/**
 * 移除旧版本随安装包内置的 JRE 与 manifest。
 * Kotlin 格式化改用系统 Java 运行时，安装包只保留平台无关的 jar。
 */
async function removeLegacyRuntime() {
  await rm(path.join(RESOURCE_DIR, 'jre'), { recursive: true, force: true });
  await rm(path.join(RESOURCE_DIR, 'manifest.json'), { force: true });
}

async function prepare() {
  await mkdir(FORMATTERS_DIR, { recursive: true });

  if (await exists(JAR_PATH)) {
    const digest = await sha1(JAR_PATH);
    if (jarDigestMatches(digest)) {
      await removeLegacyRuntime();
      console.log(`ktfmt ${KTFMT_VERSION} jar is verified (system Java is used at runtime)`);
      return;
    }
    await unlink(JAR_PATH);
  }

  const jarBytes = await download(`${MAVEN_BASE}/${JAR_NAME}`);
  const downloadedDigest = createHash('sha1').update(jarBytes).digest('hex');
  if (!jarDigestMatches(downloadedDigest)) {
    fail(
      `SHA-1 mismatch for ${JAR_NAME}: expected ${KTFMT_JAR_SHA1}, received ${downloadedDigest}`,
    );
  }
  const temporaryPath = `${JAR_PATH}.tmp-${process.pid}`;
  await writeFile(temporaryPath, jarBytes);
  await rename(temporaryPath, JAR_PATH);
  await removeLegacyRuntime();
  console.log(`Prepared and verified ktfmt ${KTFMT_VERSION} jar (system Java is used at runtime)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === SCRIPT_PATH) {
  prepare().catch((error) => {
    console.error(`prepare:ktfmt failed: ${error.message}`);
    process.exitCode = 1;
  });
}
