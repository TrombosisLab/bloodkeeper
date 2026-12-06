import assert from 'node:assert/strict'
import test from 'node:test'
import { applyStoryGuideActions } from '../src/features/chronicles/domain/story-guide-ai-actions.mjs'

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const cards = Array.from({ length: 7 }, (_, index) => ({
  id: id(index + 1), kind: 'clue', state: 'hidden', title: `Tarjeta ${index + 1}`,
  summary: 'Resumen intacto', narratorNote: 'Nota privada intacta', x: index * 10, y: index * 20,
}))
const guide = {
  pages: [{ id: id(50), title: 'Página privada' }],
  cards: [
    { ...cards[0], resourceIds: [id(80), id(81)] },
    { ...cards[1], resourceIds: [id(80)] },
    ...cards.slice(2),
  ],
  connections: [
    { id: id(20), from: id(1), to: id(2), label: '', color: 'rose' },
    { id: id(21), from: id(1), to: id(3), label: '', color: 'gold' },
    { id: id(22), from: id(1), to: id(4), label: '', color: 'blue' },
    { id: id(23), from: id(1), to: id(5), label: 'marca temporal', color: 'green' },
    { id: id(24), from: id(1), to: id(6), label: '', color: 'rose' },
    { id: id(25), from: id(1), to: id(7), label: '', color: 'gold' },
  ],
}
const options = { storyId: id(90), resourceIds: [id(80), id(81)] }

test('mantiene conexiones sin etiqueta válidas al revisar una guía con seis conexiones', () => {
  const result = applyStoryGuideActions(guide, [
    { type: 'update_connection', connectionId: id(20), expected: { from: id(1) }, changes: { from: id(3) } },
    { type: 'update_connection', connectionId: id(21), expected: { label: '' }, changes: { label: 'pista verbal' } },
    { type: 'update_connection', connectionId: id(23), expected: { label: 'marca temporal' }, changes: { label: '' } },
    { type: 'remove_connection', connectionId: id(22), expected: { from: id(1), to: id(4), label: '', color: 'blue' } },
    { type: 'remove_connection', connectionId: id(25), expected: { from: id(1), to: id(7), label: '', color: 'gold' } },
    { type: 'add_connection', connection: { id: id(26), from: id(2), to: id(7), label: '', color: 'blue' } },
  ], options)

  assert.equal(result.connections.length, 5)
  assert.deepEqual(result.connections.find(edge => edge.id === id(20)), { id: id(20), from: id(3), to: id(2), label: '', color: 'rose' })
  assert.equal(result.connections.find(edge => edge.id === id(21)).label, 'pista verbal')
  assert.equal(result.connections.find(edge => edge.id === id(23)).label, '')
  assert.equal(result.connections.find(edge => edge.id === id(24)).label, '')
  assert.equal(result.connections.find(edge => edge.id === id(26)).label, '')
  assert.equal(result.cards[0].narratorNote, 'Nota privada intacta')
  assert.equal(result.cards[0].state, 'hidden')
  assert.equal(guide.connections.length, 6)
})

test('no normaliza las precondiciones y rechaza etiquetas esperadas obsoletas', () => {
  assert.throws(() => applyStoryGuideActions(guide, [{
    type: 'update_connection', connectionId: id(20), expected: { label: ' ' }, changes: { label: 'otra etiqueta' },
  }], options), /cambió desde la exportación/)
  assert.throws(() => applyStoryGuideActions(guide, [{
    type: 'update_connection', connectionId: id(20), expected: { label: 'obsoleta' }, changes: { label: 'otra etiqueta' },
  }], options), /cambió desde la exportación/)
})

test('unlink_resource retira solo una asociación y conserva el recurso compartido y el resto de datos', () => {
  const result = applyStoryGuideActions(guide, [{ type: 'unlink_resource', cardId: id(1), resourceId: id(80), expected: { linked: true } }], options)
  assert.deepEqual(result.cards[0].resourceIds, [id(81)])
  assert.deepEqual(result.cards[1].resourceIds, [id(80)])
  assert.deepEqual(result.connections, guide.connections)
  assert.deepEqual(result.pages, guide.pages)
  assert.equal(result.cards[0].narratorNote, 'Nota privada intacta')
  assert.equal(result.cards[0].summary, 'Resumen intacto')
})

test('unlink_resource exige vínculo actual, precondición exacta y prohíbe acciones contradictorias', () => {
  assert.throws(() => applyStoryGuideActions(guide, [{ type: 'unlink_resource', cardId: id(3), resourceId: id(80), expected: { linked: true } }], options), /no estaba vinculado/)
  assert.throws(() => applyStoryGuideActions(guide, [{ type: 'unlink_resource', cardId: id(1), resourceId: id(80), expected: { linked: false } }], options), /exactamente/)
  assert.throws(() => applyStoryGuideActions(guide, [
    { type: 'unlink_resource', cardId: id(1), resourceId: id(80), expected: { linked: true } },
    { type: 'link_resource', cardId: id(1), resourceId: id(80) },
  ], options), /no puede repetir ni invertir/)
})
