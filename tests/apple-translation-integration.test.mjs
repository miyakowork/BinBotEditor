import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const frontendClient = readFileSync('src/tools/appleTranslation.ts', 'utf8');
const translationTool = readFileSync('src/components/TranslationTool.tsx', 'utf8');
const toolbar = readFileSync('src/components/CommonToolsToolbar.tsx', 'utf8');
const rustBridge = readFileSync('src-tauri/src/translation.rs', 'utf8');
const swiftBridge = readFileSync('src-tauri/native/TranslationBridge.swift', 'utf8');
const rustApp = readFileSync('src-tauri/src/lib.rs', 'utf8');
const buildScript = readFileSync('src-tauri/build.rs', 'utf8');

test('translation tool calls only the dedicated local Tauri commands', () => {
  assert.match(frontendClient, /invoke<TranslationCapability>\('translation_capability'\)/);
  assert.match(frontendClient, /invoke<TranslationLanguage\[]>\('translation_languages'\)/);
  assert.match(frontendClient, /invoke<AppleTranslationResult>\('translation_translate'/);
  assert.doesNotMatch(frontendClient, /fetch\(|XMLHttpRequest|https?:\/\//);
});

test('translation workspace exposes language selection and memory-only text actions', () => {
  assert.match(toolbar, /id: 'translation'/);
  assert.match(translationTool, /label: '自动检测'/);
  assert.match(translationTool, /ariaLabel="源语言"/);
  assert.match(translationTool, /ariaLabel="目标语言"/);
  assert.match(translationTool, /translationInput/);
  assert.match(translationTool, /translationOutput/);
  assert.match(translationTool, /event\.metaKey \|\| event\.ctrlKey/);
  assert.match(translationTool, /设备端处理/);
  assert.match(translationTool, /模型由系统管理/);
});

test('native bridge is attached to the Tauri window and registered as commands', () => {
  assert.match(rustApp, /translation::attach_to_window\(native_window\)/);
  assert.match(rustApp, /translation::translation_capability/);
  assert.match(rustApp, /translation::translation_languages/);
  assert.match(rustApp, /translation::translation_translate/);
  assert.match(rustBridge, /recv_timeout\(Duration::from_secs\(180\)\)/);
});

test('Swift bridge anchors TranslationSession to a click-through SwiftUI host', () => {
  assert.match(swiftBridge, /override func hitTest\(_ point: NSPoint\) -> NSView\? \{\s*nil/s);
  assert.match(swiftBridge, /\.translationTask\(model\.configuration\)/);
  assert.match(swiftBridge, /session\.translate\(request\.text\)/);
  assert.match(swiftBridge, /LanguageAvailability\(\)/);
  assert.match(swiftBridge, /guard #available\(macOS 15\.0, \*\)/);
});

test('release builds compile and link the Swift bridge without bundling a model', () => {
  assert.match(buildScript, /native\/TranslationBridge\.swift/);
  assert.match(buildScript, /-emit-object/);
  assert.match(buildScript, /libswiftCompatibilityConcurrency\.a/);
  assert.doesNotMatch(buildScript, /opus|onnx|ctranslate|python/i);
});
