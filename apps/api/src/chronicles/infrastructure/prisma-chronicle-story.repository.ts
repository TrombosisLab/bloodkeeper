import {
  Injectable,
} from '@nestjs/common'
import {
  Prisma,
} from '@prisma/client'
import {
  CharacterExperienceComponent as PrismaExperienceComponent,
  CharacterExperienceMovementType as PrismaExperienceMovementType,
  ChronicleSessionStatus as PrismaSessionStatus,
  ChronicleStatus as PrismaChronicleStatus,
  ChronicleStoryMilestoneKey as PrismaMilestoneKey,
  ChronicleStoryStatus as PrismaStoryStatus,
  ChronicleStoryType as PrismaStoryType,
  ChronicleStoryVisibility as PrismaStoryVisibility,
} from '@prisma/client'
import {
  offsetPageFromRows,
} from '../../common/offset-pagination'
import {
  DatabaseService,
} from '../../database/database.service'
import {
  CHRONICLE_STORY_MILESTONES,
} from '../domain/chronicle-story.rules'
import type {
  ChronicleStoryMilestoneKey,
  ChronicleStoryMilestoneSnapshot,
  ChronicleStoryReminderSnapshot,
  ChronicleStorySnapshot,
  ChronicleStoryGuide,
  ChronicleStoryNarrativeContext,
  ChronicleStoryStatus,
  ChronicleStoryType,
  ChronicleStoryVisibility,
  CompleteChronicleStoryData,
  CreateChronicleStoryData,
  CreateChronicleStoryReminderData,
  RemoveChronicleStoryReminderData,
  ReplaceChronicleStoryContextData,
  TransitionChronicleStoryData,
  UpdateChronicleStoryData,
  UpdateChronicleStoryMilestoneData,
  UpdateChronicleStoryReminderData,
  UpdateChronicleStorySessionProgressData,
  ChronicleStoryListQuery,
} from '../domain/chronicle-story.types'
import {
  ChronicleStoryContextReferenceError,
  ChronicleStoryCompletionOperationConflictError,
  ChronicleStoryCompletionPreconditionError,
  ChronicleStoryReminderNotFoundError,
  ChronicleStorySessionLinkNotFoundError,
  ChronicleStoryWriteConflictError,
} from '../application/chronicle-story.repository'
import type {
  ChronicleStoryRepository,
} from '../application/chronicle-story.repository'

const statusFromPrisma = {
  [PrismaStoryStatus.PLANNED]: 'planned',
  [PrismaStoryStatus.ACTIVE]: 'active',
  [PrismaStoryStatus.COMPLETED]: 'completed',
  [PrismaStoryStatus.ARCHIVED]: 'archived',
} as const satisfies Record<
  PrismaStoryStatus,
  ChronicleStoryStatus
>

const statusToPrisma = {
  planned: PrismaStoryStatus.PLANNED,
  active: PrismaStoryStatus.ACTIVE,
  completed: PrismaStoryStatus.COMPLETED,
  archived: PrismaStoryStatus.ARCHIVED,
} as const satisfies Record<
  ChronicleStoryStatus,
  PrismaStoryStatus
>

const typeFromPrisma = {
  [PrismaStoryType.MAIN_ARC]: 'main_arc',
  [PrismaStoryType.SECONDARY_ARC]: 'secondary_arc',
  [PrismaStoryType.PERSONAL_ARC]: 'personal_arc',
} as const satisfies Record<
  PrismaStoryType,
  ChronicleStoryType
>

const typeToPrisma = {
  main_arc: PrismaStoryType.MAIN_ARC,
  secondary_arc: PrismaStoryType.SECONDARY_ARC,
  personal_arc: PrismaStoryType.PERSONAL_ARC,
} as const satisfies Record<
  ChronicleStoryType,
  PrismaStoryType
>

const visibilityFromPrisma = {
  [PrismaStoryVisibility.NARRATOR_ONLY]:
    'narrator_only',
  [PrismaStoryVisibility.CHRONICLE_PARTICIPANTS]:
    'chronicle_participants',
  [PrismaStoryVisibility.SELECTED_PLAYERS]:
    'selected_players',
} as const satisfies Record<
  PrismaStoryVisibility,
  ChronicleStoryVisibility
>

const visibilityToPrisma = {
  narrator_only:
    PrismaStoryVisibility.NARRATOR_ONLY,
  chronicle_participants:
    PrismaStoryVisibility.CHRONICLE_PARTICIPANTS,
  selected_players:
    PrismaStoryVisibility.SELECTED_PLAYERS,
} as const satisfies Record<
  ChronicleStoryVisibility,
  PrismaStoryVisibility
>

const milestoneFromPrisma = {
  [PrismaMilestoneKey.HOOK]: 'hook',
  [PrismaMilestoneKey.FIRST_TURN]:
    'first_turn',
  [PrismaMilestoneKey.REVELATION]:
    'revelation',
  [PrismaMilestoneKey.CLIMAX]: 'climax',
  [PrismaMilestoneKey.RESOLUTION]:
    'resolution',
} as const satisfies Record<
  PrismaMilestoneKey,
  ChronicleStoryMilestoneKey
>

