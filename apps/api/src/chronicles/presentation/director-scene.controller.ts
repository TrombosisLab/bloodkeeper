import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Query, Req, UnauthorizedException } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { DatabaseService } from '../../database/database.service'
import { parseChronicleNarratorId } from './chronicle.dto'

const kinds = ['npc', 'location', 'artifact', 'document', 'organization']
const fields = { id: true, kind: true, name: true } as const
type Route = { chronicleId: string; sessionId: string; sceneId: string }
type Request = { user?: { id?: unknown } }
type Choice = { resourceId: string } | { kind: string; name: string; note: string }
function uuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
}
function choice(input: unknown): Choice {
  if (!input || typeof input !== 'object') throw new BadRequestException('Datos de recurso no válidos.')
  const b = input as Record<string, unknown>
  if (Object.keys(b).length === 1 && uuid(b.resourceId)) return { resourceId: b.resourceId }
  if (Object.keys(b).some(k => !['kind', 'name', 'note'].includes(k)) ||
    typeof b.kind !== 'string' || !kinds.includes(b.kind) ||
    typeof b.name !== 'string' || !b.name.trim() || b.name.trim().length > 160 ||
    (b.note !== undefined && (typeof b.note !== 'string' || b.note.length > 2000))) {
    throw new BadRequestException('Revisa el tipo, el nombre y la nota.')
  }
  return { kind: b.kind, name: b.name.trim(), note: typeof b.note === 'string' ? b.note.trim() : '' }
}

@Controller('chronicles/:chronicleId/sessions/:sessionId/workspace/scenes/:sceneId/resources')
export class DirectorSceneController {
  constructor(private readonly db: DatabaseService) {}
  private async scope(tx: Prisma.TransactionClient, req: Request, p: Route, write = false) {
    let ownerId: string
    try { ownerId = parseChronicleNarratorId(req.user?.id) } catch { throw new UnauthorizedException() }
    if (![p.chronicleId, p.sessionId, p.sceneId].every(uuid)) throw new BadRequestException()
    const member = await tx.chronicleParticipant.findFirst({
      where: { chronicleId: p.chronicleId, userId: ownerId, role: 'NARRATOR', status: 'ACTIVE' }, select: { id: true },
    })
    if (!member) throw new ForbiddenException()
    const scene = await tx.chronicleSessionScene.findFirst({
      where: { id: p.sceneId, sessionId: p.sessionId, chronicleId: p.chronicleId }, select: { session: { select: { status: true } } },
    })
    if (!scene) throw new NotFoundException('No existe esa escena en esta sesión.')
    if (write && scene.session.status !== 'PREPARATION') throw new ConflictException('La sesión es de solo lectura.')
    return ownerId
  }
  @Get()
  async list(@Req() req: Request, @Param() p: Route) {
    return this.db.$transaction(async tx => {
      const ownerId = await this.scope(tx, req, p)
      const rows = await tx.directorSceneResource.findMany({
        where: { sceneId: p.sceneId, binding: { chronicleId: p.chronicleId, status: 'attached', resource: { ownerId, status: 'active' } } },
        select: { binding: { select: { resource: { select: fields } } } }, orderBy: { binding: { resource: { name: 'asc' } } },
      })
      return rows.map(row => row.binding.resource)
    })
  }
  @Get('catalog')
  async catalog(@Req() req: Request, @Param() p: Route, @Query('kind') kind: string, @Query('q') query = '') {
    if (!kinds.includes(kind) || typeof query !== 'string' || query.length > 160) throw new BadRequestException()
    return this.db.$transaction(async tx => {
      const ownerId = await this.scope(tx, req, p)
      return tx.libraryResource.findMany({ where: { ownerId, kind, status: 'active', name: { contains: query.trim(), mode: 'insensitive' },
        bindings: { none: { chronicleId: p.chronicleId, status: { not: 'attached' } } } },
        select: fields, orderBy: [{ name: 'asc' }, { id: 'asc' }], take: 25 })
    })
  }
  @Post()
  async attach(@Req() req: Request, @Param() p: Route, @Body() body: unknown) {
    const item = choice(body)
    try {
      return await this.db.$transaction(async tx => {
        const ownerId = await this.scope(tx, req, p, true)
        let resource
        if ('resourceId' in item) {
          resource = await tx.libraryResource.findFirst({ where: { id: item.resourceId, ownerId, status: 'active' }, select: fields })
          if (!resource) throw new NotFoundException('No se encontró el recurso en tu catálogo.')
        } else {
          const existing = await tx.libraryResource.findFirst({ where: { ownerId, kind: item.kind, status: 'active', name: { equals: item.name, mode: 'insensitive' } }, select: { id: true } })
          if (existing) throw new ConflictException('Ya existe un recurso con ese nombre. Búscalo en Existente.')
          resource = await tx.libraryResource.create({ data: { ownerId, kind: item.kind, name: item.name, narratorNotes: item.note || null }, select: fields })
        }
        const key = { chronicleId: p.chronicleId, resourceId: resource.id }
        const binding = await tx.chronicleResourceBinding.upsert({ where: { chronicleId_resourceId: key },
          create: { ...key, visibility: 'narrator_only' }, update: {}, select: { id: true, status: true } })
        if (binding.status !== 'attached') throw new ConflictException('Vuelve a vincular primero el recurso desde Recursos.')
        const link = { sceneId: p.sceneId, bindingId: binding.id }
        await tx.directorSceneResource.upsert({ where: { sceneId_bindingId: link }, create: link, update: {} })
        return resource
      }, { isolationLevel: 'Serializable' })
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err && ['P2034','P2002'].includes(String(err.code))) {
        throw new ConflictException('Se ha producido otro cambio. Busca el recurso y vuelve a intentarlo.')
      }
      throw err
    }
  }
}
