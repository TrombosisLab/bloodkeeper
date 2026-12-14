import { Inject, Injectable } from '@nestjs/common'
import { DatabaseService } from '../../database/database.service'
import { CHRONICLE_PARTICIPANT_REPOSITORY } from './chronicle-participant.repository'
import type { ChronicleParticipantRepository } from './chronicle-participant.repository'
import { assertChronicleEventNarrator } from './chronicle-event-permission'
import { ChronicleEventRevisionConflictError } from './chronicle-event.repository'

export class ChronicleEventRelationsNotFoundV2Error extends Error {}
export class ChronicleEventRelationsInvalidTargetV2Error extends Error {
  constructor(readonly reason: string) { super('Invalid Chronicle event relation target') }
}

export interface ChronicleEventRelationSet {
  readonly characterIds: readonly string[]
  readonly npcIds: readonly string[]
  readonly locationIds: readonly string[]
  readonly resourceIds: readonly string[]
  readonly organizationIds: readonly string[]
  readonly artifactIds: readonly string[]
  readonly documentIds: readonly string[]
  readonly otherResourceIds: readonly string[]
  readonly storyIds: readonly string[]
  readonly sessionIds: readonly string[]
  readonly sceneIds: readonly string[]
  readonly revision: number
}

type RelationInput = Omit<ChronicleEventRelationSet, 'revision'>

@Injectable()
export class ManageChronicleEventRelationsV2UseCase {
  constructor(private readonly db: DatabaseService, @Inject(CHRONICLE_PARTICIPANT_REPOSITORY) private readonly participants: ChronicleParticipantRepository) {}

  private async event(actor: string, chronicleId: string, eventId: string) {
    await assertChronicleEventNarrator(this.participants, actor, chronicleId)
    const row = await this.db.chronicleEvent.findFirst({ where: { id: eventId, chronicleId }, select: { id: true, revision: true } })
    if (!row) throw new ChronicleEventRelationsNotFoundV2Error()
    return row
  }

  async load(actor: string, chronicleId: string, eventId: string): Promise<ChronicleEventRelationSet> {
    const event = await this.event(actor, chronicleId, eventId)
    const [characters, npcs, locations, resources, stories, sessions, scenes] = await Promise.all([
      this.db.chronicleEventCharacter.findMany({ where: { eventId, chronicleId }, select: { characterId: true }, orderBy: { characterId: 'asc' } }),
      this.db.chronicleEventNpc.findMany({ where: { eventId, chronicleId }, select: { npcId: true }, orderBy: { npcId: 'asc' } }),
      this.db.chronicleEventLocation.findMany({ where: { eventId, chronicleId }, select: { locationId: true }, orderBy: { locationId: 'asc' } }),
      this.db.chronicleEventResource.findMany({ where: { eventId, chronicleId }, include: { binding: { select: { resourceId: true, resource: { select: { kind: true } } } } } }),
      this.db.chronicleStoryEvent.findMany({ where: { eventId, chronicleId }, select: { storyId: true }, orderBy: { storyId: 'asc' } }),
      this.db.chronicleSessionEvent.findMany({ where: { eventId }, select: { sessionId: true }, orderBy: { sessionId: 'asc' } }),
      this.db.chronicleEventScene.findMany({ where: { eventId, chronicleId }, select: { sceneId: true }, orderBy: { sceneId: 'asc' } }),
    ])
    const resourceIds = resources.map(row => row.binding.resourceId)
    const ofKind = (kind: string) => resources.filter(row => row.binding.resource.kind.toLowerCase() === kind).map(row => row.binding.resourceId)
    const organizationIds = ofKind('organization')
    const artifactIds = ofKind('artifact')
    const documentIds = ofKind('document')
    const typed = new Set([...organizationIds, ...artifactIds, ...documentIds])
    return {
      characterIds: characters.map(row => row.characterId), npcIds: npcs.map(row => row.npcId), locationIds: locations.map(row => row.locationId),
      resourceIds, organizationIds, artifactIds, documentIds, otherResourceIds: resourceIds.filter(id => !typed.has(id)),
      storyIds: stories.map(row => row.storyId), sessionIds: sessions.map(row => row.sessionId), sceneIds: scenes.map(row => row.sceneId), revision: event.revision,
    }
  }