const milestoneToPrisma = {
  hook: PrismaMilestoneKey.HOOK,
  first_turn: PrismaMilestoneKey.FIRST_TURN,
  revelation: PrismaMilestoneKey.REVELATION,
  climax: PrismaMilestoneKey.CLIMAX,
  resolution: PrismaMilestoneKey.RESOLUTION,
} as const satisfies Record<
  ChronicleStoryMilestoneKey,
  PrismaMilestoneKey
>

const storyDetails = {
  milestones: {
    orderBy: [
      { sortOrder: 'asc' },
      { id: 'asc' },
    ],
  },
  reminders: {
    orderBy: [
      { sortOrder: 'asc' },
      { createdAt: 'asc' },
      { id: 'asc' },
    ],
  },
  sessionLinks: {
    include: {
      session: {
        include: {
          attendances: {
            where: { removedAt: null },
            include: {
              character: {
                select: {
                  id: true,
                  chronicleId: true,
                },
              },
            },
          },
        },
      },
    },
    orderBy: [
      { session: { sessionNumber: 'asc' } },
      { createdAt: 'asc' },
      { sessionId: 'asc' },
    ],
  },
  eventLinks: {
    include: { event: true },
    orderBy: [
      { event: { timelineOrder: 'asc' } },
      { createdAt: 'asc' },
      { eventId: 'asc' },
    ],
  },
  characterLinks: {
    orderBy: [
      { createdAt: 'asc' },
      { characterId: 'asc' },
    ],
  },
  npcLinks: {
    include: { npc: true },
    orderBy: [
      { createdAt: 'asc' },
      { npcId: 'asc' },
    ],
  },
  locationLinks: {
    include: { location: true },
    orderBy: [
      { createdAt: 'asc' },
      { locationId: 'asc' },
    ],
  },
  resourceLinks: { include: { resource: { select: { id: true, kind: true, name: true, summary: true, metadata: true, status: true } } }, orderBy: [{ createdAt: 'asc' }, { resourceId: 'asc' }] },
  completionOperation: true,
} satisfies Prisma.ChronicleStoryInclude

type StoryRow =
  Prisma.ChronicleStoryGetPayload<{
    include: typeof storyDetails
  }>

function milestoneToDomain(
  row: StoryRow['milestones'][number],
): ChronicleStoryMilestoneSnapshot {
  return {
    id: row.id,
    storyId: row.storyId,
    chronicleId: row.chronicleId,
    key: milestoneFromPrisma[row.key],
    sortOrder: row.sortOrder,
    note: row.note,
    status: row.status as ChronicleStoryMilestoneSnapshot['status'],
    completedAt:
      row.completedAt === null
        ? null
        : new Date(row.completedAt),
    completedById: row.completedById,
    revision: row.revision,
    createdAt: new Date(row.createdAt),
    updatedAt: new Date(row.updatedAt),
  }
}

function reminderToDomain(
  row: StoryRow['reminders'][number],
): ChronicleStoryReminderSnapshot {
  return {
    id: row.id,
    storyId: row.storyId,
    chronicleId: row.chronicleId,
    text: row.text,
    sortOrder: row.sortOrder,
    resolvedAt:
      row.resolvedAt === null
        ? null
        : new Date(row.resolvedAt),
    revision: row.revision,
    createdAt: new Date(row.createdAt),
    updatedAt: new Date(row.updatedAt),
  }
}

