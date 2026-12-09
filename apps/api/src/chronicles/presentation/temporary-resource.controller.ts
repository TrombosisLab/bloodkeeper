import { BadRequestException, ConflictException, Controller, ForbiddenException, Get, Inject, NotFoundException, Param, Patch, Post, Req, UnauthorizedException, Body } from '@nestjs/common'
import { DatabaseService } from '../../database/database.service'
import { CHRONICLE_PARTICIPANT_REPOSITORY } from '../application/chronicle-participant.repository'
import type { ChronicleParticipantRepository } from '../application/chronicle-participant.repository'
import { parseChronicleNarratorId } from './chronicle.dto'
import { validateLibraryResourceMetadata } from './npc-narrative-validation'

const KINDS = ['npc', 'location', 'organization', 'artifact', 'document'] as const
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const id = (v: unknown) => { if (typeof v !== 'string' || !UUID.test(v)) throw new BadRequestException({ code: 'INVALID_ID' }); return v }
const actor = (r: any) => { try { return parseChronicleNarratorId(r.user?.id) } catch { throw new UnauthorizedException({ code: 'AUTHENTICATION_REQUIRED' }) } }
const ids = (v: unknown): string[] => { if (v === undefined) return []; if (!Array.isArray(v) || v.length > 100 || v.some(x => typeof x !== 'string' || !UUID.test(x))) throw new BadRequestException({ code: 'INVALID_LINKS' }); return [...new Set(v)] }

