import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Delete,
  Req,
  UnauthorizedException,
} from '@nestjs/common'
import { DatabaseService } from '../../database/database.service'
import {
  audience,
  contentReferences,
  contextImageTargetId,
  contextImageTargetType,
  contextLocationId,
  contextLocationReferences,
  NoteInput,
  noteTags,
  references,
  targetTypes,
  text,
  visibility,
} from './chronicle-note-input'
import {
  ChronicleNoteForPresentation,
  presentChronicleNote,
} from './chronicle-note-presenter'
import {
  findNoteReferenceTarget,
  previewImageType,
} from './chronicle-note-reference-access'
import { organizationPublicProfile, resourcePublicProfile } from './npc-narrative-validation'

type RequestWithUser = { user?: { id?: unknown; roles?: unknown } }
type PresentedChronicleNote = ReturnType<typeof presentChronicleNote>

function actor(request: RequestWithUser): string {
  if (typeof request.user?.id !== 'string' || request.user.id.length === 0) throw new UnauthorizedException({ code: 'AUTHENTICATION_REQUIRED' })
  return request.user.id
}

@Controller('chronicles/:chronicleId/notebook')
export class ChronicleNotebookController {
  constructor(private readonly database: DatabaseService) {}

  private async access(chronicleId: string, userId: string) {
    const db = this.database as any
    const chronicle = await db.chronicle.findUnique({ where: { id: chronicleId }, select: { id: true, narratorId: true, participants: { where: { userId, status: 'ACTIVE' }, select: { userId: true } } } })
    if (!chronicle) throw new NotFoundException({ code: 'CHRONICLE_NOT_FOUND' })
    const narrator = chronicle.narratorId === userId
    if (!narrator && chronicle.participants.length === 0) throw new ForbiddenException({ code: 'CHRONICLE_NOTE_PERMISSION_DENIED' })
    return { db, narrator }
  }

  private whereVisible(userId: string, narrator: boolean, chronicleId: string, sessionId?: string) {
    return { chronicleId, status: 'ACTIVE', ...(sessionId ? { sessionId } : {}), OR: [{ authorUserId: userId }, { visibility: 'CHRONICLE' }, { visibility: 'SELECTED_PLAYERS', ...(narrator ? {} : { audiences: { some: { userId } } }) }] }
  }

