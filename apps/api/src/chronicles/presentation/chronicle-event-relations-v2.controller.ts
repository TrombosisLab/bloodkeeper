import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Header, Logger, NotFoundException, Param, Patch, Req, UnauthorizedException } from '@nestjs/common'
import { ChronicleEventPermissionError } from '../application/chronicle-event-permission'
import { ChronicleEventRevisionConflictError } from '../application/chronicle-event.repository'
import { ChronicleEventRelationsInvalidTargetV2Error, ChronicleEventRelationsNotFoundV2Error, ManageChronicleEventRelationsV2UseCase } from '../application/manage-chronicle-event-relations-v2.use-case'
import { parseChronicleIdParam, parseChronicleNarratorId } from './chronicle.dto'
import { parseChronicleEventIdParam } from './chronicle-event.dto'

interface RequestWithUser { readonly user?: { readonly id?: unknown } }
const keys = ['characterIds','npcIds','locationIds','resourceIds','organizationIds','artifactIds','documentIds','otherResourceIds','storyIds','sessionIds','sceneIds'] as const
function parseBody(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException({ code: 'INVALID_CHRONICLE_EVENT_RELATIONS_REQUEST' })
  const body = value as Record<string, unknown>
  if (Object.keys(body).some(key => ![...keys, 'expectedRevision'].includes(key as typeof keys[number] | 'expectedRevision')) || !Number.isSafeInteger(body.expectedRevision) || Number(body.expectedRevision) < 1) throw new BadRequestException({ code: 'INVALID_CHRONICLE_EVENT_RELATIONS_REQUEST' })
  const result: Record<string, readonly string[]> = {}
  for (const key of keys) {
    const list = body[key]
    if (!Array.isArray(list) || list.length > 500 || list.some(id => typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))) throw new BadRequestException({ code: 'INVALID_CHRONICLE_EVENT_RELATIONS_REQUEST' })
    result[key] = list as string[]
  }
  return { expectedRevision: Number(body.expectedRevision), ...result } as Parameters<ManageChronicleEventRelationsV2UseCase['replace']>[4] & { expectedRevision: number }
}

@Controller('chronicles/:chronicleId/events/:eventId/relations/complete')
export class ChronicleEventRelationsV2Controller {
  private readonly logger = new Logger(ChronicleEventRelationsV2Controller.name)
  constructor(private readonly relations: ManageChronicleEventRelationsV2UseCase) {}
  private actor(request: RequestWithUser) { try { return parseChronicleNarratorId(request.user?.id) } catch { throw new UnauthorizedException({ code: 'AUTHENTICATION_REQUIRED' }) } }
  private ids(chronicleId: unknown, eventId: unknown) { return { chronicleId: parseChronicleIdParam(chronicleId), eventId: parseChronicleEventIdParam(eventId) } }
  private fail(error: unknown, context?: { readonly chronicleId: string; readonly eventId: string }): never {
    if (error instanceof ChronicleEventPermissionError) throw new ForbiddenException({ code: 'CHRONICLE_EVENT_PERMISSION_DENIED' })
    if (error instanceof ChronicleEventRelationsNotFoundV2Error) throw new NotFoundException({ code: 'CHRONICLE_EVENT_NOT_FOUND' })
    if (error instanceof ChronicleEventRevisionConflictError) throw new ConflictException({ code: 'CHRONICLE_EVENT_REVISION_CONFLICT' })
    if (error instanceof ChronicleEventRelationsInvalidTargetV2Error) {
      this.logger.warn(JSON.stringify({ code: 'INVALID_CHRONICLE_EVENT_RELATION_TARGET', reason: error.reason, ...context }))
      throw new BadRequestException({ code: 'INVALID_CHRONICLE_EVENT_RELATION_TARGET' })
    }
    throw error
  }
  @Get()
  @Header('Cache-Control', 'private, no-store')
  async load(@Req() request: RequestWithUser, @Param('chronicleId') chronicle: unknown, @Param('eventId') event: unknown) {
    let context: { chronicleId: string; eventId: string } | undefined
    try { context = this.ids(chronicle, event); return await this.relations.load(this.actor(request), context.chronicleId, context.eventId) }
    catch (error) { this.fail(error, context) }
  }
  @Patch() async replace(@Req() request: RequestWithUser, @Param('chronicleId') chronicle: unknown, @Param('eventId') event: unknown, @Body() body: unknown) {
    let context: { chronicleId: string; eventId: string } | undefined
    try {
      context = this.ids(chronicle, event)
      const parsed = parseBody(body)
      const { expectedRevision, ...relations } = parsed
      return await this.relations.replace(this.actor(request), context.chronicleId, context.eventId, expectedRevision, relations)
    } catch (error) { this.fail(error, context) }
  }
}