@Controller('chronicles/:chronicleId/temporary-resource-slots')
export class TemporaryResourceController {
  constructor(private readonly db: DatabaseService, @Inject(CHRONICLE_PARTICIPANT_REPOSITORY) private readonly participants: ChronicleParticipantRepository) {}
  private async access(req: any, raw: unknown) {
    const chronicleId = id(raw), userId = actor(req), member = await this.participants.findActiveMembership(chronicleId, userId)
    if (!member || member.role !== 'narrator') throw new ForbiddenException({ code: 'TEMPORARY_RESOURCE_DENIED' })
    return { chronicleId, userId }
  }
  private async slot(chronicleId: string, userId: string, raw: unknown) {
    const row = await this.db.temporaryResourceSlot.findFirst({ where: { id: id(raw), chronicleId, ownerId: userId, status: 'active' }, include: { instances: { orderBy: { startedAt: 'desc' }, include: { resource: true } } } })
    if (!row) throw new NotFoundException({ code: 'TEMPORARY_RESOURCE_SLOT_NOT_FOUND' })
    return row
  }
  @Get() async list(@Req() req: any, @Param('chronicleId') raw: unknown) {
    const { chronicleId, userId } = await this.access(req, raw)
    const items = await this.db.temporaryResourceSlot.findMany({
      where: { chronicleId, ownerId: userId, status: 'active' },
      include: {
        instances: {
          include: {
            resource: {
              include: {
                bindings: {
                  where: { chronicleId, status: 'attached' },
                  select: { visibility: true, audiences: { select: { userId: true } } },
                },
              },
            },
          },
        },
      },
      orderBy: [{ kind: 'asc' }, { label: 'asc' }],
    })
    return { items }
  }
  @Get('options') async options(@Req() req: any, @Param('chronicleId') raw: unknown) {
    const { chronicleId } = await this.access(req, raw)
    const [sessions, players] = await Promise.all([
      this.db.chronicleSession.findMany({ where: { chronicleId, status: 'PREPARATION' }, select: { id: true, sessionNumber: true, title: true, scenes: { select: { id: true, title: true, sortOrder: true } } }, orderBy: [{ sessionNumber: 'asc' }, { id: 'asc' }] }),
      this.db.chronicleParticipant.findMany({ where: { chronicleId, role: 'PLAYER', status: 'ACTIVE' }, select: { userId: true, user: { select: { displayName: true, username: true } } }, orderBy: { user: { displayName: 'asc' } } }),
    ])
    return { sessions, players }
  }
  @Post() async createSlot(@Req() req: any, @Param('chronicleId') raw: unknown, @Body() b: any) {
    const { chronicleId, userId } = await this.access(req, raw)
    if (!KINDS.includes(b?.kind) || typeof b?.label !== 'string' || !b.label.trim() || b.label.trim().length > 120) throw new BadRequestException({ code: 'INVALID_TEMPORARY_RESOURCE_SLOT' })
    return this.db.temporaryResourceSlot.create({ data: { ownerId: userId, chronicleId, kind: b.kind, label: b.label.trim() } })
  }
  @Patch(':slotId') async rename(@Req() req: any, @Param('chronicleId') raw: unknown, @Param('slotId') slotRaw: unknown, @Body() b: any) {
    const { chronicleId, userId } = await this.access(req, raw); await this.slot(chronicleId, userId, slotRaw)
    if (typeof b?.label !== 'string' || !b.label.trim() || b.label.trim().length > 120) throw new BadRequestException({ code: 'INVALID_LABEL' })
    if (b.expectedLabel !== undefined) {
      if (typeof b.expectedLabel !== 'string') throw new BadRequestException({ code: 'INVALID_EXPECTED_LABEL' })
      const changed = await this.db.temporaryResourceSlot.updateMany({ where: { id: id(slotRaw), chronicleId, ownerId: userId, status: 'active', label: b.expectedLabel }, data: { label: b.label.trim() } })
      if (changed.count !== 1) throw new ConflictException({ code: 'TEMPORARY_RESOURCE_SLOT_CHANGED' })
      return this.slot(chronicleId, userId, slotRaw)
    }
    return this.db.temporaryResourceSlot.update({ where: { id: id(slotRaw) }, data: { label: b.label.trim() } })
  }
  @Post(':slotId/instances') async instantiate(@Req() req: any, @Param('chronicleId') raw: unknown, @Param('slotId') slotRaw: unknown, @Body() b: any) {
    const { chronicleId, userId } = await this.access(req, raw), slot = await this.slot(chronicleId, userId, slotRaw)
    if (slot.instances.some(x => x.state === 'IN_USE')) throw new ConflictException({ code: 'TEMPORARY_RESOURCE_SLOT_IN_USE' })
    if (b?.kind !== slot.kind || typeof b?.name !== 'string' || !b.name.trim() || b.name.trim().length > 160) throw new BadRequestException({ code: 'INVALID_TEMPORARY_RESOURCE_INSTANCE' })
    const sessionIds = ids(b.sessionIds), sceneIds = ids(b.sceneIds)
    const sessions = sessionIds.length ? await this.db.chronicleSession.findMany({ where: { id: { in: sessionIds }, chronicleId }, select: { id: true, status: true } }) : []
    if (sessions.length !== sessionIds.length || sessions.some(x => x.status !== 'PREPARATION')) throw new BadRequestException({ code: 'TEMPORARY_RESOURCE_SESSION_INVALID' })
    const scenes = sceneIds.length ? await this.db.chronicleSessionScene.findMany({ where: { id: { in: sceneIds }, chronicleId, sessionId: { in: sessionIds } }, select: { id: true } }) : []
    if (scenes.length !== sceneIds.length) throw new BadRequestException({ code: 'TEMPORARY_RESOURCE_SCENE_INVALID' })
    const metadata = validateLibraryResourceMetadata(slot.kind, b.metadata ?? {})
    if (slot.kind === 'npc' && !metadata.npcDossier) metadata.npcDossier = { playerVisible: [] }
    const visibility = ['narrator_only', 'chronicle_participants', 'selected_players'].includes(b.visibility) ? b.visibility : 'narrator_only'
    const audienceIds = ids(b.audienceUserIds)
    if (visibility === 'selected_players') {
      const active = await this.db.chronicleParticipant.findMany({ where: { chronicleId, role: 'PLAYER', status: 'ACTIVE', userId: { in: audienceIds } }, select: { userId: true } })
      if (!audienceIds.length || active.length !== audienceIds.length) throw new BadRequestException({ code: 'TEMPORARY_RESOURCE_AUDIENCE_INVALID' })
    }
    try { return await this.db.$transaction(async (tx: any) => {
      if (await tx.temporaryResourceInstance.findFirst({ where: { slotId: slot.id, state: 'IN_USE' }, select: { id: true } })) throw new ConflictException({ code: 'TEMPORARY_RESOURCE_SLOT_IN_USE' })
      const resource = await tx.libraryResource.create({ data: { ownerId: userId, kind: slot.kind, name: b.name.trim(), summary: typeof b.summary === 'string' ? b.summary.trim() || null : null, narratorNotes: typeof b.narratorNotes === 'string' ? b.narratorNotes.trim() || null : null, metadata } })
      const binding = await tx.chronicleResourceBinding.create({ data: { chronicleId, resourceId: resource.id, visibility } })
      await tx.temporaryResourceInstance.create({ data: { slotId: slot.id, resourceId: resource.id } })
      if (visibility === 'selected_players') await tx.chronicleResourceAudience.createMany({ data: audienceIds.map(userId => ({ bindingId: binding.id, userId })) })
      if (sessionIds.length) await tx.chronicleSessionResource.createMany({ data: sessionIds.map(sessionId => ({ sessionId, resourceId: resource.id })) })
      if (sceneIds.length) await tx.directorSceneResource.createMany({ data: sceneIds.map(sceneId => ({ sceneId, bindingId: binding.id })) })
      return { instance: { resource, state: 'IN_USE' }, binding }
    }, { isolationLevel: 'Serializable' }) } catch (e: any) { if (e?.code === 'P2002' || e?.code === 'P2034') throw new ConflictException({ code: 'TEMPORARY_RESOURCE_SLOT_IN_USE' }); throw e }
  }
  @Post(':slotId/instances/:instanceId/attach') async attach(@Req() req: any, @Param('chronicleId') raw: unknown, @Param('slotId') slotRaw: unknown, @Param('instanceId') instanceRaw: unknown, @Body() b: any) {
    const { chronicleId, userId } = await this.access(req, raw), slot = await this.slot(chronicleId, userId, slotRaw)
    const instance = slot.instances.find(item => item.id === id(instanceRaw))
    if (!instance || instance.state !== 'IN_USE') throw new ConflictException({ code: 'TEMPORARY_RESOURCE_INSTANCE_NOT_IN_USE' })
    const sessionIds = ids(b?.sessionIds), sceneIds = ids(b?.sceneIds)
    if (!sessionIds.length && !sceneIds.length) throw new BadRequestException({ code: 'TEMPORARY_RESOURCE_LINKS_REQUIRED' })
    try {
      return await this.db.$transaction(async (tx: any) => {
        const sessions = sessionIds.length ? await tx.chronicleSession.findMany({ where: { id: { in: sessionIds }, chronicleId, status: 'PREPARATION' }, select: { id: true } }) : []
        if (sessions.length !== sessionIds.length) throw new BadRequestException({ code: 'TEMPORARY_RESOURCE_SESSION_INVALID' })
        const scenes = sceneIds.length ? await tx.chronicleSessionScene.findMany({ where: { id: { in: sceneIds }, chronicleId, sessionId: { in: sessionIds } }, select: { id: true } }) : []
        if (scenes.length !== sceneIds.length) throw new BadRequestException({ code: 'TEMPORARY_RESOURCE_SCENE_INVALID' })
        const binding = await tx.chronicleResourceBinding.findUnique({ where: { chronicleId_resourceId: { chronicleId, resourceId: instance.resourceId } }, select: { id: true, status: true } })
        if (!binding || binding.status !== 'attached') throw new ConflictException({ code: 'TEMPORARY_RESOURCE_BINDING_UNAVAILABLE' })
        if (sessionIds.length) await tx.chronicleSessionResource.createMany({ data: sessionIds.map(sessionId => ({ sessionId, resourceId: instance.resourceId })), skipDuplicates: true })
        if (sceneIds.length) await tx.directorSceneResource.createMany({ data: sceneIds.map(sceneId => ({ sceneId, bindingId: binding.id })), skipDuplicates: true })
        return { attachedSessionIds: sessionIds, attachedSceneIds: sceneIds }
      }, { isolationLevel: 'Serializable' })
    } catch (e: any) {
      if (e?.code === 'P2034') throw new ConflictException({ code: 'TEMPORARY_RESOURCE_CONCURRENT_CHANGE' })
      throw e
    }
  }
  @Post(':slotId/instances/:instanceId/release') async release(@Req() req: any, @Param('chronicleId') raw: unknown, @Param('slotId') slotRaw: unknown, @Param('instanceId') instanceRaw: unknown) {
    const { chronicleId, userId } = await this.access(req, raw), slot = await this.slot(chronicleId, userId, slotRaw), instance = slot.instances.find(x => x.id === id(instanceRaw))
    if (!instance || instance.state !== 'IN_USE') throw new ConflictException({ code: 'TEMPORARY_RESOURCE_INSTANCE_NOT_IN_USE' })
    try {
      return await this.db.$transaction(async (tx: any) => {
        const open = await tx.chronicleSessionResource.findFirst({ where: { resourceId: instance.resourceId, session: { status: 'PREPARATION' } }, select: { sessionId: true } })
        if (open) throw new ConflictException({ code: 'TEMPORARY_RESOURCE_HAS_OPEN_SESSIONS' })
        const changed = await tx.temporaryResourceInstance.updateMany({ where: { id: instance.id, state: 'IN_USE' }, data: { state: 'RELEASED', releasedAt: new Date() } })
        if (changed.count !== 1) throw new ConflictException({ code: 'TEMPORARY_RESOURCE_INSTANCE_NOT_IN_USE' })
        return tx.temporaryResourceInstance.findUnique({ where: { id: instance.id } })
      }, { isolationLevel: 'Serializable' })
    } catch (e: any) {
      if (e?.code === 'P2034') throw new ConflictException({ code: 'TEMPORARY_RESOURCE_CONCURRENT_CHANGE' })
      throw e
    }
  }
  @Post(':slotId/instances/:instanceId/promote') async promote(@Req() req: any, @Param('chronicleId') raw: unknown, @Param('slotId') slotRaw: unknown, @Param('instanceId') instanceRaw: unknown) {
    const { chronicleId, userId } = await this.access(req, raw), slot = await this.slot(chronicleId, userId, slotRaw), instance = slot.instances.find(x => x.id === id(instanceRaw))
    if (!instance || instance.state !== 'IN_USE') throw new ConflictException({ code: 'TEMPORARY_RESOURCE_INSTANCE_NOT_PROMOTABLE' })
    const changed = await this.db.temporaryResourceInstance.updateMany({ where: { id: instance.id, slotId: slot.id, state: 'IN_USE' }, data: { state: 'PROMOTED', promotedAt: new Date() } })
    if (changed.count !== 1) throw new ConflictException({ code: 'TEMPORARY_RESOURCE_INSTANCE_NOT_PROMOTABLE' })
    return this.db.temporaryResourceInstance.findUnique({ where: { id: instance.id } })
  }
}
