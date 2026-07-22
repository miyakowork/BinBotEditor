import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFAULT_MAX_TOOL_TABS,
  MAX_TOOL_TABS,
  MIN_TOOL_TABS,
  normalizeMaxToolTabs,
} from '../src/utils/toolTabLimit.ts';

test('exposes the approved default and range', () => {
  assert.equal(DEFAULT_MAX_TOOL_TABS, 5);
  assert.equal(MIN_TOOL_TABS, 1);
  assert.equal(MAX_TOOL_TABS, 20);
});

test('normalizes missing, invalid, fractional, and out-of-range values', () => {
  assert.equal(normalizeMaxToolTabs(undefined), 5);
  assert.equal(normalizeMaxToolTabs(null), 5);
  assert.equal(normalizeMaxToolTabs(Number.NaN), 5);
  assert.equal(normalizeMaxToolTabs('7'), 7);
  assert.equal(normalizeMaxToolTabs(6.8), 6);
  assert.equal(normalizeMaxToolTabs(0), 1);
  assert.equal(normalizeMaxToolTabs(-100), 1);
  assert.equal(normalizeMaxToolTabs(99), 20);
});
