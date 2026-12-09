import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, Inject, NotFoundException, Param, Patch, Post, Query, Req, UnauthorizedException } from '@nestjs/common'
import { DatabaseService } from '../../database/database.service'
import { CHRONICLE_PARTICIPANT_REPOSITORY } from '../application/chronicle-participant.repository'
import type { ChronicleParticipantRepository } from '../application/chronicle-participant.repository'
import { parseChronicleIdParam, parseChronicleNarratorId } from './chronicle.dto'
import { validateLibraryResourceMetadata } from './npc-narrative-validation'

type Kind = 'npc' | 'location' | 'document' | 'artifact' | 'organization'
type Visibility = 'narrator_only' | 'chronicle_participants' | 'selected_players'

function kind(value: unknown): Kind {
  if (value === 'npc' || value === 'location' || value === 'document' || value === 'artifact' || value === 'organization') return value
  throw new BadRequestException({ code: 'INVALID_CHRONICLE_RESOURCE_KIND' })
}
function visibility(value: unknown): Visibility {
  if (value === 'narrator_only' || value === 'chronicle_participants' || value === 'selected_players') return value
  throw new BadRequestException({ code: 'INVALID_CHRONICLE_RESOURCE_VISIBILITY' })
}
function audienceIds(value: unknown): string[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || value.length > 100) throw new BadRequestException({ code: 'INVALID_CHRONICLE_RESOURCE_AUDIENCE' })
  const result = [...new Set(value)]
  if (result.some((item) => typeof item !== 'string' || !/^[0-9a-f-]{36}$/i.test(item))) throw new BadRequestException({ code: 'INVALID_CHRONICLE_RESOURCE_AUDIENCE' })
  return result as string[]
}
function id(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f-]{36}$/i.test(value)) throw new BadRequestException({ code: 'INVALID_CHRONICLE_RESOURCE_ID' })
  return value
}
function payload(value: unknown, partial = false, resourceKind?: Kind) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new BadRequestException({ code: 'INVALID_CHRONICLE_RESOURCE_REQUEST' })
  const input = value as Record<string, unknown>
  const allowed = ['kind', 'name', 'summary', 'narratorNotes', 'visibility', 'audienceUserIds', 'metadata']
  if (Object.keys(input).some((key) => !allowed.includes(key))) throw new BadRequestException({ code: 'INVALID_CHRONICLE_RESOURCE_REQUEST' })
  const output: Record<string, unknown> = {}
  if (!partial || input.kind !== undefined) output.kind = kind(input.kind)
  if (!partial || input.name !== undefined) {
    if (typeof input.name !== 'string' || input.name.trim().length < 1 || input.name.trim().length > 160) throw new BadRequestException({ code: 'INVALID_CHRONICLE_RESOURCE_REQUEST' })
    output.name = input.name.trim()
  }
  for (const key of ['summary', 'narratorNotes'] as const) {
    if (input[key] !== undefined) {
      if (input[key] !== null && typeof input[key] !== 'string') throw new BadRequestException({ code: 'INVALID_CHRONICLE_RESOURCE_REQUEST' })
      output[key] = typeof input[key] === 'string' && input[key].trim() ? input[key].trim() : null
    }
  }
  if (!partial || input.visibility !== undefined) output.visibility = visibility(input.visibility ?? 'narrator_only')
  if (input.audienceUserIds !== undefined) output.audienceUserIds = audienceIds(input.audienceUserIds)
  if (input.metadata !== undefined) output.metadata = validateLibraryResourceMetadata(resourceKind ?? String(output.kind ?? ''), input.metadata)
  return output as { kind?: Kind; name?: string; summary?: string | null; narratorNotes?: string | null; visibility?: Visibility; audienceUserIds?: string[]; metadata?: unknown }
}
function response(resource: any, binding: any) {
  return {
    id: resource.id,
    chronicleId: binding?.chronicleId ?? null,
    kind: String(resource.kind).toLowerCase(),
    name: resource.name,
    summary: resource.summary,
    narratorNotes: resource.narratorNotes,
    visibility: binding?.visibility === 'chronicle_participants' ? 'chronicle_participants' : binding?.visibility === 'selected_players' ? 'selected_players' : 'narrator_only',
    audienceUserIds: Array.isArray(binding?.audiences) ? binding.audiences.map((audience: any) => String(audience.userId)) : [],
    metadata: resource.metadata,
    locationId: resource.metadata && typeof resource.metadata === 'object' && typeof resource.metadata.locationId === 'string' ? resource.metadata.locationId : null,
    status: binding?.status === 'archived' || resource.status === 'archived' ? 'archived' : 'active',
    createdAt: resource.createdAt.toISOString(),
    updatedAt: resource.updatedAt.toISOString(),
  }
}

