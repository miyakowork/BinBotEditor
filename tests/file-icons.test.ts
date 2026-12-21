import assert from 'node:assert/strict';
import test from 'node:test';
import { getFileIcon, getLanguageIcon } from '../src/utils/fileIcons.ts';
import { languages } from '../src/utils/languages.ts';

test('every language has its own distinct brand icon', () => {
  const icons = languages.map((language) => getLanguageIcon(language.id));
  assert.equal(icons.length, 30);
  assert.equal(new Set(icons.map(({ Icon }) => Icon)).size, languages.length);
  for (const language of languages) {
    const { Icon, color } = getLanguageIcon(language.id);
    assert.match(color, /^#[0-9A-F]{6}$/, language.id);
    assert.match(String(Icon.displayName), /^FileIcon\(/, language.id);
  }
  assert.deepEqual(
    ['javascript', 'typescript', 'python', 'java', 'rust', 'go', 'kotlin', 'nginx', 'dockerfile'].map(
      (id) => getLanguageIcon(id).color,
    ),
    ['#F7DF1E', '#3178C6', '#4B8BBE', '#E76F00', '#CE422B', '#00ADD8', '#7F52FF', '#009639', '#2496ED'],
  );
});

test('file tree resolves each supported extension and special file name to the matching icon', () => {
  for (const language of languages) {
    const sample = language.extensions.length > 0
      ? `sample${language.extensions[0]}`
      : language.id === 'makefile' ? 'Makefile' : 'sample.txt';
    assert.equal(
      getFileIcon(sample).Icon,
      getLanguageIcon(language.id).Icon,
      `${sample} should match ${language.id}`,
    );
  }

  assert.equal(getFileIcon('Dockerfile').Icon, getLanguageIcon('dockerfile').Icon);
  assert.equal(getFileIcon('Dockerfile.dev').Icon, getLanguageIcon('dockerfile').Icon);
  assert.equal(getFileIcon('GNUmakefile').Icon, getLanguageIcon('makefile').Icon);
  assert.equal(getFileIcon('nginx.conf').Icon, getLanguageIcon('nginx').Icon);
  assert.equal(getFileIcon('.env').color, '#ECD53F');
  assert.equal(getFileIcon('.env.local').Icon, getFileIcon('.env').Icon);
  assert.equal(getFileIcon('main.cpp').Icon, getLanguageIcon('cpp').Icon);
  assert.equal(getFileIcon('header.h').Icon, getLanguageIcon('cpp').Icon);
  assert.equal(getFileIcon('logo.svg').Icon, getLanguageIcon('xml').Icon);
  assert.equal(getFileIcon('README.md').Icon, getLanguageIcon('markdown').Icon);
  assert.equal(getFileIcon('config.yaml').Icon, getLanguageIcon('yaml').Icon);
  assert.equal(getFileIcon('query.sql').Icon, getLanguageIcon('sql').Icon);
  assert.equal(getFileIcon('settings.toml').Icon, getLanguageIcon('toml').Icon);
  assert.equal(getFileIcon('patch.diff').Icon, getLanguageIcon('diff').Icon);
  assert.equal(getFileIcon('unknown.xyz').Icon, getFileIcon('no-extension').Icon);
});
