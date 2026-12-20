import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'

const repoRoot = resolve(import.meta.dirname, '..')

test('the app exposes a visible fallback when the release frontend fails to start', () => {
  const html = readFileSync(resolve(repoRoot, 'index.html'), 'utf8')

  assert.match(html, /id="startup-fallback" hidden role="alert"/)
  assert.match(html, /!root\?\.childElementCount/)
  assert.match(html, /window\.addEventListener\('error'/)
  assert.match(html, /window\.addEventListener\('unhandledrejection'/)
  assert.match(html, /document\.getElementById\('boot'\)\?\.remove\(\)/)
})
