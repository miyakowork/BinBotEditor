import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import { EditorState, Compartment, Transaction } from '@codemirror/state';
import {
  foldAll,
  foldGutter,
  foldKeymap,
  indentOnInput,
  bracketMatching,
  HighlightStyle,
  syntaxHighlighting,
  unfoldAll,
} from '@codemirror/language';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { search, searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import {
  autocompletion,
  completionKeymap,
  closeBrackets,
  closeBracketsKeymap,
} from '@codemirror/autocomplete';
import { lintKeymap, linter } from '@codemirror/lint';
import { tags } from '@lezer/highlight';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { useAiCatalogStore } from '../ai/catalogStore';
import { getLanguageSupport, loadLanguage } from '../utils/languages';
import { markdownInput } from '../editor/markdownInput';
import ContextMenu, { type MenuItem } from './ContextMenu';
import JsonToolbar, { type JsonToolStatus } from './JsonToolbar';
import MarkdownToolbar from './MarkdownToolbar';
import MarkdownPreview from './MarkdownPreview';
import MarkdownViewSwitch from './MarkdownViewSwitch';
import {
  cursorTargetForContextMenu,
  getContextMenuAvailability,
  aiFilenameErrorMessage,
  replacementForSelection,
} from '../editor/contextMenuActions';
import {
  generateFilenameSuggestion,
  isManualFilenameRequestCurrent,
  type ManualFilenameRequestSnapshot,
} from '../ai/generateFilename';
import { listDirectory, renamePath } from '../utils/fileOps';
import { directoryOf, sameTabPath } from '../utils/filePath';
import { pathMutationCoordinator, renameDestinationPath } from '../ai/pathMutationCoordinator';
import RenamePathDialog from './RenamePathDialog';
import FocusSafeButton from './ui/FocusSafeButton';
import { registerEditorFocusFallback } from '../utils/focusCoordinator';
import { formatAccel } from '../utils/shortcuts';
import type { ThemeMode } from '../theme/tokens';
import { ensureAiVaultUnlocked } from '../ai/vaultStore';
import {
  compactJson,
  deepParseJson,
  escapeJsonContent,
  findJsonIssues,
  formatJson,
  shouldShowJsonTools,
  unescapeJsonContent,
} from '../editor/jsonTools';
import { createBinBotSearchPanel } from '../editor/searchPanel';
import { editorWhitespace } from '../editor/whitespace';
import { editorSelectionHighlight } from '../editor/selectionHighlight';
import { planBlankUntitledPaste } from '../utils/pasteToFile';

const jsonLintSource = (view: EditorView) => {
  const doc = view.state.doc;
  return findJsonIssues(doc.toString()).map((issue) => {
    const offset = Math.min(issue.offset, doc.length);
    const end = Math.min(doc.length, offset + Math.max(issue.length, 1));
    const from = end === offset && offset > 0 ? offset - 1 : offset;
    return {
      from,
      to: Math.max(from, end),
      severity: 'error' as const,
      message: `第 ${issue.line} 行第 ${issue.column} 列：${issue.message}`,
    };
  });
};

const jsonLinterExtension = linter(jsonLintSource, { delay: 250 });

// A′ 语法色（只属于被编辑的内容；令牌来自 src/theme/tokens.ts 的 --syn-*）。
const brandHighlightStyle = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.definitionKeyword, tags.moduleKeyword, tags.operatorKeyword, tags.tagName, tags.escape], color: 'rgb(var(--syn-kw))' },
  { tag: [tags.typeName, tags.className, tags.namespace, tags.attributeName, tags.standard(tags.typeName)], color: 'rgb(var(--syn-typ))' },
  { tag: [tags.string, tags.special(tags.string), tags.regexp, tags.character, tags.attributeValue], color: 'rgb(var(--syn-str))' },
  { tag: [tags.number, tags.bool, tags.null, tags.atom, tags.unit, tags.modifier], color: 'rgb(var(--syn-num))' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName), tags.labelName], color: 'rgb(var(--syn-fn))' },
  { tag: [tags.definition(tags.variableName), tags.definition(tags.propertyName), tags.propertyName, tags.variableName], color: 'rgb(var(--foreground))' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment, tags.docComment], color: 'rgb(var(--syn-com))', fontStyle: 'normal' },
  { tag: [tags.operator, tags.punctuation, tags.separator, tags.bracket, tags.angleBracket, tags.squareBracket, tags.paren, tags.brace, tags.contentSeparator, tags.processingInstruction, tags.documentMeta, tags.annotation, tags.meta], color: 'rgb(var(--syn-pn))' },
  { tag: [tags.heading, tags.heading1, tags.heading2, tags.heading3, tags.heading4, tags.heading5, tags.heading6], color: 'rgb(var(--syn-typ))', fontWeight: '600', textDecoration: 'none' },
  { tag: [tags.strong], fontWeight: '600', color: 'rgb(var(--syn-num))' },
  { tag: [tags.emphasis], fontStyle: 'italic', color: 'rgb(var(--syn-fn))' },
  { tag: [tags.strikethrough], textDecoration: 'line-through', color: 'rgb(var(--muted-foreground))' },
  { tag: [tags.link, tags.url], color: 'rgb(var(--syn-typ))', textDecoration: 'underline' },
  { tag: [tags.monospace], color: 'rgb(var(--syn-str))' },
  { tag: [tags.quote], color: 'rgb(var(--muted-foreground))', fontStyle: 'italic' },
  { tag: [tags.inserted], color: 'rgb(var(--syn-str))' },
  { tag: [tags.deleted], color: 'rgb(var(--destructive))' },
  { tag: [tags.changed], color: 'rgb(var(--syn-num))' },
  { tag: [tags.invalid], color: 'rgb(var(--destructive))', textDecoration: 'underline wavy' },
]);

