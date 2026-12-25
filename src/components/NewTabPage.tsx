import { useRef, useState, type KeyboardEvent } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { useSelectionLine } from '../hooks/useSelectionLine';
import { toolNames, type ToolId } from '../utils/workspaceTabs';
import { toolIcons } from './workspaceIcons';
import FocusSafeButton from './ui/FocusSafeButton';
import Reveal from './ui/Reveal';
import './NewTabPage.css';

const tools = Object.keys(toolNames) as ToolId[];
const options = [
  {
    title: '文本编辑器', caption: '直接输入或粘贴文本',
    icon: (
      <>
        <rect className="art-back" x="32" y="14" width="60" height="74" rx="5" transform="rotate(-10 62 51)" />
        <g className="art-front">
          <path className="art-paper" d="M48 10h38l17 17v56a5 5 0 0 1-5 5H48a5 5 0 0 1-5-5V15a5 5 0 0 1 5-5Z" />
          <path d="M86 10v12a5 5 0 0 0 5 5h12" />
          <path className="art-ink" strokeWidth="2.5" d="M55 35v-4h16v4m-8-4v18m-4 0h8" />
          <path className="art-ink" d="M78 29v22" />
          <path className="art-rule" d="M56 61h34m-34 9h22" />
        </g>
      </>
    ),
  },
  {
    title: '终端', caption: '在当前目录运行命令',
    icon: (
      <>
        <rect className="art-back" x="23" y="14" width="87" height="60" rx="6" transform="rotate(-6 67 44)" />
        <g className="art-front">
          <rect className="art-paper" x="18" y="21" width="96" height="64" rx="6" />
          <path d="M18 38h96" />
          <path strokeWidth="3" d="M28 29.5h.1m6.9 0h.1m6.9 0h.1" />
          <path className="art-ink" strokeWidth="3" d="m32 51 8 7-8 7m15 0h12" />
        </g>
      </>
    ),
  },
  {
    title: '工具', caption: `格式化、对比等 ${tools.length} 项`,
    icon: (
      <>
        <g className="art-paper">
          <rect x="26" y="12" width="35" height="35" rx="6" />
          <rect x="26" y="53" width="35" height="35" rx="6" />
          <rect x="67" y="53" width="35" height="35" rx="6" />
        </g>
        <g className="art-ink" strokeWidth="2">
          <path d="M40 21c-6 0 0 8-6 8.5 6 .5 0 8.5 6 8.5m7-17c6 0 0 8 6 8.5-6 .5 0 8.5-6 8.5" />
          <path d="M35 67h17l-4-4m4 11H35l4 4" />
          <circle cx="84.5" cy="70.5" r="9" />
          <path d="M84.5 65.5v5l3.5 2" />
        </g>
        <g className="art-front">
          <g transform="rotate(10 87 27)">
            <rect className="art-paper" x="70" y="9.5" width="35" height="35" rx="6" />
            <path className="art-ink" strokeWidth="2.5" d="M79 27h17m-8.5-8.5v17" />
          </g>
        </g>
      </>
    ),
  },
];

