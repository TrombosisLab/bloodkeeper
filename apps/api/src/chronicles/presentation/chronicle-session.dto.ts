import type {
  ChronicleSession,
  CreateChronicleSessionData,
  UpdateChronicleSessionData,
} from '../domain/chronicle-session.types'

export class InvalidChronicleSessionRequestError
  extends Error {
  constructor(message: string) {
    super(message)
    this.name =
      'InvalidChronicleSessionRequestError'
  }
}

export interface ChronicleSessionResponseDto {
  readonly id: string
  readonly chronicleId: string
  readonly sessionNumber: number | null
  readonly title: string | null
  readonly realDate: string | null
  readonly status:
    | 'preparation'
    | 'completed'
    | 'archived'
  readonly summary: string | null
  readonly narratorNotes: string | null
  readonly objective: string | null
  readonly plannedSummary: string | null
  readonly narrativeContext: ChronicleSession['narrativeContext']
  readonly revision: number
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
    throw new InvalidChronicleSessionRequestError(
      'body must be an object',
    )
  }

  return value as Record<string, unknown>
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
    throw new InvalidChronicleSessionRequestError(
      field + ' must be a UUID',
    )
  }

  return value
}

function optionalText(
  value: unknown,
  field: string,
): string | null {
  if (value === null) {
    return null
  }

  if (typeof value !== 'string') {
    throw new InvalidChronicleSessionRequestError(
      field + ' must be a string or null',
    )
  }

  const trimmed = value.trim()

  return trimmed.length === 0
    ? null
    : trimmed
}

function optionalTimestamp(
  value: unknown,
  field: string,
): Date | null {
  if (value === null) {
    return null
  }

  if (
    typeof value !== 'string' ||
    Number.isNaN(Date.parse(value))
  ) {
    throw new InvalidChronicleSessionRequestError(
      field + ' must be a valid timestamp or null',
    )
  }

  return new Date(value)
}

function optionalSessionNumber(
  value: unknown,
): number | null {
  if (value === null) {
    return null
  }

  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 0
  ) {
    throw new InvalidChronicleSessionRequestError(
      'body.sessionNumber must be a non-negative integer or null',
    )
  }

  return value
}

const editableFields = [
  'sessionNumber',
  'title',
  'realDate',
  'summary',
  'narratorNotes',
  'objective',
  'plannedSummary',
  'narrativeContext',
] as const
const updateRequestFields = [...editableFields, 'expectedRevision'] as const

const sessionNarrativeFields = ['openingHook', 'startingSituation', 'plannedRevelations', 'keyConflicts', 'importantDecisions', 'possibleClosures', 'confirmedEvents', 'consequences', 'openThreads'] as const
function parseSessionNarrativeContext(value: unknown): ChronicleSession['narrativeContext'] {
  if (value === null) return null
  const input = record(value)
  if (Object.keys(input).some(key => !sessionNarrativeFields.includes(key as typeof sessionNarrativeFields[number]))) throw new InvalidChronicleSessionRequestError('body.narrativeContext contains unsupported fields')
  const parsed: Record<string, string> = {}
  for (const field of sessionNarrativeFields) {
    const text = input[field]
    if (text === undefined || text === null) continue
    if (typeof text !== 'string' || text.length > 4000) throw new InvalidChronicleSessionRequestError(`body.narrativeContext.${field} must be text up to 4000 characters`)
    if (text.trim()) parsed[field] = text.trim()
  }
  if (JSON.stringify(parsed).length > 40_000) throw new InvalidChronicleSessionRequestError('body.narrativeContext is too large')
  return Object.keys(parsed).length ? parsed as ChronicleSession['narrativeContext'] : null
}

function supportedEditableKeys(
  value: Record<string, unknown>,
  allowRevision = false,
): void {
  const allowed =
    new Set<string>(allowRevision ? updateRequestFields : editableFields)

  if (
    Object.keys(value).some(
      (key) => !allowed.has(key),
    )
  ) {
    throw new InvalidChronicleSessionRequestError(
      'body contains unsupported fields',
    )
  }
}

