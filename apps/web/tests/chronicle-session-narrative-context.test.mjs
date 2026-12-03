import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const editor = await readFile(resolve(root, 'src/features/chronicles/components/ChronicleSessionPanel.tsx'), 'utf8')
const types = await readFile(resolve(root, 'src/features/chronicles/types/chronicle-api.types.ts'), 'utf8')

test('session narrative preparation is folded and distinguishes planning from actual results', () => {
  assert.match(editor, /Guion narrativo · detalles opcionales/)
  assert.match(editor, /Gancho inicial/)
  assert.match(editor, /Revelaciones previstas/)
  assert.match(editor, /Acontecimientos confirmados/)
  assert.match(editor, /Cabos pendientes/)
  assert.match(editor, /narrativeContext: Object\.fromEntries/)
  assert.match(types, /ChronicleSessionNarrativeContextApi/)
})