@Controller('chronicles/:chronicleId/resources')
export class ChronicleResourceController {
  constructor(
    private readonly db: DatabaseService,
    @Inject(CHRONICLE_PARTICIPANT_REPOSITORY) private readonly participants: ChronicleParticipantRepository,
  ) {}

  private actor(req: any): string {
    try { return parseChronicleNarratorId(req.user?.id) } catch { throw new UnauthorizedException({ code: 'AUTHENTICATION_REQUIRED' }) }
  }
  private async access(req: any, value: unknown): Promise<{ chronicleId: string; ownerId: string }> {
    const chronicleId = parseChronicleIdParam(value)
    const ownerId = this.actor(req)
    const membership = await this.participants.findActiveMembership(chronicleId, ownerId)
    if (!membership || membership.role !== 'narrator') throw new ForbiddenException({ code: 'CHRONICLE_RESOURCE_PERMISSION_DENIED' })
    return { chronicleId, ownerId }
  }
  private async linked(ownerId: string, chronicleId: string, resourceId?: string) {
    return this.db.libraryResource.findFirst({
      where: {
        ownerId,
        ...(resourceId ? { id: resourceId } : {}),
        status: 'active',
        bindings: { some: { chronicleId, status: { in: ['attached', 'archived'] } } },
      },
      include: { bindings: { where: { chronicleId }, take: 1, include: { audiences: { select: { userId: true } } } } },
    })
  }

  private async validateAudience(chronicleId: string, ids: readonly string[]) {
    if (!ids.length) throw new BadRequestException({ code: 'CHRONICLE_RESOURCE_AUDIENCE_REQUIRED', message: 'Selecciona al menos un jugador.' })
    const rows = await this.db.chronicleParticipant.findMany({ where: { chronicleId, status: 'ACTIVE', role: 'PLAYER', userId: { in: [...ids] } }, select: { userId: true } })
    if (rows.length !== ids.length) throw new BadRequestException({ code: 'CHRONICLE_RESOURCE_AUDIENCE_OUTSIDE_CHRONICLE' })
  }

  private async syncAudience(transaction: any, bindingId: string, visibilityValue: Visibility, ids: readonly string[]) {
    await transaction.chronicleResourceAudience.deleteMany({ where: { bindingId } })
    if (visibilityValue === 'selected_players') await transaction.chronicleResourceAudience.createMany({ data: ids.map((userId) => ({ bindingId, userId })) })
  }

  @Get('scene/:sceneId/:resourceId')
  async readSceneLinked(@Req() req: any, @Param('chronicleId') rawChronicleId: unknown, @Param('sceneId') rawSceneId: unknown, @Param('resourceId') rawResourceId: unknown) {
    const { chronicleId, ownerId } = await this.access(req, rawChronicleId)
    const sceneId = id(rawSceneId)
    const resourceId = id(rawResourceId)
    const scene = await this.db.chronicleSessionScene.findFirst({ where: { id: sceneId, chronicleId }, select: { id: true } })
    if (!scene) throw new NotFoundException({ code: 'CHRONICLE_RESOURCE_NOT_FOUND' })
    const binding = await this.db.chronicleResourceBinding.findUnique({ where: { chronicleId_resourceId: { chronicleId, resourceId } }, include: { audiences: { select: { userId: true } }, directorLinks: { where: { sceneId }, select: { sceneId: true } } } })
    if (!binding || !['attached', 'archived'].includes(binding.status) || !binding.directorLinks.length) throw new NotFoundException({ code: 'CHRONICLE_RESOURCE_NOT_FOUND' })
    const resource = await this.db.libraryResource.findFirst({ where: { id: resourceId, ownerId, status: 'active' } })
    if (!resource) throw new NotFoundException({ code: 'CHRONICLE_RESOURCE_NOT_FOUND' })
    return response(resource, binding)
  }
  @Get()

