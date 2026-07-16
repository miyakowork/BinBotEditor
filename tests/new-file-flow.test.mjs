import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const dialogSource = readFileSync(
  new URL('../src/components/NewFileDialog.tsx', import.meta.url),
  'utf8',
);

test('all explicit new-file actions open an unsaved extensionless tab without a dialog', () => {
  const newFileHandler = appSource.match(
    /const handleNewFile = [\s\S]*?\n  };/,
  )?.[0] ?? '';

  assert.match(appSource, /import \{ createUntitledName \} from '\.\/utils\/untitledName';/);
  assert.match(
    newFileHandler,
    /addTab\(\{ name: createUntitledName\(\), path: null, content: '', language: 'plaintext' \}\)/,
  );
  assert.doesNotMatch(newFileHandler, /setPendingNewFileSave|prepareDefaultFolder|createFile/);
});

test('first save of an untitled tab opens the app NewFileDialog instead of the system save dialog', () => {
  const saveFileHandler = appSource.match(
    /const handleSaveFile = async \(\) => \{[\s\S]*?\n  \};/,
  )?.[0] ?? '';

  assert.match(
    saveFileHandler,
    /const defaultDir = useEditorStore\.getState\(\)\.folderPath \?\? await prepareDefaultFolder\(\);[\s\S]*?setPendingNewFileSave\(\{ tabId: tab\.id, defaultDir \}\)/,
  );
  assert.doesNotMatch(saveFileHandler, /handleSaveAs|pickFileToSave/);
  assert.match(appSource, /import NewFileDialog from '\.\/components\/NewFileDialog';/);
  assert.match(
    appSource,
    /pendingNewFileSave && pendingNewFileSaveTab && \([\s\S]*?<NewFileDialog[\s\S]*?onConfirm=\{handleNewFileSaveConfirm\}/,
  );
  assert.match(
    appSource,
    /const handleNewFileSaveConfirm = async[\s\S]*?pathMutationCoordinator\.create\(path, \(currentPath\) => createFile\(currentPath, tab\.content\)\)[\s\S]*?markSaved\(tab\.id, path\)/,
  );
});

test('duplicate create failures stay visible in the new-file dialog for retry', () => {
  assert.match(
    appSource,
    /catch \(err\) \{[\s\S]*?Failed to save new file[\s\S]*?includes\('文件已存在'\)[\s\S]*?throw new Error\('同名文件已存在，请修改文件名后重试。'\)/,
  );
  assert.match(dialogSource, /onConfirm: \(name: string, language: string, dir: string \| null\) => Promise<void>/);
  assert.match(dialogSource, /const \[submitError, setSubmitError\] = useState<string \| null>\(null\)/);
  assert.match(dialogSource, /const \[submitting, setSubmitting\] = useState\(false\)/);
  assert.match(
    dialogSource,
    /const handleSubmit = async \(\) => \{[\s\S]*?await onConfirm\(name, selectedLang, targetDir\)[\s\S]*?catch \(error\)[\s\S]*?setSubmitError/,
  );
  assert.match(dialogSource, /<p[\s\S]*?role="alert"[\s\S]*?>\s*\{submitError\}\s*<\/p>/);
  assert.match(
    dialogSource,
    /submitting \? '正在创建…' : isGenerating \? '等待 AI 命名…' : '创建'/,
  );
});
