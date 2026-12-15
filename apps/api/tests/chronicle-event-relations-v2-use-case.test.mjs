import assert from 'node:assert/strict'
import test from 'node:test'
import { ChronicleEventPermissionError } from '../dist/chronicles/application/chronicle-event-permission.js'
import { ChronicleEventRevisionConflictError } from '../dist/chronicles/application/chronicle-event.repository.js'
import {
  ChronicleEventRelationsInvalidTargetV2Error,
  ManageChronicleEventRelationsV2UseCase,
} from '../dist/chronicles/application/manage-chronicle-event-relations-v2.use-case.js'

const chronicleId = 'c0ffee00-0000-4000-8000-000000000001'
const actorId = 'c0ffee00-0000-4000-8000-000000000002'
const eventId = 'c0ffee00-0000-4000-8000-000000000003'
const ids = {
  character: 'c0ffee00-0000-4000-8000-000000000004',
  characterTwo: 'c0ffee00-0000-4000-8000-000000000005',
  characterThree: 'c0ffee00-0000-4000-8000-000000000006',
  location: 'c0ffee00-0000-4000-8000-000000000007',
  npc: 'c0ffee00-0000-4000-8000-000000000008',
  organization: 'c0ffee00-0000-4000-8000-000000000009',
  binding: 'c0ffee00-0000-4000-8000-000000000010',
  story: 'c0ffee00-0000-4000-8000-000000000011',
  session: 'c0ffee00-0000-4000-8000-000000000012',
  scene: 'c0ffee00-0000-4000-8000-000000000013',
  foreignCharacter: 'c0ffee00-0000-4000-8000-000000000014',
  libraryLocation: 'c0ffee00-0000-4000-8000-000000000015',
  libraryLocationBinding: 'c0ffee00-0000-4000-8000-000000000016',
}

function emptyRelations() {
  return { characterIds: [], npcIds: [], locationIds: [], resourceIds: [], storyIds: [], sessionIds: [], sceneIds: [] }
}

