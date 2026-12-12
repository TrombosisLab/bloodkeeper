export type ChronicleStoryStatus =
  | 'planned'
  | 'active'
  | 'completed'
  | 'archived'

export type ChronicleStoryType =
  | 'main_arc'
  | 'secondary_arc'
  | 'personal_arc'

export type ChronicleStoryVisibility =
  | 'narrator_only'
  | 'chronicle_participants'
  | 'selected_players'

export type ChronicleStoryMilestoneKey =
  | 'hook'
  | 'first_turn'
  | 'revelation'
  | 'climax'
  | 'resolution'

export type ChronicleStoryMilestoneStatus = 'planned' | 'achieved' | 'discarded' | 'modified'

export type ChronicleStoryGuideCardKind =
  | 'clue'
  | 'npc'
  | 'location'
  | 'document'
  | 'event'
  | 'decision'
  | 'outcome'

export type ChronicleStoryGuideCardState =
  | 'hidden'
  | 'discovered'
  | 'resolved'

export type ChronicleKnowledgeClassification = 'confirmed' | 'false' | 'rumor' | 'hypothesis'

export type ChronicleStoryGuideKnowledgeReferenceKind =
  | 'character'
  | 'npc'
  | 'location'
  | 'event'
  | 'story'
  | 'session'
  | 'scene'

export interface ChronicleStoryGuideKnowledgeReference {
  readonly kind: ChronicleStoryGuideKnowledgeReferenceKind
  readonly id: string
}

export interface ChronicleStoryGuideKnowledge {
  readonly classification?: ChronicleKnowledgeClassification
  readonly whoKnows?: string
  readonly knownBy?: readonly { readonly kind: 'character' | 'npc'; readonly id: string; readonly state: 'knows' | 'suspects' | 'misled' | 'unaware' }[]
  readonly references?: readonly ChronicleStoryGuideKnowledgeReference[]
}

export type ChronicleStoryGuideConnectionColor =
  | 'rose'
  | 'gold'
  | 'blue'
  | 'green'

export interface ChronicleStoryGuideCard {
  readonly id: string
  readonly storyLinks?: readonly { readonly id: string; readonly storyId: string; readonly cardId?: string; readonly label: string }[]
  readonly resourceIds?: readonly string[]
  readonly pageId?: string
  readonly appearances?: readonly { readonly pageId: string; readonly sourcePageId: string; readonly x: number; readonly y: number }[]
  readonly knowledge?: ChronicleStoryGuideKnowledge
  readonly kind: ChronicleStoryGuideCardKind
  readonly state: ChronicleStoryGuideCardState
  readonly title: string
  readonly summary: string
  readonly narratorNote: string
  readonly x: number
  readonly y: number
}

export interface ChronicleStoryGuideConnection {
  readonly id: string
  readonly from: string
  readonly to: string
  readonly label: string
  readonly color: ChronicleStoryGuideConnectionColor
}

export interface ChronicleStoryGuide {
  readonly pages?: readonly { readonly id: string; readonly title: string }[]
  readonly cards: readonly ChronicleStoryGuideCard[]
  readonly connections: readonly ChronicleStoryGuideConnection[]
}

export interface ChronicleStoryMilestoneDefinition {
  readonly key: ChronicleStoryMilestoneKey
  readonly label: string
  readonly sortOrder: number
}

export interface ChronicleStoryMilestoneSnapshot {
  readonly id: string
  readonly storyId: string
  readonly chronicleId: string
  readonly key: ChronicleStoryMilestoneKey
  readonly sortOrder: number
  readonly note: string | null
  readonly status: ChronicleStoryMilestoneStatus
  readonly completedAt: Date | null
  readonly completedById: string | null
  readonly revision: number
  readonly createdAt: Date
  readonly updatedAt: Date
}

