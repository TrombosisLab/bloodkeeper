import test from 'node:test'
import assert from 'node:assert/strict'
import { parseRelationMap, emptyRelationMap } from '../dist/chronicles/domain/relationship-map.js'

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const map = edge => ({
  ...emptyRelationMap(),
  cards: [
    { id: id(1), pageId: id(1), kind: 'npc', state: 'hidden', title: 'A', summary: '', narratorNote: '', x: 0, y: 0 },
    { id: id(2), pageId: id(1), kind: 'npc', state: 'hidden', title: 'B', summary: '', narratorNote: '', x: 300, y: 0 },
  ],
  connections: [{ id: id(3), from: id(1), to: id(2), label: '', color: 'rose', relationType: 'friendship', direction: 'forward', ...edge }],
})

test('legacy connections without private narrative remain valid', () => {
  assert.equal(parseRelationMap(map({}), false).connections[0].narrative, undefined)
})

test('private narrative is retained and bounded', () => {
  const parsed = parseRelationMap(map({ narrative: { origin: 'Deuda antigua', currentState: 'Tensión' } }), false)
  assert.equal(parsed.connections[0].narrative.origin, 'Deuda antigua')
  assert.equal(parsed.connections[0].narrative.currentState, 'Tensión')
  assert.throws(() => parseRelationMap(map({ narrative: { currentState: 'x'.repeat(2001) } }), false), /Contexto narrativo de relación demasiado largo/)
})

test('all narrative metadata is rejected on shared maps', () => {
  assert.throws(() => parseRelationMap(map({ narrative: { privateNotes: 'Secreto' } }), true), /es privado/)
})

test('obsolete narrativeContext cannot bypass private-map validation', () => {
  assert.throws(() => parseRelationMap(map({ narrativeContext: { privateNotes: 'Secreto' } }), true), /Campo no admitido/)
})

test('organizations are valid linked relationship cards', () => {
  const data = map({})
  data.cards[0].reference = { type: 'ORGANIZATION', id: id(4) }
  assert.equal(parseRelationMap(data, false).cards[0].reference.type, 'ORGANIZATION')
})
