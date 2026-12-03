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

export const locationPublicFields = ['knownHistory', 'notableFeatures', 'knownAccess', 'publicReputation'] as const
export const locationNarrativeFields = ['trueHistory', 'atmosphere', 'sensoryDetails', 'currentSituation', 'inhabitants', 'hiddenAreas', 'threats', 'clues', 'security', 'nextMoves'] as const
export const artifactPublicFields = ['knownAppearance', 'knownOrigin', 'knownProperties', 'currentCustody'] as const
export const artifactNarrativeFields = ['trueOrigin', 'history', 'powers', 'activationConditions', 'costsAndRisks', 'limitations', 'hiddenProperties', 'nextMoves'] as const
export const documentPublicFields = ['documentType', 'attributedAuthor', 'dateOrPeriod', 'provenance', 'apparentReliability'] as const
export const documentNarrativeFields = ['trueAuthor', 'authenticity', 'alterations', 'hiddenMeaning', 'revealedInformation', 'whoKnows', 'risks', 'nextMoves'] as const

const npcDossierFields = new Set([
  'alias', 'clan', 'generation', 'sire', 'sect', 'title', 'territory', 'domain', 'faction',
  'influence', 'resources', 'traits', 'disciplines', 'disciplineDetails', 'allies', 'rivals',
  'history', 'attributes', 'skills', 'playerVisible', 'narrative',
])
const npcVisibleFields = new Set([
  'alias', 'clan', 'generation', 'sire', 'sect', 'title', 'territory', 'domain', 'faction',
  'traits', 'disciplines', 'allies', 'rivals', 'attributes', 'skills',
])
const npcAttributes = new Set(['Fuerza', 'Destreza', 'Resistencia', 'Carisma', 'Manipulación', 'Compostura', 'Inteligencia', 'Astucia', 'Resolución'])
const npcSkills = new Set(['Atletismo', 'Pelea', 'Conducir', 'Armas de fuego', 'Sigilo', 'Supervivencia', 'Trato con animales', 'Etiqueta', 'Interpretación', 'Intimidación', 'Liderazgo', 'Perspicacia', 'Subterfugio', 'Artesanía', 'Investigación', 'Medicina', 'Ocultismo', 'Política', 'Ciencia', 'Tecnología'])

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

type SharedDossierConfig = {
  metadataKey: 'locationDossier' | 'artifactDossier' | 'documentDossier'
  publicFields: readonly string[]
  narrativeFields: readonly string[]
  code: string
}

const sharedDossierConfigs: Record<SharedDossierConfig['metadataKey'], SharedDossierConfig> = {
  locationDossier: { metadataKey: 'locationDossier', publicFields: locationPublicFields, narrativeFields: locationNarrativeFields, code: 'INVALID_LOCATION_NARRATIVE_DOSSIER' },
  artifactDossier: { metadataKey: 'artifactDossier', publicFields: artifactPublicFields, narrativeFields: artifactNarrativeFields, code: 'INVALID_ARTIFACT_NARRATIVE_DOSSIER' },
  documentDossier: { metadataKey: 'documentDossier', publicFields: documentPublicFields, narrativeFields: documentNarrativeFields, code: 'INVALID_DOCUMENT_NARRATIVE_DOSSIER' },
}

