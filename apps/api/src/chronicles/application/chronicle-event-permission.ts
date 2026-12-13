import type { ChronicleEventVisibility } from '../domain/chronicle-event.types'
import type {
  ChronicleParticipantRepository,
} from './chronicle-participant.repository'

export class ChronicleEventPermissionError
  extends Error {
  constructor() {
    super(
      'Active contextual Narrator membership is required',
    )
    this.name =
      'ChronicleEventPermissionError'
  }
}

export async function assertChronicleEventNarrator(
  participants: ChronicleParticipantRepository,
  actorUserId: string,
  chronicleId: string,
): Promise<void> {
  const membership =
    await participants.findActiveMembership(
      chronicleId,
      actorUserId,
    )

  if (
    membership === null ||
    membership.role !== 'narrator'
  ) {
    throw new ChronicleEventPermissionError()
  }

}
export class ChronicleEventAudienceError extends Error {
  constructor() {
    super('Chronicle event audience is invalid')
    this.name = 'ChronicleEventAudienceError'
  }
}

export async function assertChronicleEventAudience(
  participants: ChronicleParticipantRepository,
  chronicleId: string,
  visibility: ChronicleEventVisibility,
  audienceUserIds: readonly string[],
): Promise<void> {
  if (visibility !== 'selected_players') {
    if (audienceUserIds.length > 0) throw new ChronicleEventAudienceError()
    return
  }
  const activePlayers = (await participants.listByChronicleId(chronicleId))
    .filter(item => item.status === 'active' && item.role === 'player')
  const allowed = new Set(activePlayers.map(item => item.userId))
  if (!audienceUserIds.length || new Set(audienceUserIds).size !== audienceUserIds.length || audienceUserIds.some(id => !allowed.has(id))) {
    throw new ChronicleEventAudienceError()
  }
}
