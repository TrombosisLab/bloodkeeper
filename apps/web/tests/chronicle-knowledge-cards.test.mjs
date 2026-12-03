import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildNarratorContext } from '../src/features/chronicles/domain/chronicle-narrator-export.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const editor = await readFile(resolve(root, 'src/features/chronicles/components/ChronicleStoryGuideWorkspace.tsx'), 'utf8')
const types = await readFile(resolve(root, 'src/features/chronicles/types/chronicle-story-api.types.ts'), 'utf8')

const sources = () => ({
  shared: { chronicle: { id: 'c', name: 'Crónica', description: '' }, sessions: [], stories: [], notes: [], context: { characters: [], npcs: [], locations: [], resources: [] }, board: { connections: [] }, maps: [] },
  narratorId: 'n', viewerUserId: 'n', notes: [], resources: [],
  stories: [{ id: 's', chronicleId: 'c', title: 'Historia', status: 'planned', milestones: [], reminders: [], sessions: [], narratorGuide: { cards: [{ id: 'clue', title: 'Marca', kind: 'clue', state: 'hidden', summary: '', narratorNote: '', x: 0, y: 0, knowledge: { classification: 'rumor', whoKnows: 'Alma lo sospecha; la coterie no lo sabe' } }], connections: [] } }],
})

test('knowledge editor distinguishes classification from discovery state and stays narrator-only', () => {
  assert.match(editor, /Conocimiento y fiabilidad/)
  assert.match(editor, /Quién conoce esta información/)
  assert.match(editor, /El estado indica si sigue pendiente, se descubrió o se resolvió/)
  assert.match(types, /ChronicleKnowledgeClassification = 'confirmed' \| 'false' \| 'rumor' \| 'hypothesis'/)
})

test('narrator export carries knowledge classification and awareness without inventing empty data', () => {
  const result = buildNarratorContext(sources())
  assert.match(result, /Naturaleza de la información: Rumor/)
  assert.match(result, /Alma lo sospecha; la coterie no lo sabe/)
  const empty = sources()
  empty.stories[0].narratorGuide.cards[0].knowledge = {}
  assert.doesNotMatch(buildNarratorContext(empty), /Naturaleza de la información|Quién conoce esta información/)
})
