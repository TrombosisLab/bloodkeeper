import { ChronicleEventPermissionError } from './chronicle-event-permission'
import {
  Inject,
  Injectable,
} from '@nestjs/common'

import type {
  OffsetPage,
  OffsetPaginationQuery,
} from '../../common/offset-pagination'

import {
  CHRONICLE_EVENT_REPOSITORY,
} from './chronicle-event.repository'

import {
  CHRONICLE_PARTICIPANT_REPOSITORY,
} from './chronicle-participant.repository'

import type {
  ChronicleEventRepository,
} from './chronicle-event.repository'

import type {
  ChronicleParticipantRepository,
} from './chronicle-participant.repository'

import type {
  ChronicleEvent,
} from '../domain/chronicle-event.types'

@Injectable()
export class ListChronicleEventsUseCase {
  constructor(
    @Inject(CHRONICLE_EVENT_REPOSITORY)
    private readonly events:
      ChronicleEventRepository,
    @Inject(CHRONICLE_PARTICIPANT_REPOSITORY)
    private readonly participants:
      ChronicleParticipantRepository,
  ) {}

  async execute(
    actorUserId: string,
    chronicleId: string,
    query: OffsetPaginationQuery,
  ): Promise<OffsetPage<ChronicleEvent>> {
    const membership = await this.participants.findActiveMembership(chronicleId, actorUserId)
    if (membership === null) throw new ChronicleEventPermissionError()
    if (membership.role === 'narrator') return this.events.listByChronicleId(chronicleId, query)
    return this.events.listVisibleByChronicleId(chronicleId, actorUserId, query)
  }
}