function fixture({ relations = emptyRelations(), targetOverrides = {}, role = 'narrator' } = {}) {
  const state = {
    event: { id: eventId, chronicleId, status: 'ACTIVE', revision: 1 },
    timelineRevision: 1,
    relations: structuredClone(relations),
    targets: {
      characters: [ids.character, ids.characterTwo, ids.characterThree].map(id => ({ id, chronicleId, status: 'ACTIVE' })),
      npcs: [{ id: ids.npc, chronicleId, status: 'ACTIVE' }],
      locations: [{ id: ids.location, chronicleId, status: 'ACTIVE' }],
      bindings: [
        { id: ids.binding, resourceId: ids.organization, chronicleId, status: 'attached', resource: { id: ids.organization, kind: 'organization', status: 'active', ownerId: actorId } },
        { id: ids.libraryLocationBinding, resourceId: ids.libraryLocation, chronicleId, status: 'attached', resource: { id: ids.libraryLocation, kind: 'location', status: 'active', ownerId: actorId } },
      ],
      stories: [{ id: ids.story, chronicleId, status: 'COMPLETED' }],
      sessions: [{ id: ids.session, chronicleId, status: 'COMPLETED' }],
      scenes: [{ id: ids.scene, chronicleId, status: 'COMPLETED', session: { status: 'COMPLETED' } }],
      ...targetOverrides,
    },
  }
  const byIds = (rows, where) => rows.filter(row => where.id.in.includes(row.id) && row.chronicleId === where.chronicleId)
  const relationModel = (key, field) => ({
    findMany: async () => state.relations[key].map(id => ({ [field]: id })),
    deleteMany: async () => { const count = state.relations[key].length; state.relations[key] = []; return { count } },
    createMany: async ({ data }) => { state.relations[key] = data.map(row => row[field]); return { count: data.length } },
  })
  const db = {
    chronicleEvent: {
      findFirst: async ({ where }) => where.id === eventId && where.chronicleId === chronicleId ? { id: eventId, revision: state.event.revision } : null,
      updateMany: async ({ where }) => {
        if (where.id !== eventId || where.chronicleId !== chronicleId || where.status !== state.event.status || where.revision !== state.event.revision) return { count: 0 }
        state.event.revision += 1
        return { count: 1 }
      },
    },
    chronicleEventCharacter: relationModel('characterIds', 'characterId'),
    chronicleEventNpc: relationModel('npcIds', 'npcId'),
    chronicleEventLocation: relationModel('locationIds', 'locationId'),
    chronicleEventResource: {
      findMany: async () => state.relations.resourceIds.map(resourceId => ({ binding: { resourceId, resource: { kind: state.targets.bindings.find(row => row.resourceId === resourceId)?.resource.kind ?? 'organization' } } })),
      deleteMany: async () => { const count = state.relations.resourceIds.length; state.relations.resourceIds = []; return { count } },
      createMany: async ({ data }) => {
        state.relations.resourceIds = data.map(row => state.targets.bindings.find(binding => binding.id === row.bindingId).resourceId)
        return { count: data.length }
      },
    },
    chronicleStoryEvent: relationModel('storyIds', 'storyId'),
    chronicleSessionEvent: relationModel('sessionIds', 'sessionId'),
    chronicleEventScene: relationModel('sceneIds', 'sceneId'),
    chronicleResourceBinding: {
      findMany: async ({ where }) => state.targets.bindings.filter(row => row.chronicleId === where.chronicleId && where.resourceId.in.includes(row.resourceId) && (row.status === 'attached' || state.relations.resourceIds.includes(row.resourceId))),
    },
    character: { findMany: async ({ where }) => byIds(state.targets.characters, where) },
    chronicleNpc: { findMany: async ({ where }) => byIds(state.targets.npcs, where) },
    chronicleLocation: { findMany: async ({ where }) => byIds(state.targets.locations, where) },
    chronicleStory: { findMany: async ({ where }) => byIds(state.targets.stories, where) },
    chronicleSession: { findMany: async ({ where }) => byIds(state.targets.sessions, where) },
    chronicleSessionScene: { findMany: async ({ where }) => state.targets.scenes.filter(row => where.id.in.includes(row.id) && row.chronicleId === where.chronicleId) },
    chronicle: { update: async ({ data }) => { state.timelineRevision += data.timelineRevision.increment; return { id: chronicleId } } },
    $transaction: async callback => {
      const before = structuredClone(state)
      try { return await callback(db) }
      catch (error) { Object.assign(state, before); throw error }
    },
  }
  const participants = { findActiveMembership: async (targetChronicleId, userId) => targetChronicleId === chronicleId && userId === actorId ? { role } : null }
  return { service: new ManageChronicleEventRelationsV2UseCase(db, participants), state }
}

function input(overrides = {}) {
  return { characterIds: [], npcIds: [], locationIds: [], resourceIds: [], organizationIds: [], artifactIds: [], documentIds: [], otherResourceIds: [], storyIds: [], sessionIds: [], sceneIds: [], ...overrides }
}

test('active same-chronicle characters and location pass together; all other relation types are preserved and revisioned', async () => {
  const { service, state } = fixture()
  const result = await service.replace(actorId, chronicleId, eventId, 1, input({
    characterIds: [ids.character, ids.characterTwo, ids.characterThree],
    locationIds: [ids.location], npcIds: [ids.npc], resourceIds: [ids.organization], organizationIds: [ids.organization],
    storyIds: [ids.story], sessionIds: [ids.session], sceneIds: [ids.scene],
  }))

  assert.deepEqual(result.characterIds, [ids.character, ids.characterTwo, ids.characterThree])
  assert.deepEqual(result.locationIds, [ids.location])
  assert.deepEqual(result.npcIds, [ids.npc])
  assert.deepEqual(result.organizationIds, [ids.organization])
  assert.deepEqual(result.storyIds, [ids.story])
  assert.deepEqual(result.sessionIds, [ids.session])
  assert.deepEqual(result.sceneIds, [ids.scene])
  assert.equal(result.revision, 2)
  assert.equal(state.timelineRevision, 2)
})

