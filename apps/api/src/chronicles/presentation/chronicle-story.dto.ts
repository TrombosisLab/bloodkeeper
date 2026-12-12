import {
  chronicleStoryProgress,
} from '../domain/chronicle-story.rules'
import type {
  ChronicleStoryListQuery,
  ChronicleStoryMilestoneKey,
  ChronicleStorySnapshot,
  ChronicleStoryGuide,
  ChronicleStoryGuideCard,
  ChronicleStoryGuideCardKind,
  ChronicleStoryGuideCardState,
  ChronicleStoryGuideConnection,
  ChronicleStoryGuideConnectionColor,
  ChronicleStoryGuideKnowledgeReference,
  ChronicleStoryNarrativeContext,
  ChronicleStoryNarrativeParticipant,
  ChronicleStoryStatus,
  ChronicleStoryType,
  ChronicleStoryVisibility,
} from '../domain/chronicle-story.types'
import type {
  CreateChronicleStoryCommand,
  UpdateChronicleStoryCommand,
} from '../application/chronicle-story.use-cases'

export class InvalidChronicleStoryRequestError
  extends Error {
  constructor(message: string) {
    super(message)
    this.name =
      'InvalidChronicleStoryRequestError'
  }
}

export interface ChronicleStoryResponseDto {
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
  readonly progress: {
    readonly completed: number
    readonly total: 5
    readonly percentage: number
  }
  readonly milestones: readonly {
    readonly id: string
    readonly key: ChronicleStoryMilestoneKey
    readonly sortOrder: number
    readonly note: string | null
    readonly status: 'planned' | 'achieved' | 'discarded' | 'modified'
    readonly completed: boolean
    readonly completedAt: string | null
    readonly completedById: string | null
    readonly revision: number
  }[]
  readonly reminders: readonly {
    readonly id: string
    readonly text: string
    readonly sortOrder: number
    readonly resolved: boolean
    readonly resolvedAt: string | null
    readonly revision: number
  }[]
  readonly sessions: readonly {
    readonly id: string
    readonly sessionNumber: number | null
    readonly title: string | null
    readonly realDate: string | null
    readonly status: string
    readonly progressNotes: string | null
    readonly scenes?: readonly { readonly id: string; readonly title: string; readonly sortOrder: number; readonly status: string }[]
  }[]
  readonly events: readonly {
    readonly id: string
    readonly title: string
    readonly status: string
    readonly narrativeTimeLabel: string | null
    readonly realDate: string | null
    readonly timelineOrder: number
  }[]
  readonly characters: readonly { readonly id: string }[]
  readonly npcs: readonly {
    readonly id: string
    readonly name: string
    readonly status: string
    readonly category: string | null
    readonly narrativeRole: string | null
  }[]
  readonly locations: readonly {
    readonly id: string
    readonly name: string
    readonly status: string
    readonly category: string | null
    readonly parentLocationId: string | null
  }[]
  readonly organizations?: readonly { readonly id: string; readonly name: string; readonly status: string }[]
  readonly counts: {
    readonly sessions: number
    readonly events: number
    readonly characters: number
    readonly npcs: number
    readonly locations: number
    readonly organizations?: number
  }
  readonly closure: {
    readonly hasEligibleSession: boolean
    readonly hasPreparationSession: boolean
    readonly eligibleCharacterCount: number
    readonly excludedCharacters: readonly {
      readonly characterId: string
      readonly reason: 'no_eligible_attendance'
    }[]
    readonly completion: null | {
      readonly operationId: string
      readonly eligibleCount: number
      readonly grantedCount: number
      readonly skippedCount: number
      readonly completedAt: string
    }
  }
  readonly startedAt: string | null
  readonly completedAt: string | null
  readonly archivedAt: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

function record(
  value: unknown,
): Record<string, unknown> {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value)
  ) {
    throw new InvalidChronicleStoryRequestError(
      'body must be an object',
    )
  }

  return value as Record<string, unknown>
}

function supportedKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
): void {
  const keys = new Set(allowed)
  if (
    Object.keys(value).some(
      (key) => !keys.has(key),
    )
  ) {
    throw new InvalidChronicleStoryRequestError(
      'body contains unsupported fields',
    )
  }
}

function uuid(
  value: unknown,
  field: string,
): string {
  if (
    typeof value !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new InvalidChronicleStoryRequestError(
      `${field} must be a UUID`,
    )
  }
  return value
}

function uuidArray(
  value: unknown,
  field: string,
  maximum = 200,
): readonly string[] {
  if (!Array.isArray(value) || value.length > maximum) {
    throw new InvalidChronicleStoryRequestError(
      `${field} must be an array with at most ${maximum} UUIDs`,
    )
  }
  const result = value.map((item) => uuid(item, field))
  if (new Set(result).size !== result.length) {
    throw new InvalidChronicleStoryRequestError(
      `${field} must not contain duplicates`,
    )
  }
  return result
}

