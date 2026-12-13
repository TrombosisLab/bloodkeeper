import test from 'node:test'
import assert from 'node:assert/strict'
import { buildNarratorJson } from '../src/features/chronicles/domain/chronicle-narrator-export.ts'
import { parseProposalDocument } from '../src/features/chronicles/domain/chronicle-ai-proposals.mjs'

const chronicleId = '123e4567-e89b-42d3-a456-426614174010'
const narratorId = '123e4567-e89b-42d3-a456-426614174011'
const playerId = '123e4567-e89b-42d3-a456-426614174012'
const eventId = '123e4567-e89b-42d3-a456-426614174013'
const time = '2026-12-13T10:00:00.000Z'
const source = { schema: 'bloodkeeper.ai-narrative-context', schemaVersion: '1.9.0', generatedAt: time }
const shared = {
  chronicle: { id: chronicleId, name: 'QA timeline', description: 'Ficticia' },
  sessions: [], stories: [], notes: [],
  context: { characters: [], npcs: [], locations: [], resources: [] },
  board: { connections: [] }, maps: [],
}
const event = {
  id: eventId, chronicleId, title: 'Reunión bajo la lluvia', description: 'Hecho ficticio',
  narratorNotes: 'SECRETO_SOLO_NARRADOR', narrativeTimeLabel: 'Noche de prueba', realDate: null,
  timelineOrder: 0, timelineRevision: 7, revision: 4, visibility: 'selected_players',
  audienceUserIds: [playerId], status: 'active', createdAt: time, updatedAt: time,
  relations: {
    characterIds: [], npcIds: [], locationIds: [], resourceIds: [], organizationIds: [], artifactIds: [],
    documentIds: [], otherResourceIds: [], storyIds: [], sessionIds: [], sceneIds: [], revision: 4,
  },
}
const exportInput = {
  shared, narratorId, viewerUserId: narratorId, notes: [], stories: [], resources: [], resourceCatalog: [],
  narratorNpcs: [], events: [event], temporaryResources: [], playerCharacters: [],
  privateRelationships: { ownerId: narratorId, revision: 0, privateMap: { cards: [], connections: [] }, sharedMap: { cards: [], connections: [] } },
}

test('export 1.9 preserves event identity, private data, audience, revisions, order and complete relations', () => {
  const json = JSON.parse(buildNarratorJson(exportInput, time))
  assert.equal(json.schemaVersion, '1.9.0')
  assert.deepEqual(json.events, [event])
  assert.equal(json.events[0].narratorNotes, 'SECRETO_SOLO_NARRADOR')
  assert.equal(json.events[0].timelineRevision, 7)
  assert.equal(json.events[0].relations.revision, event.revision)
})

function proposal(operation, changes, expected, target = { kind: 'event', id: eventId }) {
  return { clientId: operation, operation, target, expected, changes, reason: 'Prueba sintética de contrato.' }
}
function document(proposals, schemaVersion = '1.6.0', exportVersion = '1.9.0') {
  return JSON.stringify({ schema: 'bloodkeeper.ai-proposals', schemaVersion, chronicleId,
    sourceExport: { ...source, schemaVersion: exportVersion }, proposals })
}

test('create_event accepts an explicit selected-player audience and rejects invalid privacy combinations', () => {
  const create = proposal('create_event', [
    { field: 'title', value: 'Suceso ficticio' }, { field: 'confirmed', value: true },
    { field: 'visibility', value: 'selected_players' }, { field: 'audienceUserIds', value: [playerId] },
  ], null, null)
  assert.equal(parseProposalDocument(document([create], '1.0.0', '1.9.0'), chronicleId).proposals[0].supported, true)
  assert.throws(() => parseProposalDocument(document([{ ...create, changes: create.changes.map(field => field.field === 'audienceUserIds' ? { ...field, value: [] } : field) }], '1.0.0', '1.9.0'), chronicleId), /visibilidad seleccionada/)
})

test('advanced chronology proposals require the current envelope and 1.9 export, then validate each operation', () => {
  const cases = [
    proposal('reorder_event', [{ field: 'timelineOrder', value: 1 }], { revision: 4, fields: [{ field: 'timelineOrder', value: 0 }, { field: 'timelineRevision', value: 7 }] }),
    proposal('link_event_entities', [{ field: 'add.sessionIds', value: [playerId] }], { revision: 4, fields: [{ field: 'relations.sessionIds', value: [] }] }),
    proposal('unlink_event_entities', [{ field: 'remove.sessionIds', value: [playerId] }], { revision: 4, fields: [{ field: 'relations.sessionIds', value: [playerId] }] }),
    proposal('link_story_event', [{ field: 'storyId', value: playerId }], { revision: 4, fields: [{ field: 'relations.storyIds', value: [] }] }),
    proposal('unlink_story_event', [{ field: 'storyId', value: playerId }], { revision: 4, fields: [{ field: 'relations.storyIds', value: [playerId] }] }),
    proposal('archive_event', [{ field: 'status', value: 'archived' }], { revision: 4, fields: [{ field: 'status', value: 'active' }] }),
    proposal('restore_event', [{ field: 'status', value: 'active' }], { revision: 4, fields: [{ field: 'status', value: 'archived' }] }),
    proposal('update_event_visibility', [{ field: 'visibility', value: 'selected_players' }, { field: 'audienceUserIds', value: [playerId] }], { revision: 4, fields: [{ field: 'visibility', value: 'narrator_only' }, { field: 'audienceUserIds', value: [] }] }),
  ]
  const parsed = parseProposalDocument(document(cases), chronicleId)
  assert.equal(parsed.proposals.length, cases.length)
  assert.ok(parsed.proposals.every(item => item.supported))
  assert.throws(() => parseProposalDocument(document([cases[0]], '1.5.0', '1.9.0'), chronicleId), /propuestas 1.6.0/)
  assert.throws(() => parseProposalDocument(document([cases[0]], '1.6.0', '1.8.0'), chronicleId), /exportación 1.9.0/)
})
