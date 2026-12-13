export type ChronicleEventStatus =
  | 'active'
  | 'archived'

export type ChronicleEventVisibility =
  | 'narrator_only'
  | 'chronicle_participants'
  | 'selected_players'

export interface ChronicleEventRelations {
  readonly characterIds: readonly string[]
  readonly npcIds: readonly string[]
  readonly locationIds: readonly string[]
  readonly resourceIds: readonly string[]
  readonly storyIds: readonly string[]
  readonly sessionIds: readonly string[]
  readonly sceneIds: readonly string[]
}

export interface ChronicleEvent {
  readonly id: string
  readonly chronicleId: string
  readonly title: string
  readonly description: string | null
  readonly narratorNotes: string | null
  readonly narrativeTimeLabel: string | null
  readonly realDate: Date | null
  readonly timelineOrder: number
  readonly timelineRevision: number | null
  readonly revision: number
  readonly visibility: ChronicleEventVisibility
  readonly audienceUserIds: readonly string[]
  readonly status: ChronicleEventStatus
  readonly createdAt: Date
  readonly updatedAt: Date
}

export interface CreateChronicleEventData {
  readonly chronicleId: string
  readonly title: string
  readonly description: string | null
  readonly narratorNotes: string | null
  readonly narrativeTimeLabel: string | null
  readonly realDate: Date | null
  readonly visibility?: ChronicleEventVisibility
  readonly audienceUserIds?: readonly string[]
}

export interface UpdateChronicleEventData {
  readonly chronicleId: string
  readonly eventId: string
  readonly expectedRevision?: number
  readonly title?: string
  readonly description?: string | null
  readonly narratorNotes?: string | null
  readonly narrativeTimeLabel?: string | null
  readonly realDate?: Date | null
  readonly visibility?: ChronicleEventVisibility
  readonly audienceUserIds?: readonly string[]
}

export interface ReorderChronicleEventsData {
  readonly chronicleId: string
  readonly eventIds: readonly string[]
  readonly expectedTimelineRevision?: number
}