  async list(@Req() req: any, @Param('chronicleId') rawChronicleId: unknown, @Query() query: Record<string, unknown>) {
    const { chronicleId, ownerId } = await this.access(req, rawChronicleId)
    const limit = Math.min(Math.max(Number(query.limit) || 25, 1), 100)
    const offset = Math.max(Number(query.offset) || 0, 0)
    const requestedStatus = query.status === 'archived' ? 'archived' : 'attached'
    const where: any = { ownerId, status: 'active', bindings: { some: { chronicleId, status: requestedStatus } }, OR: [{ temporaryInstance: { is: null } }, { temporaryInstance: { is: { state: 'PROMOTED' } } }] }
    if (query.kind !== undefined) where.kind = kind(query.kind)
    const rows = await this.db.libraryResource.findMany({
      where,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip: offset,
      take: limit + 1,
      include: { bindings: { where: { chronicleId }, take: 1, include: { audiences: { select: { userId: true } } } } },
    })
    return { items: rows.slice(0, limit).map((row: any) => response(row, row.bindings[0])), nextOffset: rows.length > limit ? offset + limit : null }
  }

  @Post()
  async create(@Req() req: any, @Param('chronicleId') rawChronicleId: unknown, @Body() body: unknown) {
    const { chronicleId, ownerId } = await this.access(req, rawChronicleId)
    const data = payload(body)
    const selectedAudience = data.audienceUserIds ?? []
    if (data.visibility === 'selected_players') await this.validateAudience(chronicleId, selectedAudience)
    const result = await this.db.$transaction(async (transaction) => {
      const resource = await transaction.libraryResource.create({ data: { ownerId, kind: data.kind!, name: data.name!, summary: data.summary ?? null, narratorNotes: data.narratorNotes ?? null, metadata: data.metadata as any } })
      const binding = await transaction.chronicleResourceBinding.create({ data: { chronicleId, resourceId: resource.id, visibility: data.visibility ?? 'narrator_only' } })
      await this.syncAudience(transaction, binding.id, data.visibility ?? 'narrator_only', selectedAudience)
      return { resource, binding }
    })
    const linked = await this.linked(ownerId, chronicleId, result.resource.id)
    return response(result.resource, linked?.bindings[0] ?? result.binding)
  }

