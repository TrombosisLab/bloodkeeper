import { buildChronicleContext, safeExportText, EXPORT_MAX_BYTES, EXPORT_INSTRUCTIONS } from './chronicle-context-export.ts'
import type { ChronicleExportSources } from './chronicle-context-export.ts'
import type { ChronicleStoryApiSnapshot } from '../types/chronicle-story-api.types.ts'
import type { NotebookNote } from '../../notebook/types/notebook.types.ts'
import { normalizeGuidePages, guidePageCards, guidePageConnections } from './story-guide-pages.ts'
import type { GuideResource } from '../infrastructure/story-guide-resources.api.ts'
import type { BackdropState } from './chronicle-backdrop.ts'
import type { SessionWorkspaceSnapshot } from '../infrastructure/chronicle-session-workspace.api.ts'
import type { RelationSnapshot } from '../../chronicle-space/domain/relationship-map.ts'

import { synchronizeNpcBackgroundCompatibility } from '../../resources/domain/npc-dossier-mechanics.mjs'

export interface NarratorExportSources {
  resources?: readonly GuideResource[]
  resourceCatalog?: readonly { readonly id: string; readonly kind: string; readonly name: string; readonly summary: string | null; readonly status: 'active' | 'archived'; readonly createdAt: string; readonly updatedAt: string; readonly linkedToCurrentChronicle: boolean }[]
  temporaryResources?: readonly { readonly id: string; readonly kind: string; readonly label: string; readonly instances: readonly { readonly id: string; readonly state: 'IN_USE' | 'RELEASED' | 'PROMOTED'; readonly startedAt: string; readonly releasedAt?: string | null; readonly promotedAt?: string | null; readonly resource: { readonly id: string; readonly name: string; readonly summary: string | null; readonly narratorNotes: string | null; readonly metadata: unknown; readonly bindings?: readonly { readonly visibility: string; readonly audiences: readonly { readonly userId: string }[] }[] } }[] }[]
  narratorNpcs?: readonly { readonly id: string; readonly chronicleId: string; readonly kind: string; readonly name: string; readonly summary?: string | null; readonly narratorNotes?: string | null; readonly updatedAt?: string; readonly metadata?: unknown }[]
  playerCharacters?: readonly NarratorPlayerCharacterMechanics[]
  shared: ChronicleExportSources
  narratorId: string
  viewerUserId: string
  stories: readonly ChronicleStoryApiSnapshot[]
  events?: readonly {
    readonly id: string
    readonly chronicleId: string
    readonly title: string
    readonly description: string | null
    readonly narratorNotes: string | null
    readonly narrativeTimeLabel: string | null
    readonly realDate: string | null
    readonly timelineOrder: number
    readonly timelineRevision?: number | null
    readonly revision: number
    readonly visibility: string
    readonly audienceUserIds: readonly string[]
    readonly status: string
    readonly createdAt: string
    readonly updatedAt: string
    readonly relations: { readonly characterIds: readonly string[]; readonly npcIds: readonly string[]; readonly locationIds: readonly string[]; readonly resourceIds: readonly string[]; readonly organizationIds: readonly string[]; readonly artifactIds: readonly string[]; readonly documentIds: readonly string[]; readonly otherResourceIds: readonly string[]; readonly storyIds: readonly string[]; readonly sessionIds: readonly string[]; readonly sceneIds: readonly string[]; readonly revision: number }
  }[]
  notes: readonly NotebookNote[]
  backdrop?: BackdropState
  backdropRevision?: number
  sessionWorkspaces?: readonly SessionWorkspaceSnapshot[]
  privateRelationships?: RelationSnapshot
  selection?: {
    readonly scope: 'complete' | 'filtered'
    readonly includedStoryCount: number
    readonly totalStoryCount: number
    readonly includedSessionCount: number
    readonly totalSessionCount: number
    readonly includeRelatedResources: boolean
  }
}
export interface NarratorPlayerCharacterMechanics {
  readonly id: string
  readonly name: string
  readonly nature: 'human' | 'vampire'
  readonly identity: {
    readonly clanKey: string | null
    readonly generation: number | null
    readonly predatorTypeKey: string | null
    readonly ambition: string | null
    readonly desire: string | null
  }
  readonly attributes: Readonly<Record<string, number>>
  readonly skills: Readonly<Record<string, number>>
  readonly skillSpecialties: readonly { readonly skillKey: string; readonly name: string }[]
  readonly blood: unknown
  readonly damage: unknown
  readonly disciplines: readonly { readonly disciplineKey: string; readonly rating: number; readonly powerKeys: readonly string[] }[]
  readonly bloodSorceryRituals: readonly string[]
  readonly oblivionCeremonies: readonly string[]
  readonly thinBloodAlchemy: unknown
  readonly thinBloodTraits: readonly unknown[]
  readonly advantages: readonly { readonly definitionKey: string; readonly category: string; readonly rating: number }[]
  readonly humanity: unknown
}
export interface NarratorExportSelection {
  readonly storyIds: ReadonlySet<string>
  readonly sessionIds: ReadonlySet<string>
  readonly includeRelatedResources: boolean
}
export interface NarratorExportOptions { readonly includeNpcMechanics?: boolean; readonly includePlayerMechanics?: boolean }

function normalizeLegacyNarratorStories(stories: NarratorExportSources['stories']) {
  return (stories ?? []).map(story => {
    const guide = story.narratorGuide
    return {
      ...story,
      sessions: Array.isArray(story.sessions) ? story.sessions : [],
      events: Array.isArray(story.events) ? story.events : [],
      characters: Array.isArray(story.characters) ? story.characters : [],
      npcs: Array.isArray(story.npcs) ? story.npcs : [],
      locations: Array.isArray(story.locations) ? story.locations : [],
      narratorGuide: guide ? {
        ...guide,
        cards: Array.isArray(guide.cards) ? guide.cards : [],
        connections: Array.isArray(guide.connections) ? guide.connections : [],
      } : guide,
    }
  })
}

export function filterNarratorExportSources(input: NarratorExportSources, selection: NarratorExportSelection): NarratorExportSources {
  input = { ...input, stories: normalizeLegacyNarratorStories(input.stories) }
  const includedSceneIds = new Set([
    ...input.stories.flatMap(story => story.sessions
      .filter(session => selection.sessionIds.has(session.id))
      .flatMap(session => (session.scenes ?? []).map(scene => scene.id))),
    ...(input.sessionWorkspaces ?? [])
      .filter(workspace => selection.sessionIds.has(workspace.sessionId))
      .flatMap(workspace => workspace.scenes.map(scene => scene.id)),
  ])
  const stories = input.stories.filter(story => selection.storyIds.has(story.id)).map(story => {
    const includedSessions = story.sessions.filter(session => selection.sessionIds.has(session.id))
    const narratorGuide = story.narratorGuide ? {
      ...story.narratorGuide,
      cards: story.narratorGuide.cards.map(card => ({
        ...card,
        ...(!selection.includeRelatedResources ? { resourceIds: [] } : {}),
        ...(card.storyLinks ? { storyLinks: card.storyLinks.filter(link => selection.storyIds.has(link.storyId)) } : {}),
        ...(card.knowledge?.references ? { knowledge: {
          ...card.knowledge,
          references: card.knowledge.references.filter(reference =>
            reference.kind === 'story' ? selection.storyIds.has(reference.id)
              : reference.kind === 'session' ? selection.sessionIds.has(reference.id)
                : reference.kind === 'scene' ? includedSceneIds.has(reference.id)
                  : true),
        } } : {}),
      })),
    } : null
    return { ...story, sessions: includedSessions, narratorGuide }
  })
  const sharedStories = input.shared.stories.filter(story => selection.storyIds.has(story.id))
  const sharedSessions = input.shared.sessions.filter(session => selection.sessionIds.has(session.id))
  const sharedNotes = input.shared.notes.filter(note => note.sessionId === null || selection.sessionIds.has(note.sessionId))
  const isComplete = stories.length === input.stories.length && sharedSessions.length === input.shared.sessions.length && selection.includeRelatedResources
  return {
    ...input,
    selection: {
      scope: isComplete ? 'complete' : 'filtered',
      includedStoryCount: stories.length,
      totalStoryCount: input.stories.length,
      includedSessionCount: sharedSessions.length,
      totalSessionCount: input.shared.sessions.length,
      includeRelatedResources: selection.includeRelatedResources,
    },
    shared: { ...input.shared, stories: sharedStories, sessions: sharedSessions, notes: sharedNotes },
    stories,
    notes: input.notes.filter(note => note.sessionId === null || selection.sessionIds.has(note.sessionId)),
    sessionWorkspaces: (input.sessionWorkspaces ?? []).filter(workspace => selection.sessionIds.has(workspace.sessionId)),
    ...(!selection.includeRelatedResources ? { resources: [] } : {}),
  }
}