function requiredText(
  value: unknown,
  field: string,
  maximum: number,
): string {
  if (typeof value !== 'string') {
    throw new InvalidChronicleStoryRequestError(
      `${field} must be a string`,
    )
  }
  const text = value.trim()
  if (
    text.length === 0 ||
    text.length > maximum
  ) {
    throw new InvalidChronicleStoryRequestError(
      `${field} must contain between 1 and ${maximum} characters`,
    )
  }
  return text
}

function optionalText(
  value: unknown,
  field: string,
  maximum: number,
): string | null {
  if (value === null) {
    return null
  }
  if (typeof value !== 'string') {
    throw new InvalidChronicleStoryRequestError(
      `${field} must be a string or null`,
    )
  }
  const text = value.trim()
  if (text.length > maximum) {
    throw new InvalidChronicleStoryRequestError(
      `${field} must not exceed ${maximum} characters`,
    )
  }
  return text.length === 0
    ? null
    : text
}

function revision(
  value: unknown,
): number {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 1
  ) {
    throw new InvalidChronicleStoryRequestError(
      'body.expectedRevision must be a positive integer',
    )
  }
  return value
}

function parseNarratorGuide(value: unknown): ChronicleStoryGuide {
  const guide = record(value)
  supportedKeys(guide, ['pages', 'cards', 'connections'])
  if (!Array.isArray(guide.cards) || guide.cards.length > 120 || !Array.isArray(guide.connections) || guide.connections.length > 240) {
    throw new InvalidChronicleStoryRequestError('narratorGuide has too many cards or connections')
  }

  const cardKinds: readonly ChronicleStoryGuideCardKind[] = ['clue', 'npc', 'location', 'document', 'event', 'decision', 'outcome']
  const cardStates: readonly ChronicleStoryGuideCardState[] = ['hidden', 'discovered', 'resolved']
  const pageIds = new Set<string>()
  let pages: { id: string; title: string }[] | undefined
  if (guide.pages !== undefined) {
    if (!Array.isArray(guide.pages) || guide.pages.length === 0 || guide.pages.length > 30) {
      throw new InvalidChronicleStoryRequestError('narratorGuide must have between 1 and 30 pages')
    }
    pages = guide.pages.map((item, index) => {
      const page = record(item)
      supportedKeys(page, ['id', 'title'])
      const id = uuid(page.id, `narratorGuide.pages[${index}].id`)
      if (pageIds.has(id)) throw new InvalidChronicleStoryRequestError('narratorGuide page IDs must be unique')
      pageIds.add(id)
      return { id, title: requiredText(page.title, `narratorGuide.pages[${index}].title`, 80) }
    })
  }
  const ids = new Set<string>()
  const cards: ChronicleStoryGuideCard[] = guide.cards.map((item, index) => {
    const card = record(item)
    supportedKeys(card, ['id', 'pageId', 'appearances', 'storyLinks', 'resourceIds', 'knowledge', 'kind', 'state', 'title', 'summary', 'narratorNote', 'x', 'y'])
    const id = uuid(card.id, `narratorGuide.cards[${index}].id`)
    if (ids.has(id)) throw new InvalidChronicleStoryRequestError('narratorGuide card IDs must be unique')
    ids.add(id)
    if (!cardKinds.includes(card.kind as ChronicleStoryGuideCardKind) || !cardStates.includes(card.state as ChronicleStoryGuideCardState)) {
      throw new InvalidChronicleStoryRequestError(`narratorGuide.cards[${index}] has an invalid kind or state`)
    }
    let knowledge: ChronicleStoryGuideCard['knowledge']
    if (card.knowledge !== undefined) {
      if (card.kind !== 'clue' && card.kind !== 'document') throw new InvalidChronicleStoryRequestError(`narratorGuide.cards[${index}] knowledge is only valid for clues and documents`)
      const profile = record(card.knowledge)
      supportedKeys(profile, ['classification', 'whoKnows', 'knownBy', 'references'])
      const classifications = ['confirmed', 'false', 'rumor', 'hypothesis'] as const
      const classification = profile.classification
      if (classification !== undefined && classification !== null && !classifications.includes(classification as typeof classifications[number])) {
        throw new InvalidChronicleStoryRequestError(`narratorGuide.cards[${index}] has an invalid knowledge classification`)
      }
      let knownBy: NonNullable<ChronicleStoryGuideCard['knowledge']>['knownBy']
      if (profile.knownBy !== undefined) {
        if (!Array.isArray(profile.knownBy) || profile.knownBy.length > 50) throw new InvalidChronicleStoryRequestError(`narratorGuide.cards[${index}].knowledge.knownBy must contain at most 50 actors`)
        const seenActors = new Set<string>()
        knownBy = profile.knownBy.map((item, actorIndex) => {
          const actor = record(item)
          supportedKeys(actor, ['kind', 'id', 'state'])
          if (actor.kind !== 'character' && actor.kind !== 'npc') throw new InvalidChronicleStoryRequestError(`narratorGuide.cards[${index}].knowledge.knownBy[${actorIndex}] has an invalid actor kind`)
          const actorId = uuid(actor.id, `narratorGuide.cards[${index}].knowledge.knownBy[${actorIndex}].id`)
          const actorKey = `${actor.kind}:${actorId}`
          if (seenActors.has(actorKey)) throw new InvalidChronicleStoryRequestError('knowledge.knownBy actor references must be unique')
          seenActors.add(actorKey)
          if (!['knows', 'suspects', 'misled', 'unaware'].includes(String(actor.state))) throw new InvalidChronicleStoryRequestError(`narratorGuide.cards[${index}].knowledge.knownBy[${actorIndex}] has an invalid knowledge state`)
          return { kind: actor.kind, id: actorId, state: actor.state as 'knows' | 'suspects' | 'misled' | 'unaware' }
        })
      }
      let references: readonly ChronicleStoryGuideKnowledgeReference[] | undefined
      if (profile.references !== undefined) {
        const referenceKinds = ['character', 'npc', 'location', 'event', 'story', 'session', 'scene'] as const
        if (!Array.isArray(profile.references) || profile.references.length > 24) {
          throw new InvalidChronicleStoryRequestError(`narratorGuide.cards[${index}].knowledge.references must contain at most 24 entities`)
        }
        const seenReferences = new Set<string>()
        references = profile.references.map((item, referenceIndex) => {
          const reference = record(item)
          supportedKeys(reference, ['kind', 'id'])
          if (!referenceKinds.includes(reference.kind as typeof referenceKinds[number])) {
            throw new InvalidChronicleStoryRequestError(`narratorGuide.cards[${index}].knowledge.references[${referenceIndex}] has an invalid entity kind`)
          }
          const referenceId = uuid(reference.id, `narratorGuide.cards[${index}].knowledge.references[${referenceIndex}].id`)
          const referenceKey = `${reference.kind}:${referenceId}`
          if (seenReferences.has(referenceKey)) throw new InvalidChronicleStoryRequestError('Duplicate knowledge entity reference')
          seenReferences.add(referenceKey)
          return { kind: reference.kind as typeof referenceKinds[number], id: referenceId }
        })
      }
      knowledge = {
        ...(classification === undefined || classification === null ? {} : { classification: classification as typeof classifications[number] }),
        ...(profile.whoKnows === undefined ? {} : { whoKnows: optionalText(profile.whoKnows, `narratorGuide.cards[${index}].knowledge.whoKnows`, 1000) ?? '' }),
        ...(knownBy === undefined ? {} : { knownBy }),
        ...(references === undefined ? {} : { references }),
      }
      if (!knowledge.classification && !knowledge.whoKnows && !knowledge.knownBy?.length && !knowledge.references?.length) knowledge = undefined
    }
    const x = card.x
    const y = card.y
    if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > 5000 || typeof y !== 'number' || !Number.isFinite(y) || y < 0 || y > 5000) {
      throw new InvalidChronicleStoryRequestError(`narratorGuide.cards[${index}] has invalid canvas coordinates`)
    }
    const pageId = card.pageId === undefined ? pages?.[0]?.id : uuid(card.pageId, 'card.pageId')
    if (pageId !== undefined && !pageIds.has(pageId)) throw new InvalidChronicleStoryRequestError('Card references an invalid page')
    let appearances: { pageId: string; sourcePageId: string; x: number; y: number }[] | undefined
    if (card.appearances !== undefined) {
      if (!Array.isArray(card.appearances) || card.appearances.length > 29 || pageId === undefined) {
        throw new InvalidChronicleStoryRequestError('Card appearances require valid pages and at most 29 entries')
      }
      const seenPages = new Set<string>([pageId])
      appearances = card.appearances.map((item) => {
        const appearance = record(item)
        supportedKeys(appearance, ['pageId', 'sourcePageId', 'x', 'y'])
        const target = uuid(appearance.pageId, 'appearance.pageId')
        const source = uuid(appearance.sourcePageId, 'appearance.sourcePageId')
        if (!pageIds.has(target) || !pageIds.has(source) || seenPages.has(target) || target === source) {
          throw new InvalidChronicleStoryRequestError('Card appearance references invalid or duplicate pages')
        }
        seenPages.add(target)
        const { x: ax, y: ay } = appearance
        if (typeof ax !== 'number' || !Number.isFinite(ax) || ax < 0 || ax > 5000 ||
          typeof ay !== 'number' || !Number.isFinite(ay) || ay < 0 || ay > 5000) {
          throw new InvalidChronicleStoryRequestError('Card appearance has invalid coordinates')
        }
        return { pageId: target, sourcePageId: source, x: ax, y: ay }
      })
      const origins = new Map(appearances.map((item) => [item.pageId, item.sourcePageId]))
      for (const appearance of appearances) {
        const visited = new Set<string>()
        let source = appearance.sourcePageId
        while (source !== pageId) {
          if (visited.has(source) || !origins.has(source)) throw new InvalidChronicleStoryRequestError('Card appearance has no valid origin')
          visited.add(source)
          source = origins.get(source)!
        }
      }
    }
    let storyLinks: ChronicleStoryGuideCard['storyLinks']
    if (card.storyLinks !== undefined) {
      if (!Array.isArray(card.storyLinks) || card.storyLinks.length > 8) throw new InvalidChronicleStoryRequestError('A card supports at most 8 story links')
      const linkIds = new Set<string>()
      const destinations = new Set<string>()
      storyLinks = card.storyLinks.map((item) => {
        const link = record(item)
        supportedKeys(link, ['id', 'storyId', 'cardId', 'label'])
        const linkId = uuid(link.id, 'storyLink.id')
        const storyId = uuid(link.storyId, 'storyLink.storyId')
        const cardId = link.cardId === undefined ? undefined : uuid(link.cardId, 'storyLink.cardId')
        const destination = `${storyId}:${cardId ?? ''}`
        if (linkIds.has(linkId) || destinations.has(destination)) throw new InvalidChronicleStoryRequestError('Duplicate story link')
        linkIds.add(linkId)
        destinations.add(destination)
        return { id: linkId, storyId, ...(cardId === undefined ? {} : { cardId }), label: optionalText(link.label, 'storyLink.label', 120) ?? '' }
      })
    }
    return {
      id,
      ...(storyLinks === undefined ? {} : { storyLinks }),
      ...(card.resourceIds === undefined ? {} : { resourceIds: uuidArray(card.resourceIds, 'resourceIds', 12) }),
      ...(pageId === undefined ? {} : { pageId }),
      ...(appearances === undefined ? {} : { appearances }),
      ...(knowledge === undefined ? {} : { knowledge }),
      kind: card.kind as ChronicleStoryGuideCardKind,
      state: card.state as ChronicleStoryGuideCardState,
      title: requiredText(card.title, `narratorGuide.cards[${index}].title`, 140),
      summary: optionalText(card.summary, `narratorGuide.cards[${index}].summary`, 1200) ?? '',
      narratorNote: optionalText(card.narratorNote, `narratorGuide.cards[${index}].narratorNote`, 4000) ?? '',
      x,
      y,
    }
  })

  const connectionIds = new Set<string>()
  const colors: readonly ChronicleStoryGuideConnectionColor[] = ['rose', 'gold', 'blue', 'green']
  const connections: ChronicleStoryGuideConnection[] = guide.connections.map((item, index) => {
    const connection = record(item)
    supportedKeys(connection, ['id', 'from', 'to', 'label', 'color'])
    const id = uuid(connection.id, `narratorGuide.connections[${index}].id`)
    if (connectionIds.has(id)) throw new InvalidChronicleStoryRequestError('narratorGuide connection IDs must be unique')
    connectionIds.add(id)
    const from = uuid(connection.from, `narratorGuide.connections[${index}].from`)
    const to = uuid(connection.to, `narratorGuide.connections[${index}].to`)
    if (!ids.has(from) || !ids.has(to) || from === to) throw new InvalidChronicleStoryRequestError(`narratorGuide.connections[${index}] references an invalid card`)
    if (!colors.includes(connection.color as ChronicleStoryGuideConnectionColor)) throw new InvalidChronicleStoryRequestError(`narratorGuide.connections[${index}] has an invalid color`)
    return {
      id,
      from,
      to,
      label: optionalText(connection.label, `narratorGuide.connections[${index}].label`, 120) ?? '',
      color: connection.color as ChronicleStoryGuideConnectionColor,
    }
  })

  return { ...(pages === undefined ? {} : { pages }), cards, connections }
}

