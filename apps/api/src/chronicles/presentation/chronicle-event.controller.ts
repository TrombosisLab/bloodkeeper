import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common'

import {
  InvalidOffsetPaginationQueryError,
  parseOffsetPaginationQuery,
} from '../../common/offset-pagination'
import {
  ArchiveChronicleEventUseCase,
  RestoreChronicleEventUseCase,
} from '../application/archive-chronicle-event.use-case'
import {
  ChronicleEventAudienceError,
  ChronicleEventPermissionError,
} from '../application/chronicle-event-permission'
import {
  ChronicleEventReorderMismatchError,
  ChronicleEventRevisionConflictError,
  ChronicleTimelineRevisionConflictError,
} from '../application/chronicle-event.repository'
import {
  CreateChronicleEventUseCase,
} from '../application/create-chronicle-event.use-case'
import {
  ListChronicleEventsUseCase,
} from '../application/list-chronicle-events.use-case'
import {
  LoadChronicleEventUseCase,
} from '../application/load-chronicle-event.use-case'
import {
  ReorderChronicleEventsUseCase,
} from '../application/reorder-chronicle-events.use-case'
import {
  ChronicleEventNotFoundError,
  UpdateChronicleEventUseCase,
} from '../application/update-chronicle-event.use-case'
import {
  InvalidChronicleEventRequestError,
  parseChronicleEventIdParam,
  parseCreateChronicleEventRequest,
  parseReorderChronicleEventsRequest,
  parseUpdateChronicleEventRequest,
  toChronicleEventResponse,
} from './chronicle-event.dto'
import {
  InvalidChronicleRequestError,
  parseChronicleIdParam,
  parseChronicleNarratorId,
} from './chronicle.dto'
import type {
  ChronicleEventResponseDto,
} from './chronicle-event.dto'

interface AuthenticatedChronicleEventRequest {
  readonly user?: {
    readonly id?: unknown
  }
}