/** Player-shareable projection: accepts only the backend's shared export DTO, never narrator-private sources. */
export function buildNarratorSharedContext(input: NarratorExportSources, generatedAt = new Date().toISOString()): string {
  const shared = buildChronicleContext(input.shared, generatedAt, 'shared')
  return input.selection?.scope === 'filtered'
    ? `> EXPORTACIÓN FILTRADA: incluye ${input.selection.includedStoryCount}/${input.selection.totalStoryCount} historias y ${input.selection.includedSessionCount}/${input.selection.totalSessionCount} sesiones. La ausencia de una entidad no significa que no exista.\n\n${shared}`
    : shared
}
const title = (value: string | null | undefined) => safeExportText(value).replace(/[\r\n]+/g, ' ').trim()
const quote = (value: string | null | undefined) => (safeExportText(value).trim() || 'Sin texto registrado.').split(/\r?\n/).map(line => '> ' + line).join('\n')
const kinds: Record<string, string> = { clue: 'Pista', npc: 'PNJ', location: 'Lugar', document: 'Documento', event: 'Evento', decision: 'Decisión', outcome: 'Consecuencia' }
const states: Record<string, string> = { hidden: 'Secreto / pendiente', discovered: 'Descubierto por la coterie', resolved: 'Resuelto' }
const statuses: Record<string, string> = { planned: 'Planificada', active: 'En curso', completed: 'Completada', archived: 'Archivada' }
const milestones: Record<string, string> = { hook: 'Inicio / gancho', first_turn: 'Primer giro', revelation: 'Revelación', climax: 'Clímax', resolution: 'Resolución' }
const sessionStatuses: Record<string, string> = { preparation: 'En preparación', in_progress: 'En curso', completed: 'Completada', archived: 'Archivada' }
const resourceDossierLabels: Record<string, Record<string, string>> = {
  organization: { publicObjective:'Objetivo público', ideologyPrinciples:'Ideología y principios', publicLeadership:'Liderazgo conocido', areasOfInfluence:'Áreas de influencia', trueObjective:'Objetivo real', motivations:'Motivaciones', hiddenInterests:'Intereses ocultos', longTermAmbitions:'Ambiciones a largo plazo', currentPriorities:'Prioridades actuales', internalConflicts:'Conflictos internos', resourcesAndCapabilities:'Recursos y capacidades', operationsInProgress:'Operaciones en curso', perceivedThreats:'Amenazas percibidas', vulnerabilities:'Vulnerabilidades', nextMoves:'Próximos movimientos', projectedConsequences:'Consecuencias previstas' },
  location: { knownHistory:'Historia conocida', notableFeatures:'Rasgos destacados', knownAccess:'Accesos conocidos', publicReputation:'Reputación pública', trueHistory:'Historia real', atmosphere:'Atmósfera', sensoryDetails:'Detalles sensoriales', currentSituation:'Situación actual', inhabitants:'Habitantes', hiddenAreas:'Zonas ocultas', threats:'Amenazas', clues:'Pistas', security:'Seguridad', nextMoves:'Próximos movimientos' },
  artifact: { knownAppearance:'Aspecto conocido', knownOrigin:'Origen conocido', knownProperties:'Propiedades conocidas', currentCustody:'Custodia actual', trueOrigin:'Origen real', history:'Historia', powers:'Poderes', activationConditions:'Condiciones de activación', costsAndRisks:'Costes y riesgos', limitations:'Limitaciones', hiddenProperties:'Propiedades ocultas', nextMoves:'Próximos movimientos' },
  document: { documentType:'Tipo de documento', attributedAuthor:'Autor atribuido', dateOrPeriod:'Fecha o periodo', provenance:'Procedencia', apparentReliability:'Fiabilidad aparente', trueAuthor:'Autor real', authenticity:'Autenticidad', alterations:'Alteraciones', hiddenMeaning:'Significado oculto', revealedInformation:'Información que revela', whoKnows:'Quién lo conoce', risks:'Riesgos', nextMoves:'Próximos movimientos' },
}
const resourceDossierKeys: Record<string, string> = { organization:'organizationDossier', location:'locationDossier', artifact:'artifactDossier', document:'documentDossier' }
const storyNarrativeLabels = { apparentObjective:'Objetivo aparente', hiddenTruth:'Verdad oculta', conflictOrigin:'Origen del conflicto', conflictMotivation:'Motivación del conflicto', opposingInterests:'Intereses enfrentados', hiddenIntentions:'Intenciones ocultas', beneficiaries:'Beneficiarios', atRisk:'Perjudicados', inactionConsequences:'Consecuencias de no intervenir', pendingRevelations:'Revelaciones pendientes', resolutionConditions:'Condiciones de resolución', currentState:'Estado narrativo actual', plannedNextMoves:'Próximos movimientos previstos', confirmedConsequences:'Consecuencias confirmadas' } as const
const npcNarrativeLabels = { personality:'Personalidad', valuesPrinciples:'Valores y principios', knownInformation:'Información que conoce', falseBeliefs:'Creencias equivocadas', unknownInformation:'Información relevante que desconoce', ambition:'Ambición', currentDesire:'Deseo actual', deeperMotivation:'Motivación profunda', internalConflict:'Conflicto interno', interests:'Intereses', hiddenInterests:'Intereses ocultos', fears:'Miedos', loyalties:'Lealtades', personalLimits:'Límites personales', vulnerabilities:'Vulnerabilidades', currentPlan:'Plan actual', nextMove:'Próximo movimiento', actionConditions:'Condiciones de actuación', threatResponse:'Reacción ante amenazas', speakingStyle:'Forma de hablar', mannerisms:'Gestos y hábitos', attitudeToPlayers:'Actitud hacia los personajes', canOffer:'Qué puede ofrecer', asksInReturn:'Qué pide a cambio' } as const
const npcIdentityFields = ['alias', 'clan', 'generation', 'sire', 'sect', 'title', 'territory', 'domain', 'faction'] as const
const npcAttributeFields = ['Fuerza', 'Destreza', 'Resistencia', 'Carisma', 'Manipulación', 'Compostura', 'Inteligencia', 'Astucia', 'Resolución'] as const
const npcSkillFields = ['Atletismo', 'Pelea', 'Artesanía', 'Conducir', 'Armas de Fuego', 'Latrocinio', 'Armas Cuerpo a Cuerpo', 'Sigilo', 'Supervivencia', 'Trato con Animales', 'Etiqueta', 'Perspicacia', 'Intimidación', 'Liderazgo', 'Interpretación', 'Persuasión', 'Callejeo', 'Subterfugio', 'Academicismo', 'Consciencia', 'Finanzas', 'Investigación', 'Medicina', 'Ocultismo', 'Política', 'Ciencia', 'Tecnología'] as const
const npcCapabilityListFields = ['traits', 'disciplines'] as const
const playerAttributeFields = ['strength','dexterity','stamina','charisma','manipulation','composure','intelligence','wits','resolve'] as const
const playerSkillFields = ['athletics','brawl','craft','drive','firearms','larceny','melee','stealth','survival','animalKen','etiquette','insight','intimidation','leadership','performance','persuasion','streetwise','subterfuge','academics','awareness','finance','investigation','medicine','occult','politics','science','technology'] as const
function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}
function safeText(value: unknown, max = 5000): string | null {
  return typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : null
}
function safePlayerRatings(value: unknown, fields: readonly string[]): Record<string, number> {
  const source = asRecord(value)
  if (!source) return {}
  return Object.fromEntries(fields.flatMap(field => Number.isSafeInteger(source[field]) && (source[field] as number) >= 0 && (source[field] as number) <= 5 ? [[field, source[field] as number]] : []))
}
function safePlayerStringList(value: unknown, max = 100): string[] {
  return Array.isArray(value) ? value.slice(0, max).flatMap(item => { const text = safeText(item, 200); return text ? [text] : [] }) : []
}
function safePlayerCharacter(value: unknown): Record<string, unknown> | null {
  const source = asRecord(value)
  if (!source) return null
  const id = safeText(source.id, 100)
  const name = safeText(source.name, 200)
  if (!id || !name || (source.nature !== 'human' && source.nature !== 'vampire')) return null
  const identity = asRecord(source.identity) ?? {}
  const generation = Number.isSafeInteger(identity.generation) && (identity.generation as number) >= 1 && (identity.generation as number) <= 20 ? identity.generation as number : null
  const nullableIdentity = (field: string, max = 200) => safeText(identity[field], max)
  const specialties = Array.isArray(source.skillSpecialties) ? source.skillSpecialties.slice(0, 100).flatMap(value => {
    const item = asRecord(value); const skillKey = safeText(item?.skillKey, 80); const specialty = safeText(item?.name, 200)
    return skillKey && specialty ? [{ skillKey, name: specialty }] : []
  }) : []
  const disciplines = Array.isArray(source.disciplines) ? source.disciplines.slice(0, 50).flatMap(value => {
    const item = asRecord(value); const disciplineKey = safeText(item?.disciplineKey, 80)
    if (!disciplineKey || !Number.isSafeInteger(item?.rating) || (item!.rating as number) < 1 || (item!.rating as number) > 5) return []
    return [{ disciplineKey, rating: item!.rating as number, powerKeys: safePlayerStringList(item!.powerKeys, 30) }]
  }) : []
  const bloodSource = asRecord(source.blood)
  let blood: Record<string, unknown> | null = null
  if (bloodSource && Number.isSafeInteger(bloodSource.bloodPotency) && Number.isSafeInteger(bloodSource.hunger)) {
    const resonance = asRecord(bloodSource.resonance)
    const dyscrasia = asRecord(bloodSource.dyscrasia)
    blood = {
      bloodPotency: Math.max(0, Math.min(10, bloodSource.bloodPotency as number)),
      hunger: Math.max(0, Math.min(5, bloodSource.hunger as number)),
      resonance: resonance ? { sourceKind: safeText(resonance.sourceKind, 80), resonanceKey: safeText(resonance.resonanceKey, 100), specialAffinityKey: safeText(resonance.specialAffinityKey, 100), temperament: safeText(resonance.temperament, 100) } : null,
      dyscrasia: dyscrasia ? { key: safeText(dyscrasia.key, 100), acquisitionMode: safeText(dyscrasia.acquisitionMode, 100) } : null,
    }
  }
  const damage = asRecord(source.damage) ?? {}
  const damageTrack = (value: unknown) => {
    const track = asRecord(value) ?? {}
    return { superficial: Number.isSafeInteger(track.superficial) ? Math.max(0, Math.min(20, track.superficial as number)) : 0, aggravated: Number.isSafeInteger(track.aggravated) ? Math.max(0, Math.min(20, track.aggravated as number)) : 0 }
  }
  const alchemySource = asRecord(source.thinBloodAlchemy)
  const alchemy = alchemySource && Number.isSafeInteger(alchemySource.rating) ? { rating: Math.max(0, Math.min(5, alchemySource.rating as number)), method: safeText(alchemySource.method, 80), formulaKeys: safePlayerStringList(alchemySource.formulaKeys, 100) } : null
  const traits = Array.isArray(source.thinBloodTraits) ? source.thinBloodTraits.slice(0, 50).flatMap(value => {
    const item = asRecord(value); const definitionKey = safeText(item?.definitionKey, 100)
    if (!definitionKey) return []
    const clan = asRecord(item!.clanCurseDetails); const affinity = asRecord(item!.disciplineAffinityDetails)
    return [{ definitionKey, clanCurseDetails: clan ? { clanKey: safeText(clan.clanKey, 80) } : null, disciplineAffinityDetails: affinity ? { disciplineKey: safeText(affinity.disciplineKey, 80), powerKey: safeText(affinity.powerKey, 100) } : null }]
  }) : []
  const advantages = Array.isArray(source.advantages) ? source.advantages.slice(0, 100).flatMap(value => {
    const item = asRecord(value); const definitionKey = safeText(item?.definitionKey, 100)
    if (!definitionKey || !['merit','background','flaw'].includes(String(item?.category)) || !Number.isSafeInteger(item?.rating) || (item!.rating as number) < 0 || (item!.rating as number) > 5) return []
    return [{ definitionKey, category: item!.category as string, rating: item!.rating as number }]
  }) : []
  const humanitySource = asRecord(source.humanity) ?? {}
  const humanity = {
    value: Number.isSafeInteger(humanitySource.value) ? Math.max(0, Math.min(10, humanitySource.value as number)) : null,
    stains: Number.isSafeInteger(humanitySource.stains) ? Math.max(0, Math.min(10, humanitySource.stains as number)) : null,
    convictions: Array.isArray(humanitySource.convictions) ? humanitySource.convictions.slice(0, 20).flatMap(value => { const item = asRecord(value); const text = safeText(item?.text); return text ? [{ text }] : [] }) : [],
    touchstones: Array.isArray(humanitySource.touchstones) ? humanitySource.touchstones.slice(0, 20).flatMap(value => { const item = asRecord(value); const touchstoneName = safeText(item?.name, 200); const relationship = safeText(item?.relationship, 1000); return touchstoneName ? [{ name: touchstoneName, relationship }] : [] }) : [],
  }
  return {
    id, name, nature: source.nature,
    identity: { clanKey: nullableIdentity('clanKey', 100), generation, predatorTypeKey: nullableIdentity('predatorTypeKey', 100), ambition: nullableIdentity('ambition'), desire: nullableIdentity('desire') },
    attributes: safePlayerRatings(source.attributes, playerAttributeFields),
    skills: safePlayerRatings(source.skills, playerSkillFields),
    skillSpecialties: specialties,
    blood,
    damage: { health: damageTrack(damage.health), willpower: damageTrack(damage.willpower) },
    disciplines,
    bloodSorceryRituals: safePlayerStringList(source.bloodSorceryRituals, 100),
    oblivionCeremonies: safePlayerStringList(source.oblivionCeremonies, 100),
    thinBloodAlchemy: alchemy,
    thinBloodTraits: traits,
    advantages,
    humanity,
  }
}
function npcDossier(metadata: unknown): Record<string, unknown> {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return {}
  const source = metadata as Record<string, unknown>
  for (const key of ['npcDossier', 'deepProfile']) {
    const dossier = source[key]
    if (dossier && typeof dossier === 'object' && !Array.isArray(dossier)) return synchronizeNpcBackgroundCompatibility(dossier as Record<string, unknown>)
  }
  return synchronizeNpcBackgroundCompatibility(source)
}
const npcEditableDossierFields = ['alias', 'clan', 'generation', 'sire', 'sect', 'title', 'territory', 'domain', 'faction', 'influence', 'resources', 'traits', 'disciplines', 'disciplineDetails', 'allies', 'rivals', 'history', 'attributes', 'skills', 'nature', 'vampiricState', 'skillSpecialties', 'advantages', 'disciplineEntries', 'rituals'] as const
function npcEditableDossier(metadata: unknown): Record<string, unknown> {
  const source = npcDossier(metadata)
  return Object.fromEntries(npcEditableDossierFields.filter(field => Object.hasOwn(source, field)).map(field => [field, source[field]]))
}
function npcTextFields(source: Record<string, unknown>, fields: readonly string[]): Record<string, string> {
  return Object.fromEntries(fields.flatMap(field => {
    const value = source[field]
    return typeof value === 'string' && value.trim() && value.length <= 5000 ? [[field, value.trim()]] : []
  }))
}
function npcRatings(value: unknown, fields: readonly string[]): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const source = value as Record<string, unknown>
  return Object.fromEntries(fields.flatMap(field => {
    const rating = source[field]
    return Number.isInteger(rating) && (rating as number) >= 0 && (rating as number) <= 10 ? [[field, rating as number]] : []
  }))
}
function npcStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0 && item.length <= 240).slice(0, 100).map(item => item.trim()) : []
}
function npcCapabilities(metadata: unknown) {
  const source = npcDossier(metadata)
  const identity = npcTextFields(source, npcIdentityFields)
  const capabilities: Record<string, unknown> = {}
  for (const field of npcCapabilityListFields) {
    const values = npcStringList(source[field])
    if (values.length) capabilities[field] = values
  }
  for (const field of ['influence', 'resources'] as const) {
    const rating = source[field]
    if (Number.isInteger(rating) && (rating as number) >= 0 && (rating as number) <= 10) capabilities[field] = rating
  }
  const attributes = npcRatings(source.attributes, npcAttributeFields)
  const skills = npcRatings(source.skills, npcSkillFields)
  if (Object.keys(attributes).length) capabilities.attributes = attributes
  if (Object.keys(skills).length) capabilities.skills = skills
  if (['human', 'ghoul', 'vampire', 'thin_blood', 'other'].includes(source.nature as string)) capabilities.nature = source.nature
  if (source.vampiricState && typeof source.vampiricState === 'object' && !Array.isArray(source.vampiricState)) capabilities.vampiricState = source.vampiricState
  for (const field of ['skillSpecialties', 'advantages', 'disciplineEntries', 'rituals'] as const) {
    if (Array.isArray(source[field])) capabilities[field] = source[field]
  }
  if (Array.isArray(source.disciplineDetails)) {
    const details = source.disciplineDetails.flatMap(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return []
      const detail = item as Record<string, unknown>
      if (typeof detail.name !== 'string' || !detail.name.trim() || detail.name.length > 160 || !Number.isInteger(detail.rating) || (detail.rating as number) < 1 || (detail.rating as number) > 10) return []
      return [{ name: detail.name.trim(), rating: detail.rating as number, powers: npcStringList(detail.powers).slice(0, 20) }]
    }).slice(0, 30)
    if (details.length) capabilities.disciplineDetails = details
  }
  return { identity, capabilities }
}
function safeResourceDossier(kind: string, metadata: unknown): { publicProfile: Record<string,string>; narrative: Record<string,string>; sharedFields: string[]; parentLocationId?: string | null } | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null
  const source = metadata as Record<string, unknown>
  const key = resourceDossierKeys[kind]
  if (!key || !source[key] || typeof source[key] !== 'object' || Array.isArray(source[key])) return kind === 'location' && (typeof source.parentLocationId === 'string' || source.parentLocationId === null) ? { publicProfile:{}, narrative:{}, sharedFields:[], parentLocationId:source.parentLocationId as string | null } : null
  const dossier = source[key] as Record<string, unknown>
  const labels = resourceDossierLabels[kind]
  const publicKeys = new Set(kind === 'organization' ? ['publicObjective','ideologyPrinciples','publicLeadership','areasOfInfluence'] : kind === 'location' ? ['knownHistory','notableFeatures','knownAccess','publicReputation'] : kind === 'artifact' ? ['knownAppearance','knownOrigin','knownProperties','currentCustody'] : ['documentType','attributedAuthor','dateOrPeriod','provenance','apparentReliability'])
  const section = (value: unknown, allowed: Set<string>) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([field, text]) => allowed.has(field) && typeof text === 'string' && Boolean(text.trim()))) as Record<string,string>
  }
  const publicProfile = section(dossier.publicProfile, publicKeys)
  const narrative = section(dossier.narrative, new Set(Object.keys(labels).filter(field => !publicKeys.has(field))))
  const sharedFields = Array.isArray(dossier.sharedFields) ? dossier.sharedFields.filter((field): field is string => typeof field === 'string' && publicKeys.has(field)) : []
  return { publicProfile, narrative, sharedFields, ...(kind === 'location' && (typeof source.parentLocationId === 'string' || source.parentLocationId === null) ? { parentLocationId:source.parentLocationId as string | null } : {}) }
}
function npcNarrative(metadata: unknown): Record<string, string> {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return {}
  const value = metadata as Record<string, unknown>
  const dossier = value.npcDossier && typeof value.npcDossier === 'object' && !Array.isArray(value.npcDossier) ? value.npcDossier as Record<string, unknown> : null
  const legacy = value.deepProfile && typeof value.deepProfile === 'object' && !Array.isArray(value.deepProfile) ? value.deepProfile as Record<string, unknown> : null
  const narrative = dossier?.narrative ?? legacy?.narrative
  if (!narrative || typeof narrative !== 'object' || Array.isArray(narrative)) return {}
  const obj = narrative as Record<string, unknown>
  return Object.fromEntries(Object.keys(npcNarrativeLabels).flatMap(key => typeof obj[key] === 'string' && (obj[key] as string).trim() ? [[key, obj[key] as string]] : []))
}

