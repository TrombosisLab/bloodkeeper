import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const editor = await readFile(resolve(root, 'src/features/chronicles/components/ChronicleSessionPreparationWorkspace.tsx'), 'utf8')
const api = await readFile(resolve(root, 'src/features/chronicles/infrastructure/chronicle-session-workspace.api.ts'), 'utf8')

test('scene editor folds the optional director details for creation and existing scenes', () => {
  assert.match(editor, /Detalles de dirección opcionales/)
  assert.match(editor, /Ficha de dirección/)
  assert.match(editor, /Guardar ficha/)
  assert.match(editor, /Tiradas sugeridas/)
  assert.match(editor, /Alternativas y transiciones/)
  assert.match(api, /narrativeContext:SessionSceneNarrativeContext/)
})
