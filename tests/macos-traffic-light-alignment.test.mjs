import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const toolbarSource = readFileSync(
  new URL('../src/components/Toolbar.tsx', import.meta.url),
  'utf8',
);
const windowSource = readFileSync(
  new URL('../src-tauri/src/lib.rs', import.meta.url),
  'utf8',
);

test('macOS traffic lights share the 44px toolbar center line', () => {
  assert.match(toolbarSource, /className="[^"]*items-center[^"]*h-11[^"]*"/);
  assert.match(windowSource, /const MACOS_TOOLBAR_CENTER_Y: f64 = 22\.0;/);
  assert.match(windowSource, /const MACOS_TRAFFIC_LIGHT_X: f64 = 14\.0;/);
  assert.match(
    windowSource,
    /\.title_bar_style\(TitleBarStyle::Overlay\)[\s\S]*?\.traffic_light_position\(tauri::LogicalPosition::new\(\s*MACOS_TRAFFIC_LIGHT_X,\s*MACOS_TOOLBAR_CENTER_Y,\s*\)\)/,
  );
});