export const NARRATOR_EXPORT_INSTRUCTIONS = EXPORT_INSTRUCTIONS + `
### Tratamiento del contexto privado del narrador

Este documento completo es privado y contiene secretos. El apartado Alcance del bloque compartido describe únicamente la primera parte, no el archivo completo.
Distingue tres capas: acontecimientos registrados en sesiones realizadas; planificación y posibilidades del guion; secretos y notas privadas del narrador. No presentes escenas previstas ni consecuencias posibles como hechos ocurridos.
Los estados Secreto, Descubierto y Resuelto de las tarjetas no publican su contenido ni demuestran por sí solos cuándo ocurrió un acontecimiento. Los hitos pendientes no son sucesos realizados.
GN1-P1 identifica una página y GN1-T1 una tarjeta única. Las continuaciones repiten la misma tarjeta en varias páginas, no son acontecimientos ni personajes distintos.
Los enlaces entre historias son rutas de preparación: conserva su origen, destino y significado. No demuestran que la historia de destino se haya iniciado ni que una escena haya ocurrido. Inicio del guion no identifica una tarjeta específica. Un destino no disponible no debe reconstruirse ni inventarse.
Los recursos RG son fichas originales consultadas al exportar, no copias de las tarjetas. Su descripción y nota privada aparecen una sola vez. Relacionar un recurso no prueba su aparición en una sesión ni lo publica. No reconstruyas recursos no disponibles.
Revisa coherencia y preparación usando las referencias del documento. Indica lo que falta; no inventes contenido de fichas, adjuntos ni mapas privados ausentes.
No produzcas una versión para jugadores ni reveles secretos a otros destinatarios salvo petición explícita del narrador. Si se pide una versión compartible, usa únicamente el bloque compartido y no introduzcas información privada.
Las capacidades mecánicas de personajes jugadores solo aparecen si el narrador las activa expresamente; nunca las traslades al bloque compartido.
`

