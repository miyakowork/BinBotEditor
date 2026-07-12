import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const contextMenuSource = readFileSync(
  new URL('../src/components/ContextMenu.tsx', import.meta.url),
  'utf8',
);

test('context menu portals fixed positioning to the viewport body', () => {
  assert.match(
    contextMenuSource,
    /import \{ createPortal \} from 'react-dom'/,
  );
  assert.match(
    contextMenuSource,
    /return createPortal\([\s\S]*?document\.body[\s\S]*?\);/,
  );
});
