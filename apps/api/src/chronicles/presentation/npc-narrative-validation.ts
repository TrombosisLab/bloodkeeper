import { BadRequestException } from '@nestjs/common'

export const npcNarrativeFields = [
  'personality', 'valuesPrinciples', 'knownInformation', 'falseBeliefs', 'unknownInformation',
  'ambition', 'currentDesire', 'deeperMotivation', 'internalConflict', 'interests', 'hiddenInterests',
  'fears', 'loyalties', 'personalLimits', 'vulnerabilities', 'currentPlan', 'nextMove', 'actionConditions',
  'threatResponse', 'speakingStyle', 'mannerisms', 'attitudeToPlayers', 'canOffer', 'asksInReturn',
] as const

export const organizationPublicFields = [
  'publicObjective', 'ideologyPrinciples', 'publicLeadership', 'areasOfInfluence',
] as const

export const organizationNarrativeFields = [
  'trueObjective', 'motivations', 'hiddenInterests', 'longTermAmbitions', 'currentPriorities',
  'internalConflicts', 'resourcesAndCapabilities', 'operationsInProgress', 'perceivedThreats',
  'vulnerabilities', 'nextMoves', 'projectedConsequences',
] as const

const record = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

function validateOrganizationDossier(value: unknown): void {
  if (!record(value)) throw new BadRequestException({ code: 'INVALID_ORGANIZATION_NARRATIVE_DOSSIER' })
  if (Object.keys(value).some((key) => !['publicProfile', 'narrative', 'sharedFields'].includes(key))) {
    throw new BadRequestException({ code: 'INVALID_ORGANIZATION_NARRATIVE_DOSSIER' })
  }
  for (const [section, allowed] of [
    ['publicProfile', organizationPublicFields],
    ['narrative', organizationNarrativeFields],
  ] as const) {
    const entries = value[section]
    if (entries === undefined) continue
    if (!record(entries) || Object.keys(entries).some((key) => !(allowed as readonly string[]).includes(key))) {
      throw new BadRequestException({ code: 'INVALID_ORGANIZATION_NARRATIVE_DOSSIER', section })
    }
    for (const [key, entry] of Object.entries(entries)) {
      if (entry !== null && (typeof entry !== 'string' || entry.length > 5000)) {
        throw new BadRequestException({ code: 'INVALID_ORGANIZATION_NARRATIVE_DOSSIER', field: `${section}.${key}` })
      }
    }
  }
  const sharedFields = value.sharedFields
  if (sharedFields !== undefined && (!Array.isArray(sharedFields) || sharedFields.length > organizationPublicFields.length ||
      sharedFields.some((field) => typeof field !== 'string' || !(organizationPublicFields as readonly string[]).includes(field)) ||
      new Set(sharedFields).size !== sharedFields.length)) {
    throw new BadRequestException({ code: 'INVALID_ORGANIZATION_NARRATIVE_DOSSIER', field: 'sharedFields' })
  }
}

export function validateNpcNarrativeMetadata(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value
  const metadata = value as Record<string, unknown>
  if (metadata.organizationDossier !== undefined) validateOrganizationDossier(metadata.organizationDossier)
  const dossier = metadata.npcDossier
  if (!dossier || typeof dossier !== 'object' || Array.isArray(dossier)) return value
  const profile = dossier as Record<string, unknown>
  const narrative = profile.narrative
  if (narrative === undefined) return value
  if (!narrative || typeof narrative !== 'object' || Array.isArray(narrative)) throw new BadRequestException({ code: 'INVALID_NPC_NARRATIVE_PROFILE' })
  const fields = narrative as Record<string, unknown>
  if (Object.keys(fields).some((key) => !(npcNarrativeFields as readonly string[]).includes(key))) throw new BadRequestException({ code: 'INVALID_NPC_NARRATIVE_PROFILE' })
  for (const key of npcNarrativeFields) {
    const entry = fields[key]
    if (entry !== undefined && entry !== null && (typeof entry !== 'string' || entry.length > 5000)) throw new BadRequestException({ code: 'INVALID_NPC_NARRATIVE_PROFILE', field: key })
  }
  return value
}

export function organizationPublicProfile(value: unknown): Record<string, string> {
  if (!record(value) || !record(value.organizationDossier)) return {}
  const dossier = value.organizationDossier
  const publicProfile = record(dossier.publicProfile) ? dossier.publicProfile : {}
  const sharedFields = Array.isArray(dossier.sharedFields) ? dossier.sharedFields : []
  const result: Record<string, string> = {}
  for (const key of sharedFields) {
    if (typeof key === 'string' && (organizationPublicFields as readonly string[]).includes(key)) {
      const text = publicProfile[key]
      if (typeof text === 'string' && text.trim()) result[key] = text
    }
  }
  return result
}