export function buildNarratorContext(input: NarratorExportSources, generatedAt?: string, options: NarratorExportOptions = {}): string {
  input = { ...input, stories: normalizeLegacyNarratorStories(input.stories) }
  const includeNpcMechanics = options.includeNpcMechanics !== false
  const includePlayerMechanics = options.includePlayerMechanics === true
  if (includePlayerMechanics && !Array.isArray(input.playerCharacters)) throw new Error('Las fichas mecánicas de PJ no se han consultado; no se genera un documento parcial.')
  if (!input.viewerUserId || input.viewerUserId !== input.narratorId) throw new Error('Solo el narrador de esta crónica puede generar este documento.')
  const lines = ['# PRIVADO — CONTIENE SECRETOS DE LA CRÓNICA', '',
    'Solo para el narrador. No compartir con jugadores. Lo descargado queda fuera de los permisos de BloodKeeper.',
    'El guion es planificación: sus escenas, conexiones y consecuencias no prueban que hayan sucedido. Los estados de tarjeta no publican su contenido.', '',
    buildChronicleContext(input.shared, generatedAt, 'narrator-section'), '', '## Contexto privado del narrador', '',
    'Lo anterior es contexto compartido. Lo siguiente contiene información privada. No se consultan mapas privados ni notas privadas de otros jugadores.',
    'GN = guion; GN1-P1 = página; GN1-T1 = tarjeta única. Una tarjeta puede aparecer en varias páginas sin convertirse en otra tarjeta.', '']
  if (input.selection) lines.push(`Alcance ${input.selection.scope === 'complete' ? 'completo' : 'filtrado'}: ${input.selection.includedStoryCount}/${input.selection.totalStoryCount} historias, ${input.selection.includedSessionCount}/${input.selection.totalSessionCount} sesiones; fichas de recursos relacionados ${input.selection.includeRelatedResources ? 'incluidas' : 'omitidas'}. La ausencia de una entidad no significa que no exista.`, '')
  if (options.includeNpcMechanics === false) lines.push('Las capacidades mecánicas de PNJ se omitieron por selección.', '')
  if (includePlayerMechanics) lines.push(`Capacidades mecánicas de PJ incluidas expresamente: ${input.playerCharacters!.length}. Solo para el narrador; esta selección no afecta al archivo compartible.`, '')
  const linkedIds = [...new Set(input.stories.flatMap(story => (story.narratorGuide?.cards ?? []).flatMap(card => card.resourceIds ?? [])))]
  const resourceRefs = new Map(linkedIds.map((id, index) => [id, `RG${index + 1}`]))
  const resourceById = new Map((input.resources ?? []).map(resource => [resource.id, resource]))
  for (const [index, story] of input.stories.entries()) {
    const ref = `GN${index + 1}`
    lines.push(`### ${title(story.title)} [${ref}]`, `Estado: ${statuses[story.status] ?? title(story.status)}.`,
      'Premisa privada:', quote(story.premise), 'Qué está en juego:', quote(story.stakes),
      'Notas del narrador:', quote(story.narratorNotes), 'Resolución registrada:', quote(story.resolution))
    if (story.narrativeContext) {
      lines.push('#### Trasfondo oculto de la historia · privado')
      for (const [key, label] of Object.entries(storyNarrativeLabels)) {
        const value = story.narrativeContext[key as keyof typeof storyNarrativeLabels]
        if (value?.trim()) lines.push(`**${label}:**`, quote(value))
      }
      for (const participant of story.narrativeContext.participants ?? []) {
        lines.push(`##### Participante ${title(participant.kind)} [${title(participant.id)}]`)
        for (const [key, label] of Object.entries({ role:'Papel', objective:'Objetivo', motivation:'Motivación', hiddenInterest:'Interés oculto', knownInformation:'Información conocida', hiddenInformation:'Información ocultada', willingness:'Qué está dispuesto a hacer', participationStatus:'Estado' })) {
          const value = participant[key as keyof typeof participant]
          if (typeof value === 'string' && value.trim()) lines.push(`**${label}:**`, quote(value))
        }
      }
    }
    for (const milestone of story.milestones) lines.push(`Hito ${title(milestones[milestone.key] ?? milestone.key)} — ${{ planned: 'Planificado', achieved: 'Alcanzado', discarded: 'Descartado', modified: 'Modificado' }[milestone.status] ?? (milestone.completed ? 'Alcanzado' : 'Planificado')}; nota privada:`, quote(milestone.note))
    for (const reminder of story.reminders) lines.push(`Recordatorio — ${reminder.resolved ? 'Resuelto' : 'Pendiente'}:`, quote(reminder.text))
    for (const session of story.sessions) lines.push(`Progreso vinculado a ${title(session.title) || 'Sesión sin título'} (no implica que se haya jugado):`, quote(session.progressNotes))
    if (!story.narratorGuide) { lines.push('Sin guion visual registrado.', ''); continue }
    const guide = normalizeGuidePages(story.narratorGuide)
    const pages = guide.pages ?? []
    const pageRefs = new Map(pages.map((page, i) => [page.id, `${ref}-P${i + 1}`]))
    const cardRefs = new Map(guide.cards.map((card, i) => [card.id, `${ref}-T${i + 1}`]))
    const cards = new Map(guide.cards.map(card => [card.id, card]))
    const label = (id: string) => `${title(cards.get(id)?.title)} [${cardRefs.get(id)}]`
    for (const card of guide.cards) {
      lines.push(`#### ${label(card.id)}`, `Tipo: ${kinds[card.kind] ?? title(card.kind)}. Estado: ${states[card.state] ?? title(card.state)}.`,
        'Descripción:', quote(card.summary), 'Nota privada:', quote(card.narratorNote))
      if (card.knowledge?.classification || card.knowledge?.whoKnows?.trim() || card.knowledge?.knownBy?.length || card.knowledge?.references?.length) {
        const kind = card.knowledge.classification
        const classification = kind === 'confirmed' ? 'Hecho confirmado' : kind === 'false' ? 'Información falsa' : kind === 'rumor' ? 'Rumor' : kind === 'hypothesis' ? 'Hipótesis' : undefined
        if (classification) lines.push(`Naturaleza de la información: ${classification}.`)
        if (card.knowledge.whoKnows?.trim()) lines.push('Quién conoce esta información:', quote(card.knowledge.whoKnows))
        for (const actor of card.knowledge.knownBy ?? []) {
          const label = actor.kind === 'npc'
            ? `PNJ ${story.npcs.find((item) => item.id === actor.id)?.name ?? actor.id}`
            : `personaje ${actor.id}`
          lines.push(`Estado de conocimiento — ${label} (${actor.id}): ${{ knows: 'lo conoce', suspects: 'lo sospecha', misled: 'está desinformado', unaware: 'lo desconoce' }[actor.state]}.`)
        }
        for (const reference of card.knowledge.references ?? []) {
          let entity = 'Entidad vinculada'
          if (reference.kind === 'character') entity = 'Personaje'
          else if (reference.kind === 'npc') entity = `PNJ ${story.npcs.find((item) => item.id === reference.id)?.name ?? ''}`.trim()
          else if (reference.kind === 'location') entity = `Lugar ${story.locations.find((item) => item.id === reference.id)?.name ?? ''}`.trim()
          else if (reference.kind === 'event') entity = `Suceso ${story.events.find((item) => item.id === reference.id)?.title ?? ''}`.trim()
          else if (reference.kind === 'story') entity = `Historia ${input.stories.find((item) => item.id === reference.id && item.chronicleId === story.chronicleId)?.title ?? ''}`.trim()
          else if (reference.kind === 'session') entity = `Sesión ${story.sessions.find((item) => item.id === reference.id)?.title ?? reference.id}`.trim()
          else if (reference.kind === 'scene') entity = `Escena ${(story.sessions ?? []).flatMap((item) => item.scenes ?? []).find((item) => item.id === reference.id)?.title ?? reference.id}`.trim()
          lines.push(`Entidad relacionada — ${entity} [${reference.id}].`)
        }
        lines.push('')
      }
      for (const id of card.resourceIds ?? []) lines.push(`- Recurso relacionado: ${resourceById.has(id) ? title(resourceById.get(id)!.name) : 'Recurso no disponible'} [${resourceRefs.get(id)}]. Referencia privada, no confirma un acontecimiento.`)
      for (const link of card.storyLinks ?? []) {
        const destinationIndex = input.stories.findIndex((item) => item.id === link.storyId && item.chronicleId === story.chronicleId)
        const destination = input.stories[destinationIndex]
        let target = 'Historia no disponible'
        if (destination) {
          const destinationRef = `GN${destinationIndex + 1}`
          target = `${title(destination.title)} [${destinationRef}] · Inicio del guion`
          if (link.cardId !== undefined) {
            const targetIndex = (destination.narratorGuide?.cards ?? []).findIndex((item) => item.id === link.cardId)
            const targetCard = (destination.narratorGuide?.cards ?? [])[targetIndex]
            target = `${title(destination.title)} [${destinationRef}] · ${targetCard ? `${title(targetCard.title)} [${destinationRef}-T${targetIndex + 1}]` : 'Tarjeta no disponible'}`
          }
        }
        lines.push(`- Enlace entre historias (planificación): ${label(card.id)} → ${target}. Significado: ${title(link.label) || 'Sin significado registrado'}.`)
      }
    }
    for (const page of pages) {
      lines.push(`#### Página: ${title(page.title)} [${pageRefs.get(page.id)}]`)
      const present = guidePageCards(guide, page.id)
      if (!present.length) lines.push('Página sin tarjetas.')
      for (const card of present) {
        const appearance = card.appearances?.find(item => item.pageId === page.id)
        lines.push(`- ${label(card.id)}${appearance ? ` — continuación desde [${pageRefs.get(appearance.sourcePageId) ?? 'página no disponible'}]; misma tarjeta.` : ' — ubicación original.'}`)
      }
      const edges = guidePageConnections(guide, page.id)
      if (!edges.length) lines.push('Sin conexiones en esta página.')
      for (const edge of edges) lines.push(`- ${label(edge.from)} → ${label(edge.to)}: ${title(edge.label) || 'Sin significado registrado'}.`)
    }
    const shown = new Set(pages.flatMap(page => guidePageConnections(guide, page.id).map(edge => edge.id)))
    for (const edge of guide.connections.filter(edge => !shown.has(edge.id) && cards.has(edge.from) && cards.has(edge.to))) {
      lines.push(`- Conexión entre páginas: ${label(edge.from)} → ${label(edge.to)}: ${title(edge.label) || 'Sin significado registrado'}.`)
    }
    lines.push('')
  }
  if (!input.stories.length) lines.push('Sin historias registradas.')
  lines.push('### Fichas originales de recursos relacionados (privadas)')
  if (!linkedIds.length) lines.push('Ninguna.')
  for (const id of linkedIds) {
    const resource = resourceById.get(id)
    lines.push(`#### ${resource ? title(resource.name) : 'Recurso no disponible'} [${resourceRefs.get(id)}]`)
    if (!resource) { lines.push('No se reconstruye su contenido.'); continue }
    lines.push(`Tipo: ${title(resource.kind)}. Estado: ${title(resource.status)}. Origen: ${resource.inChronicle ? 'vinculado a la crónica' : 'biblioteca reutilizable, sin incorporación automática'}.`, 'Descripción original:', quote(resource.summary), 'Nota privada original del narrador:', quote(resource.narratorNotes))
    const dossier = safeResourceDossier(resource.kind, resource.metadata)
    if (dossier) {
      lines.push('Ficha estructurada original · privada')
      if (resource.kind === 'location' && dossier.parentLocationId) lines.push(`Ubicación superior (UUID): ${dossier.parentLocationId}.`)
      if (dossier.sharedFields.length) lines.push(`Campos públicos seleccionados para compartir: ${dossier.sharedFields.map(field => resourceDossierLabels[resource.kind]?.[field] ?? field).join(', ')}.`)
      for (const [section, values] of [['Perfil público registrado', dossier.publicProfile], ['Información privada del Narrador', dossier.narrative]] as const) {
        if (!Object.keys(values).length) continue
        lines.push(`#### ${section}`)
        for (const [field, value] of Object.entries(values)) lines.push(`**${resourceDossierLabels[resource.kind]?.[field] ?? field}:**`, quote(value))
      }
    }
  }
  lines.push('### Motivaciones e intereses de PNJ vinculados · privado')
  for (const npc of input.narratorNpcs ?? []) {
    const narrative = npcNarrative(npc.metadata)
    if (!Object.keys(narrative).length) continue
    lines.push(`#### ${title(npc.name)} [${title(npc.id)}]`)
    for (const [key, label] of Object.entries(npcNarrativeLabels)) if (narrative[key]) lines.push(`**${label}:**`, quote(narrative[key]))
  }
  if (includeNpcMechanics) {
    lines.push('### Capacidades mecánicas de PNJ · privado; no compartir con jugadores')
    for (const npc of input.narratorNpcs ?? []) {
      const profile = npcCapabilities(npc.metadata)
      if (!Object.keys(profile.identity).length && !Object.keys(profile.capabilities).length) continue
      lines.push(`#### ${title(npc.name)} [${title(npc.id)}]`)
      if (Object.keys(profile.identity).length) lines.push('**Identidad y posición:**', quote(Object.entries(profile.identity).map(([field, value]) => `${field}: ${value}`).join(' · ')))
      const capabilityLabels: Record<string, string> = { influence:'Influencia', resources:'Recursos', traits:'Rasgos', disciplines:'Disciplinas (compatibilidad)', attributes:'Atributos', skills:'Habilidades', disciplineDetails:'Disciplinas, niveles y poderes (compatibilidad)', nature:'Naturaleza', vampiricState:'Estado vampírico', skillSpecialties:'Especialidades', advantages:'Trasfondos, méritos y defectos', disciplineEntries:'Disciplinas y poderes', rituals:'Rituales, ceremonias y fórmulas' }
      for (const [field, value] of Object.entries(profile.capabilities)) {
        const rendered = field === 'disciplineDetails'
          ? (value as { name: string; rating: number; powers: string[] }[]).map(item => `${item.name} ${item.rating}/10${item.powers.length ? ` — ${item.powers.join(', ')}` : ''}`).join('\n')
          : field === 'attributes' || field === 'skills'
            ? Object.entries(value as Record<string, number>).map(([name, rating]) => `${name}: ${rating}/10`).join(' · ')
            : typeof value === 'number' ? `${value}/10`
              : Array.isArray(value) ? (value.every(item => typeof item === 'string') ? value.join(' · ') : JSON.stringify(value))
                : typeof value === 'object' && value !== null ? JSON.stringify(value)
                  : String(value)
        if (rendered) lines.push(`**${capabilityLabels[field] ?? field}:**`, quote(rendered))
      }
    }
  }
  if (includePlayerMechanics) {
    lines.push('### Capacidades mecánicas de personajes jugadores · privadas; no compartir', '')
    for (const raw of input.playerCharacters ?? []) {
      const character = safePlayerCharacter(raw) as Record<string, unknown> | null
      if (!character) continue
      const identity = character.identity as Record<string, unknown>
      lines.push(`#### ${title(character.name as string)} [${title(character.id as string)}]`, `Naturaleza: ${title(character.nature as string)}. Clan: ${title(identity.clanKey as string | null) || 'No registrado'}. Generación: ${identity.generation ?? 'No registrada'}. Tipo de depredador: ${title(identity.predatorTypeKey as string | null) || 'No registrado'}.`)
      for (const [label, value] of [['Ambición',identity.ambition],['Deseo',identity.desire]] as const) if (typeof value === 'string' && value) lines.push(`**${label}:**`, quote(value))
      const renderRatings = (value: unknown) => Object.entries((asRecord(value) ?? {})).map(([key, rating]) => `${key}: ${rating}/5`).join(' · ') || 'Sin puntuaciones registradas.'
      lines.push('**Atributos:**', quote(renderRatings(character.attributes)), '**Habilidades:**', quote(renderRatings(character.skills)))
      const specialties = character.skillSpecialties as { skillKey: string; name: string }[]
      if (specialties.length) lines.push('**Especialidades:**', quote(specialties.map(item => `${item.skillKey}: ${item.name}`).join(' · ')))
      const disciplines = character.disciplines as { disciplineKey: string; rating: number; powerKeys: string[] }[]
      if (disciplines.length) lines.push('**Disciplinas y poderes:**', quote(disciplines.map(item => `${item.disciplineKey} ${item.rating}/5${item.powerKeys.length ? ` — ${item.powerKeys.join(', ')}` : ''}`).join('\n')))
      const blood = asRecord(character.blood)
      if (blood) lines.push(`**Sangre:** Potencia ${blood.bloodPotency}; Hambre ${blood.hunger}.`)
      const damage = asRecord(character.damage) ?? {}
      for (const [label, trackName] of [['Salud','health'],['Fuerza de Voluntad','willpower']] as const) {
        const track = asRecord(damage[trackName]) ?? {}
        lines.push(`**${label}:** ${track.superficial} superficial, ${track.aggravated} agravado(s).`)
      }
      if ((character.bloodSorceryRituals as string[]).length) lines.push('**Rituales de Hechicería de Sangre:**', quote((character.bloodSorceryRituals as string[]).join(' · ')))
      if ((character.oblivionCeremonies as string[]).length) lines.push('**Ceremonias de Oblivion:**', quote((character.oblivionCeremonies as string[]).join(' · ')))
      const alchemy = asRecord(character.thinBloodAlchemy)
      if (alchemy) lines.push('**Alquimia de Sangre Débil:**', quote(`Nivel ${alchemy.rating}; método ${alchemy.method ?? 'no registrado'}; fórmulas ${(alchemy.formulaKeys as string[]).join(', ') || 'ninguna'}.`))
      if ((character.thinBloodTraits as unknown[]).length) lines.push('**Rasgos de Sangre Débil:**', quote((character.thinBloodTraits as { definitionKey: string }[]).map(item => item.definitionKey).join(' · ')))
      if ((character.advantages as unknown[]).length) lines.push('**Ventajas y defectos (detalle narrativo omitido):**', quote((character.advantages as { definitionKey: string; category: string; rating: number }[]).map(item => `${item.category}: ${item.definitionKey} ${item.rating}`).join(' · ')))
      const humanity = asRecord(character.humanity) ?? {}
      lines.push(`**Humanidad:** ${humanity.value ?? 'No registrada'}; **Manchas:** ${humanity.stains ?? 'No registradas'}.`)
      for (const conviction of humanity.convictions as { text: string }[]) lines.push('Convicción:', quote(conviction.text))
      for (const touchstone of humanity.touchstones as { name: string; relationship: string | null }[]) lines.push(`Contacto: ${title(touchstone.name)}${touchstone.relationship ? ` — ${title(touchstone.relationship)}` : ''}.`)
      lines.push('')
    }
  }
  lines.push('### Notas privadas propias del narrador')
  const ownNotes = input.notes.filter(note => note.author.id === input.viewerUserId && note.visibility === 'PRIVATE')
  if (!ownNotes.length) lines.push('Ninguna.')
  for (const [i, note] of ownNotes.entries()) lines.push(`#### ${title(note.title)} [NP${i + 1}]`, quote(note.content))
  lines.push('### Notas privadas de sesiones (incluye preparación; no confirma acontecimientos)')
  const sessionNotes = input.shared.sessions.filter(item => item.narratorNotes?.trim())
  if (!sessionNotes.length) lines.push('Ninguna.')
  for (const session of sessionNotes) lines.push(`#### ${title(session.title) || 'Sesión sin título'} — ${title(sessionStatuses[session.status] ?? session.status)}`, quote(session.narratorNotes))
  lines.push('### Preparación privada de sesiones y escenas')
  const sessionById = new Map(input.shared.sessions.map(session => [session.id, session]))
  const workspaces = input.sessionWorkspaces ?? []
  if (!workspaces.length) lines.push('No hay fichas de preparación de escenas disponibles.')
  for (const workspace of workspaces) {
    const session = sessionById.get(workspace.sessionId)
    if (!session) continue
    lines.push(`#### ${title(session.title) || 'Sesión sin título'} [${session.id}] · preparación`, `Estado de sesión: ${title(sessionStatuses[session.status] ?? session.status)}.`, 'Intención y guion de sesión (planificación salvo el campo de acontecimientos confirmados):')
    const context = session.narrativeContext
    if (!context) lines.push('Sin contexto narrativo estructurado.')
    else for (const [key, label] of Object.entries({ openingHook:'Gancho inicial', startingSituation:'Situación de partida', plannedRevelations:'Revelaciones previstas', keyConflicts:'Conflictos activos', importantDecisions:'Decisiones importantes', possibleClosures:'Posibles cierres', confirmedEvents:'Acontecimientos confirmados tras jugar', consequences:'Consecuencias', openThreads:'Cabos pendientes' })) {
      const value = context[key as keyof typeof context]
      if (value?.trim()) lines.push(`**${label}:**`, quote(value))
    }
    for (const scene of workspace.scenes) {
      lines.push(`##### Escena: ${title(scene.title)} [${scene.id}]`, `Estado operativo: ${scene.status === 'completed' ? 'marcada como realizada por el narrador' : 'pendiente; no se presume que haya ocurrido'}.`, 'Objetivo:', quote(scene.purpose), 'Fase narrativa:', quote(scene.narrativePhase))
      if (scene.narrativeContext) for (const [key, label] of Object.entries({ activationCondition:'Condición de activación', sensoryReferences:'Referencias sensoriales', interactiveElements:'Elementos interactivos', clueAvailability:'Pistas disponibles', suggestedRolls:'Tiradas sugeridas', successConsequences:'Consecuencias del éxito', failureConsequences:'Consecuencias del fallo', complications:'Complicaciones', alternativesAndTransitions:'Alternativas y transiciones' })) {
        const value = scene.narrativeContext[key as keyof typeof scene.narrativeContext]
        if (value?.trim()) lines.push(`**${label}:**`, quote(value))
      }
    }
  }
  lines.push('### Movimientos del mundo y relojes narrativos · privados')
  const moves = (input.backdrop?.notes ?? []).filter(note => note.worldMove)
  if (!moves.length) lines.push('No hay movimientos estructurados registrados.')
  for (const note of moves) {
    const move = note.worldMove!
    const actor = move.actor ? input.resources?.find(item => item.id === move.actor!.id)?.name ?? 'Actor vinculado no disponible' : 'Sin actor vinculado'
    lines.push(`#### ${title(note.title)} [${note.id}]`, `Actor: ${title(actor)}${move.actor ? ` [${move.actor.id}]` : ''}. Estado: ${{proposed:'Propuesto',planned:'Planificado',realized:'Realizado',cancelled:'Cancelado'}[move.status]}.`)
    for (const [label, value] of [['Objetivo',move.objective],['Motivación',move.motivation],['Acción prevista',move.plannedAction],['Condición de activación',move.activationCondition],['Plazo o desencadenante',move.trigger],['Consecuencias potenciales',move.potentialConsequences]] as const) if (value.trim()) lines.push(`**${label}:**`, quote(value))
    if (move.clock) lines.push(`Reloj: ${title(move.clock.label)} · ${move.clock.current}/${move.clock.total}. El avance solo refleja lo que el narrador haya actualizado.`)
  }
  lines.push('### Relaciones narrativas privadas del mapa del narrador')
  const relationMap = input.privateRelationships?.privateMap
  if (!relationMap?.connections.length) lines.push('No hay contexto narrativo de relaciones en el mapa privado del narrador.')
  else {
    const people = new Map(relationMap.cards.map(card => [card.id, card.title]))
    for (const edge of relationMap.connections) {
      const n = edge.narrative
      lines.push(`#### ${title(people.get(edge.from) ?? 'Persona no disponible')} ${edge.direction === 'both' ? '↔' : edge.direction === 'none' ? '—' : '→'} ${title(people.get(edge.to) ?? 'Persona no disponible')} [relación ${edge.id}]`, `Tipo: ${title(edge.relationType)}. Interpretación del narrador; no es una verdad universal.`)
      if (n) for (const [key, label] of Object.entries({ origin:'Origen', reason:'Motivo', currentState:'Estado actual', sharedInterests:'Intereses compartidos', conflictingInterests:'Intereses enfrentados', debtsAndFavors:'Deudas y favores', commitments:'Compromisos', dependencies:'Dependencias', sharedSecrets:'Secretos compartidos', pendingConflicts:'Conflictos pendientes', privateNotes:'Notas privadas' })) {
        const value = n[key as keyof typeof n]
        if (typeof value === 'string' && value.trim()) lines.push(`**${label}:**`, quote(value))
      }
      if (n?.trustLevel !== null && n?.trustLevel !== undefined) lines.push(`Confianza según este mapa: ${n.trustLevel}/5.`)
    }
  }
  const result = lines.join('\n')
  if (new TextEncoder().encode(result + '\n\n' + NARRATOR_EXPORT_INSTRUCTIONS).byteLength > EXPORT_MAX_BYTES) throw new Error('El documento supera 2 MiB. No se genera un archivo parcial.')
  return result
}

