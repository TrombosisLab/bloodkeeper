import { Inject, Injectable } from '@nestjs/common'
import { DatabaseService } from '../../database/database.service'
import { CHRONICLE_PARTICIPANT_REPOSITORY } from './chronicle-participant.repository'
import type { ChronicleParticipantRepository } from './chronicle-participant.repository'
import { assertChronicleEventNarrator } from './chronicle-event-permission'
import { ChronicleEventRevisionConflictError } from './chronicle-event.repository'

export class ChronicleEventRelationsNotFoundV2Error extends Error {}
export class ChronicleEventRelationsInvalidTargetV2Error extends Error {}
export interface ChronicleEventRelationSet {
  readonly characterIds: readonly string[]; readonly npcIds: readonly string[]; readonly locationIds: readonly string[]
  readonly resourceIds: readonly string[]; readonly organizationIds: readonly string[]; readonly artifactIds: readonly string[]
  readonly documentIds: readonly string[]; readonly otherResourceIds: readonly string[]; readonly storyIds: readonly string[]
  readonly sessionIds: readonly string[]; readonly sceneIds: readonly string[]; readonly revision: number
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
    const organizationIds = ofKind('organization'), artifactIds = ofKind('artifact'), documentIds = ofKind('document')
    const typed = new Set([...organizationIds, ...artifactIds, ...documentIds])
    return { characterIds: characters.map(row => row.characterId), npcIds: npcs.map(row => row.npcId), locationIds: locations.map(row => row.locationId), resourceIds, organizationIds, artifactIds, documentIds, otherResourceIds: resourceIds.filter(id => !typed.has(id)), storyIds: stories.map(row => row.storyId), sessionIds: sessions.map(row => row.sessionId), sceneIds: scenes.map(row => row.sceneId), revision: event.revision }
  }
  async replace(actor: string, chronicleId: string, eventId: string, expectedRevision: number, input: RelationInput): Promise<ChronicleEventRelationSet> {
    await this.event(actor, chronicleId, eventId)
    const groups = [input.characterIds, input.npcIds, input.locationIds, input.resourceIds, input.organizationIds, input.artifactIds, input.documentIds, input.otherResourceIds, input.storyIds, input.sessionIds, input.sceneIds]
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1 || groups.some(group => new Set(group).size !== group.length)) throw new ChronicleEventRelationsInvalidTargetV2Error()
    const resources = [...new Set([...input.resourceIds, ...input.organizationIds, ...input.artifactIds, ...input.documentIds, ...input.otherResourceIds])]
    await this.db.$transaction(async tx => {
      const current = await tx.chronicleEvent.updateMany({ where: { id: eventId, chronicleId, status: 'ACTIVE', revision: expectedRevision }, data: { revision: { increment: 1 } } })
      if (current.count !== 1) throw new ChronicleEventRevisionConflictError()
      const historical = await tx.chronicleEventResource.findMany({ where: { eventId, chronicleId }, include: { binding: { select: { resourceId: true } } } })
      const [characters, npcs, locations, bindings, stories, sessions, scenes] = await Promise.all([
        tx.character.findMany({ where: { id: { in: [...input.characterIds] }, chronicleId }, select: { id: true } }),
        tx.chronicleNpc.findMany({ where: { id: { in: [...input.npcIds] }, chronicleId }, select: { id: true } }),
        tx.chronicleLocation.findMany({ where: { id: { in: [...input.locationIds] }, chronicleId }, select: { id: true } }),
        tx.chronicleResourceBinding.findMany({ where: { chronicleId, resourceId: { in: resources }, OR: [{ status: 'attached' }, { resourceId: { in: historical.map(row => row.binding.resourceId) } }] }, include: { resource: { select: { kind: true } } } }),
        tx.chronicleStory.findMany({ where: { id: { in: [...input.storyIds] }, chronicleId }, select: { id: true } }),
        tx.chronicleSession.findMany({ where: { id: { in: [...input.sessionIds] }, chronicleId }, select: { id: true } }),
        tx.chronicleSessionScene.findMany({ where: { id: { in: [...input.sceneIds] }, chronicleId }, select: { id: true } }),
      ])
      if (characters.length !== input.characterIds.length || npcs.length !== input.npcIds.length || locations.length !== input.locationIds.length || bindings.length !== resources.length || stories.length !== input.storyIds.length || sessions.length !== input.sessionIds.length || scenes.length !== input.sceneIds.length) throw new ChronicleEventRelationsInvalidTargetV2Error()
      const expectedKinds = new Map([...input.organizationIds.map(id => [id, 'organization'] as const), ...input.artifactIds.map(id => [id, 'artifact'] as const), ...input.documentIds.map(id => [id, 'document'] as const)])
      if (bindings.some(row => expectedKinds.has(row.resourceId) && row.resource.kind.toLowerCase() !== expectedKinds.get(row.resourceId))) throw new ChronicleEventRelationsInvalidTargetV2Error()
      await Promise.all([tx.chronicleEventCharacter.deleteMany({ where: { eventId, chronicleId } }), tx.chronicleEventNpc.deleteMany({ where: { eventId, chronicleId } }), tx.chronicleEventLocation.deleteMany({ where: { eventId, chronicleId } }), tx.chronicleEventResource.deleteMany({ where: { eventId, chronicleId } }), tx.chronicleStoryEvent.deleteMany({ where: { eventId, chronicleId } }), tx.chronicleSessionEvent.deleteMany({ where: { eventId } }), tx.chronicleEventScene.deleteMany({ where: { eventId, chronicleId } })])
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
