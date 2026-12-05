import assert from 'node:assert/strict'
import test from 'node:test'
import { buildRelationshipReferenceOptions } from '../src/features/chronicle-space/domain/relationship-map-reference-options.mjs'

test('relationship card options use canonical linked NPC resources, while retaining characters and organizations', () => {
  const options = buildRelationshipReferenceOptions({
    characters: [{ id: 'character-1', name: 'PJ' }],
    npcs: [{ id: 'legacy-npc-1', name: 'PNJ antiguo' }],
    resources: [
      { id: 'library-npc-1', kind: 'NPC', name: 'PNJ canónico' },
      { id: 'organization-1', kind: 'ORGANIZATION', name: 'Camarilla' },
      { id: 'location-1', kind: 'LOCATION', name: 'Elíseo' },
    ],
  })

  assert.deepEqual(options, [
    { targetType: 'CHARACTER', targetId: 'character-1', title: 'PJ' },
    { targetType: 'NPC', targetId: 'library-npc-1', title: 'PNJ canónico' },
    { targetType: 'ORGANIZATION', targetId: 'organization-1', title: 'Camarilla' },
  ])
})

test('duplicate canonical references are emitted only once by UUID', () => {
  const options = buildRelationshipReferenceOptions({
    resources: [
      { id: 'npc-1', kind: 'npc', name: 'PNJ' },
      { id: 'npc-1', kind: 'NPC', name: 'PNJ duplicado' },
    ],
  })
  assert.deepEqual(options, [{ targetType: 'NPC', targetId: 'npc-1', title: 'PNJ' }])
})
