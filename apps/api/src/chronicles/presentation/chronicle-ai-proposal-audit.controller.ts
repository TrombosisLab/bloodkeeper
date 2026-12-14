import { BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Req, UnauthorizedException } from '@nestjs/common'
import { DatabaseService } from '../../database/database.service'
import { parseChronicleIdParam, parseChronicleNarratorId } from './chronicle.dto'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
type AuditRequest = { readonly user?: { readonly id?: unknown } }

function actorId(request: AuditRequest): string {
  try { return parseChronicleNarratorId(request.user?.id) }
  catch { throw new UnauthorizedException({ code: 'AUTHENTICATION_REQUIRED' }) }
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })
  return value as Record<string, unknown>
}

@Controller('chronicles/:chronicleId/ai-proposal-imports')
export class ChronicleAiProposalAuditController {
  constructor(private readonly db: DatabaseService) {}

  private async ownedChronicle(rawId: unknown, request: AuditRequest) {
    const chronicleId = parseChronicleIdParam(rawId)
    const userId = actorId(request)
    const chronicle = await this.db.chronicle.findFirst({ where: { id: chronicleId, narratorId: userId }, select: { id: true } })
    if (!chronicle) throw new ForbiddenException({ code: 'CHRONICLE_NARRATOR_REQUIRED' })
    return { chronicleId, userId }
  }

