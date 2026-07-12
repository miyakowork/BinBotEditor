import { useEffect, useRef, useState } from 'react';
import {
  EditorView,
  ViewUpdate,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  drawSelection,
  dropCursor,
  rectangularSelection,
  crosshairCursor,
} from '@codemirror/view';
import { EditorState, Compartment } from '@codemirror/state';
import {
  foldGutter,
  foldKeymap,
  indentOnInput,
  bracketMatching,
  syntaxHighlighting,
  defaultHighlightStyle,
} from '@codemirror/language';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { search, searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import {
  autocompletion,
  completionKeymap,
  closeBrackets,
  closeBracketsKeymap,
} from '@codemirror/autocomplete';
import { lintKeymap } from '@codemirror/lint';
import { oneDark } from '@codemirror/theme-one-dark';
import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { getLanguageSupport } from '../utils/languages';
import { markdownLivePreview } from '../utils/markdownLivePreview';

/** 当前 tab 是否应启用 Markdown 实时预览。 */
function shouldLivePreview(language: string | undefined, enabled: boolean) {
  return enabled && language === 'markdown';
}


// 始终启用的基础扩展（等价于 basicSetup，但剔除可切换的 lineNumbers / bracketMatching）。
const baseExtensions = [
  highlightSpecialChars(),
  history(),
  foldGutter(),
  search(),
  drawSelection(),
  dropCursor(),
  EditorState.allowMultipleSelections.of(true),
  indentOnInput(),
  syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
  closeBrackets(),
  autocompletion(),
  rectangularSelection(),
  crosshairCursor(),
  highlightActiveLine(),
  highlightActiveLineGutter(),
  highlightSelectionMatches(),
  keymap.of([
    indentWithTab,
    ...closeBracketsKeymap,
    ...defaultKeymap,
    ...searchKeymap,
    ...historyKeymap,
    ...foldKeymap,
    ...completionKeymap,
    ...lintKeymap,
  ]),
];

/** 根据设置构建字体相关主题。 */
function buildSettingsTheme(fontSize: number, fontFamily: string, lineHeight: number) {
  return EditorView.theme({
    '&': { height: '100%' },
    '.cm-scroller': { overflow: 'auto', fontFamily },
    '.cm-content': { paddingLeft: '4px', fontSize: `${fontSize}px`, lineHeight: String(lineHeight) },
    '.cm-gutters': { fontSize: `${fontSize}px` },
    '.cm-lineNumbers .cm-gutterElement': { paddingRight: '12px' },
  });
}

/**
 * CodeMirror 6 React wrapper.
 * - Recreates the EditorState whenever the active tab id changes (switch document).
 * - Uses compartments to reconfigure language / theme / settings without rebuilding state.
 */
function Editor() {
  const activeTabId = useEditorStore((s) => s.activeTabId);
  const tabs = useEditorStore((s) => s.tabs);
  const theme = useEditorStore((s) => s.theme);
  const updateContent = useEditorStore((s) => s.updateContent);
  const updateCursor = useEditorStore((s) => s.updateCursor);
  const pendingGoToLine = useEditorStore((s) => s.pendingGoToLine);
  const setPendingGoToLine = useEditorStore((s) => s.setPendingGoToLine);

  // 编辑器相关设置。
  const fontSize = useSettingsStore((s) => s.settings.fontSize);
  const fontFamily = useSettingsStore((s) => s.settings.fontFamily);
  const tabSize = useSettingsStore((s) => s.settings.tabSize);
  const wordWrap = useSettingsStore((s) => s.settings.wordWrap);
  const showLineNumbers = useSettingsStore((s) => s.settings.lineNumbers);
  const bracketMatchingOn = useSettingsStore((s) => s.settings.bracketMatching);
  const editorLineHeight = useSettingsStore((s) => s.settings.editorLineHeight);
  const mdLivePreview = useSettingsStore((s) => s.settings.markdownLivePreview);

  const activeTab = tabs.find((t) => t.id === activeTabId);

  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const languageComp = useRef(new Compartment());
  const themeComp = useRef(new Compartment());
  const settingsThemeComp = useRef(new Compartment());
  const tabSizeComp = useRef(new Compartment());
  const wordWrapComp = useRef(new Compartment());
  const lineNumbersComp = useRef(new Compartment());
  const bracketMatchingComp = useRef(new Compartment());
  const livePreviewComp = useRef(new Compartment());
  // Track the tab id currently mounted in the EditorView to avoid feeding
  // external updates back into the store.
  const mountedTabId = useRef<string | null>(null);

  // Drives the fade-in transition when switching documents.
  const [isTransitioning, setIsTransitioning] = useState(false);

  // Create / recreate the editor when the active tab changes.
  useEffect(() => {
    if (!hostRef.current || !activeTab) {
      // No active tab: destroy any existing view.
      if (viewRef.current) {
        viewRef.current.destroy();
        viewRef.current = null;
        mountedTabId.current = null;
      }
      return;
    }

    // If the same tab is already mounted, don't rebuild (handled by other effects).
    if (viewRef.current && mountedTabId.current === activeTab.id) {
      return;
    }

    // Fade out before swapping the document, then fade back in.
    setIsTransitioning(true);

    // Destroy previous view before creating a new one.
    if (viewRef.current) {
      viewRef.current.destroy();
      viewRef.current = null;
    }

    const langSupport = getLanguageSupport(activeTab.language);

    const updateListener = EditorView.updateListener.of((update: ViewUpdate) => {
      const currentId = mountedTabId.current;
      if (!currentId) return;
      if (update.docChanged) {
        updateContent(currentId, update.state.doc.toString());
      }
      if (update.selectionSet || update.docChanged) {
        const pos = update.state.selection.main.head;
        const line = update.state.doc.lineAt(pos);
        updateCursor(currentId, line.number, pos - line.from + 1);
      }
    });

    // 读取创建时的最新设置。
    const s = useSettingsStore.getState().settings;

    const state = EditorState.create({
      doc: activeTab.content,
      extensions: [
        baseExtensions,
        lineNumbersComp.current.of(s.lineNumbers ? [lineNumbers()] : []),
        bracketMatchingComp.current.of(s.bracketMatching ? [bracketMatching()] : []),
        tabSizeComp.current.of(EditorState.tabSize.of(s.tabSize)),
        wordWrapComp.current.of(s.wordWrap ? [EditorView.lineWrapping] : []),
        languageComp.current.of(langSupport ? [langSupport] : []),
        livePreviewComp.current.of(
          shouldLivePreview(activeTab.language, s.markdownLivePreview) ? markdownLivePreview() : []
        ),
        themeComp.current.of(theme === 'dark' ? [oneDark] : []),
        settingsThemeComp.current.of(buildSettingsTheme(s.fontSize, s.fontFamily, s.editorLineHeight)),
        updateListener,
      ],
    });

    const focusShouldStayOutsideEditor =
      document.activeElement instanceof Element &&
      document.activeElement.closest('[data-file-tree-item], [data-editor-tab]') !== null;

    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = view;
    mountedTabId.current = activeTab.id;
    if (!focusShouldStayOutsideEditor) view.focus();

    // Fade the new document in on the next frame.
    const raf = requestAnimationFrame(() => setIsTransitioning(false));
    return () => cancelAnimationFrame(raf);

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTabId]);

  // 搜索结果点击后跳转到指定行
  useEffect(() => {
    if (pendingGoToLine == null || !viewRef.current) return;
    const view = viewRef.current;
    const doc = view.state.doc;
    const lineNum = Math.min(pendingGoToLine, doc.lines);
    if (lineNum < 1) { setPendingGoToLine(null); return; }
    const line = doc.line(lineNum);
    const pos = line.from;
    // 将光标移动到目标行并滚动到视图中
    view.dispatch({
      selection: { anchor: pos },
      scrollIntoView: true,
    });
    view.focus();
    setPendingGoToLine(null);
  }, [pendingGoToLine, setPendingGoToLine]);

  // React to language changes on the active tab.
  useEffect(() => {
    if (!viewRef.current || !activeTab) return;
    const langSupport = getLanguageSupport(activeTab.language);
    viewRef.current.dispatch({
      effects: languageComp.current.reconfigure(langSupport ? [langSupport] : []),
    });
  }, [activeTab?.language]);

  // React to markdown live-preview toggle / language changes.
  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: livePreviewComp.current.reconfigure(
        shouldLivePreview(activeTab?.language, mdLivePreview) ? markdownLivePreview() : []
      ),
    });
  }, [activeTab?.language, mdLivePreview]);

  // React to theme changes.
  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: themeComp.current.reconfigure(theme === 'dark' ? [oneDark] : []),
    });
  }, [theme]);

  // React to font size / family / line height changes.
  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: settingsThemeComp.current.reconfigure(buildSettingsTheme(fontSize, fontFamily, editorLineHeight)),
    });
  }, [fontSize, fontFamily, editorLineHeight]);

  // React to tab size changes.
  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: tabSizeComp.current.reconfigure(EditorState.tabSize.of(tabSize)),
    });
  }, [tabSize]);

  // React to word wrap changes.
  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: wordWrapComp.current.reconfigure(wordWrap ? [EditorView.lineWrapping] : []),
    });
  }, [wordWrap]);

  // React to line numbers toggle.
  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: lineNumbersComp.current.reconfigure(showLineNumbers ? [lineNumbers()] : []),
    });
  }, [showLineNumbers]);

  // React to bracket matching toggle.
  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: bracketMatchingComp.current.reconfigure(
        bracketMatchingOn ? [bracketMatching()] : []
      ),
    });
  }, [bracketMatchingOn]);

  // Cleanup on unmount.
  useEffect(() => {
    return () => {
      if (viewRef.current) {
        viewRef.current.destroy();
        viewRef.current = null;
        mountedTabId.current = null;
      }
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className={`flex-1 min-h-0 overflow-hidden bg-white dark:bg-[#1e1e1e] text-sm transition-opacity duration-150 ${
        isTransitioning ? 'opacity-0' : 'opacity-100'
      }`}
    />
  );
}

export default Editor;
