import assert from 'node:assert/strict'
import test from 'node:test'
import { applyStoryGuideActions } from '../src/features/chronicles/domain/story-guide-ai-actions.mjs'

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const current = {
  pages: [{ id: id(1), title: 'Página inicial' }],
  cards: [{ id: id(2), kind: 'clue', state: 'discovered', title: 'Pista existente', summary: 'Conservar', narratorNote: 'Privada', x: 10, y: 20, pageId: id(1) }],
  connections: [],
}
const options = { storyId: id(9), resourceIds: [id(6)], stories: [{ id: id(8), narratorGuide: { cards: [{ id: id(7) }] } }] }

test('applies structural guide actions in one draft while preserving state and existing cards', () => {
  const result = applyStoryGuideActions(current, [
    { type: 'add_page', page: { id: id(3), title: 'Página secundaria' } },
    { type: 'update_page', pageId: id(1), expected: { title: 'Página inicial' }, changes: { title: 'Página revisada' } },
    { type: 'move_card', cardId: id(2), expected: { x: 10, y: 20 }, x: 24, y: 35 },
    { type: 'add_card', card: { id: id(4), kind: 'document', title: 'Documento sintético', x: 100, y: 120, pageId: id(3) } },
    { type: 'add_appearance', cardId: id(4), appearance: { pageId: id(1), sourcePageId: id(3), x: 280, y: 300 } },
    { type: 'add_connection', connection: { id: id(5), from: id(2), to: id(4), label: 'Conduce a', color: 'gold' } },
    { type: 'link_resource', cardId: id(4), resourceId: id(6) },
    { type: 'link_story', cardId: id(4), storyLink: { id: id(10), storyId: id(8), cardId: id(7), label: 'Contexto relacionado' } },
  ], options)

  assert.equal(current.cards[0].x, 10)
  assert.equal(result.cards[0].state, 'discovered')
  assert.equal(result.cards[0].summary, 'Conservar')
  assert.equal(result.cards[0].x, 24)
  assert.equal(result.pages[0].title, 'Página revisada')
  assert.equal(result.cards[1].state, 'hidden')
  assert.deepEqual(result.cards[1].resourceIds, [id(6)])
  assert.equal(result.cards[1].appearances[0].sourcePageId, id(3))
  assert.equal(result.cards[1].storyLinks[0].cardId, id(7))
  assert.equal(result.connections.length, 1)
})

test('updates guide content only when the exact expected values still match', () => {
  const updated = applyStoryGuideActions(current, [{ type: 'update_card', cardId: id(2), expected: { title: 'Pista existente' }, changes: { title: 'Pista revisada' } }], options)
  assert.equal(updated.cards[0].title, 'Pista revisada')
  assert.equal(updated.cards[0].state, 'discovered')
  assert.throws(() => applyStoryGuideActions(current, [{ type: 'update_card', cardId: id(2), expected: { title: 'Título obsoleto' }, changes: { title: 'Otro' } }], options), /cambió desde la exportación/)
})

test('rejects deletions, stale positions and references outside the narrator catalog', () => {
  assert.throws(() => applyStoryGuideActions(current, [{ type: 'delete_card', cardId: id(2) }], options), /no se permiten borrados/)
  assert.throws(() => applyStoryGuideActions(current, [{ type: 'move_card', cardId: id(2), expected: { x: 0, y: 0 }, x: 1, y: 1 }], options), /cambió desde la exportación/)
  assert.throws(() => applyStoryGuideActions(current, [{ type: 'link_resource', cardId: id(2), resourceId: id(55) }], options), /no está activo/)
  assert.throws(() => applyStoryGuideActions(current, [{ type: 'link_story', cardId: id(2), storyLink: { id: id(11), storyId: id(77), label: 'Referencia' } }], options), /no existe/)
})
