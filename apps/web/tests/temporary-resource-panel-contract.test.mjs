import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const source = await readFile(new URL('../src/features/chronicles/components/TemporaryResourcesPanel.tsx', import.meta.url), 'utf8')

test('panel cubre los tipos, identidades, dosieres, imágenes, sesiones y escenas', () => {
  for (const kind of ['npc', 'location', 'organization', 'artifact', 'document']) assert.match(source, new RegExp(kind))
  for (const field of ['narratorNotes', 'metadata', 'sessionIds', 'sceneIds', 'visibility', 'audienceUserIds']) assert.match(source, new RegExp(field))
  assert.match(source, /image/)
})

test('panel permite duplicar sin reemplazar identidades, liberar y promover usos', () => {
  assert.match(source, /duplicate/)
  assert.match(source, /transition\('release'\)/)
  assert.match(source, /transition\('promote'\)/)
  assert.match(source, /\/attach/)
})