// 始终启用的基础扩展（等价于 basicSetup，但剔除可切换的 lineNumbers / bracketMatching）。
const baseExtensions = [
  highlightSpecialChars(),
  history(),
  foldGutter(),
  search({
    top: true,
    createPanel: createBinBotSearchPanel,
  }),
  drawSelection(),
  dropCursor(),
  EditorState.allowMultipleSelections.of(true),
  indentOnInput(),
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
    '.cm-scroller': {
      overflow: 'auto',
      fontFamily,
      fontSize: `${fontSize}px`,
      lineHeight: String(lineHeight),
    },
    '.cm-content': { paddingLeft: '4px' },
    '.cm-lineNumbers .cm-gutterElement': { paddingRight: '12px' },
  });
}

/** A′ 画布主题：透明底（露出 background）+ 2px 信号绿光标 + 焦点蓝选区 + 当前行 card 底。 */
function buildBrandTheme(theme: ThemeMode) {
  return EditorView.theme({
    '&': {
      height: '100%',
      backgroundColor: 'transparent',
      color: 'rgb(var(--foreground))',
    },
    '.cm-content': { caretColor: 'rgb(var(--primary))' },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: 'rgb(var(--primary))',
      borderLeftWidth: '2px',
    },
    '.cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, ::selection': {
      backgroundColor: 'var(--selection-bg)',
    },
    '.cm-activeLine': {
      backgroundColor: 'var(--active-line-bg)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'var(--active-line-bg)',
      color: 'rgb(var(--foreground))',
    },
  }, { dark: theme === 'dark' });
}

