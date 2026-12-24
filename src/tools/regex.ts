export type PatternInput = { pattern: string; flags: string; source: string };
type Match = { start: number; end: number; groups: string[] };
export type RegexResult = { matches: Match[]; truncated?: boolean; error?: string };

// Run only inside the dedicated worker. matchAll advances after empty matches,
// including Unicode surrogate pairs, without mutating a shared lastIndex.
export function evaluatePattern({ pattern, flags, source }: PatternInput): RegexResult {
  const matches: Match[] = [];
  try {
    const regex = new RegExp(pattern, flags);
    const results = regex.global ? source.matchAll(regex) : [regex.exec(source)];
    for (const match of results) {
      if (!match) break;
      if (matches.length >= 500) return { matches, truncated: true };
      const start = match.index ?? 0;
      matches.push({
        start, end: start + match[0].length,
        groups: match.slice(1, 11).map(value => value?.slice(0, 100) ?? '—'),
      });
    }
    return { matches };
  } catch {
    return { matches: [], error: '表达式无效，请检查括号、转义和匹配选项' };
  }
}

export function runPattern(worker: Worker, input: PatternInput, done: (result: RegexResult) => void) {
  let finished = false;
  const cancel = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    worker.terminate();
  };
  const finish = (result: RegexResult) => {
    if (finished) return;
    cancel();
    done(result);
  };
  const timer = setTimeout(() => finish({ matches: [], error: '匹配超时，已停止。请简化表达式' }), 800);
  worker.onmessage = (event: MessageEvent<RegexResult>) => finish(event.data);
  worker.onerror = () => finish({ matches: [], error: '匹配线程启动失败' });
  try {
    worker.postMessage(input);
  } catch {
    finish({ matches: [], error: '无法发送匹配请求' });
  }
  return cancel;
}