function toDomain(
  row: StoryRow,
): ChronicleStorySnapshot {
  const eligibleCharacterIds = new Set(
    row.sessionLinks
      .filter((link) =>
        link.session.status === PrismaSessionStatus.COMPLETED ||
        link.session.status === PrismaSessionStatus.ARCHIVED,
      )
      .flatMap((link) => link.session.attendances)
      .filter((attendance) =>
        attendance.character.chronicleId === row.chronicleId,
      )
      .map((attendance) => attendance.characterId),
  )

  return {
    id: row.id,
    chronicleId: row.chronicleId,
    createdById: row.createdById,
    title: row.title,
    type: typeFromPrisma[row.type],
    premise: row.premise,
    stakes: row.stakes,
    resolution: row.resolution,
    narratorNotes: row.narratorNotes,
    narratorGuide: row.narratorGuide as unknown as ChronicleStoryGuide | null,
    narrativeContext: row.narrativeContext as unknown as ChronicleStoryNarrativeContext | null,
    sharedSummary: row.sharedSummary,
    visibility:
      visibilityFromPrisma[row.visibility],
    audienceUserIds: row.audienceUserIds,
    status: statusFromPrisma[row.status],
    sortOrder: row.sortOrder,
    revision: row.revision,
    startedAt:
      row.startedAt === null
        ? null
        : new Date(row.startedAt),
    completedAt:
      row.completedAt === null
        ? null
        : new Date(row.completedAt),
    archivedAt:
      row.archivedAt === null
        ? null
        : new Date(row.archivedAt),
    createdAt: new Date(row.createdAt),
    updatedAt: new Date(row.updatedAt),
    milestones:
      row.milestones.map(
        milestoneToDomain,
      ),
    reminders:
      row.reminders.map(
        reminderToDomain,
      ),
    sessions: row.sessionLinks.map((link) => ({
      id: link.session.id,
      sessionNumber: link.session.sessionNumber,
      title: link.session.title,
      realDate: link.session.realDate === null
        ? null
        : new Date(link.session.realDate),
      status: link.session.status.toLowerCase(),
      progressNotes: link.progressNotes,
    })),
    events: row.eventLinks.map((link) => ({
      id: link.event.id,
      title: link.event.title,
      status: link.event.status.toLowerCase(),
      narrativeTimeLabel: link.event.narrativeTimeLabel,
      realDate: link.event.realDate === null
        ? null
        : new Date(link.event.realDate),
      timelineOrder: link.event.timelineOrder,
    })),
    characters: row.characterLinks.map((link) => ({
      id: link.characterId,
    })),
    npcs: [
      ...row.npcLinks.filter((link) => !row.resourceLinks.some((resourceLink) => resourceLink.resource.kind.toLowerCase() === 'npc' && resourceLink.resource.id === link.npc.id)).map((link) => ({ id: link.npc.id, name: link.npc.name, status: link.npc.status.toLowerCase(), category: link.npc.category, narrativeRole: link.npc.narrativeRole })),
      ...row.resourceLinks.filter((link) => link.resource.kind.toLowerCase() === 'npc').map((link) => ({ id: link.resource.id, name: link.resource.name, status: link.resource.status.toLowerCase(), category: null, narrativeRole: link.resource.summary })),
    ],
    locations: [
      ...row.locationLinks.map((link) => ({ id: link.location.id, name: link.location.name, status: link.location.status.toLowerCase(), category: link.location.category, parentLocationId: link.location.parentLocationId })),
      ...row.resourceLinks.filter((link) => link.resource.kind.toLowerCase() === 'location').map((link) => ({ id: link.resource.id, name: link.resource.name, status: link.resource.status.toLowerCase(), category: null, parentLocationId: null })),
    ],
    organizations: row.resourceLinks.filter((link) => link.resource.kind.toLowerCase() === 'organization').map((link) => ({ id: link.resource.id, name: link.resource.name, status: link.resource.status.toLowerCase() })),
    closure: {
      hasEligibleSession: row.sessionLinks.some((link) =>
        link.session.status === PrismaSessionStatus.COMPLETED ||
        link.session.status === PrismaSessionStatus.ARCHIVED,
      ),
      hasPreparationSession: row.sessionLinks.some((link) =>
        link.session.status === PrismaSessionStatus.PREPARATION,
      ),
      eligibleCharacterCount: eligibleCharacterIds.size,
      excludedCharacters: row.characterLinks
        .filter((link) => !eligibleCharacterIds.has(link.characterId))
        .map((link) => ({
          characterId: link.characterId,
          reason: 'no_eligible_attendance' as const,
        })),
      completion: row.completionOperation === null
        ? null
        : {
            operationId: row.completionOperation.operationId,
            eligibleCount: row.completionOperation.eligibleCount,
            grantedCount: row.completionOperation.grantedCount,
            skippedCount: row.completionOperation.skippedCount,
            completedAt: new Date(row.completionOperation.completedAt),
          },
    },
  }
}

function mutableStoryWhere(
  chronicleId: string,
  storyId: string,
  expectedRevision: number,
): Prisma.ChronicleStoryWhereInput {
  return {
    id: storyId,
    chronicleId,
    revision: expectedRevision,
    status: {
      in: [
        PrismaStoryStatus.PLANNED,
        PrismaStoryStatus.ACTIVE,
      ],
    },
  }
}

