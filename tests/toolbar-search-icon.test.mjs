import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const toolbarSource = readFileSync(
  new URL('../src/components/Toolbar.tsx', import.meta.url),
  'utf8',
);

test('right toolbar uses a plain magnifying-glass search icon', () => {
  assert.match(toolbarSource, /import \{[^}]*\bSearch\b[^}]*\} from 'lucide-react';/);
  assert.match(toolbarSource, /<Search className="w-3\.5 h-3\.5" \/>/);
  assert.doesNotMatch(toolbarSource, /\bFileSearch\b/);
});