const storyNarrativeFields = [
  'apparentObjective', 'hiddenTruth', 'conflictOrigin', 'conflictMotivation',
  'opposingInterests', 'hiddenIntentions', 'beneficiaries', 'atRisk',
  'inactionConsequences', 'pendingRevelations', 'resolutionConditions',
  'currentState', 'plannedNextMoves', 'confirmedConsequences',
] as const

const participantNarrativeFields = [
  'role', 'objective', 'motivation', 'hiddenInterest', 'knownInformation',
  'hiddenInformation', 'willingness', 'participationStatus',
] as const

function parseStoryNarrativeContext(value: unknown): ChronicleStoryNarrativeContext | null {
  if (value === null) return null
  const context = record(value)
  supportedKeys(context, [...storyNarrativeFields, 'participants'])
  const participantsInput = context.participants ?? []
  if (!Array.isArray(participantsInput) || participantsInput.length > 100) {
    throw new InvalidChronicleStoryRequestError('narrativeContext.participants must contain at most 100 entries')
  }
  const seen = new Set<string>()
  const participants: ChronicleStoryNarrativeParticipant[] = participantsInput.map((item, index) => {
    const participant = record(item)
    supportedKeys(participant, ['kind', 'id', ...participantNarrativeFields])
    if (participant.kind !== 'character' && participant.kind !== 'npc' && participant.kind !== 'organization') {
      throw new InvalidChronicleStoryRequestError(`narrativeContext.participants[${index}].kind is invalid`)
    }
    const id = uuid(participant.id, `narrativeContext.participants[${index}].id`)
    const key = `${participant.kind}:${id}`
    if (seen.has(key)) throw new InvalidChronicleStoryRequestError('narrativeContext participant entries must be unique')
    seen.add(key)
    const fields = Object.fromEntries(participantNarrativeFields.map((field) => [
      field,
      optionalText(participant[field] ?? null, `narrativeContext.participants[${index}].${field}`, 4000),
    ]))
    return { kind: participant.kind, id, ...fields } as ChronicleStoryNarrativeParticipant
  })
  const fields = Object.fromEntries(storyNarrativeFields.map((field) => [
    field,
    optionalText(context[field] ?? null, `narrativeContext.${field}`, 4000),
  ]))
  const parsed = { ...fields, participants } as unknown as ChronicleStoryNarrativeContext
  if (JSON.stringify(parsed).length > 250_000) {
    throw new InvalidChronicleStoryRequestError('narrativeContext is too large')
  }
  return parsed
}