@Injectable()
export class PrismaChronicleStoryRepository
  implements ChronicleStoryRepository {
  constructor(
    private readonly database:
      DatabaseService,
  ) {}

  async listByChronicleId(
    chronicleId: string,
    query: ChronicleStoryListQuery,
  ) {
    const rows =
      await this.database.chronicleStory.findMany({
        where: {
          chronicleId,
          ...(query.status === undefined
            ? {}
            : {
                status:
                  statusToPrisma[
                    query.status
                  ],
              }),
          ...(query.title === undefined
            ? {}
            : {
                title: {
                  contains: query.title,
                  mode: 'insensitive',
                },
              }),
        },
        include: storyDetails,
        orderBy: [
          { status: 'asc' },
          { sortOrder: 'asc' },
          { createdAt: 'asc' },
          { id: 'asc' },
        ],
        skip: query.offset,
        take: query.limit + 1,
      })

    return offsetPageFromRows(
      rows.map(toDomain),
      query,
    )
  }

  async listSharedByChronicleId(
    chronicleId: string,
    actorUserId: string,
    query: ChronicleStoryListQuery,
  ) {
    const rows =
      await this.database.chronicleStory.findMany({
        where: {
          chronicleId,
          OR: [
            { visibility: PrismaStoryVisibility.CHRONICLE_PARTICIPANTS },
            { visibility: PrismaStoryVisibility.SELECTED_PLAYERS, audienceUserIds: { has: actorUserId } },
          ],
          ...(query.status === undefined
            ? {}
            : {
                status:
                  statusToPrisma[
                    query.status
                  ],
              }),
          ...(query.title === undefined
            ? {}
            : {
                title: {
                  contains: query.title,
                  mode: 'insensitive',
                },
              }),
        },
        include: storyDetails,
        orderBy: [
          { status: 'asc' },
          { sortOrder: 'asc' },
          { createdAt: 'asc' },
          { id: 'asc' },
        ],
        skip: query.offset,
        take: query.limit + 1,
      })

    return offsetPageFromRows(
      rows.map(toDomain),
      query,
    )
  }

  async findById(
    chronicleId: string,
    storyId: string,
  ): Promise<ChronicleStorySnapshot | null> {
    const row =
      await this.database.chronicleStory.findFirst({
        where: {
          id: storyId,
          chronicleId,
        },
        include: storyDetails,
      })

    return row === null
      ? null
      : toDomain(row)
  }

  async hasSceneLinkedToStory(chronicleId: string, storyId: string, sceneId: string): Promise<boolean> {
    const scene = await this.database.chronicleSessionScene.findFirst({
      where: {
        id: sceneId,
        chronicleId,
        session: { is: { storyLinks: { some: { storyId, chronicleId } } } },
      },
      select: { id: true },
    })
    return scene !== null
  }

  async create(
    data: CreateChronicleStoryData,
  ): Promise<ChronicleStorySnapshot> {
    const row =
      await this.database.$transaction(
        async (transaction) => {
          const order =
            await transaction.chronicleStory.aggregate({
              where: {
                chronicleId: data.chronicleId,
              },
              _max: {
                sortOrder: true,
              },
            })

          const created = await transaction.chronicleStory.create({
            data: {
              chronicleId: data.chronicleId,
              createdById: data.createdById,
              title: data.title,
              type: typeToPrisma[data.type],
              premise: data.premise,
              stakes: data.stakes,
              narratorNotes:
                data.narratorNotes,
              ...(data.narrativeContext === undefined
                ? {}
                : {
                    narrativeContext: data.narrativeContext === null
                      ? Prisma.DbNull
                      : data.narrativeContext as unknown as Prisma.InputJsonValue,
                  }),
              sharedSummary:
                data.sharedSummary,
              visibility:
                visibilityToPrisma[
                  data.visibility
                ],
              audienceUserIds: [...data.audienceUserIds],
              sortOrder:
                (order._max.sortOrder ?? -1) + 1,
              milestones: {
                create:
                  CHRONICLE_STORY_MILESTONES.map(
                    (milestone) => ({
                      key:
                        milestoneToPrisma[
                          milestone.key
                        ],
                      sortOrder:
                        milestone.sortOrder,
                    }),
                  ),
              },
            },
            include: storyDetails,
          })
          const participants = data.narrativeContext?.participants ?? []
          if (participants.length > 0) {
            const references = await this.assertContextReferences(transaction, {
              actorUserId: data.createdById,
              chronicleId: data.chronicleId,
              storyId: created.id,
              expectedRevision: created.revision,
              sessionIds: [],
              eventIds: [],
              characterIds: participants.filter((item) => item.kind === 'character').map((item) => item.id),
              npcIds: participants.filter((item) => item.kind === 'npc').map((item) => item.id),
              locationIds: [],
              organizationIds: participants.filter((item) => item.kind === 'organization').map((item) => item.id),
            })
            await Promise.all([
              participants.some((item) => item.kind === 'character')
                ? transaction.chronicleStoryCharacter.createMany({ data: participants.filter((item) => item.kind === 'character').map((item) => ({ storyId: created.id, chronicleId: data.chronicleId, characterId: item.id })) })
                : Promise.resolve(),
              references.legacyNpcIds.length
                ? transaction.chronicleStoryNpc.createMany({ data: references.legacyNpcIds.map((npcId) => ({ storyId: created.id, chronicleId: data.chronicleId, npcId })) })
                : Promise.resolve(),
              references.libraryNpcIds.length + references.organizationIds.length
                ? transaction.chronicleStoryResource.createMany({ data: [...references.libraryNpcIds, ...references.organizationIds].map((resourceId) => ({ storyId: created.id, chronicleId: data.chronicleId, resourceId })) })
                : Promise.resolve(),
            ])
            return this.requiredStoryInTransaction(transaction, data.chronicleId, created.id)
          }
          return created
        },
      )

    return toDomain(row)
  }

  async update(
    data: UpdateChronicleStoryData,
  ): Promise<ChronicleStorySnapshot> {
    const updated =
      await this.database.chronicleStory.updateMany({
        where: mutableStoryWhere(
          data.chronicleId,
          data.storyId,
          data.expectedRevision,
        ),
        data: {
          ...(data.title === undefined
            ? {}
            : { title: data.title }),
          ...(data.type === undefined
            ? {}
            : {
                type:
                  typeToPrisma[data.type],
              }),
          ...(data.premise === undefined
            ? {}
            : { premise: data.premise }),
          ...(data.stakes === undefined
            ? {}
            : { stakes: data.stakes }),
          ...(data.narratorNotes === undefined
            ? {}
            : {
                narratorNotes:
                  data.narratorNotes,
              }),
          ...(data.narratorGuide === undefined
            ? {}
            : {
                narratorGuide:
                  data.narratorGuide as unknown as Prisma.InputJsonValue,
              }),
          ...(data.narrativeContext === undefined
            ? {}
            : {
                narrativeContext: data.narrativeContext === null
                  ? Prisma.DbNull
                  : data.narrativeContext as unknown as Prisma.InputJsonValue,
              }),
          ...(data.sharedSummary === undefined
            ? {}
            : {
                sharedSummary:
                  data.sharedSummary,
              }),
          ...(data.visibility === undefined
            ? {}
            : {
                visibility:
                  visibilityToPrisma[
                    data.visibility
                  ],
              }),
            ...(data.audienceUserIds === undefined
              ? {}
              : { audienceUserIds: [...data.audienceUserIds] }),
          revision: {
            increment: 1,
          },
        },
      })

    if (updated.count !== 1) {
      throw new ChronicleStoryWriteConflictError(
        data.storyId,
      )
    }

    return this.requiredStory(
      data.chronicleId,
      data.storyId,
    )
  }

  async transition(
    data: TransitionChronicleStoryData,
  ): Promise<ChronicleStorySnapshot> {
    const allowed =
      data.to === 'active'
        ? [PrismaStoryStatus.PLANNED]
        : [
            PrismaStoryStatus.PLANNED,
            PrismaStoryStatus.ACTIVE,
            PrismaStoryStatus.COMPLETED,
          ]

    const updated =
      await this.database.chronicleStory.updateMany({
        where: {
          id: data.storyId,
          chronicleId: data.chronicleId,
          revision: data.expectedRevision,
          status: {
            in: allowed,
          },
        },
        data: {
          status:
            statusToPrisma[data.to],
          ...(data.to === 'active'
            ? { startedAt: new Date() }
            : { archivedAt: new Date() }),
          revision: {
            increment: 1,
          },
        },
      })

    if (updated.count !== 1) {
      throw new ChronicleStoryWriteConflictError(
        data.storyId,
      )
    }

    return this.requiredStory(
      data.chronicleId,
      data.storyId,
    )
  }

  async updateMilestone(
    data: UpdateChronicleStoryMilestoneData,
  ): Promise<ChronicleStorySnapshot> {
    return this.database.$transaction(
      async (transaction) => {
        await this.incrementMutableStory(
          transaction,
          data.chronicleId,
          data.storyId,
          data.expectedRevision,
        )

        const key = milestoneToPrisma[data.key]
        const current = await transaction.chronicleStoryMilestone.findFirst({
          where: { storyId: data.storyId, chronicleId: data.chronicleId, key },
        })
        if (!current) throw new ChronicleStoryWriteConflictError(data.storyId)
        const nextStatus = data.status ?? (data.completed === undefined
          ? current.status
          : data.completed ? 'achieved' : 'planned')

        const updated =
          await transaction.chronicleStoryMilestone.updateMany({
            where: {
              storyId: data.storyId,
              chronicleId: data.chronicleId,
              key,
            },
            data: {
              ...(data.note === undefined
                ? {}
                : { note: data.note }),
              status: nextStatus,
              completedAt: nextStatus === 'achieved' ? current.completedAt ?? new Date() : null,
              completedById: nextStatus === 'achieved' ? current.completedById ?? data.actorUserId : null,
              revision: {
                increment: 1,
              },
            },
          })

        if (updated.count !== 1) {
          throw new ChronicleStoryWriteConflictError(
            data.storyId,
          )
        }

        return toDomain(
          await this.requiredStoryInTransaction(
            transaction,
            data.chronicleId,
            data.storyId,
          ),
        )
      },
    )
  }

  async createReminder(
    data: CreateChronicleStoryReminderData,
  ): Promise<ChronicleStorySnapshot> {
    return this.database.$transaction(
      async (transaction) => {
        await this.incrementMutableStory(
          transaction,
          data.chronicleId,
          data.storyId,
          data.expectedRevision,
        )

        const order =
          await transaction.chronicleStoryReminder.aggregate({
            where: {
              storyId: data.storyId,
              chronicleId: data.chronicleId,
            },
            _max: {
              sortOrder: true,
            },
          })

        await transaction.chronicleStoryReminder.create({
          data: {
            storyId: data.storyId,
            chronicleId: data.chronicleId,
            text: data.text,
            sortOrder:
              (order._max.sortOrder ?? -1) + 1,
          },
        })

        return toDomain(
          await this.requiredStoryInTransaction(
            transaction,
            data.chronicleId,
            data.storyId,
          ),
        )
      },
    )
  }

  async updateReminder(
    data: UpdateChronicleStoryReminderData,
  ): Promise<ChronicleStorySnapshot> {
    return this.database.$transaction(
      async (transaction) => {
        await this.incrementMutableStory(
          transaction,
          data.chronicleId,
          data.storyId,
          data.expectedRevision,
        )

        const updated =
          await transaction.chronicleStoryReminder.updateMany({
            where: {
              id: data.reminderId,
              storyId: data.storyId,
              chronicleId: data.chronicleId,
            },
            data: {
              ...(data.text === undefined
                ? {}
                : { text: data.text }),
              ...(data.resolved === undefined
                ? {}
                : {
                    resolvedAt:
                      data.resolved
                        ? new Date()
                        : null,
                  }),
              revision: {
                increment: 1,
              },
            },
          })

        if (updated.count !== 1) {
          throw new ChronicleStoryReminderNotFoundError(
            data.reminderId,
          )
        }

        return toDomain(
          await this.requiredStoryInTransaction(
            transaction,
            data.chronicleId,
            data.storyId,
          ),
        )
      },
    )
  }

  async removeReminder(
    data: RemoveChronicleStoryReminderData,
  ): Promise<ChronicleStorySnapshot> {
    return this.database.$transaction(
      async (transaction) => {
        await this.incrementMutableStory(
          transaction,
          data.chronicleId,
          data.storyId,
          data.expectedRevision,
        )

        const removed =
          await transaction.chronicleStoryReminder.deleteMany({
            where: {
              id: data.reminderId,
              storyId: data.storyId,
              chronicleId: data.chronicleId,
            },
          })

        if (removed.count !== 1) {
          throw new ChronicleStoryReminderNotFoundError(
            data.reminderId,
          )
        }

        return toDomain(
          await this.requiredStoryInTransaction(
            transaction,
            data.chronicleId,
            data.storyId,
          ),
        )
      },
    )
  }

  async replaceContext(
    data: ReplaceChronicleStoryContextData,
  ): Promise<ChronicleStorySnapshot> {
    return this.database.$transaction(async (transaction) => {
      await this.incrementMutableStory(
        transaction,
        data.chronicleId,
        data.storyId,
        data.expectedRevision,
      )

      const contextReferences = await this.assertContextReferences(transaction, data)

      const reconcileIds = async (
        existingIds: readonly string[],
        desiredIds: readonly string[],
        remove: (ids: readonly string[]) => Promise<unknown>,
        add: (ids: readonly string[]) => Promise<unknown>,
      ): Promise<void> => {
        const existing = new Set(existingIds)
        const desired = new Set(desiredIds)
        const removed = [...existing].filter((id) => !desired.has(id))
        const added = [...desired].filter((id) => !existing.has(id))
        if (removed.length) await remove(removed)
        if (added.length) await add(added)
      }
      const where = { storyId: data.storyId, chronicleId: data.chronicleId }
      const [sessionLinks, eventLinks, characterLinks, npcLinks, locationLinks, resourceLinks] = await Promise.all([
        transaction.chronicleStorySession.findMany({ where, select: { sessionId: true } }),
        transaction.chronicleStoryEvent.findMany({ where, select: { eventId: true } }),
        transaction.chronicleStoryCharacter.findMany({ where, select: { characterId: true } }),
        transaction.chronicleStoryNpc.findMany({ where, select: { npcId: true } }),
        transaction.chronicleStoryLocation.findMany({ where, select: { locationId: true } }),
        transaction.chronicleStoryResource.findMany({ where, select: { resourceId: true } }),
      ])
      const resourceIds = [...contextReferences.libraryNpcIds, ...contextReferences.libraryLocationIds, ...contextReferences.organizationIds]
      await Promise.all([
        reconcileIds(sessionLinks.map((link) => link.sessionId), data.sessionIds,
          (ids) => transaction.chronicleStorySession.deleteMany({ where: { ...where, sessionId: { in: [...ids] } } }),
          (ids) => transaction.chronicleStorySession.createMany({ data: ids.map((sessionId) => ({ ...where, sessionId })) })),
        reconcileIds(eventLinks.map((link) => link.eventId), data.eventIds,
          (ids) => transaction.chronicleStoryEvent.deleteMany({ where: { ...where, eventId: { in: [...ids] } } }),
          (ids) => transaction.chronicleStoryEvent.createMany({ data: ids.map((eventId) => ({ ...where, eventId })) })),
        reconcileIds(characterLinks.map((link) => link.characterId), data.characterIds,
          (ids) => transaction.chronicleStoryCharacter.deleteMany({ where: { ...where, characterId: { in: [...ids] } } }),
          (ids) => transaction.chronicleStoryCharacter.createMany({ data: ids.map((characterId) => ({ ...where, characterId })) })),
        reconcileIds(npcLinks.map((link) => link.npcId), contextReferences.legacyNpcIds,
          (ids) => transaction.chronicleStoryNpc.deleteMany({ where: { ...where, npcId: { in: [...ids] } } }),
          (ids) => transaction.chronicleStoryNpc.createMany({ data: ids.map((npcId) => ({ ...where, npcId })) })),
        reconcileIds(locationLinks.map((link) => link.locationId), contextReferences.legacyLocationIds,
          (ids) => transaction.chronicleStoryLocation.deleteMany({ where: { ...where, locationId: { in: [...ids] } } }),
          (ids) => transaction.chronicleStoryLocation.createMany({ data: ids.map((locationId) => ({ ...where, locationId })) })),
        reconcileIds(resourceLinks.map((link) => link.resourceId), resourceIds,
          (ids) => transaction.chronicleStoryResource.deleteMany({ where: { ...where, resourceId: { in: [...ids] } } }),
          (ids) => transaction.chronicleStoryResource.createMany({ data: ids.map((resourceId) => ({ ...where, resourceId })) })),
      ])

      return toDomain(await this.requiredStoryInTransaction(
        transaction,
        data.chronicleId,
        data.storyId,
      ))
    })
  }

  async updateSessionProgress(
    data: UpdateChronicleStorySessionProgressData,
  ): Promise<ChronicleStorySnapshot> {
    return this.database.$transaction(async (transaction) => {
      await this.incrementMutableStory(
        transaction,
        data.chronicleId,
        data.storyId,
        data.expectedRevision,
      )
      const updated = await transaction.chronicleStorySession.updateMany({
        where: {
          storyId: data.storyId,
          chronicleId: data.chronicleId,
          sessionId: data.sessionId,
        },
        data: { progressNotes: data.progressNotes },
      })
      if (updated.count !== 1) {
        throw new ChronicleStorySessionLinkNotFoundError(data.sessionId)
      }
      return toDomain(await this.requiredStoryInTransaction(
        transaction,
        data.chronicleId,
        data.storyId,
      ))
    })
  }

  async complete(
    data: CompleteChronicleStoryData,
  ): Promise<ChronicleStorySnapshot> {
    return this.database.$transaction(async (transaction) => {
      const previousOperation =
        await transaction.chronicleStoryCompletionOperation.findUnique({
          where: { operationId: data.operationId },
          select: { storyId: true },
        })

      if (previousOperation !== null) {
        if (previousOperation.storyId !== data.storyId) {
          throw new ChronicleStoryCompletionOperationConflictError(
            data.operationId,
          )
        }
        return toDomain(await this.requiredStoryInTransaction(
          transaction,
          data.chronicleId,
          data.storyId,
        ))
      }

      const story = await transaction.chronicleStory.findFirst({
        where: { id: data.storyId, chronicleId: data.chronicleId },
        include: storyDetails,
      })
      if (story === null) {
        throw new ChronicleStoryWriteConflictError(data.storyId)
      }
      if (story.completionOperation !== null) {
        throw new ChronicleStoryCompletionPreconditionError('already_completed')
      }

      const chronicle = await transaction.chronicle.findFirst({
        where: {
          id: data.chronicleId,
          status: PrismaChronicleStatus.ACTIVE,
        },
        select: { id: true },
      })
      if (chronicle === null) {
        throw new ChronicleStoryCompletionPreconditionError('chronicle_not_active')
      }
      if (story.status !== PrismaStoryStatus.ACTIVE) {
        throw new ChronicleStoryCompletionPreconditionError('story_not_active')
      }
      if (data.resolution.trim().length === 0) {
        throw new ChronicleStoryCompletionPreconditionError('resolution_required')
      }
      if (story.sessionLinks.some((link) =>
        link.session.status === PrismaSessionStatus.PREPARATION,
      )) {
        throw new ChronicleStoryCompletionPreconditionError('preparation_sessions_linked')
      }

      const eligibleSessionIds = story.sessionLinks
        .filter((link) =>
          link.session.status === PrismaSessionStatus.COMPLETED ||
          link.session.status === PrismaSessionStatus.ARCHIVED,
        )
        .map((link) => link.sessionId)
      if (eligibleSessionIds.length === 0) {
        throw new ChronicleStoryCompletionPreconditionError('eligible_session_required')
      }

      const completedAt = new Date()
      const claimed = await transaction.chronicleStory.updateMany({
        where: {
          id: data.storyId,
          chronicleId: data.chronicleId,
          revision: data.expectedRevision,
          status: PrismaStoryStatus.ACTIVE,
        },
        data: {
          status: PrismaStoryStatus.COMPLETED,
          resolution: data.resolution,
          completedAt,
          revision: { increment: 1 },
        },
      })
      if (claimed.count !== 1) {
        throw new ChronicleStoryWriteConflictError(data.storyId)
      }

      const attendanceRows =
        await transaction.chronicleSessionAttendance.findMany({
          where: {
            sessionId: { in: eligibleSessionIds },
            removedAt: null,
            character: { chronicleId: data.chronicleId },
          },
          select: { characterId: true },
          distinct: ['characterId'],
        })
      const eligibleCharacterIds = attendanceRows.map((row) => row.characterId)
      const existingMovements = eligibleCharacterIds.length === 0
        ? []
        : await transaction.characterExperienceMovement.findMany({
            where: {
              storyId: data.storyId,
              characterId: { in: eligibleCharacterIds },
            },
            select: { characterId: true },
          })
      const alreadyGranted = new Set(
        existingMovements.map((movement) => movement.characterId),
      )
      const grantCharacterIds = eligibleCharacterIds.filter(
        (characterId) => !alreadyGranted.has(characterId),
      )

      const grants = grantCharacterIds.length === 0
        ? { count: 0 }
        : await transaction.characterExperienceMovement.createMany({
            data: grantCharacterIds.map((characterId) => ({
              characterId,
              actorId: data.actorUserId,
              sessionId: null,
              storyId: data.storyId,
              type: PrismaExperienceMovementType.GRANT,
              component: PrismaExperienceComponent.EARNED,
              amount: 1,
              reason: 'story_end',
              deduplicationKey: `story_end:${data.storyId}:${characterId}`,
            })),
          })
      await transaction.chronicleStoryCompletionOperation.create({
        data: {
          storyId: data.storyId,
          operationId: data.operationId,
          actorId: data.actorUserId,
          eligibleCount: eligibleCharacterIds.length,
          grantedCount: grants.count,
          skippedCount: eligibleCharacterIds.length - grants.count,
          completedAt,
        },
      })

      return toDomain(await this.requiredStoryInTransaction(
        transaction,
        data.chronicleId,
        data.storyId,
      ))
    })
  }

  private async requiredStory(
    chronicleId: string,
    storyId: string,
  ): Promise<ChronicleStorySnapshot> {
    const story =
      await this.findById(
        chronicleId,
        storyId,
      )

    if (story === null) {
      throw new ChronicleStoryWriteConflictError(
        storyId,
      )
    }

    return story
  }

  private async assertContextReferences(transaction: Prisma.TransactionClient, data: ReplaceChronicleStoryContextData): Promise<{ readonly legacyNpcIds: readonly string[]; readonly libraryNpcIds: readonly string[]; readonly legacyLocationIds: readonly string[]; readonly libraryLocationIds: readonly string[]; readonly organizationIds: readonly string[] }> {
    const [sessions, events, characters, npcs, locations, libraryNpcs, libraryLocations, organizations] = await Promise.all([
      transaction.chronicleSession.findMany({ where: { id: { in: [...data.sessionIds] }, chronicleId: data.chronicleId }, select: { id: true } }),
      transaction.chronicleEvent.findMany({ where: { id: { in: [...data.eventIds] }, chronicleId: data.chronicleId }, select: { id: true } }),
      transaction.character.findMany({ where: { id: { in: [...data.characterIds] }, chronicleId: data.chronicleId }, select: { id: true } }),
      transaction.chronicleNpc.findMany({ where: { id: { in: [...data.npcIds] }, chronicleId: data.chronicleId }, select: { id: true } }),
      transaction.chronicleLocation.findMany({ where: { id: { in: [...data.locationIds] }, chronicleId: data.chronicleId }, select: { id: true } }),
      transaction.libraryResource.findMany({ where: { id: { in: [...data.npcIds] }, ownerId: data.actorUserId, kind: 'npc', status: 'active', bindings: { some: { chronicleId: data.chronicleId, status: 'attached' } } }, select: { id: true } }),
      transaction.libraryResource.findMany({ where: { id: { in: [...data.locationIds] }, ownerId: data.actorUserId, kind: 'location', status: 'active', bindings: { some: { chronicleId: data.chronicleId, status: 'attached' } } }, select: { id: true } }),
      transaction.libraryResource.findMany({ where: { id: { in: [...(data.organizationIds ?? [])] }, ownerId: data.actorUserId, kind: 'organization', status: 'active', bindings: { some: { chronicleId: data.chronicleId, status: 'attached' } } }, select: { id: true } }),
    ])
    this.assertAllFound('session', data.sessionIds, sessions)
    this.assertAllFound('event', data.eventIds, events)
    this.assertAllFound('character', data.characterIds, characters)
    this.assertAllFound('npc', data.npcIds, [...npcs, ...libraryNpcs])
    this.assertAllFound('location', data.locationIds, [...locations, ...libraryLocations])
    this.assertAllFound('organization', data.organizationIds ?? [], organizations)
    const libraryNpcIds = new Set(libraryNpcs.map((row) => row.id))
    const legacyNpcIds = new Set(npcs.filter((row) => !libraryNpcIds.has(row.id)).map((row) => row.id))
    const legacyLocationIds = new Set(locations.map((row) => row.id))
    return { legacyNpcIds: data.npcIds.filter((id) => legacyNpcIds.has(id)), libraryNpcIds: data.npcIds.filter((id) => !legacyNpcIds.has(id)), legacyLocationIds: data.locationIds.filter((id) => legacyLocationIds.has(id)), libraryLocationIds: data.locationIds.filter((id) => !legacyLocationIds.has(id)), organizationIds: data.organizationIds ?? [] }
  }

  private assertAllFound(
    kind: string,
    expectedIds: readonly string[],
    rows: readonly { readonly id: string }[],
  ): void {
    const found = new Set(rows.map((row) => row.id))
    const missing = expectedIds.find((id) => !found.has(id))
    if (missing !== undefined) {
      throw new ChronicleStoryContextReferenceError(kind, missing)
    }
  }

  private async incrementMutableStory(
    transaction: Prisma.TransactionClient,
    chronicleId: string,
    storyId: string,
    expectedRevision: number,
  ): Promise<void> {
    const updated =
      await transaction.chronicleStory.updateMany({
        where: mutableStoryWhere(
          chronicleId,
          storyId,
          expectedRevision,
        ),
        data: {
          revision: {
            increment: 1,
          },
        },
      })

    if (updated.count !== 1) {
      throw new ChronicleStoryWriteConflictError(
        storyId,
      )
    }
  }

  private async requiredStoryInTransaction(
    transaction: Prisma.TransactionClient,
    chronicleId: string,
    storyId: string,
  ): Promise<StoryRow> {
    const row =
      await transaction.chronicleStory.findFirst({
        where: {
          id: storyId,
          chronicleId,
        },
        include: storyDetails,
      })

    if (row === null) {
      throw new ChronicleStoryWriteConflictError(
        storyId,
      )
    }

    return row
  }
}
