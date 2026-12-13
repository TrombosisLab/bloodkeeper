import assert from 'node:assert/strict'
import test from 'node:test'
import { parseProposalDocument } from '../src/features/chronicles/domain/chronicle-ai-proposals.mjs'
import { applyStoryGuideActions } from '../src/features/chronicles/domain/story-guide-ai-actions.mjs'

const chronicleId = '00000000-0000-4000-8000-000000000101'
const storyId = '00000000-0000-4000-8000-000000000102'

function document(version, cardId) {
  return {
    schema: 'bloodkeeper.ai-proposals',
    schemaVersion: version,
    chronicleId,
    sourceExport: {
      schema: 'bloodkeeper.ai-narrative-context',
      schemaVersion: '1.9.0',
      generatedAt: '2026-12-13T00:00:00.000Z',
    },
    proposals: [{
      clientId: 'qa-add-card-' + version,
      operation: 'update_story_guide',
      target: { kind: 'story', id: storyId },
      expected: { revision: 1 },
      changes: [{ field: 'guide.actions', value: [{
        type: 'add_card',
        card: { id: cardId, kind: 'clue', title: 'Pista sintética ' + version, x: 40, y: 60 },
      }] }],
    }],
  }
}

for (const [version, cardId] of [
  ['1.5.0', '00000000-0000-4000-8000-000000000103'],
  ['1.6.0', '00000000-0000-4000-8000-000000000104'],
]) {
  test('update_story_guide ' + version + ' crea una tarjeta con la guía inicialmente vacía', () => {
    const parsed = parseProposalDocument(JSON.stringify(document(version, cardId)), chronicleId)
    assert.equal(parsed.proposals[0].supported, true)
    const actions = parsed.proposals[0].changes[0].value
    const guide = applyStoryGuideActions({}, actions, { storyId })
    assert.equal(guide.pages, undefined)
    assert.equal(guide.cards.length, 1)
    assert.equal(guide.cards[0].id, cardId)
    assert.equal(guide.cards[0].state, 'hidden')
    assert.equal(guide.cards[0].title, 'Pista sintética ' + version)
  })
}