  @Get()
  async list(@Req() request: RequestWithUser, @Param('chronicleId') chronicleId: string) {
    const userId = actor(request)
    const { db, narrator } = await this.access(chronicleId, userId)
    const notes = await db.chronicleNote.findMany({ where: this.whereVisible(userId, narrator, chronicleId), orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }], include: { favorites: { where: { userId }, select: { userId: true } }, references: true, audiences: { select: { userId: true } }, author: { select: { id: true, displayName: true, username: true } }, session: { select: { id: true, title: true, sessionNumber: true } } } })
    return { items: notes.map((note: ChronicleNoteForPresentation) => presentChronicleNote(note, narrator, userId)).sort((a: PresentedChronicleNote, b: PresentedChronicleNote) => Number(b.pinned) - Number(a.pinned) || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()), canManage: narrator, viewerUserId: userId }
  }

  @Get('context')
  async context(@Req() request: RequestWithUser, @Param('chronicleId') chronicleId: string) {
    const userId = actor(request)
    const { db, narrator } = await this.access(chronicleId, userId)
    const [npcs, locations, resources, participants, characters] = await Promise.all([
      db.chronicleNpc.findMany({
        where: { chronicleId, status: 'ACTIVE' },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, category: true, description: true, narrativeRole: true, detailLevel: true },
      }),
      db.chronicleLocation.findMany({
        where: { chronicleId, status: 'ACTIVE' },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, category: true, description: true, parentLocationId: true },
      }),
      db.libraryResource.findMany({
        where: { status: 'active', kind: { in: ['npc', 'location', 'document', 'artifact', 'organization'] }, bindings: { some: { chronicleId, status: 'attached', ...(narrator ? {} : { OR: [{ visibility: 'chronicle_participants' }, { visibility: 'selected_players', audiences: { some: { userId } } }] }) } } },
        orderBy: { name: 'asc' },
        select: { id: true, kind: true, name: true, summary: true, metadata: true, bindings: { where: { chronicleId }, select: { visibility: true }, take: 1 } },
      }),
      db.chronicleParticipant.findMany({
        where: { chronicleId, status: 'ACTIVE', role: 'PLAYER' },
        select: { user: { select: { id: true, displayName: true, username: true } } },
      }),
      db.character.findMany({
        where: { chronicleId, status: 'ACTIVE' },
        orderBy: { updatedAt: 'desc' },
        select: { id: true, ownerId: true, status: true, identity: { select: { name: true, concept: true } } },
      }),
    ])
    const completedSessions = await db.chronicleSession.findMany({
      where: { chronicleId, status: { in: ['COMPLETED', 'ARCHIVED'] } },
      orderBy: [{ realDate: 'asc' }, { sessionNumber: 'asc' }, { id: 'asc' }],
      select: { id: true, title: true, sessionNumber: true, realDate: true },
    })
    const portraitRows = await db.characterPortrait.findMany({ where: { characterId: { in: characters.map((item: any) => item.id) } }, select: { characterId: true } })
    const portraitIds = new Set(portraitRows.map((item: any) => String(item.characterId)))
    const sessionImages = await db.chronicleAssetImage.findMany({ where: { assetType: 'SESSION', entityId: { in: completedSessions.map((item: any) => item.id) } }, select: { entityId: true } })
    const sessionImageIds = new Set(sessionImages.map((item: any) => String(item.entityId)))
    const sharedResources = resources.map((resource: any) => ({
      id: resource.id,
      kind: String(resource.kind).toUpperCase(),
      name: resource.name,
      summary: resource.summary,
      visibility: resource.bindings[0]?.visibility === 'chronicle_participants' ? 'chronicle_participants' : resource.bindings[0]?.visibility === 'selected_players' ? 'selected_players' : 'narrator_only',
      locationId: resource.metadata && typeof resource.metadata === 'object' && typeof resource.metadata.locationId === 'string' ? resource.metadata.locationId : null,
      ...(resource.kind === 'organization' ? { organizationProfile: organizationPublicProfile(resource.metadata) } : {}),
      ...(resource.kind === 'location' ? { locationProfile: resourcePublicProfile('location', resource.metadata) } : {}),
      ...(resource.kind === 'artifact' ? { artifactProfile: resourcePublicProfile('artifact', resource.metadata) } : {}),
      ...(resource.kind === 'document' ? { documentProfile: resourcePublicProfile('document', resource.metadata) } : {}),
    }))
    const locationImageIds = new Set((await db.chronicleAssetImage.findMany({ where: { assetType: 'LOCATION', entityId: { in: locations.map((location: any) => location.id) } }, select: { entityId: true } })).map((row: any) => String(row.entityId)))
    const contextImageRows = await db.chronicleAssetImage.findMany({ where: { assetType: { in: ['NPC', 'LOCATION', 'RESOURCE'] }, entityId: { in: [...npcs, ...locations, ...resources].map((item: any) => item.id) } }, select: { assetType: true, entityId: true } })
    const contextImageSet = new Set(contextImageRows.map((row: any) => row.assetType + ':' + String(row.entityId)))
    const contextImageCandidates = [
      ...characters.filter((item: any) => portraitIds.has(String(item.id))).map((item: any) => ({ targetType: 'CHARACTER', targetId: item.id, name: 'Retrato de PJ: ' + String(item.identity?.name || 'Personaje sin nombre'), imageUrl: '/api/chronicles/' + chronicleId + '/assets/CHARACTER/' + item.id + '/image' })),
      ...completedSessions.filter((item: any) => sessionImageIds.has(String(item.id))).map((item: any) => ({ targetType: 'SESSION', targetId: item.id, name: 'Portada de sesión: ' + String(item.title || 'Sesión ' + item.sessionNumber) + (item.realDate ? ' · ' + item.realDate.toISOString().slice(0, 10) : ''), imageUrl: '/api/chronicles/' + chronicleId + '/assets/SESSION/' + item.id + '/image' })),
      ...npcs.filter((item: any) => contextImageSet.has('NPC:' + String(item.id))).map((item: any) => ({ targetType: 'NPC', targetId: item.id, name: item.name, imageUrl: '/api/chronicles/' + chronicleId + '/assets/NPC/' + item.id + '/image' })),
      ...locations.filter((item: any) => contextImageSet.has('LOCATION:' + String(item.id))).map((item: any) => ({ targetType: 'LOCATION', targetId: item.id, name: item.name, imageUrl: '/api/chronicles/' + chronicleId + '/assets/LOCATION/' + item.id + '/image' })),
      ...resources.flatMap((item: any) => {
        const imageType = item.kind === 'npc' ? 'NPC' : item.kind === 'location' ? 'LOCATION' : 'RESOURCE'
        if (!contextImageSet.has(imageType + ':' + String(item.id))) return []
        return [{ targetType: String(item.kind ?? 'RESOURCE').toUpperCase(), targetId: item.id, name: item.name ?? 'Recurso', imageUrl: '/api/chronicles/' + chronicleId + '/assets/' + imageType + '/' + item.id + '/image' }]
      })
    ]
    return { npcs, locations: locations.map((location: any) => ({ ...location, imageUrl: '/api/chronicles/' + chronicleId + '/assets/LOCATION/' + location.id + '/image', hasImage: locationImageIds.has(String(location.id)) })), characters: characters.map((item: any) => ({ id: String(item.id), ownerId: String(item.ownerId), status: String(item.status).toLowerCase(), name: String(item.identity?.name || 'Personaje sin nombre'), concept: item.identity?.concept ?? null })).sort((left: any, right: any) => left.name.localeCompare(right.name, 'es')), resources: sharedResources, players: participants.map((item: any) => item.user), imageCandidates: contextImageCandidates, viewerUserId: userId }
  }


  // RESOURCE_PREVIEW_DEEP_REFERENCE_V1
  // CHRONICLE_NOTE_MENTIONS_PLAYER_CHARACTERS_V1
  @Get('resource/:targetType/:targetId')
  async resourcePreview(@Req() request: RequestWithUser, @Param('chronicleId') chronicleId: string, @Param('targetType') rawTargetType: string, @Param('targetId') targetId: string) {
    const userId = actor(request)
    const { db, narrator } = await this.access(chronicleId, userId)
    const targetType = rawTargetType.toUpperCase()
    if (!targetTypes.has(targetType) || !targetId) throw new BadRequestException({ code: 'INVALID_NOTE_REFERENCE' })
    const row = await findNoteReferenceTarget(db, { chronicleId, targetType, targetId, narrator, userId })
    if (!row) throw new NotFoundException({ code: 'NOTE_REFERENCE_NOT_FOUND' })
    const imageType = previewImageType(targetType)
    const image = await db.chronicleAssetImage.findUnique({ where: { assetType_entityId: { assetType: imageType, entityId: targetId } }, select: { updatedAt: true } })
    return {
      id: String(row.id),
      targetType,
      targetId,
      label: String(row.label ?? 'Recurso'),
      category: String(row.category ?? targetType),
      status: String(row.status ?? 'ACTIVE'),
      description: row.description,
      narrativeRole: row.narrativeRole,
      detailLevel: row.detailLevel,
      metrics: { appearances: null, histories: null },
      narratorDetails: narrator ? row.narratorDetails : null,
      deepProfile: narrator && targetType === 'NPC' ? row.deepProfile : null,
      metadata: narrator ? row.metadata : null,
      organizationProfile: targetType === 'ORGANIZATION' ? organizationPublicProfile(row.metadata) : null,
      resourceProfile: resourcePublicProfile(targetType.toLowerCase(), row.metadata),
      canViewPrivateDetails: narrator,
      sessionDate: targetType === 'SESSION' ? row.sessionDate : null,
      sessionNumber: targetType === 'SESSION' ? row.sessionNumber : null,
      parentLocationId: targetType === 'LOCATION' ? row.parentLocationId : null,
      imageUrl: image ? '/api/chronicles/' + chronicleId + '/assets/' + imageType + '/' + targetId + '/image?v=' + image.updatedAt.getTime() : null,
      privateNotice: 'La información privada del Narrador no se muestra a los jugadores.'
    }
  }

  @Get(':noteId')
  async get(@Req() request: RequestWithUser, @Param('chronicleId') chronicleId: string, @Param('noteId') noteId: string) {
    const userId = actor(request)
    const { db, narrator } = await this.access(chronicleId, userId)
    const note = await db.chronicleNote.findFirst({ where: { id: noteId, ...this.whereVisible(userId, narrator, chronicleId) }, include: { favorites: { where: { userId }, select: { userId: true } }, references: true, audiences: { select: { userId: true } }, author: { select: { id: true, displayName: true, username: true } }, session: { select: { id: true, title: true, sessionNumber: true } } } })
    if (!note) throw new NotFoundException({ code: 'CHRONICLE_NOTE_NOT_FOUND' })
    return presentChronicleNote(note, narrator, userId)
  }

  @Post(':noteId/pin')
  async pin(@Req() request: RequestWithUser, @Param('chronicleId') chronicleId: string, @Param('noteId') noteId: string, @Body() body: { pinned?: unknown }) {
    const userId = actor(request)
    const { db, narrator } = await this.access(chronicleId, userId)
    if (typeof body?.pinned !== 'boolean') throw new BadRequestException({ code: 'INVALID_NOTE_PIN' })
    const note = await db.chronicleNote.findFirst({ where: { id: noteId, ...this.whereVisible(userId, narrator, chronicleId) }, select: { id: true } })
    if (!note) throw new NotFoundException({ code: 'CHRONICLE_NOTE_NOT_FOUND' })
    if (body.pinned) await db.chronicleNoteFavorite.upsert({ where: { noteId_userId: { noteId, userId } }, create: { noteId, userId }, update: {} })
    else await db.chronicleNoteFavorite.deleteMany({ where: { noteId, userId } })
    return this.get(request, chronicleId, noteId)
  }

  @Post()
  async create(@Req() request: RequestWithUser, @Param('chronicleId') chronicleId: string, @Body() body: NoteInput) {
    const userId = actor(request)
    const { db, narrator } = await this.access(chronicleId, userId)
    const title = text(body?.title, 'title', true)!
    const content = text(body?.content, 'content', true)!
    const noteVisibility = visibility(body?.visibility)
    const sessionId = text(body?.sessionId, 'sessionId')
    if (sessionId && !(await db.chronicleSession.findFirst({ where: { id: sessionId, chronicleId }, select: { id: true } }))) throw new BadRequestException({ code: 'NOTE_SESSION_OUTSIDE_CHRONICLE' })
    const refs = references(body?.references)
    const selectedContextLocationId = contextLocationId(body?.contextLocationId)
    const selectedContextImageTargetType = contextImageTargetType(body?.contextImageTargetType) || (selectedContextLocationId ? 'LOCATION' : null)
    const selectedContextImageTargetId = contextImageTargetId(body?.contextImageTargetId) || selectedContextLocationId
    await this.validateContextImageTarget(db, selectedContextImageTargetType, selectedContextImageTargetId, [...refs, ...contentReferences(content)])
    const audienceIds = audience(body?.audienceUserIds)
    if (noteVisibility === 'SELECTED_PLAYERS' && !audienceIds.length) throw new BadRequestException({ code: 'NOTE_AUDIENCE_REQUIRED', message: 'Selecciona al menos un jugador.' })
    await this.validateRelations(db, chronicleId, [...refs, ...contentReferences(content)], audienceIds, narrator && noteVisibility === 'PRIVATE', userId)
    await this.validateContextLocation(db, chronicleId, selectedContextLocationId, [...refs, ...contextLocationReferences(content)])
    const row = await db.chronicleNote.create({ data: { chronicleId, sessionId, authorUserId: userId, contextLocationId: selectedContextLocationId, contextImageTargetType: selectedContextImageTargetType, contextImageTargetId: selectedContextImageTargetId, title, content, visibility: noteVisibility, pinned: body?.pinned === true, favorites: { create: body?.pinned === true ? [{ userId }] : [] }, tags: noteTags(body?.tags), references: { create: refs }, audiences: { create: noteVisibility === 'SELECTED_PLAYERS' ? audienceIds.map((id) => ({ userId: id })) : [] } }, include: { favorites: { where: { userId }, select: { userId: true } }, references: true, audiences: { select: { userId: true } }, author: { select: { id: true, displayName: true, username: true } }, session: { select: { id: true, title: true, sessionNumber: true } } } })
    return presentChronicleNote(row, narrator, userId)
  }

  @Patch(':noteId')
  async update(@Req() request: RequestWithUser, @Param('chronicleId') chronicleId: string, @Param('noteId') noteId: string, @Body() body: NoteInput) {
    const userId = actor(request)
    const { db, narrator } = await this.access(chronicleId, userId)
    const existing = await db.chronicleNote.findFirst({ where: { id: noteId, ...this.whereVisible(userId, narrator, chronicleId) }, include: { references: true } })
    if (!existing) throw new NotFoundException({ code: 'CHRONICLE_NOTE_NOT_FOUND' })
    if (!narrator && existing.authorUserId !== userId) throw new ForbiddenException({ code: 'CHRONICLE_NOTE_EDIT_DENIED' })
    const noteVisibility = body?.visibility === undefined ? existing.visibility : visibility(body.visibility)
    const contextContent = body?.content === undefined ? existing.content : text(body.content, 'content', true)!
    const selectedContextLocationId = body?.contextLocationId === undefined ? ((existing as any).contextLocationId ?? null) : contextLocationId(body.contextLocationId)
    const sessionId = body?.sessionId === undefined ? existing.sessionId : text(body.sessionId, 'sessionId')
    if (sessionId && !(await db.chronicleSession.findFirst({ where: { id: sessionId, chronicleId }, select: { id: true } }))) throw new BadRequestException({ code: 'NOTE_SESSION_OUTSIDE_CHRONICLE' })
    const content = body?.content === undefined ? existing.content : text(body.content, 'content', true)!
    const embeddedRefs = contentReferences(content)
    const existingRefs = Array.isArray((existing as any).references) ? (existing as any).references : []
    const refs = body?.references === undefined ? null : references(body.references)
    const selectedContextImageTargetType = contextImageTargetType(body?.contextImageTargetType) || (selectedContextLocationId ? 'LOCATION' : null)
    const selectedContextImageTargetId = contextImageTargetId(body?.contextImageTargetId) || selectedContextLocationId
    const contextImageReferences = [...(refs ?? existingRefs), ...embeddedRefs]
    await this.validateContextImageTarget(db, selectedContextImageTargetType, selectedContextImageTargetId, contextImageReferences)
    const audienceIds = noteVisibility !== 'SELECTED_PLAYERS' ? [] : body?.audienceUserIds === undefined ? null : audience(body.audienceUserIds)
    if (noteVisibility === 'SELECTED_PLAYERS' && (body?.visibility !== undefined || audienceIds !== null)) {
      const effectiveAudience = audienceIds ?? (await db.chronicleNoteAudience.findMany({ where: { noteId }, select: { userId: true } })).map((item: any) => item.userId)
      if (!effectiveAudience.length) throw new BadRequestException({ code: 'NOTE_AUDIENCE_REQUIRED', message: 'Selecciona al menos un jugador.' })
      await this.validateRelations(db, chronicleId, [], effectiveAudience, narrator, userId)
    }
    if (refs || audienceIds || body?.content !== undefined || body?.visibility !== undefined) await this.validateRelations(db, chronicleId, [...(refs ?? existingRefs), ...embeddedRefs], audienceIds ?? [], narrator && noteVisibility === 'PRIVATE', userId)
    if (selectedContextLocationId && (body?.contextLocationId !== undefined || body?.content !== undefined || body?.references !== undefined)) await this.validateContextLocation(db, chronicleId, selectedContextLocationId, [...(refs ?? []), ...contextLocationReferences(contextContent), ...(((existing as any).references ?? []))])
    const row = await db.$transaction(async (tx: any) => {
      if (refs) await tx.chronicleNoteReference.deleteMany({ where: { noteId } })
      if (audienceIds) await tx.chronicleNoteAudience.deleteMany({ where: { noteId } })
      return tx.chronicleNote.update({ where: { id: noteId }, data: { ...(body?.title !== undefined ? { title: text(body.title, 'title', true) } : {}), ...(body?.content !== undefined ? { content: text(body.content, 'content', true) } : {}), visibility: noteVisibility, sessionId, contextLocationId: selectedContextLocationId, contextImageTargetType: selectedContextImageTargetType, contextImageTargetId: selectedContextImageTargetId, ...(body?.pinned !== undefined ? { pinned: body.pinned === true } : {}), ...(body?.tags !== undefined ? { tags: noteTags(body.tags) } : {}), revision: { increment: 1 }, ...(refs ? { references: { create: refs } } : {}), ...(audienceIds && noteVisibility === 'SELECTED_PLAYERS' ? { audiences: { create: audienceIds.map((id) => ({ userId: id })) } } : {}) }, include: { favorites: { where: { userId }, select: { userId: true } }, references: true, audiences: { select: { userId: true } }, author: { select: { id: true, displayName: true, username: true } }, session: { select: { id: true, title: true, sessionNumber: true } } } })
    })
    return presentChronicleNote(row, narrator, userId)
  }

  @Delete(':noteId')
  async archive(@Req() request: RequestWithUser, @Param('chronicleId') chronicleId: string, @Param('noteId') noteId: string) {
    const userId = actor(request)
    const { db, narrator } = await this.access(chronicleId, userId)
    const existing = await db.chronicleNote.findFirst({ where: { id: noteId, ...this.whereVisible(userId, narrator, chronicleId) }, select: { authorUserId: true } })
    if (!existing) throw new NotFoundException({ code: 'CHRONICLE_NOTE_NOT_FOUND' })
    if (!narrator && existing.authorUserId !== userId) throw new ForbiddenException({ code: 'CHRONICLE_NOTE_DELETE_DENIED' })
    await db.chronicleNote.update({ where: { id: noteId }, data: { status: 'ARCHIVED', revision: { increment: 1 } } })
    return { archived: true, id: noteId }
  }

  private async validateContextImageTarget(db: any, targetType: string | null, targetId: string | null, refs: Array<{ targetType: string; targetId: string }>) {
    if (!targetType || !targetId) return
    if (!refs.some((reference) => reference.targetType === targetType && reference.targetId === targetId)) throw new BadRequestException({ code: 'NOTE_CONTEXT_IMAGE_NOT_MENTIONED' })
    const assetType = targetType === 'NPC' || targetType === 'LOCATION' || targetType === 'SESSION' ? targetType : 'RESOURCE'
    const image = await db.chronicleAssetImage.findUnique({ where: { assetType_entityId: { assetType, entityId: targetId } }, select: { entityId: true } })
    if (!image) throw new BadRequestException({ code: 'NOTE_CONTEXT_IMAGE_NOT_AVAILABLE' })
  }

  private async validateContextLocation(db: any, chronicleId: string, contextLocationId: string | null, refs: Array<{ targetType: string; targetId: string }>) {
    if (!contextLocationId) return
    if (!refs.some((reference) => reference.targetType === 'LOCATION' && reference.targetId === contextLocationId)) throw new BadRequestException({ code: 'NOTE_CONTEXT_LOCATION_NOT_MENTIONED' })
    const location = await db.chronicleLocation.findFirst({ where: { id: contextLocationId, chronicleId, status: 'ACTIVE' }, select: { id: true } })
    if (!location) throw new BadRequestException({ code: 'NOTE_CONTEXT_LOCATION_OUTSIDE_CHRONICLE' })
  }

  private async validateRelations(db: any, chronicleId: string, refs: Array<{ targetType: string; targetId: string }>, audienceIds: string[], allowNarratorOnlyResources: boolean, userId: string) {
    for (const reference of refs) {
      const row = await findNoteReferenceTarget(db, { chronicleId, targetType: reference.targetType, targetId: reference.targetId, narrator: allowNarratorOnlyResources, userId })
      if (!row) throw new BadRequestException({ code: 'NOTE_REFERENCE_OUTSIDE_CHRONICLE', targetId: reference.targetId })
    }
    if (audienceIds.length > 0) {
      const users = await db.chronicleParticipant.findMany({ where: { chronicleId, status: 'ACTIVE', role: 'PLAYER', userId: { in: audienceIds } }, select: { userId: true } })
      if (users.length !== audienceIds.length) throw new BadRequestException({ code: 'NOTE_AUDIENCE_OUTSIDE_CHRONICLE' })
    }
  }

}