function storyType(
  value: unknown,
): ChronicleStoryType {
  if (
    value !== 'main_arc' &&
    value !== 'secondary_arc' &&
    value !== 'personal_arc'
  ) {
    throw new InvalidChronicleStoryRequestError(
      'body.type is invalid',
    )
  }
  return value
}

function visibility(
  value: unknown,
): ChronicleStoryVisibility {
  if (
    value !== 'narrator_only' &&
    value !== 'chronicle_participants' &&
    value !== 'selected_players'
  ) {
    throw new InvalidChronicleStoryRequestError(
      'body.visibility is invalid',
    )
  }
  return value
}

export function parseChronicleStoryIdParam(
  value: unknown,
): string {
  return uuid(value, 'storyId')
}

export function parseChronicleStoryReminderIdParam(
  value: unknown,
): string {
  return uuid(value, 'reminderId')
}

export function parseChronicleStorySessionIdParam(
  value: unknown,
): string {
  return uuid(value, 'sessionId')
}

export function parseChronicleStoryMilestoneKeyParam(
  value: unknown,
): ChronicleStoryMilestoneKey {
  if (
    value !== 'hook' &&
    value !== 'first_turn' &&
    value !== 'revelation' &&
    value !== 'climax' &&
    value !== 'resolution'
  ) {
    throw new InvalidChronicleStoryRequestError(
      'milestoneKey is invalid',
    )
  }
  return value
}

