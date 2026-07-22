import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const readSource = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const appSource = readSource('src/App.tsx');
const toolbarSource = readSource('src/components/Toolbar.tsx');
const tabBarSource = readSource('src/components/TabBar.tsx');

test('toolbar exposes a common-tools action immediately after open-folder', () => {
  assert.match(toolbarSource, /onOpenTools\?: \(\) => void/);
  assert.match(toolbarSource, /function Toolbar\(\{ onOpenFolder, onOpenTools,/);
  assert.match(toolbarSource, /<FolderOpen[\s\S]*?content="常用工具"[\s\S]*?<Blocks/);
  assert.match(toolbarSource, /onClick=\{onOpenTools\}/);
});

test('toolbar and tool tabs share the new tool-collection icon', () => {
  assert.match(toolbarSource, /import \{[^}]*Blocks[^}]*\} from 'lucide-react'/);
  assert.match(tabBarSource, /import \{[^}]*Blocks[^}]*\} from 'lucide-react'/);
  assert.match(tabBarSource, /: Blocks/);
  assert.doesNotMatch(toolbarSource, /\bWrench\b/);
  assert.doesNotMatch(tabBarSource, /\bWrench\b/);
});

test('each toolbar click creates a tool tab until the configured limit', () => {
  assert.match(appSource, /const addToolTab = useEditorStore/);
  assert.match(appSource, /const maxToolTabs = useSettingsStore/);
  assert.match(appSource, /tabs\.filter\(isToolTab\)\.length/);
  assert.match(appSource, /if \(toolTabCount < maxToolTabs\) \{\s*addToolTab\(\);/);
  assert.doesNotMatch(appSource, /find\([^\n]*isToolTab/);
  assert.match(appSource, /onOpenTools=\{handleOpenTools\}/);
});

test('limit prompt supports cancel, force once, and targeted settings', () => {
  assert.match(appSource, /<ToolTabLimitDialog/);
  assert.match(appSource, /count=\{toolTabLimitPrompt\.count\}/);
  assert.match(appSource, /limit=\{toolTabLimitPrompt\.limit\}/);
  assert.match(appSource, /onForceCreate=\{\(\) => \{\s*setToolTabLimitPrompt\(null\);\s*addToolTab\(\);/);
  assert.match(appSource, /openSettings\('ui', 'max-tool-tabs'\)/);
});

test('active tab kind selects the editor or common tools workspace and status bar', () => {
  assert.match(appSource, /isToolTab\(activeTab\)/);
  assert.match(appSource, /<CommonToolsPage tab=\{activeTab\}/);
  assert.match(appSource, /<ToolStatusBar \/>/);
  assert.match(appSource, /<Editor/);
  assert.match(appSource, /<StatusBar \/>/);
});

test('tool-tab context menus omit file-system and rename actions', () => {
  assert.match(tabBarSource, /if \(targetFileTab\) \{/);
  assert.match(tabBarSource, /items\.push\([\s\S]*?在文件系统中打开[\s\S]*?重命名/);
});