export function parseChronicleSessionIdParam(
  value: unknown,
): string {
  return uuid(value, 'sessionId')
}

export function parseCreateChronicleSessionRequest(
  chronicleId: string,
  body: unknown,
): CreateChronicleSessionData {
  const value = record(body)
  supportedEditableKeys(value)

  return {
    chronicleId,
    sessionNumber:
      value.sessionNumber === undefined
        ? null
        : optionalSessionNumber(
            value.sessionNumber,
          ),
    title:
      value.title === undefined
        ? null
        : optionalText(
            value.title,
            'body.title',
          ),
    realDate:
      value.realDate === undefined
        ? null
        : optionalTimestamp(
            value.realDate,
            'body.realDate',
          ),
    summary:
      value.summary === undefined
        ? null
        : optionalText(
            value.summary,
            'body.summary',
          ),
    narratorNotes:
      value.narratorNotes === undefined
        ? null
        : optionalText(
            value.narratorNotes,
            'body.narratorNotes',
          ),
    objective:
      value.objective === undefined
        ? null
        : optionalText(value.objective, 'body.objective'),
    plannedSummary:
      value.plannedSummary === undefined
        ? null
        : optionalText(value.plannedSummary, 'body.plannedSummary'),
    narrativeContext: value.narrativeContext === undefined ? null : parseSessionNarrativeContext(value.narrativeContext),
  }
}

export function parseUpdateChronicleSessionRequest(
  chronicleId: string,
  sessionId: string,
  body: unknown,
): UpdateChronicleSessionData {
  const value = record(body)
  supportedEditableKeys(value, true)

  if (Object.keys(value).filter(key => key !== 'expectedRevision').length === 0) {
    throw new InvalidChronicleSessionRequestError(
      'body must contain at least one editable field',
    )
  }

  return {
    chronicleId,
    sessionId,
    ...(value.expectedRevision === undefined ? {} : {
      expectedRevision: (() => {
        if (!Number.isInteger(value.expectedRevision) || Number(value.expectedRevision) < 1) {
          throw new InvalidChronicleSessionRequestError('body.expectedRevision must be a positive integer')
        }
        return Number(value.expectedRevision)
      })(),
    }),
    ...(value.sessionNumber === undefined
      ? {}
      : {
          sessionNumber:
            optionalSessionNumber(
              value.sessionNumber,
            ),
        }),
    ...(value.title === undefined
      ? {}
      : {
          title:
            optionalText(
              value.title,
              'body.title',
            ),
        }),
    ...(value.realDate === undefined
      ? {}
      : {
          realDate:
            optionalTimestamp(
              value.realDate,
              'body.realDate',
            ),
        }),
    ...(value.summary === undefined
      ? {}
      : {
          summary:
            optionalText(
              value.summary,
              'body.summary',
            ),
        }),
    ...(value.narratorNotes === undefined
      ? {}
      : {
          narratorNotes:
            optionalText(
              value.narratorNotes,
              'body.narratorNotes',
            ),
        }),
    ...(value.objective === undefined
      ? {}
      : { objective: optionalText(value.objective, 'body.objective') }),
    ...(value.plannedSummary === undefined
      ? {}
      : { plannedSummary: optionalText(value.plannedSummary, 'body.plannedSummary') }),
    ...(value.narrativeContext === undefined ? {} : { narrativeContext: parseSessionNarrativeContext(value.narrativeContext) }),
  }
}

export function toChronicleSessionResponse(
  session: ChronicleSession,
): ChronicleSessionResponseDto {
  return {
    id: session.id,
    chronicleId: session.chronicleId,
    sessionNumber: session.sessionNumber,
    title: session.title,
    realDate:
      session.realDate === null
        ? null
        : session.realDate.toISOString(),
    status: session.status,
    summary: session.summary,
    narratorNotes: session.narratorNotes,
    objective: session.objective,
    plannedSummary: session.plannedSummary,
    narrativeContext: session.narrativeContext,
    revision: session.revision,
    createdAt:
      session.createdAt.toISOString(),
    updatedAt:
      session.updatedAt.toISOString(),
  }
}