export interface ChronicleStoryReminderSnapshot {
  readonly id: string
  readonly storyId: string
  readonly chronicleId: string
  readonly text: string
  readonly sortOrder: number
  readonly resolvedAt: Date | null
  readonly revision: number
  readonly createdAt: Date
  readonly updatedAt: Date
}

export interface ChronicleStorySessionSnapshot {
  readonly id: string
  readonly sessionNumber: number | null
  readonly title: string | null
  readonly realDate: Date | null
  readonly status: string
  readonly progressNotes: string | null
  readonly scenes?: readonly { readonly id: string; readonly title: string; readonly sortOrder: number; readonly status: string }[]
}

export interface ChronicleStoryEventSnapshot {
  readonly id: string
  readonly title: string
  readonly status: string
  readonly narrativeTimeLabel: string | null
  readonly realDate: Date | null
  readonly timelineOrder: number
}

export interface ChronicleStoryCharacterSnapshot {
  readonly id: string
}

export type ChronicleStoryNarrativeParticipantKind = 'character' | 'npc' | 'organization'

export interface ChronicleStoryNarrativeParticipant {
  readonly kind: ChronicleStoryNarrativeParticipantKind
  readonly id: string
  readonly role: string | null
  readonly objective: string | null
  readonly motivation: string | null
  readonly hiddenInterest: string | null
  readonly knownInformation: string | null
  readonly hiddenInformation: string | null
  readonly willingness: string | null
  readonly participationStatus: string | null
}

export interface ChronicleStoryNarrativeContext {
  readonly apparentObjective: string | null
  readonly hiddenTruth: string | null
  readonly conflictOrigin: string | null
  readonly conflictMotivation: string | null
  readonly opposingInterests: string | null
  readonly hiddenIntentions: string | null
  readonly beneficiaries: string | null
  readonly atRisk: string | null
  readonly inactionConsequences: string | null
  readonly pendingRevelations: string | null
  readonly resolutionConditions: string | null
  readonly currentState: string | null
  readonly plannedNextMoves: string | null
  readonly confirmedConsequences: string | null
  readonly participants: readonly ChronicleStoryNarrativeParticipant[]
}

export interface ChronicleStoryNpcSnapshot {
  readonly id: string
  readonly name: string
  readonly status: string
  readonly category: string | null
  readonly narrativeRole: string | null
}

export interface ChronicleStoryLocationSnapshot {
  readonly id: string
  readonly name: string
  readonly status: string
  readonly category: string | null
  readonly parentLocationId: string | null
}

export type ChronicleStoryClosureExclusionReason =
  | 'no_eligible_attendance'

export interface ChronicleStoryCompletionSnapshot {
  readonly operationId: string
  readonly eligibleCount: number
  readonly grantedCount: number
  readonly skippedCount: number
  readonly completedAt: Date
}

export interface ChronicleStoryClosureSnapshot {
  readonly hasEligibleSession: boolean
  readonly hasPreparationSession: boolean
  readonly eligibleCharacterCount: number
  readonly excludedCharacters: readonly {
    readonly characterId: string
    readonly reason: ChronicleStoryClosureExclusionReason
  }[]
  readonly completion: ChronicleStoryCompletionSnapshot | null
}

export interface ChronicleStorySnapshot {
  readonly id: string
  readonly chronicleId: string
  readonly createdById: string
  readonly title: string
  readonly type: ChronicleStoryType
  readonly premise: string | null
  readonly stakes: string | null
  readonly resolution: string | null
  readonly narratorNotes: string | null
  readonly narratorGuide: ChronicleStoryGuide | null
  readonly narrativeContext: ChronicleStoryNarrativeContext | null
  readonly sharedSummary: string | null
  readonly visibility: ChronicleStoryVisibility
  readonly audienceUserIds: readonly string[]
  readonly status: ChronicleStoryStatus
  readonly sortOrder: number
  readonly revision: number
  readonly startedAt: Date | null
  readonly completedAt: Date | null
  readonly archivedAt: Date | null
  readonly createdAt: Date
  readonly updatedAt: Date
  readonly milestones: readonly ChronicleStoryMilestoneSnapshot[]
  readonly reminders: readonly ChronicleStoryReminderSnapshot[]
  readonly sessions: readonly ChronicleStorySessionSnapshot[]
  readonly events: readonly ChronicleStoryEventSnapshot[]
  readonly characters: readonly ChronicleStoryCharacterSnapshot[]
  readonly npcs: readonly ChronicleStoryNpcSnapshot[]
  readonly locations: readonly ChronicleStoryLocationSnapshot[]
  readonly organizations?: readonly { readonly id: string; readonly name: string; readonly status: string }[]
  readonly closure: ChronicleStoryClosureSnapshot
}