function validateSharedDossier(value: unknown, config: SharedDossierConfig): Record<string, unknown> {
  if (!record(value) || Object.keys(value).some((key) => !['publicProfile', 'narrative', 'sharedFields'].includes(key))) {
    throw new BadRequestException({ code: config.code })
  }
  for (const [section, allowed] of [['publicProfile', config.publicFields], ['narrative', config.narrativeFields]] as const) {
    const entries = value[section]
    if (entries === undefined) continue
    if (!record(entries) || Object.keys(entries).some((key) => !allowed.includes(key))) throw new BadRequestException({ code: config.code, section })
    for (const [key, entry] of Object.entries(entries)) {
      if (entry !== null && (typeof entry !== 'string' || entry.length > 5000)) throw new BadRequestException({ code: config.code, field: `${section}.${key}` })
    }
  }
  const sharedFields = value.sharedFields
  if (sharedFields !== undefined && (!Array.isArray(sharedFields) || sharedFields.length > config.publicFields.length ||
      sharedFields.some((field) => typeof field !== 'string' || !config.publicFields.includes(field)) || new Set(sharedFields).size !== sharedFields.length)) {
    throw new BadRequestException({ code: config.code, field: 'sharedFields' })
  }
  return { ...value, sharedFields: Array.isArray(sharedFields) ? sharedFields : [] }
}

function validateNpcDossier(value: unknown): void {
  if (!record(value) || Object.keys(value).some((key) => !npcDossierFields.has(key))) {
    throw new BadRequestException({ code: 'INVALID_NPC_DOSSIER' })
  }
  const dossier = value
  for (const key of ['alias', 'clan', 'generation', 'sire', 'sect', 'title', 'territory', 'domain', 'faction', 'history'] as const) {
    const text = dossier[key]
    if (text !== undefined && text !== null && (typeof text !== 'string' || text.length > 5000)) {
      throw new BadRequestException({ code: 'INVALID_NPC_DOSSIER', field: key })
    }
  }
  for (const key of ['influence', 'resources'] as const) {
    const rating = dossier[key]
    if (rating !== undefined && (!Number.isInteger(rating) || (rating as number) < 0 || (rating as number) > 5)) {
      throw new BadRequestException({ code: 'INVALID_NPC_DOSSIER', field: key })
    }
  }
  for (const key of ['traits', 'disciplines', 'allies', 'rivals'] as const) {
    const list = dossier[key]
    if (list !== undefined && (!Array.isArray(list) || list.length > 100 || list.some((item) => typeof item !== 'string' || item.length > 160))) {
      throw new BadRequestException({ code: 'INVALID_NPC_DOSSIER', field: key })
    }
  }
  for (const [field, allowed] of [['attributes', npcAttributes], ['skills', npcSkills]] as const) {
    const scores = dossier[field]
    if (scores === undefined) continue
    if (!record(scores) || Object.keys(scores).some((key) => !allowed.has(key)) ||
        Object.values(scores).some((rating) => !Number.isInteger(rating) || (rating as number) < 0 || (rating as number) > 5)) {
      throw new BadRequestException({ code: 'INVALID_NPC_DOSSIER', field })
    }
  }
  const details = dossier.disciplineDetails
  if (details !== undefined && (!Array.isArray(details) || details.length > 30 || details.some((item) => {
    if (!record(item) || Object.keys(item).some((key) => !['name', 'rating', 'powers'].includes(key))) return true
    return typeof item.name !== 'string' || item.name.length > 160 || !Number.isInteger(item.rating) ||
      (item.rating as number) < 1 || (item.rating as number) > 5 || !Array.isArray(item.powers) ||
      item.powers.length > 20 || item.powers.some((power) => typeof power !== 'string' || power.length > 240)
  }))) throw new BadRequestException({ code: 'INVALID_NPC_DOSSIER', field: 'disciplineDetails' })
  const visible = dossier.playerVisible
  if (visible !== undefined && (!Array.isArray(visible) || visible.length > npcVisibleFields.size ||
      visible.some((field) => typeof field !== 'string' || !npcVisibleFields.has(field)) || new Set(visible).size !== visible.length)) {
    throw new BadRequestException({ code: 'INVALID_NPC_DOSSIER', field: 'playerVisible' })
  }
  validateNpcNarrativeMetadata({ npcDossier: dossier })
}

