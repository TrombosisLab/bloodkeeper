import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = process.env.BLOODKEEPER_ROOT ?? fileURLToPath(new URL('../../../', import.meta.url))
const css = readFileSync(`${root}/apps/web/src/features/chronicles/components/chronicle-resources-workspace.css`, 'utf8')
const catalog = readFileSync(`${root}/apps/web/src/features/chronicles/components/ChronicleResourceCatalog.tsx`, 'utf8')
const marker = '/* RESOURCES_VISUAL_HIERARCHY_CASCADE_FIX_V1 */'
const fix = css.slice(css.indexOf(marker))

test('resource categories use their full desktop rail and remain two-column on mobile', () => {
  assert.ok(fix.startsWith(marker))
  assert.match(fix, /grid-template-columns: minmax\(0, 1fr\) !important/)
  assert.match(fix, /width: 100%/)
  assert.match(fix, /@media \(max-width: 760px\)[\s\S]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\) !important/)
})

test('adding an existing resource remains a clearly primary action, without changing its behavior', () => {
  assert.match(catalog, /Añadir a esta crónica/)
  assert.match(fix, /chronicle-resource-catalog__create-panel > button[\s\S]*background: linear-gradient\(135deg, #7d2538, #a83449\) !important/)
  assert.match(fix, /:disabled[\s\S]*background: #2a1b1e !important/)
})