  async replace(actor: string, chronicleId: string, eventId: string, expectedRevision: number, input: RelationInput): Promise<ChronicleEventRelationSet> {
    await this.event(actor, chronicleId, eventId)
    const groups = [input.characterIds, input.npcIds, input.locationIds, input.resourceIds, input.organizationIds, input.artifactIds, input.documentIds, input.otherResourceIds, input.storyIds, input.sessionIds, input.sceneIds]
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1 || groups.some(group => new Set(group).size !== group.length)) {
      throw new ChronicleEventRelationsInvalidTargetV2Error('invalid_or_duplicate_ids')
    }
    const resources = [...new Set([...input.resourceIds, ...input.organizationIds, ...input.artifactIds, ...input.documentIds, ...input.otherResourceIds])]
    const resourceKinds = [...input.organizationIds, ...input.artifactIds, ...input.documentIds, ...input.otherResourceIds]
    if (new Set(resourceKinds).size !== resourceKinds.length) throw new ChronicleEventRelationsInvalidTargetV2Error('resource_kind_overlap')
    const classifiedResources = new Set(resourceKinds)
    if (classifiedResources.size !== input.resourceIds.length || input.resourceIds.some(id => !classifiedResources.has(id))) {
      throw new ChronicleEventRelationsInvalidTargetV2Error('resource_set_mismatch')
    }

