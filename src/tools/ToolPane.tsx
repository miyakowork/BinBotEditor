/// <reference types="vite/client" />
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeftRight, Check, Copy, Pipette, RefreshCw, X } from 'lucide-react';
import Button from '../components/ui/FocusSafeButton';
import { Input } from '../components/ui/input';
import { toolNames, type ToolId } from '../utils/workspaceTabs';
import {
  actions, convertColor, convertText, convertTime, generateUuids, type ColorField, type TimeField,
} from './conversions';
import { compareLines, type DiffRow } from './diff';
import { runPattern, type RegexResult } from './regex';
import RegexWorker from './regex.worker.ts?worker&inline';
import './tools.css';

function Header({ tool, children }: { tool: ToolId; children?: ReactNode }) {
  return (
    <header className="flex min-h-11 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-4 py-1">
      <h2 className="text-[15px] font-semibold">{toolNames[tool]}</h2>
      {children}
    </header>
  );
}

function CopyButton({ value, label = '结果' }: { value: string; label?: string }) {
  const request = useRef(0);
  const [result, setResult] = useState<{ id: number; ok: boolean }>();
  useEffect(() => {
    if (!result) return;
    const id = setTimeout(() => setResult(undefined), 1700);
    return () => clearTimeout(id);
  }, [result]);
  useEffect(() => {
    setResult(undefined);
    return () => { request.current++; };
  }, [value]);
  const copy = async () => {
    const id = ++request.current;
    try {
      await navigator.clipboard.writeText(value);
      if (request.current === id) setResult({ id, ok: true });
    } catch {
      if (request.current === id) setResult({ id, ok: false });
    }
  };
  const state = result ? (result.ok ? '已复制' : '复制失败') : '';
  const Icon = result ? (result.ok ? Check : X) : Copy;
  return (
    <Button variant="ghost" size="sm" className="tool-copy shrink-0" disabled={!value}
      onClick={copy} aria-label={state || '复制' + label} aria-live="polite">
      <Icon key={result?.id} size={14} className={result && (result.ok ? 'text-primary' : 'text-destructive')} />
      {state || '复制'}
    </Button>
  );
}

function Option({ children, active, toggle, title }: {
  children: ReactNode; active: boolean; toggle: () => void; title?: string;
}) {
  return <Button variant="plain" size="plain" className="tool-option" aria-pressed={active}
    title={title} onClick={toggle}>{children}</Button>;
}

function TextPane({ title, text, placeholder, edit, error }: {
  title: string; text: string; placeholder?: string; edit?: (value: string) => void; error?: string;
}) {
  return (
    <section className="tool-column">
      <div className="tool-caption">
        <span>{title}</span>
        <span className="ml-auto font-mono text-[11px] text-dim">{text.length}</span>
        {edit
          ? <Button variant="ghost" size="sm" onClick={() => edit('')} disabled={!text}
              aria-label={'清空' + title}><X size={14} />清空</Button>
          : <CopyButton value={text} label={title} />}
      </div>
      {error && <div className="tool-error" role="alert">{error}</div>}
      <textarea className="tool-text scrollbar-thin" aria-label={title} spellCheck={false}
        placeholder={placeholder} readOnly={!edit} value={text} onChange={e => edit?.(e.target.value)} />
    </section>
  );
}

function TextConverter({ tool }: { tool: keyof typeof actions }) {
  const [action, setAction] = useState<string>(actions[tool][0]);
  const [source, setSource] = useState('');
  const result = useMemo(() => convertText(tool, action, source), [tool, action, source]);
  const promote = () => {
    setSource(result.value);
    if (tool !== 'json') setAction(action === '编码' ? '解码' : '编码');
    else if (action === '转义' || action === '反转义') setAction(action === '转义' ? '反转义' : '转义');
    else setAction(action === '压缩' ? '格式化' : '压缩');
  };
  const hint = tool === 'json' ? 'JSON / JSONC' : tool === 'url' ? 'URL 参数' : 'UTF-8 文本';
  return <>
    <Header tool={tool}>
      <div className="flex flex-wrap gap-x-3">
        {actions[tool].map(name =>
          <Option key={name} active={action === name} toggle={() => setAction(name)}>{name}</Option>)}
      </div>
      <Button variant="ghost" size="sm" className="ml-auto" onClick={promote}
        disabled={!result.value || !!result.error}><ArrowLeftRight size={14} />用结果替换输入</Button>
    </Header>
    <div className="tool-split">
      <TextPane title="输入" text={source} edit={setSource}
        placeholder={`输入或粘贴${action === '解码' ? tool === 'base64' ? ' Base64' : ' URL 编码' : ' ' + hint}`} />
      <TextPane title="结果" text={result.value} error={result.error}
        placeholder={result.error ? '' : '转换结果将在这里显示'} />
    </div>
  </>;
}