export function validateLibraryResourceMetadata(kind: string, value: unknown): Record<string, unknown> {
  if (value === undefined || value === null) return {}
  if (!record(value)) throw new BadRequestException({ code: 'INVALID_LIBRARY_RESOURCE_METADATA' })
  if (kind === 'npc') {
    if (Object.keys(value).some((key) => key !== 'npcDossier')) throw new BadRequestException({ code: 'INVALID_NPC_DOSSIER' })
    if (value.npcDossier !== undefined) validateNpcDossier(value.npcDossier)
    return { ...value, ...(value.npcDossier ? { npcDossier: { ...(value.npcDossier as Record<string, unknown>), playerVisible: Array.isArray((value.npcDossier as Record<string, unknown>).playerVisible) ? (value.npcDossier as Record<string, unknown>).playerVisible : [] } } : {}) }
  }
  if (kind === 'organization') {
    if (Object.keys(value).some((key) => key !== 'organizationDossier')) throw new BadRequestException({ code: 'INVALID_ORGANIZATION_NARRATIVE_DOSSIER' })
    if (value.organizationDossier !== undefined) validateOrganizationDossier(value.organizationDossier)
    if (value.organizationDossier && record(value.organizationDossier)) {
      const dossier = value.organizationDossier
      return { ...value, organizationDossier: { ...dossier, sharedFields: Array.isArray(dossier.sharedFields) ? dossier.sharedFields : [] } }
    }
    return { ...value }
  }
  if (kind === 'location') {
    if (Object.keys(value).some((key) => !['parentLocationId', 'locationDossier'].includes(key))) throw new BadRequestException({ code: 'INVALID_LOCATION_METADATA' })
    const parentId = value.parentLocationId
    if (parentId !== undefined && parentId !== null && (typeof parentId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(parentId))) {
      throw new BadRequestException({ code: 'INVALID_LOCATION_METADATA', field: 'parentLocationId' })
    }
    return { ...value, ...(value.locationDossier === undefined ? {} : { locationDossier: validateSharedDossier(value.locationDossier, sharedDossierConfigs.locationDossier) }) }
  }
  if (kind === 'artifact' || kind === 'document') {
    const metadataKey = kind === 'artifact' ? 'artifactDossier' : 'documentDossier'
    if (Object.keys(value).some((key) => key !== metadataKey)) throw new BadRequestException({ code: 'INVALID_LIBRARY_RESOURCE_METADATA', kind })
    const config = sharedDossierConfigs[metadataKey]
    return { ...value, ...(value[metadataKey] === undefined ? {} : { [metadataKey]: validateSharedDossier(value[metadataKey], config) }) }
  }
  throw new BadRequestException({ code: 'INVALID_LIBRARY_RESOURCE_KIND' })
}

export function validateNpcNarrativeMetadata(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value
  const metadata = value as Record<string, unknown>
  if (metadata.organizationDossier !== undefined) validateOrganizationDossier(metadata.organizationDossier)
  for (const config of Object.values(sharedDossierConfigs)) if (metadata[config.metadataKey] !== undefined) validateSharedDossier(metadata[config.metadataKey], config)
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

export function resourcePublicProfile(kind: string, value: unknown): Record<string, string> {
  if (kind === 'organization') return organizationPublicProfile(value)
  const config = kind === 'location' ? sharedDossierConfigs.locationDossier : kind === 'artifact' ? sharedDossierConfigs.artifactDossier : kind === 'document' ? sharedDossierConfigs.documentDossier : null
  if (!config || !record(value) || !record(value[config.metadataKey])) return {}
  const dossier = value[config.metadataKey] as Record<string, unknown>
  const publicProfile = record(dossier.publicProfile) ? dossier.publicProfile : {}
  const sharedFields = Array.isArray(dossier.sharedFields) ? dossier.sharedFields : []
  const result: Record<string, string> = {}
  for (const key of sharedFields) {
    if (typeof key === 'string' && config.publicFields.includes(key)) {
      const text = publicProfile[key]
      if (typeof text === 'string' && text.trim()) result[key] = text
    }
  }
  return result
}
