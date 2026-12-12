import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const editor = await readFile(resolve(root, 'src/features/chronicles/components/ChronicleSessionPreparationWorkspace.tsx'), 'utf8')
const api = await readFile(resolve(root, 'src/features/chronicles/infrastructure/chronicle-session-workspace.api.ts'), 'utf8')
const director = await readFile(resolve(root, 'src/features/chronicles/components/DirectorDesk.tsx'), 'utf8')
const directorCss = await readFile(resolve(root, 'src/features/chronicles/components/director-desk.css'), 'utf8')

test('scene editor folds the optional director details for creation and existing scenes', () => {
  assert.match(editor, /Detalles de dirección opcionales/)
  assert.match(editor, /Ficha de dirección/)
  assert.match(editor, /Guardar ficha/)
  assert.match(editor, /Tiradas sugeridas/)
  assert.match(editor, /Alternativas y transiciones/)
  assert.match(api, /narrativeContext:SessionSceneNarrativeContext/)
})

test('director dice suggestions separate title and mechanics in a readable card', () => {
  assert.match(director, /<strong>\{roll\.title\}<\/strong><span>\{roll\.mode === 'static' \?/)
  assert.match(directorCss, /\.director-roll-suggestions li>div\{display:grid;gap:/)
  assert.match(directorCss, /\.director-roll-suggestions li>div>span\{display:block/)
})