test('a library location cannot be written through legacy locationIds but is valid as otherResourceIds', async () => {
  const { service, state } = fixture()
  await assert.rejects(
    service.replace(actorId, chronicleId, eventId, 1, input({ locationIds: [ids.libraryLocation] })),
    error => error instanceof ChronicleEventRelationsInvalidTargetV2Error && error.reason === 'location_not_in_chronicle',
  )
  assert.equal(state.event.revision, 1)

  const result = await service.replace(actorId, chronicleId, eventId, 1, input({ resourceIds: [ids.libraryLocation], otherResourceIds: [ids.libraryLocation] }))
  assert.deepEqual(result.locationIds, [])
  assert.deepEqual(result.otherResourceIds, [ids.libraryLocation])
  assert.deepEqual(result.resourceIds, [ids.libraryLocation])
  assert.equal(result.revision, 2)
})

test('foreign or archived new targets are rejected and transaction state rolls back', async () => {
  const foreign = fixture({ targetOverrides: { characters: [{ id: ids.foreignCharacter, chronicleId: 'c0ffee00-0000-4000-8000-000000000099', status: 'ACTIVE' }] } })
  await assert.rejects(foreign.service.replace(actorId, chronicleId, eventId, 1, input({ characterIds: [ids.foreignCharacter] })), error => error instanceof ChronicleEventRelationsInvalidTargetV2Error && error.reason === 'character_not_in_chronicle')
  assert.equal(foreign.state.event.revision, 1)
  assert.deepEqual(foreign.state.relations.characterIds, [])

  const archived = fixture({ targetOverrides: { characters: [{ id: ids.character, chronicleId, status: 'ARCHIVED' }] } })
  await assert.rejects(archived.service.replace(actorId, chronicleId, eventId, 1, input({ characterIds: [ids.character] })), error => error instanceof ChronicleEventRelationsInvalidTargetV2Error && error.reason === 'character_inactive')
  assert.equal(archived.state.event.revision, 1)
  assert.deepEqual(archived.state.relations.characterIds, [])
})

test('an archived relation already on the event is retained when unrelated links are changed', async () => {
  const { service, state } = fixture({
    relations: { ...emptyRelations(), characterIds: [ids.character] },
    targetOverrides: { characters: [{ id: ids.character, chronicleId, status: 'ARCHIVED' }] },
  })
  const result = await service.replace(actorId, chronicleId, eventId, 1, input({ characterIds: [ids.character], locationIds: [ids.location] }))
  assert.deepEqual(result.characterIds, [ids.character])
  assert.deepEqual(result.locationIds, [ids.location])
  assert.equal(state.event.revision, 2)
})

test('removing one relation keeps unmentioned relations and increments the shared revision', async () => {
  const { service, state } = fixture({ relations: { ...emptyRelations(), characterIds: [ids.character], npcIds: [ids.npc], locationIds: [ids.location] } })
  const result = await service.replace(actorId, chronicleId, eventId, 1, input({ npcIds: [ids.npc], locationIds: [ids.location] }))
  assert.deepEqual(result.characterIds, [])
  assert.deepEqual(result.npcIds, [ids.npc])
  assert.deepEqual(result.locationIds, [ids.location])
  assert.equal(result.revision, 2)
  assert.equal(state.timelineRevision, 2)
})

test('non-narrator cannot inspect or change relations', async () => {
  const { service, state } = fixture({ role: 'player' })
  await assert.rejects(service.replace(actorId, chronicleId, eventId, 1, input({ characterIds: [ids.character] })), error => error instanceof ChronicleEventPermissionError)
  assert.equal(state.event.revision, 1)
  assert.deepEqual(state.relations.characterIds, [])
})

test('stale relation revision conflicts without changing event, links or timeline', async () => {
  const { service, state } = fixture({ relations: { ...emptyRelations(), characterIds: [ids.character] } })
  await assert.rejects(service.replace(actorId, chronicleId, eventId, 2, input({ characterIds: [ids.characterTwo] })), error => error instanceof ChronicleEventRevisionConflictError)
  assert.equal(state.event.revision, 1)
  assert.deepEqual(state.relations.characterIds, [ids.character])
  assert.equal(state.timelineRevision, 1)
})
