import { Controller, Get, Put, Inject, Req, Param, Body, Header, BadRequestException, ForbiddenException, UnauthorizedException, ConflictException, Query } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { DatabaseService } from '../../database/database.service'
import { CHRONICLE_PARTICIPANT_REPOSITORY } from '../application/chronicle-participant.repository'
import type { ChronicleParticipantRepository } from '../application/chronicle-participant.repository'
import { parseChronicleIdParam, parseChronicleNarratorId } from './chronicle.dto'
import { emptyBackdrop, parseBackdrop } from '../domain/chronicle-backdrop'
import type { BackdropState } from '../domain/chronicle-backdrop'
import { worldMoveChanges } from '../domain/chronicle-world-move-history'

@Controller('chronicles/:chronicleId/backdrop')
export class ChronicleBackdropController {
  constructor(private readonly db: DatabaseService, @Inject(CHRONICLE_PARTICIPANT_REPOSITORY) private readonly participants: ChronicleParticipantRepository) {}
  private async access(req: { user?: { id?: unknown } }, raw: unknown) {
    let userId: string
    try { userId = parseChronicleNarratorId(req.user?.id) } catch { throw new UnauthorizedException() }
    let chronicleId: string
    try { chronicleId = parseChronicleIdParam(raw) } catch { throw new BadRequestException('Crónica no válida.') }
    const membership = await this.participants.findActiveMembership(chronicleId, userId)
    const chronicle = await this.db.chronicle.findUnique({ where: { id: chronicleId }, select: { narratorId: true } })
    if (!membership || membership.role !== 'narrator' || chronicle?.narratorId !== userId) throw new ForbiddenException()
    return { userId, chronicleId }
  }
  @Get()
  @Header('Cache-Control', 'no-store')
  async read(@Req() req: { user?: { id?: unknown } }, @Param('chronicleId') raw: unknown) {
    const { chronicleId } = await this.access(req, raw)
    const row = await this.db.chronicleBackdrop.findUnique({ where: { chronicleId } })
    return row ? { state: row.state, revision: row.revision } : { state: emptyBackdrop(), revision: 0 }
  }
  @Get('references')
  @Header('Cache-Control', 'no-store')
  async references(@Req() req: { user?: { id?: unknown } }, @Param('chronicleId') raw: unknown) {
    const { chronicleId, userId } = await this.access(req, raw)
    const [stories, library, resources] = await Promise.all([
      this.db.chronicleStory.findMany({ where: { chronicleId }, select: { id: true, title: true, narratorGuide: true, milestones: { select: { key: true, note: true, completedAt: true }, orderBy: { sortOrder: 'asc' } } }, orderBy: { title: 'asc' }, take: 201 }),
      this.db.libraryResource.findMany({ where: { ownerId: userId, status: 'active' }, select: { id: true, name: true, bindings: { where: { chronicleId, status: 'attached' }, select: { id: true } } }, orderBy: { name: 'asc' }, take: 1001 }),
      this.db.chronicleResource.findMany({ where: { chronicleId, status: 'active' }, select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 1001 }),
    ])
    if (stories.length > 200 || library.length > 1000 || resources.length > 1000) throw new BadRequestException('El catálogo supera el límite de esta versión; no se muestra una lista incompleta.')
    return { items: [
      ...stories.flatMap(s => {
        const cards = (s.narratorGuide as { cards?: { id: string; title: string }[] } | null)?.cards ?? []
        const labels: Record<string, string> = { HOOK: 'Gancho', FIRST_TURN: 'Primer giro', REVELATION: 'Revelación', CLIMAX: 'Clímax', RESOLUTION: 'Resolución' }
        return [{ kind: 'story', id: s.id, label: 'Historia · ' + s.title, cardCount: cards.length, milestones: s.milestones.map(m => ({ label: labels[m.key] ?? m.key, note: m.note, completed: m.completedAt !== null })) }, ...cards.map(c => ({ kind: 'card', id: s.id, cardId: c.id, label: 'Guion · ' + s.title + ' / ' + c.title }))]
      }),
      ...library.map(r => ({ kind: 'library', id: r.id, label: (r.bindings.length ? 'Recurso de la crónica · ' : 'Biblioteca · ') + r.name })),
      ...resources.map(r => ({ kind: 'resource', id: r.id, label: 'Recurso de la crónica · ' + r.name })),
    ] }
  }
  @Get('world-moves/history')
  @Header('Cache-Control', 'no-store')
  async worldMoveHistory(@Req() req: { user?: { id?: unknown } }, @Param('chronicleId') raw: unknown, @Query('noteId') rawNoteId?: unknown) {
    const { chronicleId } = await this.access(req, raw)
    const where: { chronicleId: string; noteId?: string } = { chronicleId }
    if (rawNoteId !== undefined) {
      const noteId = String(rawNoteId)
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(noteId)) throw new BadRequestException('Nota no válida.')
      where.noteId = noteId
    }
    const items = await this.db.chronicleWorldMoveTransition.findMany({ where, orderBy: { createdAt: 'desc' }, take: 100, select: { id: true, noteId: true, backdropRevision: true, action: true, beforeMove: true, afterMove: true, createdAt: true } })
    return { items: items.map(item => ({ ...item, createdAt: item.createdAt.toISOString() })) }
  }
  private async validateReferences(state: BackdropState, chronicleId: string, userId: string) {
    const unique = new Map([...state.notes.flatMap(n => [...n.references, ...(n.worldMove?.actor ? [n.worldMove.actor] : [])]), ...state.groups.flatMap(g => g.references ?? [])].map(r => [JSON.stringify(r), r]))
    const refs = [...unique.values()]
    const [stories, library, resources] = await Promise.all([
      this.db.chronicleStory.findMany({ where: { chronicleId, id: { in: refs.filter(r => r.kind === 'story' || r.kind === 'card').map(r => r.id) } }, select: { id: true, narratorGuide: true } }),
      this.db.libraryResource.findMany({ where: { ownerId: userId, id: { in: refs.filter(r => r.kind === 'library').map(r => r.id) } }, select: { id: true } }),
      this.db.chronicleResource.findMany({ where: { chronicleId, id: { in: refs.filter(r => r.kind === 'resource').map(r => r.id) } }, select: { id: true } }),
    ])
    for (const ref of unique.values()) {
      let allowed = false
      if (ref.kind === 'story' || ref.kind === 'card') {
        const story = stories.find(s => s.id === ref.id)
        allowed = !!story && (ref.kind === 'story' || !!(story.narratorGuide as { cards?: { id: string }[] } | null)?.cards?.some(c => c.id === ref.cardId))
      } else if (ref.kind === 'library') allowed = library.some(r => r.id === ref.id)
      else allowed = resources.some(r => r.id === ref.id)
      if (!allowed) throw new BadRequestException('Hay una referencia eliminada o no autorizada. Retírala antes de guardar.')
    }
  }
  @Put()
  @Header('Cache-Control', 'no-store')
  async save(@Req() req: { user?: { id?: unknown } }, @Param('chronicleId') raw: unknown, @Body() body: { state?: unknown; expectedRevision?: unknown; protocolVersion?: unknown }) {
    const { chronicleId, userId } = await this.access(req, raw)
    let state: BackdropState
    try { state = parseBackdrop(body?.state) } catch (e) { throw new BadRequestException(e instanceof Error ? e.message : 'Pizarra no válida.') }
    if (state.version === 2 && body.protocolVersion !== 2) throw new ConflictException('Recarga la aplicación antes de editar capas anidadas.')
    const revision = body?.expectedRevision
    if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) throw new BadRequestException('Revisión no válida.')
    if (state.version === 1 && revision > 0) {
      const current = await this.db.chronicleBackdrop.findUnique({ where: { chronicleId }, select: { state: true } })
      if ((current?.state as { version?: unknown } | undefined)?.version === 2) throw new ConflictException('No se puede sustituir el mapa de capas por una versión antigua. Recarga la aplicación.')
    }
    await this.validateReferences(state, chronicleId, userId)
    const data = state as unknown as Prisma.InputJsonValue
    const savedRevision = revision + 1
    try {
      await this.db.$transaction(async transaction => {
        let before: BackdropState | null = null
        if (revision === 0) {
          await transaction.chronicleBackdrop.create({ data: { chronicleId, state: data } })
        } else {
          const current = await transaction.chronicleBackdrop.findUnique({ where: { chronicleId }, select: { state: true, revision: true } })
          if (!current || current.revision !== revision) throw new ConflictException('Otra pestaña ha guardado cambios. Conserva tu borrador y revisa la versión actual.')
          before = parseBackdrop(current.state)
          const updated = await transaction.chronicleBackdrop.updateMany({ where: { chronicleId, revision }, data: { state: data, revision: { increment: 1 } } })
          if (updated.count !== 1) throw new ConflictException('Otra pestaña ha guardado cambios. Conserva tu borrador y revisa la versión actual.')
        }
        const changes = worldMoveChanges(before, state)
        if (changes.length) await transaction.chronicleWorldMoveTransition.createMany({ data: changes.map(change => ({ chronicleId, actorUserId: userId, backdropRevision: savedRevision, noteId: change.noteId, action: change.action, beforeMove: change.beforeMove === null ? undefined : change.beforeMove as unknown as Prisma.InputJsonValue, afterMove: change.afterMove === null ? undefined : change.afterMove as unknown as Prisma.InputJsonValue })) })
      })
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Otra pestaña ha guardado cambios.')
      throw e
    }
    return { state, revision: savedRevision }
  }
}
