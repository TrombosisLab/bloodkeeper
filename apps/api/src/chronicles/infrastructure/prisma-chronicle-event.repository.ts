import {
  offsetPageFromRows,
} from '../../common/offset-pagination'

import type {
  OffsetPage,
  OffsetPaginationQuery,
} from '../../common/offset-pagination'

import {
  Injectable,
} from '@nestjs/common'
import {
  ChronicleEventStatus as PrismaChronicleEventStatus,
  ChronicleEventVisibility as PrismaChronicleEventVisibility,
} from '@prisma/client'
import type {
  ChronicleEvent as PrismaChronicleEventRecord,
} from '@prisma/client'
import {
  DatabaseService,
} from '../../database/database.service'
import {
  ChronicleEventReorderMismatchError,
  ChronicleEventRevisionConflictError,
  ChronicleTimelineRevisionConflictError,
} from '../application/chronicle-event.repository'
import type {
  ChronicleEventRepository,
} from '../application/chronicle-event.repository'
import type {
  ChronicleEvent,
  ChronicleEventStatus,
  CreateChronicleEventData,
  UpdateChronicleEventData,
} from '../domain/chronicle-event.types'

const statusFromPrisma = {
  [PrismaChronicleEventStatus.ACTIVE]:
    'active',
  [PrismaChronicleEventStatus.ARCHIVED]:
    'archived',
} as const satisfies Record<
  PrismaChronicleEventStatus,
  ChronicleEventStatus
>

const visibilityFromPrisma = {
  NARRATOR_ONLY: 'narrator_only',
  CHRONICLE_PARTICIPANTS: 'chronicle_participants',
  SELECTED_PLAYERS: 'selected_players',
} as const satisfies Record<PrismaChronicleEventVisibility, ChronicleEvent['visibility']>

const visibilityToPrisma = {
  narrator_only: PrismaChronicleEventVisibility.NARRATOR_ONLY,
  chronicle_participants: PrismaChronicleEventVisibility.CHRONICLE_PARTICIPANTS,
  selected_players: PrismaChronicleEventVisibility.SELECTED_PLAYERS,
} as const

function toDomain(
  row: PrismaChronicleEventRecord & { chronicle?: { timelineRevision: number } },
): ChronicleEvent {
  return {
    id: row.id,
    chronicleId: row.chronicleId,
    title: row.title,
    description: row.description,
    narratorNotes: row.narratorNotes,
    narrativeTimeLabel:
      row.narrativeTimeLabel,
    realDate:
      row.realDate === null
        ? null
        : new Date(row.realDate),
    timelineOrder: row.timelineOrder,
    timelineRevision: row.chronicle?.timelineRevision ?? null,
    revision: row.revision,
    visibility: visibilityFromPrisma[row.visibility],
    audienceUserIds: row.audienceUserIds,
    status: statusFromPrisma[row.status],
    createdAt: new Date(row.createdAt),
    updatedAt: new Date(row.updatedAt),
  }
}

