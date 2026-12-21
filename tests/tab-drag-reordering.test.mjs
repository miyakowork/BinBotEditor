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

test('editor store reorders open files without changing the active tab', () => {
  assert.match(storeSource, /import \{ reorderTabItems \} from '\.\.\/utils\/tabOrder\.ts';/);
  assert.match(storeSource, /import type \{ TabDropPlacement \} from '\.\.\/utils\/tabOrder\.ts';/);
  assert.match(
    storeSource,
    /reorderTab: \(draggedId: string, targetId: string, placement: TabDropPlacement\) => void;/,
  );

  const action = storeSource.match(
    /reorderTab: \(draggedId, targetId, placement\) => \{[\s\S]*?\n  \},\n\n  closeTab:/,
  )?.[0] ?? '';

  assert.match(action, /reorderTabItems\(tabs, draggedId, targetId, placement\)/);
  assert.match(action, /if \(\w+ === tabs\) return;/);
  assert.match(action, /set\(\{ tabs: \w+ \}\);/);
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

test('TabBar drags with a following ghost and live gap on captured pointer events', () => {
  assert.match(
    tabBarSource,
    /import \{[\s\S]*?getInitialTabGapIndex,[\s\S]*?getTabGapIndex,[\s\S]*?hasExceededTabDragThreshold,[\s\S]*?resolveTabGapDrop,[\s\S]*?\} from '\.\.\/utils\/tabOrder';/,
  );
  assert.match(tabBarSource, /const reorderTab = useEditorStore\(\(s\) => s\.reorderTab\);/);
  assert.match(tabBarSource, /const pointerDragRef = useRef<TabPointerDrag \| null>\(null\);/);
  assert.match(tabBarSource, /const \[dragVisual, setDragVisual\] = useState<TabDragVisual \| null>\(null\);/);
  assert.match(tabBarSource, /event\.currentTarget\.setPointerCapture\(event\.pointerId\);/);
  assert.match(tabBarSource, /tabBarRef\.current\?\.setPointerCapture\(event\.pointerId\);/);
  assert.match(tabBarSource, /hasExceededTabDragThreshold\(/);
  assert.match(tabBarSource, /data-tab-id=\{tab\.id\}/);
  assert.match(tabBarSource, /data-tab-gap/);
  assert.match(tabBarSource, /data-tab-ghost/);
  assert.match(tabBarSource, /translate3d\(\$\{x\}px, \$\{y\}px, 0\)/);
  assert.match(tabBarSource, /onPointerMove=\{handlePointerMove\}/);
  assert.match(tabBarSource, /onPointerUp=\{handlePointerUp\}/);
  assert.match(tabBarSource, /onPointerCancel=\{handlePointerCancel\}/);
  assert.match(tabBarSource, /onPointerDown=\{\(event\) => handlePointerDown\(event, tab\.id\)\}/);
  assert.match(tabBarSource, /activationMode="pointerup"/);
  assert.match(tabBarSource, /event\.key !== 'Escape'/);
  assert.match(tabBarSource, /requestAnimationFrame\(step\)/);
  assert.match(tabBarSource, /element\.animate\(/);
  assert.match(tabBarSource, /prefers-reduced-motion: reduce/);

  const pointerUpHandler = tabBarSource.match(
    /const handlePointerUp = \([\s\S]*?\n  \};\n\n  const handlePointerCancel/,
  )?.[0] ?? '';
  assert.match(pointerUpHandler, /event\.preventDefault\(\);/);
  assert.match(pointerUpHandler, /resolveTabGapDrop\(/);
  assert.match(pointerUpHandler, /reorderTab\(/);
  assert.doesNotMatch(pointerUpHandler, /setActiveTab/);

  assert.doesNotMatch(tabBarSource, /^\s+draggable(?:=|\s)/m);
  assert.doesNotMatch(tabBarSource, /onDragStart|onDragOver|onDragLeave|onDragEnd|dataTransfer/);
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
