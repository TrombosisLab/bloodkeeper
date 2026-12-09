import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const css = await readFile(new URL('../src/features/chronicles/components/chronicle-resources-workspace.css', import.meta.url), 'utf8')

test('temporary resource panel spans archive width and stacks on mobile', () => {
  assert.match(css, /data-section="temporary"\]\s+\.temporary-resources\s*\{[^}]*grid-column:\s*1\s*\/\s*-1;/s)
  assert.match(css, /@media\s*\(max-width:\s*760px\)[\s\S]*?\.temporary-resources__layout\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\);/)
})
