import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const workspace = await readFile(resolve(root, 'src/features/chronicles/components/ChronicleStoryWorkspace.tsx'), 'utf8')
const css = await readFile(resolve(root, 'src/features/chronicles/components/chronicle-story-workspace.css'), 'utf8')
const types = await readFile(resolve(root, 'src/features/chronicles/types/chronicle-story-api.types.ts'), 'utf8')

test('story narrative editor is folded, narrator-labeled and saves through revision-aware update', () => {
  assert.match(workspace, /<section className="story-section story-narrative"/)
  assert.match(workspace, /Solo Narrador · privado/)
  assert.match(workspace, /<details className="story-narrative__disclosure">/)
  assert.match(workspace, /expectedRevision: selected\.revision, narrativeContext: narrativeContextToSave/)
})

test('planning is distinguished from confirmed consequences and linked actor perspective is editable', () => {
  assert.match(workspace, /Próximos movimientos planificados/)
  assert.match(workspace, /Consecuencias confirmadas/)
  assert.match(workspace, /Intereses de los participantes/)
  assert.match(workspace, /Qué sabe/)
  assert.match(workspace, /Qué oculta/)
  assert.match(types, /ChronicleStoryNarrativeContext/)
  assert.match(types, /ChronicleStoryNarrativeParticipantKind = 'character' \| 'npc' \| 'organization'/)
  assert.match(workspace, /selected\.organizations[\s\S]*kind: 'organization'/)
  assert.match(workspace, /ContextGroup title="Organizaciones"/)
  assert.match(css, /@media \(max-width: 560px\)[\s\S]*\.story-narrative__fields \{ grid-template-columns: 1fr; \}/)
})