export function buildNarratorJson(input: NarratorExportSources, generatedAt = new Date().toISOString(), options: NarratorExportOptions = {}): string {
  input = { ...input, stories: normalizeLegacyNarratorStories(input.stories) }
  const includeNpcMechanics = options.includeNpcMechanics !== false
  const includePlayerMechanics = options.includePlayerMechanics === true
  if (includePlayerMechanics && !Array.isArray(input.playerCharacters)) throw new Error('Las fichas mecánicas de PJ no se han consultado; no se genera un documento parcial.')
  if (!input.viewerUserId || input.viewerUserId !== input.narratorId) throw new Error('Solo el narrador de esta crónica puede generar este documento.')
  const temporaryInstanceByResourceId = new Map((input.temporaryResources ?? []).flatMap(slot => slot.instances.map(instance => [instance.resource.id, { slotId: slot.id, slotLabel: slot.label, state: instance.state }] as const)))
  const payload = {
    schema: 'bloodkeeper.ai-narrative-context', schemaVersion: '1.9.0', privacy: 'narrator_private', generatedAt,
    selection: {
      scope: input.selection?.scope ?? 'complete',
      includedStoryCount: input.selection?.includedStoryCount ?? input.stories.length,
      totalStoryCount: input.selection?.totalStoryCount ?? input.stories.length,
      includedSessionCount: input.selection?.includedSessionCount ?? input.shared.sessions.length,
      totalSessionCount: input.selection?.totalSessionCount ?? input.shared.sessions.length,
      relatedResourcesIncluded: input.selection?.includeRelatedResources ?? true,
      npcMechanicsIncluded: includeNpcMechanics,
      playerMechanicsIncluded: includePlayerMechanics,
      ...(includePlayerMechanics ? { playerCharacterCount: input.playerCharacters!.length } : {}),
    },
    chronicle: { id: input.shared.chronicle.id, name: input.shared.chronicle.name, premise: input.shared.chronicle.description },
    semantics: { plannedIsNotCanon: true, statusMeans: 'workflow_state_not_occurrence', ids: 'Database identifiers are stable references; local Markdown refs are not used in JSON.' },
    sessions: input.shared.sessions.map(session => ({ id: session.id, revision: session.revision, number: session.sessionNumber, title: session.title, realDate: session.realDate, status: session.status, summary: session.summary, objective: session.objective, plannedSummary: session.plannedSummary, narratorNotes: session.narratorNotes, narrativeContext: session.narrativeContext, scenes: (input.sessionWorkspaces ?? []).find(workspace => workspace.sessionId === session.id)?.scenes.map(scene => ({ ...scene, completed: scene.status === 'completed' })) ?? [] })),
    stories: input.stories.map(story => ({ id: story.id, revision: story.revision, title: story.title, type: story.type, status: story.status, visibility: story.visibility, audienceUserIds: story.audienceUserIds ?? [], premise: story.premise, stakes: story.stakes, narrativeContext: story.narrativeContext, narratorNotes: story.narratorNotes, sharedSummary: story.sharedSummary, resolution: story.resolution, milestones: story.milestones, guide: story.narratorGuide, sessions: story.sessions.map(item => ({ id: item.id, sessionNumber: item.sessionNumber, title: item.title, realDate: item.realDate, status: item.status, progressNotes: item.progressNotes })), sessionIds: story.sessions.map(item => item.id), eventIds: story.events.map(item => item.id), participantIds: story.characters.map(item => item.id), npcIds: story.npcs.map(item => item.id), locationIds: story.locations.map(item => item.id), organizationIds: (story.organizations ?? []).map(item => item.id) })),
    resources: (input.resources ?? []).map(resource => ({ id: resource.id, name: resource.name, kind: resource.kind, status: resource.status, inChronicle: resource.inChronicle, summary: resource.summary, narratorNotes: resource.narratorNotes, ...(resource.updatedAt ? { updatedAt: resource.updatedAt } : {}), metadata: safeResourceDossier(resource.kind.toLowerCase(), resource.metadata) })),
    resourceCatalog: (input.resourceCatalog ?? []).map(({ id, kind, name, summary, status, createdAt, updatedAt, linkedToCurrentChronicle }) => ({ id, kind, name, summary, status, createdAt, updatedAt, linkedToCurrentChronicle, ...(temporaryInstanceByResourceId.has(id) ? { temporary: true, temporarySlotId: temporaryInstanceByResourceId.get(id)!.slotId, temporarySlotLabel: temporaryInstanceByResourceId.get(id)!.slotLabel, temporaryState: temporaryInstanceByResourceId.get(id)!.state } : {}) })),
    events: (input.events ?? []).map(event => ({
      id: event.id, chronicleId: event.chronicleId, title: event.title,
      description: event.description, narratorNotes: event.narratorNotes,
      narrativeTimeLabel: event.narrativeTimeLabel, realDate: event.realDate,
      timelineOrder: event.timelineOrder, timelineRevision: event.timelineRevision ?? null, revision: event.revision,
      visibility: event.visibility, audienceUserIds: event.audienceUserIds,
      status: event.status, createdAt: event.createdAt, updatedAt: event.updatedAt,
      relations: event.relations,
    })),
    temporaryResources: (input.temporaryResources ?? []).map(slot => ({ id: slot.id, kind: slot.kind, label: slot.label, instances: slot.instances.map(instance => ({ id: instance.id, state: instance.state, startedAt: instance.startedAt, releasedAt: instance.releasedAt ?? null, promotedAt: instance.promotedAt ?? null, resource: { id: instance.resource.id, name: instance.resource.name, summary: instance.resource.summary, narratorNotes: instance.resource.narratorNotes, metadata: instance.resource.metadata, bindings: (instance.resource.bindings ?? []).map(binding => ({ visibility: binding.visibility, audienceUserIds: binding.audiences.map(audience => audience.userId) })) } })) })),
    narratorNpcs: (input.narratorNpcs ?? []).map(npc => ({ id: npc.id, name: npc.name, summary: npc.summary ?? null, narratorNotes: npc.narratorNotes ?? null, ...(npc.updatedAt ? { updatedAt: npc.updatedAt } : {}), dossier: npcEditableDossier(npc.metadata), ...(includeNpcMechanics ? npcCapabilities(npc.metadata) : {}), narrative: npcNarrative(npc.metadata) })),
    ...(includePlayerMechanics ? { playerCharacters: (input.playerCharacters ?? []).map(safePlayerCharacter).filter((character): character is Record<string, unknown> => character !== null) } : {}),
    narratorNotes: input.notes.filter(note => note.author.id === input.viewerUserId && note.visibility === 'PRIVATE').map(note => ({ id: note.id, title: note.title, content: note.content, sessionId: note.sessionId })),
    worldMoveBoardRevision: input.backdropRevision ?? 0,
    worldMoves: (input.backdrop?.notes ?? []).filter(note => note.worldMove).map(note => ({ id: note.id, revision: input.backdropRevision ?? 0, title: note.title, text: note.text, status: note.status, time: note.time, knownBy: note.knownBy, worldMove: { actor: note.worldMove!.actor, objective: note.worldMove!.objective, motivation: note.worldMove!.motivation, plannedAction: note.worldMove!.plannedAction, activationCondition: note.worldMove!.activationCondition, trigger: note.worldMove!.trigger, potentialConsequences: note.worldMove!.potentialConsequences, status: note.worldMove!.status, clock: note.worldMove!.clock }, actor: note.worldMove!.actor, objective: note.worldMove!.objective, motivation: note.worldMove!.motivation, plannedAction: note.worldMove!.plannedAction, activationCondition: note.worldMove!.activationCondition, trigger: note.worldMove!.trigger, potentialConsequences: note.worldMove!.potentialConsequences, clock: note.worldMove!.clock, references: note.references })),
    privateRelationships: { ownerId: input.privateRelationships?.ownerId ?? null, revision: input.privateRelationships?.revision ?? 0, cards: (input.privateRelationships?.privateMap.cards ?? []).map(card => ({ id: card.id, title: card.title, kind: card.kind, reference: card.reference ?? null })), connections: (input.privateRelationships?.privateMap.connections ?? []).map(edge => ({ id: edge.id, from: edge.from, to: edge.to, direction: edge.direction, relationType: edge.relationType, label: edge.label, color: edge.color, customColor: edge.customColor ?? null, narrative: edge.narrative ?? null })) },
    sharedContext: { characters: input.shared.context.characters.map(item => ({ id: item.id, name: item.name })), npcs: input.shared.context.npcs.map(item => ({ id: item.id, name: item.name, description: item.description })), locations: input.shared.context.locations.map(item => ({ id: item.id, name: item.name, description: item.description })), resources: input.shared.context.resources.filter(item => item.visibility === 'chronicle_participants').map(item => ({ id: item.id, name: item.name, kind: item.kind, summary: item.summary })) },
  }
  const result = JSON.stringify(payload, null, 2)
  if (new TextEncoder().encode(result).byteLength > EXPORT_MAX_BYTES) throw new Error('El JSON supera 2 MiB. No se genera un archivo parcial.')
  return result
}