export function parseChronicleStoryFilters(
  input: Record<string, unknown> | undefined,
  pagination: {
    readonly limit: number
    readonly offset: number
  },
): ChronicleStoryListQuery {
  const status = input?.status
  if (
    status !== undefined &&
    status !== 'planned' &&
    status !== 'active' &&
    status !== 'completed' &&
    status !== 'archived'
  ) {
    throw new InvalidChronicleStoryRequestError(
      'query.status is invalid',
    )
  }

  const rawTitle = input?.title
  if (
    rawTitle !== undefined &&
    typeof rawTitle !== 'string'
  ) {
    throw new InvalidChronicleStoryRequestError(
      'query.title must be a string',
    )
  }
  const title =
    typeof rawTitle === 'string'
      ? rawTitle.trim()
      : ''
  if (title.length > 160) {
    throw new InvalidChronicleStoryRequestError(
      'query.title must not exceed 160 characters',
    )
  }

  return {
    ...pagination,
    ...(status === undefined
      ? {}
      : {
          status:
            status as ChronicleStoryStatus,
        }),
    ...(title.length === 0
      ? {}
      : { title }),
  }
}

export function parseCreateChronicleStoryRequest(
  chronicleId: string,
  body: unknown,
): CreateChronicleStoryCommand {
  const value = record(body)
  supportedKeys(value, [
    'title',
    'type',
    'premise',
    'stakes',
    'narratorNotes',
    'narrativeContext',
    'sharedSummary',
    'visibility',
      'audienceUserIds',
  ])

  return {
    chronicleId,
    title: requiredText(
      value.title,
      'body.title',
      160,
    ),
    type:
      value.type === undefined
        ? 'main_arc'
        : storyType(value.type),
    premise:
      value.premise === undefined
        ? null
        : optionalText(
            value.premise,
            'body.premise',
            4000,
          ),
    stakes:
      value.stakes === undefined
        ? null
        : optionalText(
            value.stakes,
            'body.stakes',
            4000,
          ),
    narratorNotes:
      value.narratorNotes === undefined
        ? null
        : optionalText(
            value.narratorNotes,
            'body.narratorNotes',
            12000,
          ),
    ...(value.narrativeContext === undefined
      ? {}
      : { narrativeContext: parseStoryNarrativeContext(value.narrativeContext) }),
    sharedSummary:
      value.sharedSummary === undefined
        ? null
        : optionalText(
            value.sharedSummary,
            'body.sharedSummary',
            8000,
          ),
    visibility:
      value.visibility === undefined
        ? 'narrator_only'
        : visibility(value.visibility),
      audienceUserIds: value.audienceUserIds === undefined ? [] : uuidArray(value.audienceUserIds, 'body.audienceUserIds'),
  }
}

