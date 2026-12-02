import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const tabletStyles = readFileSync(
  fileURLToPath(new URL('../src/styles/tablet-workspaces.css', import.meta.url)),
  'utf8',
)

test('tablet chronicle navigation does not reserve the unused bottom gutter', () => {
  assert.match(
    tabletStyles,
    /body \.application-shell:has\(\.chronicle-detail\) \.app-navigation-shell \{ padding-bottom: 12px; \}/,
  )
  assert.doesNotMatch(
    tabletStyles,
    /body \.application-shell:has\(\.chronicle-space\) \.app-navigation-shell/,
  )
})
