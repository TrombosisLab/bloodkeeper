import { BadRequestException } from '@nestjs/common'

export const npcNarrativeFields = [
  'ambition', 'currentDesire', 'deeperMotivation', 'internalConflict', 'interests', 'hiddenInterests',
  'fears', 'loyalties', 'personalLimits', 'vulnerabilities', 'currentPlan', 'nextMove', 'actionConditions',
  'threatResponse', 'speakingStyle', 'mannerisms', 'attitudeToPlayers', 'canOffer', 'asksInReturn',
] as const

export function validateNpcNarrativeMetadata(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value
  const metadata = value as Record<string, unknown>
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