export function parseUpdateChronicleStoryRequest(
  chronicleId: string,
  storyId: string,
  body: unknown,
): UpdateChronicleStoryCommand {
  const value = record(body)
  const fields = [
    'expectedRevision',
    'title',
    'type',
    'premise',
    'stakes',
    'narratorNotes',
    'narratorGuide',
    'narrativeContext',
    'sharedSummary',
    'visibility',
      'audienceUserIds',
  ] as const
  supportedKeys(value, fields)
  if (
    Object.keys(value).every(
      (key) => key === 'expectedRevision',
    )
  ) {
    throw new InvalidChronicleStoryRequestError(
      'body must contain an editable field',
    )
  }

  return {
    chronicleId,
    storyId,
    expectedRevision:
      revision(value.expectedRevision),
    ...(value.title === undefined
      ? {}
      : {
          title: requiredText(
            value.title,
            'body.title',
            160,
          ),
        }),
    ...(value.type === undefined
      ? {}
      : { type: storyType(value.type) }),
    ...(value.premise === undefined
      ? {}
      : {
          premise: optionalText(
            value.premise,
            'body.premise',
            4000,
          ),
        }),
    ...(value.stakes === undefined
      ? {}
      : {
          stakes: optionalText(
            value.stakes,
            'body.stakes',
            4000,
          ),
        }),
    ...(value.narratorNotes === undefined
      ? {}
      : {
          narratorNotes: optionalText(
            value.narratorNotes,
            'body.narratorNotes',
            12000,
          ),
        }),
    ...(value.narratorGuide === undefined
      ? {}
      : { narratorGuide: parseNarratorGuide(value.narratorGuide) }),
    ...(value.narrativeContext === undefined
      ? {}
      : { narrativeContext: parseStoryNarrativeContext(value.narrativeContext) }),
    ...(value.sharedSummary === undefined
      ? {}
      : {
          sharedSummary: optionalText(
            value.sharedSummary,
            'body.sharedSummary',
            8000,
          ),
        }),
    ...(value.visibility === undefined
      ? {}
      : {
          visibility:
            visibility(value.visibility),
        }),
      ...(value.audienceUserIds === undefined ? {} : { audienceUserIds: uuidArray(value.audienceUserIds, 'body.audienceUserIds') }),
  }
}

export function parseStoryRevisionRequest(
  body: unknown,
): number {
  const value = record(body)
  supportedKeys(value, ['expectedRevision'])
  if (Object.keys(value).length !== 1) {
    throw new InvalidChronicleStoryRequestError(
      'body must contain only expectedRevision',
    )
  }
  return revision(value.expectedRevision)
}

export function parseCompleteChronicleStoryRequest(
  body: unknown,
): {
  readonly expectedRevision: number
  readonly operationId: string
  readonly resolution: string
  readonly confirmed: true
} {
  const value = record(body)
  supportedKeys(value, [
    'expectedRevision',
    'operationId',
    'resolution',
    'confirmed',
  ])
  if (value.confirmed !== true) {
    throw new InvalidChronicleStoryRequestError(
      'body.confirmed must be true',
    )
  }
  return {
    expectedRevision: revision(value.expectedRevision),
    operationId: uuid(value.operationId, 'body.operationId'),
    resolution: requiredText(value.resolution, 'body.resolution', 8000),
    confirmed: true,
  }
}

