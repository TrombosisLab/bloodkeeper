import type {
  OffsetPage,
  OffsetPaginationQuery,
} from '../../common/offset-pagination'

import type {
  ChronicleEvent,
  CreateChronicleEventData,
  UpdateChronicleEventData,
} from '../domain/chronicle-event.types'

export const CHRONICLE_EVENT_REPOSITORY =
  Symbol('CHRONICLE_EVENT_REPOSITORY')

export class ChronicleEventReorderMismatchError
  extends Error {
  constructor() {
    super(
      'Event order must contain every active Chronicle event exactly once',
    )
    this.name =
      'ChronicleEventReorderMismatchError'
  }
}

export class ChronicleEventRevisionConflictError extends Error {
  constructor() {
    super('Chronicle event revision is stale')
    this.name = 'ChronicleEventRevisionConflictError'
  }
}

export class ChronicleTimelineRevisionConflictError extends Error {
  constructor() {
    super('Chronicle timeline revision is stale')
    this.name = 'ChronicleTimelineRevisionConflictError'
  }
}

export interface ChronicleEventRepository {
  listByChronicleId(
    chronicleId: string,
    query: OffsetPaginationQuery,
  ): Promise<OffsetPage<ChronicleEvent>>

  listVisibleByChronicleId(
    chronicleId: string,
    actorUserId: string,
    query: OffsetPaginationQuery,
  ): Promise<OffsetPage<ChronicleEvent>>

  findById(
    chronicleId: string,
    eventId: string,
  ): Promise<ChronicleEvent | null>

  findVisibleById(
    chronicleId: string,
    eventId: string,
    actorUserId: string,
  ): Promise<ChronicleEvent | null>

  create(
    data: CreateChronicleEventData,
  ): Promise<ChronicleEvent>

  update(
    data: UpdateChronicleEventData,
  ): Promise<ChronicleEvent | null>

  reorderActive(
    chronicleId: string,
    eventIds: readonly string[],
    expectedTimelineRevision?: number,
  ): Promise<readonly ChronicleEvent[]>

  archive(
    chronicleId: string,
    eventId: string,
    expectedRevision?: number,
  ): Promise<ChronicleEvent | null>
  restore(
    chronicleId: string,
    eventId: string,
    expectedRevision?: number,
  ): Promise<ChronicleEvent | null>
}
