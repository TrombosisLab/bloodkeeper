import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'

const component = await readFile(new URL('../src/features/chronicle-space/components/ChronicleSpacePrototype.tsx', import.meta.url), 'utf8')
const api = await readFile(new URL('../src/features/notebook/infrastructure/notebook.api.ts', import.meta.url), 'utf8')
const controller = await readFile(new URL('../../api/src/chronicles/presentation/chronicle-notebook.controller.ts', import.meta.url), 'utf8')

test('solo quien puede editar una tarjeta ve sus acciones de edición y eliminación', () => {
  assert.match(component, /selected\.kind === 'NOTA' && selectedNote\?\.canEdit/)
  assert.match(component, /<button className="detail-secondary" type="button" onClick=\{openEditNote\}>Editar nota<\/button>/)
  assert.match(component, /Eliminar tarjeta/)
})

test('el borrado pide confirmación, archiva por API y retira la tarjeta de la sala', () => {
  assert.match(component, /if \(!chronicleId \|\| !note\?\.canEdit \|\| archivingNoteId === note\.id\) return/)
  assert.match(component, /window\.confirm\(/)
  assert.match(component, /notebookApi\.archive\(chronicleId, note\.id\)/)
  assert.match(component, /setNotes\(\(current\) => current\.filter\(\(item\) => item\.id !== note\.id\)\)/)
  assert.match(api, /archive: \(id: string, noteId: string\)[\s\S]*?method: 'DELETE'/)
})

test('el servidor conserva la restricción: narrador o autor, nadie más', () => {
  assert.match(controller, /if \(!narrator && existing\.authorUserId !== userId\) throw new ForbiddenException\(\{ code: 'CHRONICLE_NOTE_DELETE_DENIED' \}\)/)
})