export function parseUpdateStoryMilestoneRequest(
  body: unknown,
): {
  readonly expectedRevision: number
  readonly completed?: boolean
  readonly status?: 'planned' | 'achieved' | 'discarded' | 'modified'
  readonly note?: string | null
} {
  const value = record(body)
  supportedKeys(value, [
    'expectedRevision',
    'completed',
    'status',
    'note',
  ])
  const statuses = ['planned', 'achieved', 'discarded', 'modified'] as const
  if (value.status !== undefined && !statuses.includes(value.status as typeof statuses[number])) {
    throw new InvalidChronicleStoryRequestError('body.status is invalid')
  }
  if (value.status !== undefined && value.completed !== undefined) {
    throw new InvalidChronicleStoryRequestError('body must contain status or completed, not both')
  }
  if (value.completed !== undefined && typeof value.completed !== 'boolean') {
    throw new InvalidChronicleStoryRequestError(
      'body.completed must be boolean',
    )
  }
  if (value.status === undefined && value.completed === undefined) throw new InvalidChronicleStoryRequestError('body must contain status or completed')
  return {
    expectedRevision:
      revision(value.expectedRevision),
    ...(value.completed === undefined ? {} : { completed: value.completed }),
    ...(value.status === undefined ? {} : { status: value.status as typeof statuses[number] }),
    ...(value.note === undefined
      ? {}
      : {
          note: optionalText(
            value.note,
            'body.note',
            2000,
          ),
        }),
  }
}

export function parseCreateStoryReminderRequest(
  body: unknown,
): {
  readonly expectedRevision: number
  readonly text: string
} {
  const value = record(body)
  supportedKeys(value, [
    'expectedRevision',
    'text',
  ])
  return {
    expectedRevision:
      revision(value.expectedRevision),
    text: requiredText(
      value.text,
      'body.text',
      500,
    ),
  }
}

export function parseUpdateStoryReminderRequest(
  body: unknown,
): {
  readonly expectedRevision: number
  readonly text?: string
  readonly resolved?: boolean
} {
  const value = record(body)
  supportedKeys(value, [
    'expectedRevision',
    'text',
    'resolved',
  ])
  if (
    value.text === undefined &&
    value.resolved === undefined
  ) {
    throw new InvalidChronicleStoryRequestError(
      'body must contain text or resolved',
    )
  }
  if (
    value.resolved !== undefined &&
    typeof value.resolved !== 'boolean'
  ) {
    throw new InvalidChronicleStoryRequestError(
      'body.resolved must be boolean',
    )
  }
  return {
    expectedRevision:
      revision(value.expectedRevision),
    ...(value.text === undefined
      ? {}
      : {
          text: requiredText(
            value.text,
            'body.text',
            500,
          ),
        }),
    ...(value.resolved === undefined
      ? {}
      : { resolved: value.resolved }),
  }
}

export function parseReplaceStoryContextRequest(
  body: unknown,
): {
  readonly expectedRevision: number
  readonly sessionIds: readonly string[]
  readonly eventIds: readonly string[]
  readonly characterIds: readonly string[]
  readonly npcIds: readonly string[]
  readonly locationIds: readonly string[]
  readonly organizationIds: readonly string[]
} {
  const value = record(body)
  supportedKeys(value, [
    'expectedRevision',
    'sessionIds',
    'eventIds',
    'characterIds',
    'npcIds',
    'locationIds',
    'organizationIds',
  ])
  return {
    expectedRevision: revision(value.expectedRevision),
    sessionIds: uuidArray(value.sessionIds, 'body.sessionIds'),
    eventIds: uuidArray(value.eventIds, 'body.eventIds'),
    characterIds: uuidArray(value.characterIds, 'body.characterIds'),
    npcIds: uuidArray(value.npcIds, 'body.npcIds'),
    locationIds: uuidArray(value.locationIds, 'body.locationIds'),
    organizationIds: value.organizationIds === undefined ? [] : uuidArray(value.organizationIds, 'body.organizationIds'),
  }
}

export function parseUpdateStorySessionProgressRequest(
  body: unknown,
): {
  readonly expectedRevision: number
  readonly progressNotes: string | null
} {
  const value = record(body)
  supportedKeys(value, ['expectedRevision', 'progressNotes'])
  return {
    expectedRevision: revision(value.expectedRevision),
    progressNotes: optionalText(
      value.progressNotes,
      'body.progressNotes',
      2000,
    ),
  }
}