export interface ChronicleStoryListQuery {
  readonly limit: number
  readonly offset: number
  readonly status?: ChronicleStoryStatus
  readonly title?: string
}

export interface CreateChronicleStoryData {
  readonly chronicleId: string
  readonly createdById: string
  readonly title: string
  readonly type: ChronicleStoryType
  readonly premise: string | null
  readonly stakes: string | null
  readonly narratorNotes: string | null
  readonly narrativeContext?: ChronicleStoryNarrativeContext | null
  readonly sharedSummary: string | null
  readonly visibility: ChronicleStoryVisibility
  readonly audienceUserIds: readonly string[]
}

export interface UpdateChronicleStoryData {
  readonly chronicleId: string
  readonly storyId: string
  readonly expectedRevision: number
  readonly title?: string
  readonly type?: ChronicleStoryType
  readonly premise?: string | null
  readonly stakes?: string | null
  readonly narratorNotes?: string | null
  readonly narratorGuide?: ChronicleStoryGuide
  readonly narrativeContext?: ChronicleStoryNarrativeContext | null
  readonly sharedSummary?: string | null
  readonly visibility?: ChronicleStoryVisibility
  readonly audienceUserIds?: readonly string[]
}

export interface TransitionChronicleStoryData {
  readonly chronicleId: string
  readonly storyId: string
  readonly expectedRevision: number
  readonly to: 'active' | 'archived'
}

export interface UpdateChronicleStoryMilestoneData {
  readonly chronicleId: string
  readonly storyId: string
  readonly key: ChronicleStoryMilestoneKey
  readonly expectedRevision: number
  readonly actorUserId: string
  readonly completed?: boolean
  readonly status?: ChronicleStoryMilestoneStatus
  readonly note?: string | null
}

export interface CreateChronicleStoryReminderData {
  readonly chronicleId: string
  readonly storyId: string
  readonly expectedRevision: number
  readonly text: string
}

export interface UpdateChronicleStoryReminderData {
  readonly chronicleId: string
  readonly storyId: string
  readonly reminderId: string
  readonly expectedRevision: number
  readonly text?: string
  readonly resolved?: boolean
}

export interface RemoveChronicleStoryReminderData {
  readonly chronicleId: string
  readonly storyId: string
  readonly reminderId: string
  readonly expectedRevision: number
}

export interface ReplaceChronicleStoryContextData {
  readonly actorUserId: string
  readonly chronicleId: string
  readonly storyId: string
  readonly expectedRevision: number
  readonly sessionIds: readonly string[]
  readonly eventIds: readonly string[]
  readonly characterIds: readonly string[]
  readonly npcIds: readonly string[]
  readonly locationIds: readonly string[]
  readonly organizationIds?: readonly string[]
}

export interface UpdateChronicleStorySessionProgressData {
  readonly chronicleId: string
  readonly storyId: string
  readonly sessionId: string
  readonly expectedRevision: number
  readonly progressNotes: string | null
}

export interface CompleteChronicleStoryData {
  readonly chronicleId: string
  readonly storyId: string
  readonly actorUserId: string
  readonly expectedRevision: number
  readonly operationId: string
  readonly resolution: string
}
