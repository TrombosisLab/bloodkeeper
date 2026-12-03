import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = path => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')

test('the narrator can inspect saved world-move and clock changes without auto-advancing them', () => {
  const api = read('../src/features/chronicles/infrastructure/chronicle-backdrop.api.ts')
  const workspace = read('../src/features/chronicles/components/ChronicleBackdropWorkspace.tsx')
  assert.match(api, /loadWorldMoveHistory = \(id: string, noteId: string/)
  assert.match(api, /\/world-moves\/history\?noteId=/)
  assert.match(workspace, /Consultar historial de cambios/)
  assert.match(workspace, /Ver estado anterior y nuevo/)
  assert.match(workspace, /status_changed: 'Estado cambiado'/)
  assert.match(workspace, /clock_changed: 'Reloj cambiado'/)
  assert.match(workspace, /Un plan no ocurre automáticamente/)
  assert.match(workspace, /Marca «Realizado» solo cuando haya sucedido/)
})
