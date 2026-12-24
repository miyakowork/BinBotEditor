import { useRef, useState, type KeyboardEvent } from 'react';
import { ChevronRight } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { useSelectionLine } from '../hooks/useSelectionLine';
import { shellName, toolNames, type ToolId } from '../utils/workspaceTabs';
import { toolIcons } from './workspaceIcons';
import FocusSafeButton from './ui/FocusSafeButton';
import Reveal from './ui/Reveal';
import './NewTabPage.css';

const options = [
  {
    title: '文本编辑器', caption: '直接输入或粘贴',
    icon: (
      <>
        <path d="M8 21H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8l5 5v3M12 2v6h6" />
        <path d="m11 22 1-4 7-7a2 2 0 0 1 3 3l-7 7-4 1Zm6.5-9.5 3 3" />
      </>
    ),
  },
  {
    title: '终端', caption: `在项目中打开 ${shellName}`,
    icon: (
      <>
        <rect x="2" y="4" width="20" height="16" rx="1.5" />
        <path d="m7 9 3 3-3 3m5 0h5" />
      </>
    ),
  },
  {
    title: '工具', caption: '选择本地工具',
    icon: (
      <>
        <rect x="2" y="7" width="20" height="13" rx="1.5" />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M2 12h8m4 0h8m-12-1h4v4h-4z" />
      </>
    ),
  },
];
const tools = Object.keys(toolNames) as ToolId[];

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
    if (index === 1) open('terminal', tabId);
    if (index === 2) setSelected(index);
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
    } else if (event.key === 'ArrowDown' && selected === 2) {
      event.preventDefault();
      toolList.current?.querySelector('button')?.focus();
    } else if (event.key === 'Enter' && event.target === input.current) {
      event.preventDefault();
      if (selected === 2) toolList.current?.querySelector('button')?.focus();
      else choose(selected);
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
          aria-label="直接输入或粘贴以新建文本，左右键选择类型"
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
        <div className="grid grid-cols-3 border-b border-input">
          {options.map(({ title, caption, icon }, index) => (
            <FocusSafeButton
              key={title}
              aria-pressed={index === selected}
              aria-expanded={index === 2 ? selected === 2 : undefined}
              onFocus={() => setSelected(index)}
              onClick={() => choose(index)}
              className={`new-tab-choice relative flex min-w-0 flex-col items-center pt-3 pb-5 gap-1.5 hover:text-primary ${index === selected ? 'text-primary' : 'text-foreground'}`}
            >
              <svg viewBox="0 0 24 24" width="44" height="44" fill="none" aria-hidden="true"
                className={index === selected ? '' : 'text-muted-foreground'}
                stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                {icon}
              </svg>
              <span className="mt-1.5 text-[18px] leading-6 font-medium">{title}</span>
              <span className="new-tab-caption text-[14px] leading-5 text-muted-foreground">{caption}</span>
              <span ref={index === selected ? activeLine : undefined} aria-hidden="true" className="selection-line -bottom-px bg-primary" />
            </FocusSafeButton>
          ))}
        </div>
        <Reveal open={selected === 2}>
          <div ref={toolList} className="new-tab-tools mt-[22px] grid gap-x-10">
            {tools.map(tool => {
              const Icon = toolIcons[tool];
              return (
                <FocusSafeButton
                  key={tool}
                  onClick={() => open(tool, tabId)}
                  className="group h-[54px] flex items-center gap-[18px] px-2.5 text-[16px] text-left hover:text-primary hover:bg-muted"
                >
                  <Icon className="text-muted-foreground group-hover:text-primary" strokeWidth={1.8} size={24} />
                  {toolNames[tool]}
                  <ChevronRight size={17} className="ml-auto text-muted-foreground group-hover:text-primary" />
                </FocusSafeButton>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
