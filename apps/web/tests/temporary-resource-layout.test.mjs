import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const css = await readFile(new URL('../src/features/chronicles/components/chronicle-resources-workspace.css', import.meta.url), 'utf8')

test('temporary resource panel spans archive width and stacks on mobile', () => {
  assert.match(css, /data-section="temporary"\]\s+\.temporary-resources\s*\{[^}]*grid-column:\s*1\s*\/\s*-1;/s)
  assert.match(css, /@media\s*\(max-width:\s*760px\)[\s\S]*?\.temporary-resources__layout\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\);/)
})

test('temporary resource forms use bounded responsive grids instead of inline controls', () => {
  assert.match(css, /\.temporary-resources__new-slot\s*\{[^}]*display:\s*grid/s)
  assert.match(css, /\.temporary-resources__detail form\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s)
  assert.match(css, /\.temporary-resources__detail form\s*>\s*label\s*\{[^}]*display:\s*grid/s)
  assert.match(css, /@media\s*\(max-width:\s*760px\)[\s\S]*?\.temporary-resources__detail form\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\);/)
})