    await this.db.$transaction(async tx => {
      const current = await tx.chronicleEvent.updateMany({ where: { id: eventId, chronicleId, status: 'ACTIVE', revision: expectedRevision }, data: { revision: { increment: 1 } } })
      if (current.count !== 1) throw new ChronicleEventRevisionConflictError()

      const [previousCharacters, previousNpcs, previousLocations, previousResources, previousStories, previousSessions, previousScenes] = await Promise.all([
        tx.chronicleEventCharacter.findMany({ where: { eventId, chronicleId }, select: { characterId: true } }),
        tx.chronicleEventNpc.findMany({ where: { eventId, chronicleId }, select: { npcId: true } }),
        tx.chronicleEventLocation.findMany({ where: { eventId, chronicleId }, select: { locationId: true } }),
        tx.chronicleEventResource.findMany({ where: { eventId, chronicleId }, include: { binding: { select: { resourceId: true } } } }),
        tx.chronicleStoryEvent.findMany({ where: { eventId, chronicleId }, select: { storyId: true } }),
        tx.chronicleSessionEvent.findMany({ where: { eventId }, select: { sessionId: true } }),
        tx.chronicleEventScene.findMany({ where: { eventId, chronicleId }, select: { sceneId: true } }),
      ])
      const previous = {
        characterIds: new Set(previousCharacters.map(row => row.characterId)), npcIds: new Set(previousNpcs.map(row => row.npcId)),
        locationIds: new Set(previousLocations.map(row => row.locationId)), resourceIds: new Set(previousResources.map(row => row.binding.resourceId)),
        storyIds: new Set(previousStories.map(row => row.storyId)), sessionIds: new Set(previousSessions.map(row => row.sessionId)), sceneIds: new Set(previousScenes.map(row => row.sceneId)),
      }

      const [characters, npcs, locations, bindings, stories, sessions, scenes] = await Promise.all([
        tx.character.findMany({ where: { id: { in: [...input.characterIds] }, chronicleId }, select: { id: true, status: true } }),
        tx.chronicleNpc.findMany({ where: { id: { in: [...input.npcIds] }, chronicleId }, select: { id: true, status: true } }),
        tx.chronicleLocation.findMany({ where: { id: { in: [...input.locationIds] }, chronicleId }, select: { id: true, status: true } }),
        tx.chronicleResourceBinding.findMany({ where: { chronicleId, resourceId: { in: resources }, OR: [{ status: 'attached' }, { resourceId: { in: [...previous.resourceIds] } }] }, include: { resource: { select: { kind: true, status: true, ownerId: true } } } }),
        tx.chronicleStory.findMany({ where: { id: { in: [...input.storyIds] }, chronicleId }, select: { id: true, status: true } }),
        tx.chronicleSession.findMany({ where: { id: { in: [...input.sessionIds] }, chronicleId }, select: { id: true, status: true } }),
        tx.chronicleSessionScene.findMany({ where: { id: { in: [...input.sceneIds] }, chronicleId }, include: { session: { select: { status: true } } } }),
      ])
      const invalid = (reason: string): never => { throw new ChronicleEventRelationsInvalidTargetV2Error(reason) }
      if (characters.length !== input.characterIds.length) invalid('character_not_in_chronicle')
      if (characters.some(row => row.status !== 'ACTIVE' && !previous.characterIds.has(row.id))) invalid('character_inactive')
      if (npcs.length !== input.npcIds.length) invalid('npc_not_in_chronicle')
      if (npcs.some(row => row.status !== 'ACTIVE' && !previous.npcIds.has(row.id))) invalid('npc_inactive')
      if (locations.length !== input.locationIds.length) invalid('location_not_in_chronicle')
      if (locations.some(row => row.status !== 'ACTIVE' && !previous.locationIds.has(row.id))) invalid('location_inactive')
      if (bindings.length !== resources.length) invalid('resource_not_attached_to_chronicle')
      if (bindings.some(row => (row.status !== 'attached' || row.resource.status !== 'active' || row.resource.ownerId !== actor) && !previous.resourceIds.has(row.resourceId))) invalid('resource_inactive_or_not_owned')
      if (stories.length !== input.storyIds.length) invalid('story_not_in_chronicle')
      if (stories.some(row => row.status === 'ARCHIVED' && !previous.storyIds.has(row.id))) invalid('story_archived')
      if (sessions.length !== input.sessionIds.length) invalid('session_not_in_chronicle')
      if (sessions.some(row => row.status === 'ARCHIVED' && !previous.sessionIds.has(row.id))) invalid('session_archived')
      if (scenes.length !== input.sceneIds.length) invalid('scene_not_in_chronicle')
      if (scenes.some(row => row.session.status === 'ARCHIVED' && !previous.sceneIds.has(row.id))) invalid('scene_session_archived')

      const expectedKinds = new Map([...input.organizationIds.map(id => [id, 'organization'] as const), ...input.artifactIds.map(id => [id, 'artifact'] as const), ...input.documentIds.map(id => [id, 'document'] as const)])
      if (bindings.some(row => expectedKinds.has(row.resourceId) && row.resource.kind.toLowerCase() !== expectedKinds.get(row.resourceId))) invalid('resource_kind_mismatch')
      if (bindings.some(row => input.otherResourceIds.includes(row.resourceId) && ['organization', 'artifact', 'document'].includes(row.resource.kind.toLowerCase()))) invalid('resource_kind_mismatch')

      await Promise.all([
        tx.chronicleEventCharacter.deleteMany({ where: { eventId, chronicleId } }), tx.chronicleEventNpc.deleteMany({ where: { eventId, chronicleId } }),
        tx.chronicleEventLocation.deleteMany({ where: { eventId, chronicleId } }), tx.chronicleEventResource.deleteMany({ where: { eventId, chronicleId } }),
        tx.chronicleStoryEvent.deleteMany({ where: { eventId, chronicleId } }), tx.chronicleSessionEvent.deleteMany({ where: { eventId } }),
        tx.chronicleEventScene.deleteMany({ where: { eventId, chronicleId } }),
      ])
      if (input.characterIds.length) await tx.chronicleEventCharacter.createMany({ data: input.characterIds.map(characterId => ({ eventId, chronicleId, characterId })) })
      if (input.npcIds.length) await tx.chronicleEventNpc.createMany({ data: input.npcIds.map(npcId => ({ eventId, chronicleId, npcId })) })
      if (input.locationIds.length) await tx.chronicleEventLocation.createMany({ data: input.locationIds.map(locationId => ({ eventId, chronicleId, locationId })) })
      if (resources.length) await tx.chronicleEventResource.createMany({ data: resources.map(resourceId => ({ eventId, chronicleId, bindingId: bindings.find(row => row.resourceId === resourceId)!.id })) })
      if (input.storyIds.length) await tx.chronicleStoryEvent.createMany({ data: input.storyIds.map(storyId => ({ storyId, eventId, chronicleId })) })
      if (input.sessionIds.length) await tx.chronicleSessionEvent.createMany({ data: input.sessionIds.map(sessionId => ({ sessionId, eventId })) })
      if (input.sceneIds.length) await tx.chronicleEventScene.createMany({ data: input.sceneIds.map(sceneId => ({ sceneId, eventId, chronicleId })) })
      await tx.chronicle.update({ where: { id: chronicleId }, data: { timelineRevision: { increment: 1 } } })
    })
    return this.load(actor, chronicleId, eventId)
  }
}
