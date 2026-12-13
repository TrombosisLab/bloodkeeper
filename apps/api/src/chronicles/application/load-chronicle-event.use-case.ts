import { ChronicleEventPermissionError } from './chronicle-event-permission'
import {
  Inject,
  Injectable,
} from '@nestjs/common'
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
export class LoadChronicleEventUseCase {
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
    eventId: string,
  ): Promise<ChronicleEvent | null> {
    const membership = await this.participants.findActiveMembership(chronicleId, actorUserId)
    if (membership === null) throw new ChronicleEventPermissionError()
    if (membership.role === 'narrator') return this.events.findById(chronicleId, eventId)
    return this.events.findVisibleById(chronicleId, eventId, actorUserId)
  }
}