// Track the initial reveal at App level. A new editor replacing the launcher
// must be able to take focus in the same commit as the first input event.
export function useMainWindowShown() {
  const [mainWindowShown, setMainWindowShown] = useState(false);
  // Never construct CodeMirror while Tauri's native main window is still
  // hidden behind the boot screen. WKWebView versions differ in whether
  // ResizeObserver and IntersectionObserver recover a height map first measured
  // inside a hidden NSWindow, so post-reveal remeasurement is not a reliable repair.
  useEffect(() => {
    let disposed = false;
    let markedShown = false;
    let frame: number | null = null;
    let visibilityTimer: ReturnType<typeof setTimeout> | null = null;
    let unlisten: (() => void) | undefined;

    const markMainWindowShown = () => {
      if (disposed || markedShown) return;
      markedShown = true;
      if (visibilityTimer) clearTimeout(visibilityTimer);
      // A frame scheduled from the native reveal event runs only once the
      // WebView can actually paint. React then creates EditorView after that
      // visible frame, with final host and font geometry.
      frame = requestAnimationFrame(() => {
        frame = null;
        if (!disposed) setMainWindowShown(true);
      });
    };

    if (!('__TAURI_INTERNALS__' in window)) {
      markMainWindowShown();
      return () => {
        disposed = true;
        if (frame !== null) cancelAnimationFrame(frame);
      };
    }

    const pollNativeVisibility = async () => {
      if (disposed || markedShown) return;
      try {
        if (await getCurrentWindow().isVisible()) {
          markMainWindowShown();
          return;
        }
      } catch {
        // Keep polling: the event listener remains the primary reveal signal.
      }
      if (!disposed && !markedShown) {
        visibilityTimer = setTimeout(() => {
          void pollNativeVisibility();
        }, 250);
      }
    };

    void listen('main-window-shown', markMainWindowShown)
      .then((stopListening) => {
        if (disposed) stopListening();
        else unlisten = stopListening;
      })
      .catch(() => {
        // Visibility polling below also covers a missed native event.
      });
    void pollNativeVisibility();

    return () => {
      disposed = true;
      unlisten?.();
      if (frame !== null) cancelAnimationFrame(frame);
      if (visibilityTimer) clearTimeout(visibilityTimer);
    };
  }, []);

  return mainWindowShown;
}

/**
 * CodeMirror 6 React wrapper.
 * - Recreates the EditorState whenever the active tab id changes (switch document).
 * - Uses compartments to reconfigure language / theme / settings without rebuilding state.
 */
interface EditorProps {
  theme: ThemeMode;
  mainWindowShown: boolean;
}