function DiffCell({ row, side }: { row: DiffRow; side: 'left' | 'right' }) {
  const line = row[side];
  const removed = side === 'left';
  const change = row.changed && line;
  return (
    <div className={`tool-line ${change ? removed ? 'bg-destructive/10' : 'bg-primary/10' : ''}`}>
      {line && <>
        <span className={`tool-line-number ${change ? removed ? 'text-destructive' : 'text-primary' : 'text-dim'}`}>
          {line.n} {change ? removed ? '−' : '+' : ' '}
        </span>
        <span>{line.text}</span>
      </>}
    </div>
  );
}

function DiffPane() {
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [changedOnly, setChangedOnly] = useState(false);
  const [limit, setLimit] = useState(300);
  const diff = useMemo(() => compareLines(left, right), [left, right]);
  const rows = useMemo(() => changedOnly ? diff?.rows.filter(row => row.changed) : diff?.rows, [changedOnly, diff]);
  const changed = diff && (diff.added || diff.removed);
  return <>
    <Header tool="diff">
      <Option active={changedOnly} toggle={() => setChangedOnly(!changedOnly)}>仅看差异</Option>
      <Button variant="ghost" size="sm" className="ml-auto" onClick={() => { setLeft(right); setRight(left); }}>
        <ArrowLeftRight size={14} />交换左右
      </Button>
    </Header>
    <div className="tool-split tool-diff-input">
      <TextPane title="原文" text={left} edit={setLeft} placeholder="粘贴原始文本" />
      <TextPane title="新文本" text={right} edit={setRight} placeholder="粘贴修改后的文本" />
    </div>
    <div className="tool-caption border-t" role="status">
      <span>逐行对比</span>
      {!diff ? <span className="text-destructive">内容差异过大，请分段对比</span>
        : changed ? <>
          <span className="font-mono text-primary">+{diff.added}</span>
          <span className="font-mono text-destructive">−{diff.removed}</span>
        </> : <span>{left || right ? '内容一致' : '等待输入'}</span>}
    </div>
    <div className="tool-results scrollbar-thin">
      {rows?.slice(0, limit).map((row, index) =>
        <div className="tool-row" key={index}>
          <DiffCell row={row} side="left" /><DiffCell row={row} side="right" />
        </div>)}
      {rows && rows.length > limit &&
        <Button size="sm" variant="outline" className="m-3" onClick={() => setLimit(limit + 300)}>
          显示更多 · 还剩 {rows.length - limit} 行
        </Button>}
    </div>
  </>;
}

const flags = { g: '全局匹配', i: '忽略大小写', m: '多行模式', s: '点匹配换行', u: 'Unicode 模式' };

function RegexPane({ active }: { active: boolean }) {
  const [pattern, setPattern] = useState('');
  const [source, setSource] = useState('');
  const [options, setOptions] = useState('g');
  const [result, setResult] = useState<RegexResult | null>(null);
  useEffect(() => {
    if (!active || !pattern) return;
    let cancel: (() => void) | undefined;
    const delay = setTimeout(() => {
      try {
        cancel = runPattern(new RegexWorker(), { pattern, flags: options, source }, setResult);
      } catch {
        setResult({ matches: [], error: '无法启动匹配线程' });
      }
    }, 180);
    return () => { clearTimeout(delay); cancel?.(); };
  }, [active, pattern, options, source]);
  const toggle = (flag: string) => {
    setResult(null);
    setOptions(options.includes(flag) ? options.replace(flag, '') : options + flag);
  };
  const matches = result?.matches ?? [];
  return <>
    <Header tool="regex">
      <div className="ml-auto flex gap-3 font-mono">
        {Object.entries(flags).map(([flag, label]) =>
          <Option key={flag} active={options.includes(flag)} title={label} toggle={() => toggle(flag)}>{flag}</Option>)}
      </div>
    </Header>
    <div className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-2 font-mono text-sm text-muted-foreground">
      / <Input className="h-8 flex-1" aria-label="正则表达式" value={pattern} spellCheck={false}
        onChange={e => { setPattern(e.target.value); setResult(null); }} placeholder={'输入表达式，例如 \\d+'} />
      /{options}
    </div>
    <div className="tool-split">
      <TextPane title="测试文本" text={source} edit={value => { setSource(value); setResult(null); }}
        placeholder="输入要匹配的文本" />
      <section className="tool-column">
        <div className="tool-caption" role="status">
          <span>{!pattern ? '匹配结果' : !result ? '匹配中…' : result.truncated ? '仅显示前 500 项' : `${matches.length} 处匹配`}</span>
          <div className="ml-auto"><CopyButton label="匹配项"
            value={matches.map(m => source.slice(m.start, m.end)).join('\n')} /></div>
        </div>
        {result?.error ? <div role="alert" className="tool-error">{result.error}</div>
          : <div className="tool-results scrollbar-thin">
            {matches.map(({ start, end, groups }, i) =>
              <div className="border-b border-border px-4 py-2" key={i}>
                <div className="mb-1 font-mono text-[11px] text-muted-foreground">#{i+1} · {start} – {end}</div>
                <mark className="bg-ring/20 text-foreground">{start === end ? '空匹配' : source.slice(start, end)}</mark>
                {groups.map((group, j) => <div className="mt-1 text-muted-foreground" key={j}>${j+1}　{group}</div>)}
              </div>)}
          </div>}
      </section>
    </div>
  </>;
}

