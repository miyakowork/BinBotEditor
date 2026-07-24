import assert from 'node:assert/strict';
import test from 'node:test';

import {
  convertTime,
  formatDateTime,
  getTimeShortcutValue,
  parseTimestamp,
  type DateTimePreset,
  type TimeShortcut,
} from '../src/tools/timeTools.ts';

test('converts one input into every common time representation', () => {
  const timestamp = convertTime('1710000000');
  assert.equal(timestamp.ok, true);
  if (timestamp.ok) {
    assert.equal(timestamp.value.source, 'Unix 秒');
    assert.equal(timestamp.value.unixSeconds, '1710000000');
    assert.equal(timestamp.value.unixMilliseconds, '1710000000000');
    assert.equal(timestamp.value.iso, '2024-03-09T16:00:00.000Z');
  }

  const local = convertTime('2024-02-29 07:08:09');
  assert.equal(local.ok, true);
  if (local.ok) {
    assert.equal(local.value.source, '本地日期时间');
    assert.equal(local.value.local, '2024-02-29 07:08:09');
    assert.equal(local.value.date, '2024-02-29');
    assert.equal(local.value.time, '07:08:09');
  }
});

test('detects Unix seconds and milliseconds at the documented threshold', () => {
  const seconds = parseTimestamp('1710000000');
  assert.equal(seconds.ok, true);
  if (seconds.ok) {
    assert.equal(seconds.value.unit, 'seconds');
    assert.equal(seconds.value.milliseconds, 1_710_000_000_000);
    assert.equal(seconds.value.iso, '2024-03-09T16:00:00.000Z');
  }

  const belowThreshold = parseTimestamp('99999999999');
  assert.equal(belowThreshold.ok, true);
  if (belowThreshold.ok) assert.equal(belowThreshold.value.unit, 'seconds');

  const atThreshold = parseTimestamp('100000000000');
  assert.equal(atThreshold.ok, true);
  if (atThreshold.ok) assert.equal(atThreshold.value.unit, 'milliseconds');

  const milliseconds = parseTimestamp('1710000000000');
  assert.equal(milliseconds.ok, true);
  if (milliseconds.ok) {
    assert.equal(milliseconds.value.unit, 'milliseconds');
    assert.equal(milliseconds.value.iso, '2024-03-09T16:00:00.000Z');
  }
});

test('rejects blank, decimal, non-numeric, unsafe, and out-of-range timestamps', () => {
  for (const input of ['', '1.5', '12ms', '9007199254740992', '9999999999999999']) {
    const result = parseTimestamp(input);
    assert.equal(result.ok, false, input);
    if (!result.ok) assert.ok(result.error.length > 0);
  }
});

test('formats strict local date-time input with every preset', () => {
  const input = '2024-02-29 07:08:09';
  const expected: Record<DateTimePreset, string> = {
    'local-date-time': input,
    iso: new Date(2024, 1, 29, 7, 8, 9).toISOString(),
    date: '2024-02-29',
    time: '07:08:09',
  };

  for (const preset of Object.keys(expected) as DateTimePreset[]) {
    const result = formatDateTime(input, preset);
    assert.equal(result.ok, true, preset);
    if (result.ok) assert.equal(result.value, expected[preset]);
  }
});

test('formats ISO and Unix timestamp inputs without locale-dependent parsing', () => {
  const iso = formatDateTime('2024-03-09T16:00:00.000Z', 'iso');
  assert.deepEqual(iso, { ok: true, value: '2024-03-09T16:00:00.000Z' });

  const timestamp = formatDateTime('1710000000', 'iso');
  assert.deepEqual(timestamp, { ok: true, value: '2024-03-09T16:00:00.000Z' });
});

test('rejects ambiguous, impossible, blank, and out-of-range date-time input', () => {
  for (const input of ['', '03/04/2024', '2023-02-29 12:00:00', '2024-13-01 00:00:00', '9999999999999999']) {
    const result = formatDateTime(input, 'local-date-time');
    assert.equal(result.ok, false, input);
    if (!result.ok) assert.ok(result.error.length > 0);
  }
});

test('builds local calendar shortcuts without relying on elapsed milliseconds', () => {
  const now = new Date(2026, 6, 24, 15, 16, 17, 500);
  const expected: Record<TimeShortcut, string> = {
    'today-start': '2026-07-24 00:00:00',
    'today-end': '2026-07-24 23:59:59',
    'yesterday-start': '2026-07-23 00:00:00',
    'yesterday-end': '2026-07-23 23:59:59',
    'week-start': '2026-07-20 00:00:00',
    'week-end': '2026-07-26 23:59:59',
    'month-start': '2026-07-01 00:00:00',
    'month-end': '2026-07-31 23:59:59',
  };

  for (const shortcut of Object.keys(expected) as TimeShortcut[]) {
    assert.equal(getTimeShortcutValue(shortcut, now), expected[shortcut], shortcut);
  }
});
