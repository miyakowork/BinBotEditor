import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { convertColor, convertText, convertTime, generateUuids } from '../src/tools/conversions.ts';
import { compareLines } from '../src/tools/diff.ts';
import { evaluatePattern, runPattern, type RegexResult } from '../src/tools/regex.ts';

test('JSON tools preserve duplicate keys and precision through all five operations', () => {
  const input = '// config\n{"id":9007199254740993,"id":1.230e400,"nested":"[12345678901234567890]",}';
  const format = convertText('json', '格式化', input);
  assert.equal(format.error, undefined);
  assert.match(format.value, /\/\/ config/);
  const compact = convertText('json', '压缩', format.value);
  assert.equal(compact.value, '{"id":9007199254740993,"id":1.230e400,"nested":"[12345678901234567890]"}');
  assert.match(convertText('json', '深度解析', input).value, /"nested": \[\s+12345678901234567890/);
  assert.equal(convertText('json', '反转义', convertText('json', '转义', input).value).value, input);
  assert.match(convertText('json', '格式化', '{"a":}').error!, /行/);
  assert.ok(convertText('json', '压缩', '{').error);
  assert.ok(convertText('json', '反转义', '\\x').error);
});

test('UTF-8 base64 and URL components round trip BOM, whitespace and Unicode', () => {
  const source = '\ufeff中文 + /? &🚀\n'.repeat(1000);
  for (const tool of ['base64', 'url'] as const) {
    const encoded = convertText(tool, '编码', source).value;
    assert.equal(convertText(tool, '解码', encoded).value, source);
  }
  assert.equal(convertText('url', '编码', '/ a?b+c&').value, '%2F%20a%3Fb%2Bc%26');
  assert.equal(convertText('base64', '编码', '中文').value, '5Lit5paH');
  assert.ok(convertText('base64', '解码', '/w==').error);
  assert.ok(convertText('base64', '解码', '@@@').error);
  assert.ok(convertText('url', '解码', '%A').error);
});

test('Unix timestamp, local and UTC conversions validate dates and preserve milliseconds', () => {
  const utc = convertTime('秒', '0')!;
  assert.equal(utc.UTC, '1970-01-01 00:00:00.000');
  assert.equal(convertTime('UTC', utc.UTC)?.毫秒, '0');
  assert.equal(convertTime('本地时间', utc.本地时间)?.秒, '0');
  assert.equal(convertTime('秒', '-0.001')?.毫秒, '-1');
  assert.equal(convertTime('毫秒', '1699200000123')?.秒, '1699200000.123');
  assert.equal(convertTime('UTC', '2024-02-29T12:30:10.1')?.UTC, '2024-02-29 12:30:10.100');
  for (const text of ['2026-02-29', '2025-13-01', '2025-01-01 25:00', '']) {
    assert.equal(convertTime('UTC', text), null);
  }
  assert.equal(convertTime('秒', '12.3456'), null);
  assert.equal(convertTime('毫秒', '1e9'), null);
});

test('color conversions handle shorthand, grayscale, hue wrap and high-fidelity round trips', () => {
  assert.deepEqual(convertColor('HEX', '#f00'), { HEX: '#FF0000', RGB: 'rgb(255, 0, 0)', HSL: 'hsl(0, 100%, 50%)' });
  assert.equal(convertColor('RGB', '128 128 128')?.HEX, '#808080');
  assert.equal(convertColor('HSL', 'hsl(-120deg 100% 50%)')?.HEX, '#0000FF');
  assert.equal(convertColor('HSL', '480,100,50')?.HEX, '#00FF00');
  for (const hex of ['3DDC84', '0E855C', '808080', 'FFFFFF', '000000', 'FEFE07', '123ABC']) {
    const { RGB, HSL } = convertColor('HEX', hex)!;
    assert.equal(convertColor('RGB', RGB)?.HEX, '#' + hex);
    assert.equal(convertColor('HSL', HSL)?.HEX, '#' + hex);
  }
  assert.equal(convertColor('RGB', 'rgb(256,1,0)'), null);
  assert.equal(convertColor('HSL', '300 110% 5%'), null);
  assert.equal(convertColor('HEX', '#1234'), null);
});

test('UUID batches are RFC v4 and bounded', () => {
  const ids = generateUuids(1000);
  assert.equal(new Set(ids).size, 1000);
  for (const id of ids) assert.match(id, /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/);
  for (const invalid of [0, -1, 1.1, 1001, NaN]) assert.throws(() => generateUuids(invalid), RangeError);
});

test('line comparison aligns substitutions, insertions, empty lines and final newline differences', () => {
  const result = compareLines('one\r\ntwo\r\nthree', 'one\n2\nmore\nthree')!;
  assert.equal(result.added, 2);
  assert.equal(result.removed, 1);
  assert.deepEqual(result.rows.map(row => [row.left?.n, row.right?.n, row.changed]), [
    [1, 1, false], [2, 2, true], [undefined, 3, true], [3, 4, false],
  ]);
  assert.equal(compareLines('', '')?.rows.length, 0);
  assert.equal(compareLines('a\n', 'a')?.removed, 1);
  assert.equal(compareLines('a\n\nb', 'a\nb')?.rows[1].left?.text, '');
});

test('regex matches correctly handle flags, groups, empty Unicode matches and a result limit', () => {
  const match = (pattern: string, flags: string, source: string) => evaluatePattern({ pattern, flags, source });
  assert.deepEqual(match('(foo)', 'i', 'Foo Foo').matches, [{ start: 0, end: 3, groups: ['Foo'] }]);
  assert.deepEqual(match('(?:)', 'gu', '🙂').matches.map(m => m.start), [0, 2]);
  assert.equal(match('^foo', 'gm', 'foo\nfoo').matches.length, 2);
  assert.ok(match('[', 'g', 'x').error);
  assert.equal(match('x', 'g', 'x'.repeat(501)).truncated, true);
  assert.equal(match('x', 'g', 'x'.repeat(500)).matches.length, 500);
});

test('the packaged WebView allows local inline workers despite Tauri script-src rewriting', () => {
  const config = JSON.parse(readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
  const directives = config.app.security.csp.split(';').map((entry: string) => entry.trim().split(/\s+/));
  const worker = directives.find(([key]: string[]) => key === 'worker-src');
  assert.deepEqual(new Set(worker?.slice(1)), new Set(["'self'", 'blob:']));
});

test('an unresponsive regex worker is terminated and late messages cannot replace results', async () => {
  let terminated = 0;
  const worker = { postMessage() {}, terminate() { terminated++; } } as unknown as Worker;
  const input = { pattern: 'x', flags: 'g', source: 'abc' };
  const results: RegexResult[] = [];
  const timeout = await new Promise<RegexResult>(resolve => {
    runPattern(worker, input, result => { results.push(result); resolve(result); });
  });
  assert.match(timeout.error!, /超时/);
  assert.equal(terminated, 1);
  worker.onmessage!({ data: { matches: [] } } as MessageEvent);
  assert.equal(results.length, 1);
  const cancel = runPattern(worker, input, () => assert.fail('cancelled match must not be delivered'));
  cancel();
  worker.onmessage!({ data: { matches: [] } } as MessageEvent);
  assert.equal(terminated, 2);
});