  @Post()
  async create(@Req() request: AuditRequest, @Param('chronicleId') rawChronicleId: unknown, @Body() bodyValue: unknown) {
    const { chronicleId, userId } = await this.ownedChronicle(rawChronicleId, request)
    const body = object(bodyValue)
    if (Object.keys(body).some((key) => !['sourceExportGeneratedAt', 'items'].includes(key)) || !Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50) {
      throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })
    }
    const generatedAt = body.sourceExportGeneratedAt === null || body.sourceExportGeneratedAt === undefined ? null : new Date(String(body.sourceExportGeneratedAt))
    if (generatedAt && Number.isNaN(generatedAt.getTime())) throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })
    const seen = new Set<string>()
    const items = body.items.map((raw) => {
      const item = object(raw)
      if (Object.keys(item).some((key) => !['clientId', 'operation', 'target', 'expected', 'changes'].includes(key))) throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })
      if (typeof item.clientId !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(item.clientId) || seen.has(item.clientId)) throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })
      seen.add(item.clientId)
      if (typeof item.operation !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/.test(item.operation) || !Array.isArray(item.changes) || item.changes.length > 40) throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })
      const target = item.target === null || item.target === undefined ? null : object(item.target)
      if (target && (Object.keys(target).some((key) => !['kind', 'id'].includes(key)) || typeof target.kind !== 'string' || !/^[a-z][a-z0-9_]{0,39}$/.test(target.kind) || typeof target.id !== 'string' || !UUID.test(target.id))) throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })
      const expected = item.expected === null || item.expected === undefined ? null : object(item.expected)
      const minimumExpectedRevision = item.operation === 'create_world_move' ? 0 : 1
      if (expected && (Object.keys(expected).some((key) => !['revision', 'updatedAt', 'fields'].includes(key)) || (expected.revision !== undefined && (!Number.isSafeInteger(expected.revision) || Number(expected.revision) < minimumExpectedRevision)) || (expected.updatedAt !== undefined && (typeof expected.updatedAt !== 'string' || Number.isNaN(Date.parse(expected.updatedAt)))) || (expected.fields !== undefined && (!Array.isArray(expected.fields) || expected.fields.length > 20)))) throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })
      const expectedNames = new Set<string>()
      const expectedFields = expected?.fields === undefined ? undefined : (expected.fields as unknown[]).map((rawField) => {
        const field = object(rawField)
        if (Object.keys(field).some((key) => !['field', 'value'].includes(key)) || typeof field.field !== 'string' || field.field.length < 1 || field.field.length > 120 || expectedNames.has(field.field)) throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })
        expectedNames.add(field.field)
        return { field: field.field, value: field.value }
      })
      const changeNames = new Set<string>()
      const changes = item.changes.map((rawChange) => {
        const change = object(rawChange)
        if (Object.keys(change).some((key) => !['field', 'value'].includes(key)) || typeof change.field !== 'string' || change.field.length < 1 || change.field.length > 120 || changeNames.has(change.field)) throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })
        changeNames.add(change.field)
        return { field: change.field, value: change.value }
      })
      const proposal = { clientId: item.clientId, operation: item.operation, target, expected: expected ? { ...(expected.revision === undefined ? {} : { revision: expected.revision }), ...(expected.updatedAt === undefined ? {} : { updatedAt: expected.updatedAt }), ...(expectedFields === undefined ? {} : { fields: expectedFields }) } : null, changes }
      if (Buffer.byteLength(JSON.stringify(proposal), 'utf8') > 100_000) throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })
      return { clientId: item.clientId, operation: item.operation, targetKind: target?.kind as string | undefined, targetId: target?.id as string | undefined, proposal: proposal as any }
    })
    if (Buffer.byteLength(JSON.stringify(items.map(({ proposal }) => proposal)), 'utf8') > 1_048_576) throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })
    const created = await this.db.chronicleAiProposalImport.create({
      data: { chronicleId, actorUserId: userId, sourceExportGeneratedAt: generatedAt, proposalCount: items.length, items: { create: items } },
      select: { id: true, createdAt: true, items: { select: { id: true, clientId: true, status: true } } },
    })
    return { ...created, createdAt: created.createdAt.toISOString() }
  }

  @Get()
  async list(@Req() request: AuditRequest, @Param('chronicleId') rawChronicleId: unknown) {
    const { chronicleId, userId } = await this.ownedChronicle(rawChronicleId, request)
    const batches = await this.db.chronicleAiProposalImport.findMany({
      where: { chronicleId, actorUserId: userId }, orderBy: { createdAt: 'desc' }, take: 20,
      select: { id: true, proposalCount: true, createdAt: true, completedAt: true, sourceExportGeneratedAt: true, items: { select: { id: true, clientId: true, operation: true, targetKind: true, targetId: true, status: true, resultCode: true } } },
    })
    return { items: batches.map((batch) => ({ ...batch, createdAt: batch.createdAt.toISOString(), completedAt: batch.completedAt?.toISOString() ?? null, sourceExportGeneratedAt: batch.sourceExportGeneratedAt?.toISOString() ?? null })) }
  }

  @Get(':batchId')
  async detail(@Req() request: AuditRequest, @Param('chronicleId') rawChronicleId: unknown, @Param('batchId') batchId: string) {
    const { chronicleId, userId } = await this.ownedChronicle(rawChronicleId, request)
    if (!UUID.test(batchId)) throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })
    const batch = await this.db.chronicleAiProposalImport.findFirst({ where: { id: batchId, chronicleId, actorUserId: userId }, include: { items: { orderBy: { clientId: 'asc' } } } })
    if (!batch) throw new NotFoundException({ code: 'AI_PROPOSAL_AUDIT_NOT_FOUND' })
    return { ...batch, createdAt: batch.createdAt.toISOString(), completedAt: batch.completedAt?.toISOString() ?? null, sourceExportGeneratedAt: batch.sourceExportGeneratedAt?.toISOString() ?? null, items: batch.items.map((item) => ({ ...item, resultUpdatedAt: item.resultUpdatedAt?.toISOString() ?? null, updatedAt: item.updatedAt.toISOString() })) }
  }

  @Patch(':batchId/items/:itemId')
  async recordResult(@Req() request: AuditRequest, @Param('chronicleId') rawChronicleId: unknown, @Param('batchId') batchId: string, @Param('itemId') itemId: string, @Body() bodyValue: unknown) {
    const { chronicleId, userId } = await this.ownedChronicle(rawChronicleId, request)
    if (!UUID.test(batchId) || !UUID.test(itemId)) throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })
    const body = object(bodyValue)
    if (Object.keys(body).some((key) => !['status', 'resultCode', 'resultUpdatedAt'].includes(key)) || !['applied', 'failed'].includes(String(body.status)) || (body.resultCode !== undefined && (typeof body.resultCode !== 'string' || !/^[A-Z0-9_]{1,60}$/.test(body.resultCode)))) throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })
    const resultUpdatedAt = body.resultUpdatedAt === undefined ? undefined : new Date(String(body.resultUpdatedAt))
    if (body.resultUpdatedAt !== undefined && (typeof body.resultUpdatedAt !== 'string' || Number.isNaN(resultUpdatedAt?.getTime()))) throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })
    const requestedStatus = body.status as 'applied' | 'failed'
    const requestedResultCode = body.resultCode as string | undefined
    const timestampGuardedOperations = ['update_resource', 'update_npc', 'update_npc_motivation', 'update_npc_mechanics', 'update_global_history_entry']
    return this.db.$transaction(async (transaction) => {
      const batch = await transaction.chronicleAiProposalImport.findFirst({ where: { id: batchId, chronicleId, actorUserId: userId }, select: { id: true } })
      if (!batch) throw new NotFoundException({ code: 'AI_PROPOSAL_AUDIT_NOT_FOUND' })

      // Serialize result recording within the same audit batch.
      const lockedBatch = await transaction.$queryRaw<{ id: string }[]>`
        SELECT id
        FROM "chronicle_ai_proposal_imports"
        WHERE id = ${batchId}::uuid
          AND "chronicleId" = ${chronicleId}::uuid
          AND "actorUserId" = ${userId}::uuid
        FOR UPDATE
      `
      if (lockedBatch.length !== 1) throw new NotFoundException({ code: 'AI_PROPOSAL_AUDIT_NOT_FOUND' })

      const auditItem = await transaction.chronicleAiProposalImportItem.findFirst({ where: { id: itemId, batchId }, select: { operation: true, status: true, resultCode: true, resultUpdatedAt: true } })
      if (!auditItem) throw new NotFoundException({ code: 'AI_PROPOSAL_AUDIT_ITEM_NOT_PENDING' })
      if (resultUpdatedAt && (requestedStatus !== 'applied' || !timestampGuardedOperations.includes(auditItem.operation))) throw new BadRequestException({ code: 'INVALID_AI_PROPOSAL_AUDIT' })

      const matchesRecordedResult = (item: typeof auditItem) => item.status === requestedStatus && (item.resultCode ?? null) === (requestedResultCode ?? null) && (item.resultUpdatedAt?.getTime() ?? null) === (resultUpdatedAt?.getTime() ?? null)
      if (auditItem.status !== 'pending' && !matchesRecordedResult(auditItem)) throw new NotFoundException({ code: 'AI_PROPOSAL_AUDIT_ITEM_NOT_PENDING' })

      if (auditItem.status === 'pending') {
        const updated = await transaction.chronicleAiProposalImportItem.updateMany({ where: { id: itemId, batchId, status: 'pending' }, data: { status: requestedStatus, ...(requestedResultCode === undefined ? {} : { resultCode: requestedResultCode }), ...(resultUpdatedAt ? { resultUpdatedAt } : {}) } })
        if (updated.count !== 1) {
          const current = await transaction.chronicleAiProposalImportItem.findFirst({ where: { id: itemId, batchId }, select: { operation: true, status: true, resultCode: true, resultUpdatedAt: true } })
          if (!current || !matchesRecordedResult(current)) throw new NotFoundException({ code: 'AI_PROPOSAL_AUDIT_ITEM_NOT_PENDING' })
        }
      }

      const pending = await transaction.chronicleAiProposalImportItem.count({ where: { batchId, status: 'pending' } })
      if (pending === 0) await transaction.chronicleAiProposalImport.updateMany({ where: { id: batchId, chronicleId, actorUserId: userId, completedAt: null }, data: { completedAt: new Date() } })
      return { recorded: true, status: requestedStatus }
    }, { isolationLevel: 'ReadCommitted' })
  }
}