@Injectable()
export class PrismaChronicleEventRepository
  implements ChronicleEventRepository {
  constructor(
    private readonly database:
      DatabaseService,
  ) {}

  async listByChronicleId(
    chronicleId: string,
    query: OffsetPaginationQuery,
  ): Promise<OffsetPage<ChronicleEvent>> {
    const timeline = await this.database.chronicle.findUnique({ where: { id: chronicleId }, select: { timelineRevision: true } })
    const rows =
      await this.database.chronicleEvent.findMany({
        where: {
          chronicleId,
        },
        orderBy: [
          { status: 'asc' },
          { timelineOrder: 'asc' },
          { createdAt: 'asc' },
          { id: 'asc' },
        ],
        skip: query.offset,
        take: query.limit + 1,
      })

    return offsetPageFromRows(
      rows.map(row => ({ ...toDomain(row), timelineRevision: timeline?.timelineRevision ?? null })),
      query,
    )
  }

  async listVisibleByChronicleId(
    chronicleId: string,
    actorUserId: string,
    query: OffsetPaginationQuery,
  ): Promise<OffsetPage<ChronicleEvent>> {
    const rows = await this.database.chronicleEvent.findMany({
      where: {
        chronicleId,
        status: PrismaChronicleEventStatus.ACTIVE,
        OR: [
          { visibility: PrismaChronicleEventVisibility.CHRONICLE_PARTICIPANTS },
          { visibility: PrismaChronicleEventVisibility.SELECTED_PLAYERS, audienceUserIds: { has: actorUserId } },
        ],
      },
      orderBy: [{ timelineOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      skip: query.offset,
      take: query.limit + 1,
    })
    return offsetPageFromRows(rows.map(toDomain).map(event => ({ ...event, narratorNotes: null, audienceUserIds: [], timelineRevision: null })), query)
  }


  async findById(
    chronicleId: string,
    eventId: string,
  ): Promise<ChronicleEvent | null> {
    const row =
      await this.database.chronicleEvent.findFirst({
        where: {
          id: eventId,
          chronicleId,
        },
      })

    return row === null
      ? null
      : toDomain(row)
  }

  async findVisibleById(chronicleId: string, eventId: string, actorUserId: string): Promise<ChronicleEvent | null> {
    const row = await this.database.chronicleEvent.findFirst({
      where: {
        id: eventId,
        chronicleId,
        status: PrismaChronicleEventStatus.ACTIVE,
        OR: [
          { visibility: PrismaChronicleEventVisibility.CHRONICLE_PARTICIPANTS },
          { visibility: PrismaChronicleEventVisibility.SELECTED_PLAYERS, audienceUserIds: { has: actorUserId } },
        ],
      },
    })
    if (row === null) return null
    const event = toDomain(row)
    return { ...event, narratorNotes: null, audienceUserIds: [], timelineRevision: null }
  }


  async create(
    data: CreateChronicleEventData,
  ): Promise<ChronicleEvent> {
    return this.database.$transaction(
      async (transaction) => {
        await transaction.chronicle.update({
          where: { id: data.chronicleId },
          data: { timelineRevision: { increment: 1 } },
        })
        const order =
          await transaction.chronicleEvent.aggregate({
            where: {
              chronicleId: data.chronicleId,
              status:
                PrismaChronicleEventStatus.ACTIVE,
            },
            _max: {
              timelineOrder: true,
            },
          })

        const row =
          await transaction.chronicleEvent.create({
            data: {
              chronicleId: data.chronicleId,
              title: data.title,
              description: data.description,
              narratorNotes:
                data.narratorNotes,
              narrativeTimeLabel:
                data.narrativeTimeLabel,
              realDate: data.realDate,
              visibility: visibilityToPrisma[data.visibility ?? 'narrator_only'],
              audienceUserIds: [...(data.audienceUserIds ?? [])],
              timelineOrder:
                (order._max.timelineOrder ?? -1) + 1,
              status:
                PrismaChronicleEventStatus.ACTIVE,
            },
            include: {
              chronicle: { select: { timelineRevision: true } },
            },
          })

        return toDomain(row)
      },
    )
  }

  async update(
    data: UpdateChronicleEventData,
  ): Promise<ChronicleEvent | null> {
    return this.database.$transaction(async transaction => {
      const updated =
        await transaction.chronicleEvent.updateMany({
        where: {
          id: data.eventId,
          chronicleId: data.chronicleId,
          ...(data.expectedRevision === undefined ? {} : { revision: data.expectedRevision }),
          status:
            PrismaChronicleEventStatus.ACTIVE,
        },
        data: {
          ...(data.title === undefined
            ? {}
            : { title: data.title }),
          ...(data.description === undefined
            ? {}
            : {
                description:
                  data.description,
              }),
          ...(data.narratorNotes === undefined
            ? {}
            : {
                narratorNotes:
                  data.narratorNotes,
              }),
          ...(data.narrativeTimeLabel === undefined
            ? {}
            : {
                narrativeTimeLabel:
                  data.narrativeTimeLabel,
              }),
          ...(data.realDate === undefined
            ? {}
            : {
                realDate:
                  data.realDate,
              }),
          ...(data.visibility === undefined ? {} : { visibility: visibilityToPrisma[data.visibility] }),
          ...(data.audienceUserIds === undefined ? {} : { audienceUserIds: [...data.audienceUserIds] }),
          revision: { increment: 1 },
        },
      })

    if (updated.count !== 1) {
      if (data.expectedRevision !== undefined) {
        throw new ChronicleEventRevisionConflictError()
      }
      return null
    }

      await transaction.chronicle.update({ where: { id: data.chronicleId }, data: { timelineRevision: { increment: 1 } } })
      const row = await transaction.chronicleEvent.findFirst({
        where: { id: data.eventId, chronicleId: data.chronicleId },
        include: { chronicle: { select: { timelineRevision: true } } },
      })
      return row === null ? null : toDomain(row)
    })
  }

  async reorderActive(
    chronicleId: string,
    eventIds: readonly string[],
    expectedTimelineRevision?: number,
  ): Promise<readonly ChronicleEvent[]> {
    return this.database.$transaction(
      async (transaction) => {
        const timeline = await transaction.chronicle.updateMany({
          where: {
            id: chronicleId,
            ...(expectedTimelineRevision === undefined ? {} : { timelineRevision: expectedTimelineRevision }),
          },
          data: { timelineRevision: { increment: 1 } },
        })
        if (timeline.count !== 1) {
          if (expectedTimelineRevision !== undefined) throw new ChronicleTimelineRevisionConflictError()
          throw new ChronicleEventReorderMismatchError()
        }
        const active =
          await transaction.chronicleEvent.findMany({
            where: {
              chronicleId,
              status:
                PrismaChronicleEventStatus.ACTIVE,
            },
            select: {
              id: true,
            },
          })

        const requested =
          new Set(eventIds)
        const current =
          new Set(
            active.map(
              (event) => event.id,
            ),
          )

        if (
          requested.size !== eventIds.length ||
          current.size !== requested.size ||
          eventIds.some(
            (eventId) =>
              !current.has(eventId),
          )
        ) {
          throw new ChronicleEventReorderMismatchError()
        }

        await Promise.all(
          eventIds.map(
            (
              eventId,
              timelineOrder,
            ) =>
              transaction.chronicleEvent.updateMany({
                where: {
                  id: eventId,
                  chronicleId,
                  status:
                    PrismaChronicleEventStatus.ACTIVE,
                },
                data: {
                  timelineOrder,
                    revision: { increment: 1 },
                },
              }),
          ),
        )

        const rows =
          await transaction.chronicleEvent.findMany({
            where: {
              chronicleId,
              status:
                PrismaChronicleEventStatus.ACTIVE,
            },
            orderBy: [
              { timelineOrder: 'asc' },
              { createdAt: 'asc' },
              { id: 'asc' },
            ],
            include: {
              chronicle: { select: { timelineRevision: true } },
            },
          })

        return rows.map(toDomain)
      },
    )
  }

  async archive(
    chronicleId: string,
    eventId: string,
    expectedRevision?: number,
  ): Promise<ChronicleEvent | null> {
    return this.database.$transaction(async transaction => {
      const updated = await transaction.chronicleEvent.updateMany({
        where: {
          id: eventId,
          chronicleId,
          status: PrismaChronicleEventStatus.ACTIVE,
          ...(expectedRevision === undefined ? {} : { revision: expectedRevision }),
        },
        data: {
          status: PrismaChronicleEventStatus.ARCHIVED,
          revision: { increment: 1 },
        },
      })
      if (updated.count === 0) {
        if (expectedRevision !== undefined) throw new ChronicleEventRevisionConflictError()
        return null
      }
      await transaction.chronicle.update({
        where: { id: chronicleId },
        data: { timelineRevision: { increment: 1 } },
      })
      const row = await transaction.chronicleEvent.findFirst({
        where: { id: eventId, chronicleId },
        include: { chronicle: { select: { timelineRevision: true } } },
      })
      return row === null ? null : toDomain(row)
    })
  }
  async restore(chronicleId: string, eventId: string, expectedRevision?: number): Promise<ChronicleEvent | null> {
    return this.database.$transaction(async transaction => {
      const updated = await transaction.chronicleEvent.updateMany({
        where: { id: eventId, chronicleId, status: PrismaChronicleEventStatus.ARCHIVED, ...(expectedRevision === undefined ? {} : { revision: expectedRevision }) },
        data: { status: PrismaChronicleEventStatus.ACTIVE, revision: { increment: 1 } },
      })
      if (updated.count !== 1) {
        if (expectedRevision !== undefined) throw new ChronicleEventRevisionConflictError()
        return null
      }
      await transaction.chronicle.update({ where: { id: chronicleId }, data: { timelineRevision: { increment: 1 } } })
      const row = await transaction.chronicleEvent.findFirst({
        where: { id: eventId, chronicleId },
        include: { chronicle: { select: { timelineRevision: true } } },
      })
      return row === null ? null : toDomain(row)
    })
  }
}