function Editor({ theme, mainWindowShown }: EditorProps) {
  const activeTabId = useEditorStore((s) => s.activeTabId);
  const activeTab = useEditorStore((s) => s.getActiveTab());
  const updateContent = useEditorStore((s) => s.updateContent);
  const updateCursor = useEditorStore((s) => s.updateCursor);
  const setLanguage = useEditorStore((s) => s.setLanguage);
  const pendingGoToLine = useEditorStore((s) => s.pendingGoToLine);
  const pendingGoToColumn = useEditorStore((s) => s.pendingGoToColumn);
  const pendingGoToTabId = useEditorStore((s) => s.pendingGoToTabId);
  const setPendingGoToLine = useEditorStore((s) => s.setPendingGoToLine);
  const renameUnsavedTab = useEditorStore((s) => s.renameUnsavedTab);
  const renameOpenPaths = useEditorStore((s) => s.renameOpenPaths);
  const folderPath = useEditorStore((s) => s.folderPath);
  const refreshFolderTree = useEditorStore((s) => s.refreshFolderTree);

  // 编辑器相关设置。
  const fontSize = useSettingsStore((s) => s.settings.fontSize);
  const fontFamily = useSettingsStore((s) => s.settings.fontFamily);
  const tabSize = useSettingsStore((s) => s.settings.tabSize);
  const wordWrap = useSettingsStore((s) => s.settings.wordWrap);
  const showLineNumbers = useSettingsStore((s) => s.settings.lineNumbers);
  const bracketMatchingOn = useSettingsStore((s) => s.settings.bracketMatching);
  const editorLineHeight = useSettingsStore((s) => s.settings.editorLineHeight);
  const aiFilenameMaxChars = useSettingsStore((s) => s.settings.aiFilenameMaxChars);
  const catalogStatus = useAiCatalogStore((s) => s.status);
  const openSettings = useSettingsStore((s) => s.openSettings);


  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const languageComp = useRef(new Compartment());
  const themeComp = useRef(new Compartment());
  const settingsThemeComp = useRef(new Compartment());
  const tabSizeComp = useRef(new Compartment());
  const wordWrapComp = useRef(new Compartment());
  const lineNumbersComp = useRef(new Compartment());
  const bracketMatchingComp = useRef(new Compartment());
  const markdownInputComp = useRef(new Compartment());
  const jsonLintComp = useRef(new Compartment());
  // Track the tab id currently mounted in the EditorView to avoid feeding
  // external updates back into the store.
  const mountedTabId = useRef<string | null>(null);

  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [markdownViewMode, setMarkdownViewMode] = useState<'code' | 'preview'>(() => (
    localStorage.getItem('markdownViewMode') === 'preview' ? 'preview' : 'code'
  ));
  const [isGeneratingFilename, setIsGeneratingFilename] = useState(false);
  const [pendingFilenameRename, setPendingFilenameRename] = useState<{
    tabId: string;
    path: string | null;
    currentName: string;
    suggestion: string;
  } | null>(null);
  const [filenameRenameError, setFilenameRenameError] = useState<string | null>(null);
  const [isRenamingFilename, setIsRenamingFilename] = useState(false);
  const [filenameNotice, setFilenameNotice] = useState<{
    tone: 'error' | 'warning';
    message: string;
    retryTreeRefresh?: boolean;
    actionLabel?: string;
  } | null>(null);
  const [jsonToolStatus, setJsonToolStatus] = useState<JsonToolStatus>(null);
  const filenameRequestId = useRef(0);
  const jsonStatusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleEditorPointerDownCapture = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest('.binbot-search-panel-host')) return;
    const view = viewRef.current;
    // focus-policy: editor-pointer-capture restores focus for an explicit editor press.
    if (view && !view.hasFocus) view.focus();
  };

  // Create / recreate the editor when the active tab changes.
  useLayoutEffect(() => {
    if (!mainWindowShown) {
      return;
    }

    filenameRequestId.current += 1;
    setIsGeneratingFilename(false);
    setPendingFilenameRename(null);
    setContextMenu(null);
    setJsonToolStatus(null);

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
        const nextContent = update.state.doc.toString();
        updateContent(currentId, nextContent);
        if (update.transactions.some((tr) => tr.isUserEvent('input.paste'))) {
          const tab = useEditorStore.getState().getFileTab(currentId);
          const plan = tab
            ? planBlankUntitledPaste(tab, update.startState.doc.toString(), nextContent)
            : null;
          if (plan) {
            setLanguage(currentId, plan.language);
            renameUnsavedTab(currentId, plan.name);
          }
        }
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
        markdownInputComp.current.of(
          activeTab.language === 'markdown' ? markdownInput() : [],
        ),
        jsonLintComp.current.of(activeTab.language === 'json' ? [jsonLinterExtension] : []),
        editorWhitespace(),
        editorSelectionHighlight(),
        themeComp.current.of([buildBrandTheme(theme), syntaxHighlighting(brandHighlightStyle)]),
        settingsThemeComp.current.of(buildSettingsTheme(s.fontSize, s.fontFamily, s.editorLineHeight)),
        updateListener,
      ],
    });

    const focusShouldStayOutsideEditor =
      document.activeElement instanceof Element &&
      document.activeElement.closest('[data-focus-navigation-owner]') !== null;

    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = view;
    mountedTabId.current = activeTab.id;
    // 文档使用行列定位，避免 CRLF 粘贴后按原始字符串长度定位越界。
    if (Number.isInteger(activeTab.cursorLine) && Number.isInteger(activeTab.cursorCol)
      && (activeTab.cursorLine > 1 || activeTab.cursorCol > 1)) {
      const line = state.doc.line(Math.max(1, Math.min(activeTab.cursorLine, state.doc.lines)));
      const anchor = Math.min(line.to, line.from + Math.max(0, activeTab.cursorCol - 1));
      view.dispatch({ selection: { anchor }, scrollIntoView: true });
    }
    const unregisterEditorFallback = registerEditorFocusFallback(() => {
      const current = viewRef.current;
      // focus-policy: coordinator-fallback-registration is the shared recovery path.
      if (current && !current.hasFocus) current.focus();
    });
    // focus-policy: coordinator-fallback-registration preserves an external focus owner.
    if (!focusShouldStayOutsideEditor) view.focus();

    return () => {
      unregisterEditorFallback();
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTabId, mainWindowShown]);

  const markdownPreviewMode = activeTab?.language === 'markdown' && markdownViewMode === 'preview';

  // 搜索结果点击后跳转到指定行。等待目标标签挂载，取消已经切走的跳转。
  useEffect(() => {
    if (pendingGoToLine == null) return;
    if (pendingGoToTabId !== activeTabId) {
      setPendingGoToLine(null);
      return;
    }
    if (!mainWindowShown || !viewRef.current || mountedTabId.current !== activeTabId) return;
    if (markdownPreviewMode) {
      setMarkdownViewMode('code');
      return;
    }
    const view = viewRef.current;
    const doc = view.state.doc;
    const lineNum = Math.min(pendingGoToLine, doc.lines);
    if (lineNum < 1) { setPendingGoToLine(null); return; }
    const line = doc.line(lineNum);
    const pos = Math.min(line.to, line.from + Math.max(0, pendingGoToColumn - 1));
    // 将光标移动到目标行并滚动到视图中
    view.dispatch({
      selection: { anchor: pos },
      scrollIntoView: true,
    });
    // focus-policy: explicit-line-jump moves focus with the requested cursor jump.
    view.focus();
    setPendingGoToLine(null);
  }, [pendingGoToLine, pendingGoToColumn, pendingGoToTabId, activeTabId, mainWindowShown, markdownPreviewMode, setPendingGoToLine]);

  // React to language changes on the active tab.
  useEffect(() => {
    if (!viewRef.current || !activeTab) return;
    const tabId = activeTab.id;
    void loadLanguage(activeTab.language).then((langSupport) => {
      if (!viewRef.current || mountedTabId.current !== tabId) return;
      viewRef.current.dispatch({
        effects: [
          languageComp.current.reconfigure(langSupport ? [langSupport] : []),
          markdownInputComp.current.reconfigure(
            activeTab.language === 'markdown' ? markdownInput() : [],
          ),
          jsonLintComp.current.reconfigure(
            activeTab.language === 'json' ? [jsonLinterExtension] : [],
          ),
        ],
      });
    });
  }, [activeTab?.id, activeTab?.language]);

  // React to Markdown code/preview mode switches.
  const handleMarkdownViewModeChange = (mode: 'code' | 'preview') => {
    setMarkdownViewMode(mode);
    localStorage.setItem('markdownViewMode', mode);
  };
  useEffect(() => {
    if (markdownPreviewMode) setContextMenu(null);
  }, [markdownPreviewMode]);

  // React to theme switches: rebuild the CodeMirror base theme without recreating the editor.
  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: themeComp.current.reconfigure([buildBrandTheme(theme), syntaxHighlighting(brandHighlightStyle)]),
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
      if (jsonStatusTimer.current) clearTimeout(jsonStatusTimer.current);
      if (viewRef.current) {
        viewRef.current.destroy();
        viewRef.current = null;
        mountedTabId.current = null;
      }
    };
  }, []);

  const showJsonStatus = (status: Exclude<JsonToolStatus, null>) => {
    if (jsonStatusTimer.current) clearTimeout(jsonStatusTimer.current);
    setJsonToolStatus(status);
    jsonStatusTimer.current = setTimeout(
      () => setJsonToolStatus(null),
      status.tone === 'error' ? 6000 : 2400,
    );
  };

  const formatJsonDocument = (source: string) => {
    const result = formatJson(source, tabSize);
    if (result.issues.length === 0) {
      return { text: result.text, message: '格式化完成', tone: 'success' as const };
    }
    const first = result.issues[0];
    const location = `第 ${first.line} 行第 ${first.column} 列`;
    const message = result.issues.length === 1
      ? `已格式化，但 ${location} 有语法错误：${first.message}`
      : `已格式化，但发现 ${result.issues.length} 处语法错误：${location} ${first.message} 等`;
    return { text: result.text, message, tone: 'error' as const };
  };

  const replaceWholeDocument = (
    transform: (source: string) => string | { text: string; message?: string; tone?: 'success' | 'error' },
    successMessage: string,
  ) => {
    const view = viewRef.current;
    if (!view) return;
    try {
      const result = transform(view.state.doc.toString());
      const nextContent = typeof result === 'string' ? result : result.text;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: nextContent },
        annotations: Transaction.userEvent.of('input.json-tool'),
      });
      if (typeof result === 'string') {
        showJsonStatus({ tone: 'success', message: successMessage });
      } else {
        showJsonStatus({ tone: result.tone ?? 'success', message: result.message ?? successMessage });
      }
      // focus-policy: transform-cursor-restoration returns to the transformed document.
      view.focus();
    } catch {
      showJsonStatus({ tone: 'error', message: '操作失败：内容不是有效 JSON' });
    }
  };

  const handleCompactCopy = async () => {
    const view = viewRef.current;
    if (!view) return;
    try {
      await navigator.clipboard.writeText(compactJson(view.state.doc.toString()));
      showJsonStatus({ tone: 'success', message: '已压缩并复制' });
    } catch {
      showJsonStatus({ tone: 'error', message: '复制失败，请检查 JSON 或剪贴板权限' });
    } finally {
      // focus-policy: transform-cursor-restoration returns after the explicit JSON action.
      if (viewRef.current === view) view.focus();
    }
  };

  const handleContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
    const view = viewRef.current;
    if (!view) return;
    event.preventDefault();
    const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
    if (position === null) return;
    const target = cursorTargetForContextMenu(view.state.selection.main, position);
    if (target !== null) view.dispatch({ selection: { anchor: target } });
    setContextMenu({ x: event.clientX, y: event.clientY });
  };

  const handleCopy = async () => {
    const view = viewRef.current;
    if (!view) return;
    const { from, to } = view.state.selection.main;
    if (from === to) return;
    try {
      const selectedText = view.state.sliceDoc(from, to);
      await navigator.clipboard.writeText(selectedText);
    } catch (error) {
      console.error('Failed to copy editor selection:', error);
    } finally {
      // focus-policy: transform-cursor-restoration returns after the explicit copy action.
      if (viewRef.current === view) view.focus();
    }
  };

  const handleCut = async () => {
    const view = viewRef.current;
    if (!view) return;
    const selection = view.state.selection.main;
    if (selection.from === selection.to) return;
    const document = view.state.doc.toString();
    const selectedText = view.state.sliceDoc(selection.from, selection.to);
    try {
      await navigator.clipboard.writeText(selectedText);
      const currentSelection = view.state.selection.main;
      if (
        viewRef.current !== view
        || view.state.doc.toString() !== document
        || currentSelection.from !== selection.from
        || currentSelection.to !== selection.to
      ) return;
      view.dispatch({
        ...replacementForSelection(selection, ''),
        annotations: Transaction.userEvent.of('delete.cut'),
      });
    } catch (error) {
      console.error('Failed to cut editor selection:', error);
    } finally {
      // focus-policy: transform-cursor-restoration returns after the explicit cut action.
      if (viewRef.current === view) view.focus();
    }
  };

  const handlePaste = async () => {
    const view = viewRef.current;
    if (!view) return;
    const selection = view.state.selection.main;
    if (selection.from === selection.to) return;
    const document = view.state.doc.toString();
    try {
      const clipboardText = await navigator.clipboard.readText();
      const currentSelection = view.state.selection.main;
      if (
        viewRef.current !== view
        || view.state.doc.toString() !== document
        || currentSelection.from !== selection.from
        || currentSelection.to !== selection.to
      ) return;
      view.dispatch({
        ...replacementForSelection(selection, clipboardText),
        annotations: Transaction.userEvent.of('input.paste'),
      });
    } catch (error) {
      console.error('Failed to paste into editor:', error);
    } finally {
      // focus-policy: transform-cursor-restoration returns after the explicit paste action.
      if (viewRef.current === view) view.focus();
    }
  };

  const handleGenerateFilename = async () => {
    const view = viewRef.current;
    const tabId = mountedTabId.current;
    const tab = tabId ? useEditorStore.getState().getFileTab(tabId) : undefined;
    if (!view || !tabId || !tab || catalogStatus !== 'ready' || isGeneratingFilename) return;

    setIsGeneratingFilename(true);
    if (!await ensureAiVaultUnlocked()) {
      setIsGeneratingFilename(false);
      return;
    }

    const requestId = ++filenameRequestId.current;
    const settings = useSettingsStore.getState().settings;
    const start: ManualFilenameRequestSnapshot = {
      requestId,
      tabId,
      path: tab.path,
      providerId: settings.aiProviderId,
      modelId: settings.aiModelByProvider[settings.aiProviderId],
    };
    setFilenameRenameError(null);
    setFilenameNotice(null);
    try {
      const suggestion = await generateFilenameSuggestion({
        providerId: start.providerId,
        modelId: start.modelId,
        language: tab.language,
        currentName: tab.name,
        content: view.state.doc.toString(),
        maxChars: aiFilenameMaxChars,
      });
      const currentTabId = mountedTabId.current ?? '';
      const currentTab = useEditorStore.getState().getFileTab(currentTabId);
      const currentSettings = useSettingsStore.getState().settings;
      const current: ManualFilenameRequestSnapshot = {
        requestId: filenameRequestId.current,
        tabId: currentTabId,
        path: currentTab?.path ?? null,
        providerId: currentSettings.aiProviderId,
        modelId: currentSettings.aiModelByProvider[currentSettings.aiProviderId],
      };
      if (!currentTab || !isManualFilenameRequestCurrent(start, current)) return;
      setPendingFilenameRename({
        tabId,
        path: tab.path,
        currentName: tab.name,
        suggestion,
      });
    } catch (error) {
      const currentTabId = mountedTabId.current ?? '';
      const currentTab = useEditorStore.getState().getFileTab(currentTabId);
      const currentSettings = useSettingsStore.getState().settings;
      const current: ManualFilenameRequestSnapshot = {
        requestId: filenameRequestId.current,
        tabId: currentTabId,
        path: currentTab?.path ?? null,
        providerId: currentSettings.aiProviderId,
        modelId: currentSettings.aiModelByProvider[currentSettings.aiProviderId],
      };
      if (!currentTab || !isManualFilenameRequestCurrent(start, current)) return;
      const notConfigured = (error as { code?: string } | null)?.code === 'not_configured';
      setFilenameNotice({
        tone: 'error',
        message: aiFilenameErrorMessage(error),
        actionLabel: notConfigured ? '前往 AI 设置' : undefined,
      });
    } finally {
      if (filenameRequestId.current === requestId) setIsGeneratingFilename(false);
    }
  };

  const handleRefreshFolderTree = async () => {
    if (!folderPath) return;
    try {
      const tree = await listDirectory(folderPath);
      refreshFolderTree(tree);
      setFilenameNotice(null);
    } catch {
      setFilenameNotice({
        tone: 'warning',
        message: '已重命名，文件树刷新失败',
        retryTreeRefresh: true,
      });
    }
  };

  const handleFilenameRename = async (newName: string) => {
    const pending = pendingFilenameRename;
    if (!pending || isRenamingFilename) return;
    const currentTab = useEditorStore.getState().getFileTab(pending.tabId);
    if (!currentTab || !sameTabPath(currentTab.path, pending.path)) {
      setPendingFilenameRename(null);
      return;
    }
    if (newName === pending.currentName) {
      setPendingFilenameRename(null);
      return;
    }
    if (pending.path === null) {
      renameUnsavedTab(pending.tabId, newName);
      setPendingFilenameRename(null);
      return;
    }

    setIsRenamingFilename(true);
    setFilenameRenameError(null);
    try {
      const newPath = await pathMutationCoordinator.rename(
        pending.path,
        renameDestinationPath(pending.path, newName),
        (currentPath) => renamePath(currentPath, newName),
      );
      if (newPath === null) return;
      renameOpenPaths(pending.path, newPath, false);
      setPendingFilenameRename(null);
      if (folderPath) {
        try {
          const tree = await listDirectory(folderPath);
          refreshFolderTree(tree);
        } catch {
          setFilenameNotice({
            tone: 'warning',
            message: '已重命名，文件树刷新失败',
            retryTreeRefresh: true,
          });
        }
      }
    } catch (error) {
      setFilenameRenameError(error instanceof Error ? error.message : String(error));
    } finally {
      setIsRenamingFilename(false);
    }
  };

  const selection = viewRef.current?.state.selection.main ?? { from: 0, to: 0 };
  const availability = getContextMenuAvailability(selection);
  const menuItems: MenuItem[] = [
    { label: 'AI 生成文件名', disabled: catalogStatus !== 'ready' || isGeneratingFilename, onClick: () => void handleGenerateFilename() },
    { label: '', separator: true },
    { label: '剪切', shortcut: formatAccel('CmdOrCtrl+X'), disabled: !availability.cut, onClick: () => void handleCut() },
    { label: '复制', shortcut: formatAccel('CmdOrCtrl+C'), disabled: !availability.copy, onClick: () => void handleCopy() },
    { label: '粘贴', shortcut: formatAccel('CmdOrCtrl+V'), disabled: !availability.paste, onClick: () => void handlePaste() },
  ];
  const showJsonToolbar = shouldShowJsonTools(
    activeTab?.path ?? null,
    activeTab?.name ?? '',
    activeTab?.language,
  );
  const showMarkdownToolbar = activeTab?.language === 'markdown';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {filenameNotice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 border-b border-l-2 border-border bg-card px-3 py-2 text-xs text-foreground ${
            filenameNotice.tone === 'warning'
              ? 'border-l-muted-foreground'
              : 'border-l-destructive'
          }`}
        >
          <span>{filenameNotice.message}</span>
          <div className="flex shrink-0 items-center gap-2">
            {filenameNotice.retryTreeRefresh && (
              <FocusSafeButton
                type="button"
                restoreFocus="editor"
                onClick={() => void handleRefreshFolderTree()}
                className="font-medium underline underline-offset-2 hover:no-underline"
              >
                重新刷新文件树
              </FocusSafeButton>
            )}
            {filenameNotice.actionLabel && (
              <FocusSafeButton
                type="button"
                aria-label={filenameNotice.actionLabel}
                onClick={() => openSettings('ai')}
                className="font-medium underline underline-offset-2 hover:no-underline"
              >
                {filenameNotice.actionLabel}
              </FocusSafeButton>
            )}
            <FocusSafeButton
              type="button"
              restoreFocus="editor"
              aria-label="关闭提示"
              onClick={() => setFilenameNotice(null)}
              className="px-1 text-base leading-none opacity-70 hover:opacity-100"
            >
              ×
            </FocusSafeButton>
          </div>
        </div>
      )}
      {showJsonToolbar && (
        <JsonToolbar
          status={jsonToolStatus}
          onFormat={() => replaceWholeDocument(formatJsonDocument, '格式化完成')}
          onDeepParse={() => replaceWholeDocument(deepParseJson, '深度解析完成')}
          onFoldAll={() => {
            const view = viewRef.current;
            if (view) foldAll(view);
          }}
          onUnfoldAll={() => {
            const view = viewRef.current;
            if (view) unfoldAll(view);
          }}
          onEscape={() => replaceWholeDocument(escapeJsonContent, '转义完成')}
          onUnescape={() => replaceWholeDocument(unescapeJsonContent, '已去除转义')}
          onCompactCopy={() => void handleCompactCopy()}
        />
      )}
      {showMarkdownToolbar && <MarkdownToolbar content={activeTab?.content ?? ''} />}
      <div className="relative flex-1 min-h-0 flex flex-col">
        {markdownPreviewMode && <MarkdownPreview content={activeTab?.content ?? ''} />}
        <div
          ref={hostRef}
          onPointerDownCapture={handleEditorPointerDownCapture}
          onContextMenu={handleContextMenu}
          className={markdownPreviewMode ? 'hidden' : 'flex-1 min-h-0 overflow-hidden bg-background'}
        />
        {showMarkdownToolbar && (
          <MarkdownViewSwitch
            preview={markdownPreviewMode}
            onChange={(preview) => handleMarkdownViewModeChange(preview ? 'preview' : 'code')}
          />
        )}
      </div>
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={menuItems}
          onClose={() => setContextMenu(null)}
        />
      )}
      {pendingFilenameRename && (
        <RenamePathDialog
          currentName={pendingFilenameRename.currentName}
          suggestion={pendingFilenameRename.suggestion}
          parentPath={pendingFilenameRename.path ? directoryOf(pendingFilenameRename.path) : '未保存文件'}
          aiSource={{
            load: async () => {
              const currentTab = useEditorStore.getState().getFileTab(pendingFilenameRename.tabId);
              if (!currentTab || !sameTabPath(currentTab.path, pendingFilenameRename.path)) {
                throw new Error('文件状态已变化，请重新生成');
              }
              return { content: currentTab.content, language: currentTab.language };
            },
          }}
          renaming={isRenamingFilename}
          error={filenameRenameError}
          onConfirm={(name) => void handleFilenameRename(name)}
          onCancel={() => {
            if (!isRenamingFilename) {
              setPendingFilenameRename(null);
              setFilenameRenameError(null);
            }
          }}
        />
      )}
    </div>
  );
}

export default Editor;
