import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const storeSource = readFileSync(
  new URL('../src/store/editorStore.ts', import.meta.url),
  'utf8',
);
const focusButtonSource = readFileSync(
  new URL('../src/components/ui/FocusSafeButton.tsx', import.meta.url),
  'utf8',
);
const tabBarSource = readFileSync(
  new URL('../src/components/TabBar.tsx', import.meta.url),
  'utf8',
);
const appSource = readFileSync(
  new URL('../src/App.tsx', import.meta.url),
  'utf8',
);

test('editor store reorders tabs without changing the active tab and persists real moves', () => {
  assert.match(storeSource, /import \{ reorderTabItems \} from '\.\.\/utils\/tabOrder\.ts';/);
  assert.match(storeSource, /import type \{ TabDropPlacement \} from '\.\.\/utils\/tabOrder\.ts';/);
  assert.match(
    storeSource,
    /reorderTab: \(draggedId: string, targetId: string, placement: TabDropPlacement\) => void;/,
  );

  const action = storeSource.match(
    /reorderTab: \(draggedId, targetId, placement\) => \{[\s\S]*?\n  \},\n\n  closeTab:/,
  )?.[0] ?? '';

  assert.match(action, /const \{ tabs \} = get\(\);/);
  assert.match(action, /const reorderedTabs = reorderTabItems\(tabs, draggedId, targetId, placement\);/);
  assert.match(action, /if \(reorderedTabs === tabs\) return;/);
  assert.match(action, /set\(\{ tabs: reorderedTabs \}\);/);
  assert.match(action, /saveSession\(get\(\)\);/);
  assert.doesNotMatch(action, /activeTabId/);
});

test('focus-safe buttons can defer pointer activation so native dragging does not activate on press', () => {
  assert.match(focusButtonSource, /activationMode\?: 'pointerdown' \| 'pointerup';/);
  assert.match(focusButtonSource, /activationMode = 'pointerdown'/);
  assert.match(
    focusButtonSource,
    /if \(event\.button !== 0 \|\| disabled \|\| event\.defaultPrevented\) return;\s*if \(activationMode === 'pointerup'\) return;/,
  );
  assert.match(focusButtonSource, /const handlePointerUp = \(event: PointerEvent<HTMLButtonElement>\) => \{/);
  assert.match(focusButtonSource, /onPointerUp\?\.\(event\);/);
  assert.match(
    focusButtonSource,
    /if \(activationMode !== 'pointerup' \|\| event\.button !== 0 \|\| disabled \|\| event\.defaultPrevented\) return;/,
  );
  assert.match(focusButtonSource, /onPointerUp=\{handlePointerUp\}/);
  assert.match(focusButtonSource, /if \(event\.detail === 0\) \{\s*onClick\?\.\(event\);/);
});

test('TabBar uses native dragging with midpoint placement and never activates from a drop', () => {
  assert.match(
    tabBarSource,
    /import \{ getTabDropPlacement \} from '\.\.\/utils\/tabOrder';/,
  );
  assert.match(
    tabBarSource,
    /import type \{ TabDropPlacement \} from '\.\.\/utils\/tabOrder';/,
  );
  assert.match(tabBarSource, /const reorderTab = useEditorStore\(\(s\) => s\.reorderTab\);/);
  assert.match(tabBarSource, /const \[draggedTabId, setDraggedTabId\] = useState<string \| null>\(null\);/);
  assert.match(
    tabBarSource,
    /const \[dropTarget, setDropTarget\] = useState<\{ tabId: string; placement: TabDropPlacement \} \| null>\(null\);/,
  );
  assert.match(tabBarSource, /event\.dataTransfer\.effectAllowed = 'move';/);
  assert.match(tabBarSource, /event\.dataTransfer\.setData\('text\/plain', tabId\);/);
  assert.match(tabBarSource, /event\.dataTransfer\.dropEffect = 'move';/);
  assert.match(
    tabBarSource,
    /getTabDropPlacement\(event\.clientX, bounds\.left, bounds\.width\)/,
  );

  const dropHandler = tabBarSource.match(
    /const handleDrop = \([\s\S]*?\n  \};\n\n  const handleRename/,
  )?.[0] ?? '';
  assert.match(dropHandler, /reorderTab\(draggedTabId, targetTabId, placement\);/);
  assert.doesNotMatch(dropHandler, /setActiveTab/);

  assert.match(tabBarSource, /activationMode="pointerup"/);
  assert.match(tabBarSource, /draggable/);
  assert.match(tabBarSource, /onDragStart=\{\(event\) => handleDragStart\(event, tab\.id\)\}/);
  assert.match(tabBarSource, /onDragOver=\{\(event\) => handleDragOver\(event, tab\.id\)\}/);
  assert.match(tabBarSource, /onDragLeave=\{\(event\) => handleDragLeave\(event, tab\.id\)\}/);
  assert.match(tabBarSource, /onDrop=\{\(event\) => handleDrop\(event, tab\.id\)\}/);
  assert.match(tabBarSource, /onDragEnd=\{clearDragState\}/);
  assert.match(tabBarSource, /dropTarget\?\.tabId === tab\.id/);
  assert.match(tabBarSource, /dropTarget\.placement === 'before' \? 'left-0' : 'right-0'/);
  assert.match(tabBarSource, /bg-brand/);
});

test('global file-drop handlers leave internal tab drags untouched', () => {
  const fileDropHandlers = appSource.match(
    /\/\/ ---- File drop handlers ----[\s\S]*?const handleDrop = useCallback\([\s\S]*?\n  \}, \[addTab\]\);/,
  )?.[0] ?? '';

  assert.match(
    fileDropHandlers,
    /const isFileDrag = \(event: React\.DragEvent<HTMLDivElement>\) => event\.dataTransfer\.types\.includes\('Files'\);/,
  );
  assert.equal(
    (fileDropHandlers.match(/if \(!isFileDrag\(e\)\) return;/g) ?? []).length,
    4,
    'drag enter, leave, over, and drop must ignore non-file drags',
  );
});