  @Patch(':resourceId')
  async update(@Req() req: any, @Param('chronicleId') rawChronicleId: unknown, @Param('resourceId') rawResourceId: unknown, @Body() body: unknown) {
    const { chronicleId, ownerId } = await this.access(req, rawChronicleId)
    const resourceId = id(rawResourceId)
    const current = await this.linked(ownerId, chronicleId, resourceId)
    if (!current) throw new NotFoundException({ code: 'CHRONICLE_RESOURCE_NOT_FOUND' })
    const immutable = await this.db.temporaryResourceInstance.findFirst({ where: { resourceId, state: 'RELEASED' }, select: { id: true } })
    if (immutable) throw new ConflictException({ code: 'TEMPORARY_RESOURCE_HISTORY_IMMUTABLE' })
    let expectedUpdatedAt: Date | undefined
    let patchBody = body
    if (typeof body === 'object' && body !== null && !Array.isArray(body) && Object.hasOwn(body, 'expectedUpdatedAt')) {
      const input = body as Record<string, unknown>
      if (typeof input.expectedUpdatedAt !== 'string' || Number.isNaN(Date.parse(input.expectedUpdatedAt)) || new Date(input.expectedUpdatedAt).toISOString() !== input.expectedUpdatedAt) {
        throw new BadRequestException({ code: 'INVALID_CHRONICLE_RESOURCE_EXPECTED_REVISION' })
      }
      expectedUpdatedAt = new Date(input.expectedUpdatedAt)
      patchBody = Object.fromEntries(Object.entries(input).filter(([key]) => key !== 'expectedUpdatedAt'))
      if (current.updatedAt.toISOString() !== input.expectedUpdatedAt) throw new ConflictException({ code: 'CHRONICLE_RESOURCE_REVISION_CONFLICT' })
    }
    const data = payload(patchBody, true, String(current.kind).toLowerCase() as Kind)
    const updatedMetadata = data.metadata && typeof data.metadata === 'object' ? data.metadata as Record<string, unknown> : null
    if (String(current.kind).toLowerCase() === 'location' && typeof updatedMetadata?.parentLocationId === 'string') {
      const parent = await this.db.libraryResource.findFirst({
        where: { id: updatedMetadata.parentLocationId, ownerId, status: 'active', kind: 'location', bindings: { some: { chronicleId, status: 'attached' } } },
        select: { id: true },
      })
      if (!parent || parent.id === resourceId) throw new BadRequestException({ code: 'INVALID_LOCATION_PARENT' })
    }
    const currentBinding = current.bindings[0]
    const nextVisibility = data.visibility ?? (currentBinding?.visibility as Visibility ?? 'narrator_only')
    const currentAudience = Array.isArray(currentBinding?.audiences) ? currentBinding.audiences.map((item: any) => String(item.userId)) : []
    const nextAudience = data.audienceUserIds ?? currentAudience
    if (nextVisibility === 'selected_players') await this.validateAudience(chronicleId, nextAudience)
    const globalData: any = { ...data }
    delete globalData.visibility
    delete globalData.audienceUserIds
    const resource = await this.db.$transaction(async (transaction) => {
      let updated: any = current
      if (Object.keys(globalData).length > 0) {
        if (expectedUpdatedAt) {
          const result = await transaction.libraryResource.updateMany({
            where: { id: resourceId, ownerId, status: 'active', updatedAt: expectedUpdatedAt, bindings: { some: { chronicleId, status: { in: ['attached', 'archived'] } } } },
            data: globalData,
          })
          if (result.count !== 1) throw new ConflictException({ code: 'CHRONICLE_RESOURCE_REVISION_CONFLICT' })
          updated = await transaction.libraryResource.findUnique({ where: { id: resourceId } })
          if (!updated) throw new NotFoundException({ code: 'CHRONICLE_RESOURCE_NOT_FOUND' })
        } else updated = await transaction.libraryResource.update({ where: { id: resourceId }, data: globalData })
      }
      if (data.visibility !== undefined || data.audienceUserIds !== undefined) {
        const binding = await transaction.chronicleResourceBinding.update({ where: { chronicleId_resourceId: { chronicleId, resourceId } }, data: { visibility: nextVisibility, status: 'attached' } })
        await this.syncAudience(transaction, binding.id, nextVisibility, nextAudience)
      }
      return updated
    })
    const updated = await this.linked(ownerId, chronicleId, resourceId)
    return response(resource, updated?.bindings[0])
  }

  @Patch(':resourceId/archive')
  async archive(@Req() req: any, @Param('chronicleId') rawChronicleId: unknown, @Param('resourceId') rawResourceId: unknown) {
    const { chronicleId, ownerId } = await this.access(req, rawChronicleId)
    const resourceId = id(rawResourceId)
    const result = await this.db.chronicleResourceBinding.updateMany({ where: { chronicleId, resourceId, resource: { ownerId }, status: 'attached' }, data: { status: 'archived' } })
    if (!result.count) throw new NotFoundException({ code: 'CHRONICLE_RESOURCE_NOT_FOUND' })
    const resource = await this.linked(ownerId, chronicleId, resourceId)
    if (!resource) throw new NotFoundException({ code: 'CHRONICLE_RESOURCE_NOT_FOUND' })
    return response(resource, resource.bindings[0])
  }

  @Delete(':resourceId')
  async detach(@Req() req: any, @Param('chronicleId') rawChronicleId: unknown, @Param('resourceId') rawResourceId: unknown) {
    const { chronicleId, ownerId } = await this.access(req, rawChronicleId)
    const resourceId = id(rawResourceId)
    const immutable = await this.db.temporaryResourceInstance.findFirst({ where: { resourceId, state: 'RELEASED' }, select: { id: true } })
    if (immutable) throw new ConflictException({ code: 'TEMPORARY_RESOURCE_HISTORY_IMMUTABLE' })
    const result = await this.db.chronicleResourceBinding.deleteMany({ where: { chronicleId, resourceId, resource: { ownerId } } })
    if (!result.count) throw new NotFoundException({ code: 'CHRONICLE_RESOURCE_NOT_FOUND' })
    return { detached: true }
  }
}