export function toChronicleStoryResponse(
  story: ChronicleStorySnapshot,
): ChronicleStoryResponseDto {
  const completedKeys =
    story.milestones
      .filter(
        (milestone) =>
          milestone.completedAt !== null,
      )
      .map((milestone) => milestone.key)

  return {
    id: story.id,
    chronicleId: story.chronicleId,
    createdById: story.createdById,
    title: story.title,
    type: story.type,
    premise: story.premise,
    stakes: story.stakes,
    resolution: story.resolution,
    narratorNotes: story.narratorNotes,
    narratorGuide: story.narratorGuide,
    narrativeContext: story.narrativeContext,
    sharedSummary: story.sharedSummary,
    visibility: story.visibility,
    audienceUserIds: story.audienceUserIds,
    status: story.status,
    sortOrder: story.sortOrder,
    revision: story.revision,
    progress:
      chronicleStoryProgress(
        completedKeys,
      ),
    milestones:
      story.milestones.map(
        (milestone) => ({
          id: milestone.id,
          key: milestone.key,
          sortOrder:
            milestone.sortOrder,
          note: milestone.note,
          status: milestone.status,
          completed:
            milestone.completedAt !== null,
          completedAt:
            milestone.completedAt === null
              ? null
              : milestone.completedAt.toISOString(),
          completedById:
            milestone.completedById,
          revision: milestone.revision,
        }),
      ),
    reminders:
      story.reminders.map(
        (reminder) => ({
          id: reminder.id,
          text: reminder.text,
          sortOrder: reminder.sortOrder,
          resolved:
            reminder.resolvedAt !== null,
          resolvedAt:
            reminder.resolvedAt === null
              ? null
              : reminder.resolvedAt.toISOString(),
          revision: reminder.revision,
        }),
      ),
    sessions: story.sessions.map((session) => ({
      ...session,
      scenes: session.scenes,
      realDate: session.realDate === null
        ? null
        : session.realDate.toISOString(),
    })),
    events: story.events.map((event) => ({
      ...event,
      realDate: event.realDate === null
        ? null
        : event.realDate.toISOString(),
    })),
    characters: story.characters,
    npcs: story.npcs,
    locations: story.locations,
    organizations: story.organizations ?? [],
    counts: {
      sessions: story.sessions.length,
      events: story.events.length,
      characters: story.characters.length,
      npcs: story.npcs.length,
      locations: story.locations.length,
      organizations: (story.organizations ?? []).length,
    },
    closure: {
      ...story.closure,
      completion: story.closure.completion === null
        ? null
        : {
            ...story.closure.completion,
            completedAt: story.closure.completion.completedAt.toISOString(),
          },
    },
    startedAt:
      story.startedAt === null
        ? null
        : story.startedAt.toISOString(),
    completedAt:
      story.completedAt === null
        ? null
        : story.completedAt.toISOString(),
    archivedAt:
      story.archivedAt === null
        ? null
        : story.archivedAt.toISOString(),
    createdAt: story.createdAt.toISOString(),
    updatedAt: story.updatedAt.toISOString(),
  }
}


export interface SharedChronicleStoryResponseDto {
  readonly id: string
  readonly chronicleId: string
  readonly title: string
  readonly type: ChronicleStoryType
  readonly sharedSummary: string | null
  readonly status: ChronicleStoryStatus
  readonly progress: {
    readonly completed: number
    readonly total: 5
    readonly percentage: number
  }
  readonly milestones: readonly {
    readonly key: ChronicleStoryMilestoneKey
    readonly sortOrder: number
    readonly completed: boolean
    readonly completedAt: string | null
  }[]
  readonly sessionIds: readonly string[]
  readonly startedAt: string | null
  readonly completedAt: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

export function toSharedChronicleStoryResponse(
  story: ChronicleStorySnapshot,
): SharedChronicleStoryResponseDto {
  const completedKeys = story.milestones
    .filter((milestone) => milestone.completedAt !== null)
    .map((milestone) => milestone.key)

  return {
    id: story.id,
    chronicleId: story.chronicleId,
    title: story.title,
    type: story.type,
    sharedSummary: story.sharedSummary,
    status: story.status,
    progress: chronicleStoryProgress(completedKeys),
    milestones: story.milestones.map((milestone) => ({
      key: milestone.key,
      sortOrder: milestone.sortOrder,
      completed: milestone.completedAt !== null,
      completedAt: milestone.completedAt === null
        ? null
        : milestone.completedAt.toISOString(),
    })),
    sessionIds: story.sessions.map((session) => session.id),
    startedAt: story.startedAt === null
      ? null
      : story.startedAt.toISOString(),
    completedAt: story.completedAt === null
      ? null
      : story.completedAt.toISOString(),
    createdAt: story.createdAt.toISOString(),
    updatedAt: story.updatedAt.toISOString(),
  }
}