export default function NewTabPage({ tabId }: { tabId: string }) {
  const open = useEditorStore(s => s.openWorkspaceTab);
  const startText = useEditorStore(s => s.startTextTab);
  const [selected, setSelected] = useState(0);
  const activeLine = useSelectionLine(selected);
  const input = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const toolList = useRef<HTMLDivElement>(null);

  function choose(index: number) {
    if (index === 0) startText(tabId);
    else if (index === 1) open('terminal', tabId);
    else {
      setSelected(selected === 2 ? 0 : 2);
      input.current?.focus();
    }
  }

  function navigate(event: KeyboardEvent<HTMLElement>) {
    if (composing.current || event.nativeEvent.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setSelected(0);
      input.current?.focus();
      return;
    }
    if (toolList.current?.contains(event.target as Node)) {
      const buttons = Array.from(toolList.current.querySelectorAll('button'));
      const current = buttons.indexOf(event.target as HTMLButtonElement);
      const columns = buttons[0].offsetTop === buttons[1].offsetTop ? 2 : 1;
      const step = { ArrowDown: columns, ArrowUp: -columns, ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (current >= 0 && step) {
        event.preventDefault();
        if (current + step < 0) input.current?.focus();
        else buttons[current + step]?.focus();
      }
      return;
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      setSelected((selected + (event.key === 'ArrowRight' ? 1 : 2)) % 3);
      input.current?.focus();
    } else if (selected === 2 && (event.key === 'ArrowDown' || event.key === 'Enter')) {
      event.preventDefault();
      toolList.current?.querySelector('button')?.focus();
    } else if (event.key === 'Enter' && event.target === input.current) {
      event.preventDefault();
      choose(selected);
    }
  }

  return (
    <section
      aria-label="新建标签"
      className="new-tab-page flex-1 min-h-0 overflow-auto bg-background text-foreground select-none"
      onKeyDown={navigate}
      onMouseDown={event => {
        if (event.button === 0 && !(event.target as Element).closest('button')) {
          event.preventDefault();
          input.current?.focus();
        }
      }}
      onPaste={event => {
        const text = event.clipboardData.getData('text/plain');
        if (!text) return;
        event.preventDefault();
        startText(tabId, text, true);
      }}
    >
      <div className="new-tab-content mx-auto relative">
        {/* 让系统输入法完成组词后再切换编辑器，保留首字与粘贴的原文。 */}
        <textarea
          aria-label={`已选${options[selected].title}，左右键切换，回车打开，直接输入或粘贴以新建文本`}
          ref={input}
          autoFocus
          spellCheck={false}
          className="absolute top-1/3 left-1/2 h-px w-px resize-none opacity-0 pointer-events-none"
          onCompositionStart={() => { composing.current = true; }}
          onCompositionEnd={event => {
            composing.current = false;
            const text = event.currentTarget.value || event.data;
            if (text) startText(tabId, text);
          }}
          onChange={event => {
            if (!composing.current && event.target.value) startText(tabId, event.target.value);
          }}
        />
        <div role="group" aria-label="选择标签类型" className="new-tab-choices">
          {options.map(({ title, caption, icon }, index) => (
            <FocusSafeButton
              key={title}
              aria-pressed={index === selected}
              aria-expanded={index === 2 ? selected === 2 : undefined}
              aria-controls={index === 2 && selected === 2 ? 'new-tab-tools' : undefined}
              onFocus={() => setSelected(index)}
              onClick={() => choose(index)}
              className="new-tab-choice"
            >
              <svg viewBox="0 0 132 100" fill="none" aria-hidden="true" className="new-tab-art"
                stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                {icon}
              </svg>
              <span className="new-tab-title">
                {title}
                {index === 2 && <ChevronDown size={15} aria-hidden="true" />}
              </span>
              <span className="new-tab-caption">{caption}</span>
              <span ref={index === selected ? activeLine : undefined} aria-hidden="true" className="selection-line bg-primary" />
            </FocusSafeButton>
          ))}
        </div>
        {selected !== 2 && (
          <div aria-hidden="true" className="new-tab-hints">
            <span><kbd>←</kbd><kbd>→</kbd>切换</span>
            <span><kbd>↵</kbd>打开</span>
          </div>
        )}
        <Reveal open={selected === 2}>
          <div id="new-tab-tools" ref={toolList} role="group" aria-label="本地工具" className="new-tab-tools grid">
            {tools.map(tool => {
              const Icon = toolIcons[tool];
              return (
                <FocusSafeButton
                  key={tool}
                  onClick={() => open(tool, tabId)}
                  className="group flex items-center gap-3 px-3 text-sm text-left hover:text-primary hover:bg-muted"
                >
                  <Icon className="text-muted-foreground group-hover:text-primary" size={18} />
                  {toolNames[tool]}
                  <ChevronRight size={15} className="ml-auto text-muted-foreground group-hover:text-primary" />
                </FocusSafeButton>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