function Field({ label, text, edit, invalid, placeholder }: {
  label: string; text: string; edit: (value: string) => void; invalid: boolean; placeholder: string;
}) {
  return <div className="tool-field">
    <span>{label}</span>
    <Input className="min-w-0 flex-1 font-mono text-[13px]" aria-label={label} spellCheck={false}
      aria-invalid={invalid} placeholder={placeholder} value={text} onChange={e => edit(e.target.value)} />
    <CopyButton value={invalid ? '' : text} label={label} />
  </div>;
}

function TimePane() {
  const [field, setField] = useState<TimeField>('毫秒');
  const [text, setText] = useState(() => String(Date.now()));
  const times = convertTime(field, text);
  const update = (name: TimeField, value: string) => { setField(name); setText(value); };
  return <>
    <Header tool="timestamp">
      <Button className="ml-auto" size="sm" variant="outline" onClick={() => update('毫秒', String(Date.now()))}>
        <RefreshCw size={14} />当前时间
      </Button>
    </Header>
    <div className="tool-form">
      <div className="flex flex-wrap justify-between gap-2 border-b border-border pb-3 text-xs text-muted-foreground">
        <span>Unix 时间戳</span><span className="font-mono">{Intl.DateTimeFormat().resolvedOptions().timeZone}</span>
      </div>
      {(['秒', '毫秒', '本地时间', 'UTC'] as const).map((name, index) =>
        <Field key={name} label={name} text={name === field ? text : times?.[name] ?? ''}
          placeholder={index < 2 ? '输入时间戳' : 'YYYY-MM-DD HH:mm:ss.SSS'}
          invalid={name === field && !times} edit={value => update(name, value)} />)}
      {!times && <div className="tool-error" role="alert">请输入有效的时间戳或日期时间</div>}
    </div>
  </>;
}

function ColorPane() {
  const [field, setField] = useState<ColorField>('HEX');
  const [text, setText] = useState('#3DDC84');
  const values = convertColor(field, text);
  const update = (name: ColorField, value: string) => { setField(name); setText(value); };
  const samples = { HEX: '#3DDC84', RGB: 'rgb(61, 220, 132)', HSL: 'hsl(147, 69%, 55%)' };
  return <>
    <Header tool="color" />
    <div className="tool-form">
      <label className="tool-swatch" style={{ backgroundColor: values?.HEX }}>
        <input type="color" aria-label="选择颜色" value={values?.HEX ?? '#3ddc84'}
          onChange={e => update('HEX', e.target.value.toUpperCase())} />
        <span className="flex items-center gap-1 rounded bg-background px-2 py-1 text-xs">
          <Pipette size={14} />选择颜色
        </span>
      </label>
      {(['HEX', 'RGB', 'HSL'] as const).map(name =>
        <Field key={name} label={name} text={name === field ? text : values?.[name] ?? ''}
          placeholder={samples[name]} invalid={name === field && !values} edit={value => update(name, value)} />)}
      {!values && <div className="tool-error" role="alert">请检查 {field} 颜色格式和数值范围</div>}
    </div>
  </>;
}

function UuidPane() {
  const [count, setCount] = useState('1');
  const [ids, setIds] = useState(() => generateUuids(1));
  const valid = /^\d+$/.test(count) && Number(count) > 0 && Number(count) <= 1000;
  const generate = () => { if (valid) setIds(generateUuids(Number(count))); };
  return <>
    <Header tool="uuid">
      <span className="font-mono text-xs text-muted-foreground">v4</span>
      <div className="ml-auto flex items-center gap-2">
        <label className="flex items-center gap-2 text-xs text-muted-foreground">数量
          <Input aria-label="生成数量" className="h-7 w-20 px-2 font-mono text-xs"
            type="number" min={1} max={1000} value={count} onChange={e => setCount(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') generate(); }} />
        </label>
        <Button variant="default" size="sm" disabled={!valid} onClick={generate}>生成</Button>
      </div>
    </Header>
    {!valid && <div role="alert" className="tool-error">请输入 1 到 1000 的整数</div>}
    <TextPane title={`结果 · ${ids.length} 个`} text={ids.join('\n')} />
  </>;
}

export default function ToolPane({ tool, active }: { tool: ToolId; active: boolean }) {
  return (
    <section className="tool-pane h-full w-full" aria-label={toolNames[tool]} data-tool={tool}>
      {tool === 'timestamp' ? <TimePane />
        : tool === 'uuid' ? <UuidPane />
        : tool === 'color' ? <ColorPane />
        : tool === 'diff' ? <DiffPane />
        : tool === 'regex' ? <RegexPane active={active} />
        : <TextConverter tool={tool} key={tool} />}
    </section>
  );
}