function authenticatedUserId(
  request: AuthenticatedChronicleEventRequest,
): string {
  try {
    return parseChronicleNarratorId(
      request.user?.id,
    )
  } catch {
    throw new UnauthorizedException({
      code: 'AUTHENTICATION_REQUIRED',
    })
  }
}
function parseExpectedRevisionBody(body: unknown): number | undefined {
  if (body === undefined || body === null) return undefined
  if (typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException({ code: 'INVALID_CHRONICLE_EVENT_REQUEST' })
  const value = body as Record<string, unknown>
  if (Object.keys(value).some(key => key !== 'expectedRevision')) throw new BadRequestException({ code: 'INVALID_CHRONICLE_EVENT_REQUEST' })
  if (value.expectedRevision === undefined) return undefined
  if (typeof value.expectedRevision !== 'number' || !Number.isSafeInteger(value.expectedRevision) || value.expectedRevision < 1) throw new BadRequestException({ code: 'INVALID_CHRONICLE_EVENT_REQUEST' })
  return value.expectedRevision
}


function throwChronicleEventHttpError(
  error: unknown,
): never {
  if (
    error instanceof
      InvalidChronicleRequestError ||
    error instanceof
      InvalidChronicleEventRequestError
  ) {
    throw new BadRequestException({
      code:
        'INVALID_CHRONICLE_EVENT_REQUEST',
      message: error.message,
    })
  }

  if (error instanceof ChronicleEventAudienceError) {
    throw new BadRequestException({ code: 'INVALID_CHRONICLE_EVENT_AUDIENCE' })
  }

  if (error instanceof ChronicleEventPermissionError) {
    throw new ForbiddenException({ code: 'CHRONICLE_EVENT_PERMISSION_DENIED' })
  }

  if (
    error instanceof
      ChronicleEventReorderMismatchError
  ) {
    throw new ConflictException({
      code:
        'CHRONICLE_EVENT_REORDER_MISMATCH',
    })
  }

  if (error instanceof ChronicleEventRevisionConflictError || error instanceof ChronicleTimelineRevisionConflictError) {
    throw new ConflictException({ code: 'CHRONICLE_EVENT_REVISION_CONFLICT' })
  }

  if (
    error instanceof
      ChronicleEventNotFoundError
  ) {
    throw new NotFoundException({
      code:
        'CHRONICLE_EVENT_NOT_FOUND',
    })
  }

  throw error
}

@Controller(
  'chronicles/:chronicleId/events',
)
export class ChronicleEventController {
  constructor(
    private readonly listEvents:
      ListChronicleEventsUseCase,
    private readonly loadEvent:
      LoadChronicleEventUseCase,
    private readonly createEvent:
      CreateChronicleEventUseCase,
    private readonly updateEvent:
      UpdateChronicleEventUseCase,
    private readonly reorderEvents:
      ReorderChronicleEventsUseCase,
    private readonly archiveEvent:
      ArchiveChronicleEventUseCase,
      private readonly restoreEvent: RestoreChronicleEventUseCase,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(
    @Req() request:
      AuthenticatedChronicleEventRequest,
    @Param('chronicleId')
    chronicleIdInput: unknown,
    @Query() queryInput?:
      Record<string, unknown>,
  ) {
    const actorUserId =
      authenticatedUserId(request)

    try {
      const chronicleId =
        parseChronicleIdParam(
          chronicleIdInput,
        )

      const query =
        parseOffsetPaginationQuery({
          limit:
            queryInput?.limit,
          offset:
            queryInput?.offset,
        })

      const page =
        await this.listEvents.execute(
          actorUserId,
          chronicleId,
          query,
        )

      return {
        items: page.items.map(
          toChronicleEventResponse,
        ),
        nextOffset:
          page.nextOffset,
      }
    } catch (error: unknown) {
      if (
        error instanceof
          InvalidOffsetPaginationQueryError
      ) {
        throw new BadRequestException({
          code:
            'INVALID_PAGINATION_QUERY',
          field: error.field,
        })
      }

      throwChronicleEventHttpError(error)
    }
  }

  @Post()
  async create(
    @Req() request:
      AuthenticatedChronicleEventRequest,
    @Param('chronicleId')
    chronicleIdInput: unknown,
    @Body() body: unknown,
  ): Promise<ChronicleEventResponseDto> {
    const actorUserId =
      authenticatedUserId(request)

    try {
      const chronicleId =
        parseChronicleIdParam(
          chronicleIdInput,
        )

      const data =
        parseCreateChronicleEventRequest(
          chronicleId,
          body,
        )

      return toChronicleEventResponse(
        await this.createEvent.execute(
          actorUserId,
          data,
        ),
      )
    } catch (error: unknown) {
      throwChronicleEventHttpError(error)
    }
  }

  @Patch('reorder')
  async reorder(
    @Req() request:
      AuthenticatedChronicleEventRequest,
    @Param('chronicleId')
    chronicleIdInput: unknown,
    @Body() body: unknown,
  ): Promise<
    readonly ChronicleEventResponseDto[]
  > {
    const actorUserId =
      authenticatedUserId(request)

    try {
      const chronicleId =
        parseChronicleIdParam(
          chronicleIdInput,
        )

      const data =
        parseReorderChronicleEventsRequest(
          chronicleId,
          body,
        )

      return (
        await this.reorderEvents.execute(
          actorUserId,
          data,
        )
      ).map(
        toChronicleEventResponse,
      )
    } catch (error: unknown) {
      throwChronicleEventHttpError(error)
    }
  }

  @Get(':eventId')
  async detail(
    @Req() request:
      AuthenticatedChronicleEventRequest,
    @Param('chronicleId')
    chronicleIdInput: unknown,
    @Param('eventId')
    eventIdInput: unknown,
  ): Promise<ChronicleEventResponseDto> {
    const actorUserId =
      authenticatedUserId(request)

    try {
      const chronicleId =
        parseChronicleIdParam(
          chronicleIdInput,
        )
      const eventId =
        parseChronicleEventIdParam(
          eventIdInput,
        )

      const event =
        await this.loadEvent.execute(
          actorUserId,
          chronicleId,
          eventId,
        )

      if (event === null) {
        throw new ChronicleEventNotFoundError(
          eventId,
        )
      }

      return toChronicleEventResponse(
        event,
      )
    } catch (error: unknown) {
      throwChronicleEventHttpError(error)
    }
  }

  @Patch(':eventId')
  async update(
    @Req() request:
      AuthenticatedChronicleEventRequest,
    @Param('chronicleId')
    chronicleIdInput: unknown,
    @Param('eventId')
    eventIdInput: unknown,
    @Body() body: unknown,
  ): Promise<ChronicleEventResponseDto> {
    const actorUserId =
      authenticatedUserId(request)

    try {
      const chronicleId =
        parseChronicleIdParam(
          chronicleIdInput,
        )
      const eventId =
        parseChronicleEventIdParam(
          eventIdInput,
        )

      const data =
        parseUpdateChronicleEventRequest(
          chronicleId,
          eventId,
          body,
        )

      return toChronicleEventResponse(
        await this.updateEvent.execute(
          actorUserId,
          data,
        ),
      )
    } catch (error: unknown) {
      throwChronicleEventHttpError(error)
    }
  }

  @Patch(':eventId/archive')
  async archive(
    @Req() request:
      AuthenticatedChronicleEventRequest,
    @Param('chronicleId')
    chronicleIdInput: unknown,
    @Param('eventId')
    eventIdInput: unknown,
    @Body() body: unknown,
  ): Promise<ChronicleEventResponseDto> {
    const actorUserId =
      authenticatedUserId(request)

    try {
      const chronicleId =
        parseChronicleIdParam(
          chronicleIdInput,
        )
      const eventId =
        parseChronicleEventIdParam(
          eventIdInput,
        )
      const expectedRevision = parseExpectedRevisionBody(body)

      return toChronicleEventResponse(
        await this.archiveEvent.execute(
          actorUserId,
          chronicleId,
          eventId,
          expectedRevision,
        ),
      )
    } catch (error: unknown) {
      throwChronicleEventHttpError(error)
    }
  }

  @Patch(':eventId/restore')
  async restore(
    @Req() request: AuthenticatedChronicleEventRequest,
    @Param('chronicleId') chronicleIdInput: unknown,
    @Param('eventId') eventIdInput: unknown,
    @Body() body: unknown,
  ): Promise<ChronicleEventResponseDto> {
    const actorUserId = authenticatedUserId(request)
    try {
      const chronicleId = parseChronicleIdParam(chronicleIdInput)
      const eventId = parseChronicleEventIdParam(eventIdInput)
      const expectedRevision = parseExpectedRevisionBody(body)
      return toChronicleEventResponse(await this.restoreEvent.execute(actorUserId, chronicleId, eventId, expectedRevision))
    } catch (error: unknown) {
      throwChronicleEventHttpError(error)
    }
  }
}
