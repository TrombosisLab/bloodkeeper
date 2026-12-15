const PROPOSAL_SCHEMA = 'bloodkeeper.ai-proposals'
const PROPOSAL_VERSIONS = new Set(['1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.5.0', '1.6.0'])
const EXPORT_SCHEMA = 'bloodkeeper.ai-narrative-context'
const EXPORT_VERSIONS = new Set(['1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.5.0', '1.6.0', '1.7.0', '1.8.0', '1.9.0'])
export const MAX_PROPOSAL_BYTES = 1_048_576
export const MAX_PROPOSALS = 50

const OPERATIONS = new Set([
  'create_npc', 'create_resource', 'update_resource', 'update_npc', 'create_story', 'update_story', 'update_story_visibility', 'update_story_milestone', 'create_scene',
  'link_resources', 'create_event', 'update_event', 'reorder_event',
  'link_event_entities', 'unlink_event_entities', 'link_story_event',
  'unlink_story_event', 'archive_event', 'restore_event', 'update_event_visibility',
  'update_npc_motivation', 'record_consequence',
  'resolve_clue', 'update_relationship', 'update_story_context', 'update_scene', 'update_npc_mechanics',
  'create_session', 'update_session', 'create_global_history_entry', 'update_global_history_entry',
  'update_world_move',
  'update_story_participant', 'link_story_session', 'update_story_session_progress', 'update_story_status',
  'update_knowledge_card',
  'create_world_move', 'create_relationship', 'create_knowledge_card', 'link_story_participant', 'update_story_guide',
  'create_temporary_resource_slot', 'update_temporary_resource_slot', 'instantiate_temporary_resource',
  'attach_temporary_resource', 'release_temporary_resource', 'promote_temporary_resource',
])
const EVENT_OPERATIONS_V16 = new Set([
  'reorder_event', 'link_event_entities', 'unlink_event_entities',
  'link_story_event', 'unlink_story_event', 'archive_event', 'restore_event',
  'update_event_visibility',
])
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const MILESTONES = new Set(['hook', 'first_turn', 'revelation', 'climax', 'resolution'])
const NPC_NARRATIVE_FIELDS = new Set([
  'personality', 'valuesPrinciples', 'knownInformation', 'falseBeliefs', 'unknownInformation',
  'ambition', 'currentDesire', 'deeperMotivation', 'internalConflict', 'interests', 'hiddenInterests',
  'fears', 'loyalties', 'personalLimits', 'vulnerabilities', 'currentPlan', 'nextMove', 'actionConditions',
  'threatResponse', 'speakingStyle', 'mannerisms', 'attitudeToPlayers', 'canOffer', 'asksInReturn',
])
const RESOURCE_KINDS = new Set(['location', 'organization', 'artifact', 'document'])
const NPC_DOSSIER_FIELDS = new Set([
  'alias', 'clan', 'generation', 'sire', 'sect', 'title', 'territory', 'domain', 'faction',
  'influence', 'resources', 'traits', 'disciplines', 'disciplineDetails', 'allies', 'rivals',
  'history', 'attributes', 'skills', 'playerVisible', 'narrative', 'nature', 'vampiricState',
  'skillSpecialties', 'advantages', 'disciplineEntries', 'rituals',
])
const NPC_DOSSIER_UPDATE_FIELDS = new Set([...NPC_DOSSIER_FIELDS].filter(field => !['playerVisible', 'narrative'].includes(field)))
const NPC_PUBLIC_FIELDS = new Set(['alias', 'clan', 'generation', 'sire', 'sect', 'title', 'territory', 'domain', 'faction', 'traits', 'disciplines', 'allies', 'rivals', 'attributes', 'skills'])
const NPC_ATTRIBUTES = new Set(['Fuerza', 'Destreza', 'Resistencia', 'Carisma', 'Manipulación', 'Compostura', 'Inteligencia', 'Astucia', 'Resolución'])
const NPC_SKILLS = new Set(['Atletismo', 'Pelea', 'Artesanía', 'Conducir', 'Armas de Fuego', 'Latrocinio', 'Armas Cuerpo a Cuerpo', 'Sigilo', 'Supervivencia', 'Trato con Animales', 'Etiqueta', 'Perspicacia', 'Intimidación', 'Liderazgo', 'Interpretación', 'Persuasión', 'Callejeo', 'Subterfugio', 'Academicismo', 'Consciencia', 'Finanzas', 'Investigación', 'Medicina', 'Ocultismo', 'Política', 'Ciencia', 'Tecnología', 'Armas de fuego', 'Armas cuerpo a cuerpo', 'Pelea con armas', 'Trato con animales'])
const ORG_PUBLIC_FIELDS = new Set(['publicObjective', 'ideologyPrinciples', 'publicLeadership', 'areasOfInfluence'])
const ORG_NARRATIVE_FIELDS = new Set(['trueObjective', 'motivations', 'hiddenInterests', 'longTermAmbitions', 'currentPriorities', 'internalConflicts', 'resourcesAndCapabilities', 'operationsInProgress', 'perceivedThreats', 'vulnerabilities', 'nextMoves', 'projectedConsequences'])
const RESOURCE_DOSSIERS = {
  location: { key: 'locationDossier', public: new Set(['knownHistory', 'notableFeatures', 'knownAccess', 'publicReputation']), narrative: new Set(['trueHistory', 'atmosphere', 'sensoryDetails', 'currentSituation', 'inhabitants', 'hiddenAreas', 'threats', 'clues', 'security', 'nextMoves']) },
  artifact: { key: 'artifactDossier', public: new Set(['knownAppearance', 'knownOrigin', 'knownProperties', 'currentCustody']), narrative: new Set(['trueOrigin', 'history', 'powers', 'activationConditions', 'costsAndRisks', 'limitations', 'hiddenProperties', 'nextMoves']) },
  document: { key: 'documentDossier', public: new Set(['documentType', 'attributedAuthor', 'dateOrPeriod', 'provenance', 'apparentReliability']), narrative: new Set(['trueAuthor', 'authenticity', 'alterations', 'hiddenMeaning', 'revealedInformation', 'whoKnows', 'risks', 'nextMoves']) },
}
const STORY_CONTEXT_FIELDS = new Set([
  'apparentObjective', 'hiddenTruth', 'conflictOrigin', 'conflictMotivation', 'opposingInterests',
  'hiddenIntentions', 'beneficiaries', 'atRisk', 'inactionConsequences', 'pendingRevelations',
  'resolutionConditions', 'currentState', 'plannedNextMoves', 'confirmedConsequences',
])
const RELATION_NARRATIVE_FIELDS = new Set([
  'origin', 'reason', 'currentState', 'sharedInterests', 'conflictingInterests', 'trustLevel',
  'debtsAndFavors', 'commitments', 'dependencies', 'sharedSecrets', 'pendingConflicts', 'privateNotes',
])
const SCENE_FIELDS = new Set([
  'readAloud', 'activationCondition', 'sensoryReferences', 'interactiveElements', 'clueAvailability',
  'suggestedRolls', 'successConsequences', 'failureConsequences', 'complications',
  'alternativesAndTransitions',
])
const SESSION_CONTEXT_FIELDS = new Set(['openingHook', 'startingSituation', 'plannedRevelations', 'keyConflicts', 'importantDecisions', 'possibleClosures', 'confirmedEvents', 'consequences', 'openThreads'])
const GLOBAL_HISTORY_FIELDS = new Set(['title', 'periodLabel', 'startYear', 'startMonth', 'startDay', 'endYear', 'endMonth', 'endDay', 'category', 'summary', 'content', 'sourceKind', 'tags'])
const GLOBAL_HISTORY_CATEGORIES = new Set(['event', 'era', 'person', 'organization', 'place', 'other'])
const GLOBAL_HISTORY_SOURCE_KINDS = new Set(['canon', 'custom', 'alternate'])

function record(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} debe ser un objeto.`)
  return value
}
function onlyKeys(value, allowed, label) {
  if (Object.keys(value).some(key => !allowed.has(key))) throw new Error(`${label} contiene campos no permitidos.`)
}
function text(value, label, max, optional = false) {
  if (optional && (value === undefined || value === null)) return
  if (typeof value !== 'string' || value.length > max || (!optional && !value.trim())) throw new Error(`${label} no es válido.`)
}
function ref(value, label) {
  const item = record(value, label)
  onlyKeys(item, new Set(['kind', 'id']), label)
  if (typeof item.kind !== 'string' || !/^[a-z][a-z0-9_]{0,31}$/.test(item.kind) || typeof item.id !== 'string' || !UUID.test(item.id)) throw new Error(`${label} no es válido.`)
}

function validateCreateScene(proposal) {
  if (proposal.target !== null || proposal.expected !== null) throw new Error('Crear escena no admite target ni expected.')
  const fields = new Map(proposal.changes.map(change => [change.field, change.value]))
  const allowed = new Set(['sessionId', 'title', 'purpose', 'narrativePhase', 'intensity', 'narrativeContext'])
  if ([...fields.keys()].some(field => !allowed.has(field))) throw new Error('La escena contiene cambios no permitidos.')
  if (typeof fields.get('sessionId') !== 'string' || !UUID.test(fields.get('sessionId'))) throw new Error('La propuesta de escena debe indicar una sesión válida.')
  text(fields.get('title'), 'El título de escena', 160)
  for (const field of ['purpose', 'narrativePhase']) if (fields.has(field)) text(fields.get(field), field, 2000, true)
  if (fields.has('intensity') && fields.get('intensity') !== null && (!Number.isInteger(fields.get('intensity')) || fields.get('intensity') < 0 || fields.get('intensity') > 5)) throw new Error('La intensidad de escena debe estar entre 0 y 5.')
  if (fields.has('narrativeContext')) {
    const context = record(fields.get('narrativeContext'), 'El contexto de escena')
    onlyKeys(context, SCENE_FIELDS, 'El contexto de escena')
    for (const [key, value] of Object.entries(context)) text(value, `narrativeContext.${key}`, key === 'readAloud' ? 6000 : 2000, true)
  }
}
function validateUpdateScene(proposal) {
  requireRevisionTarget(proposal, 'scene')
  const fields = changeMap(proposal)
  const allowed = new Set(['sessionId', 'title', 'purpose', 'narrativePhase', 'intensity', 'completed', ...[...SCENE_FIELDS].map(field => `narrativeContext.${field}`)])
  if ([...fields.keys()].some(field => !allowed.has(field))) throw new Error('La actualización contiene campos de escena no permitidos.')
  if (typeof fields.get('sessionId') !== 'string' || !UUID.test(fields.get('sessionId'))) throw new Error('La propuesta de escena debe indicar una sesión válida.')
  if (fields.size === 1) throw new Error('La propuesta no contiene cambios en la escena.')
  if (fields.has('title')) text(fields.get('title'), 'El título de escena', 160)
  if (fields.has('completed') && typeof fields.get('completed') !== 'boolean') throw new Error('El estado operativo de la escena debe ser booleano.')
  for (const field of ['purpose', 'narrativePhase']) if (fields.has(field)) text(fields.get(field), field, 2000, true)
  if (fields.has('intensity') && fields.get('intensity') !== null && (!Number.isInteger(fields.get('intensity')) || fields.get('intensity') < 0 || fields.get('intensity') > 5)) throw new Error('La intensidad de escena debe estar entre 0 y 5.')
  for (const [field, value] of fields) if (field.startsWith('narrativeContext.')) text(value, field, field === 'narrativeContext.readAloud' ? 6000 : 2000, true)
  if (!proposal.expected || !Array.isArray(proposal.expected.fields)) throw new Error('La actualización necesita los valores actuales esperados para detectar conflictos.')
  const expected = new Set(proposal.expected.fields.map(item => item.field))
  const changed = new Set([...fields.keys()].filter(field => field !== 'sessionId'))
  if (expected.size !== changed.size || [...expected].some(field => !changed.has(field))) throw new Error('Los valores esperados deben corresponder exactamente a los campos que cambian.')
}
function validateUpdateSession(proposal) {
  requireRevisionTarget(proposal, 'session')
  const fields = changeMap(proposal)
  const allowed = new Set(['sessionNumber', 'title', 'realDate', 'summary', 'narratorNotes', 'objective', 'plannedSummary', ...[...SESSION_CONTEXT_FIELDS].map(field => `narrativeContext.${field}`)])
  if ([...fields.keys()].some(field => !allowed.has(field))) throw new Error('La actualización contiene campos de sesión no permitidos.')
  if (!fields.size) throw new Error('La propuesta no contiene cambios en la sesión.')
  if (fields.has('sessionNumber') && fields.get('sessionNumber') !== null && (!Number.isInteger(fields.get('sessionNumber')) || fields.get('sessionNumber') < 0)) throw new Error('El número de sesión debe ser un entero no negativo o null.')
  if (fields.has('realDate') && fields.get('realDate') !== null && (typeof fields.get('realDate') !== 'string' || Number.isNaN(Date.parse(fields.get('realDate'))))) throw new Error('La fecha de sesión no es válida.')
  for (const field of fields.keys()) {
    if (field.startsWith('narrativeContext.')) text(fields.get(field), field, 4000, true)
    else if (['summary', 'narratorNotes'].includes(field)) text(fields.get(field), field, field === 'narratorNotes' ? 12000 : 4000, true)
    else if (field !== 'sessionNumber' && field !== 'realDate') text(fields.get(field), field, 2000, true)
  }
  validateExpectedFields(proposal)
  const expected = new Set(proposal.expected.fields.map(item => item.field))
  if (expected.size !== fields.size || [...expected].some(field => !fields.has(field))) throw new Error('Los valores esperados deben corresponder exactamente a los campos que cambian.')
}
function validateUpdateWorldMove(proposal) {
  requireRevisionTarget(proposal, 'world_move')
  const fields = changeMap(proposal)
  const allowed = new Set(['worldMove.objective', 'worldMove.motivation', 'worldMove.plannedAction', 'worldMove.activationCondition', 'worldMove.trigger', 'worldMove.potentialConsequences', 'worldMove.status', 'worldMove.clock'])
  if ([...fields.keys()].some(field => !allowed.has(field))) throw new Error('La actualización contiene campos de movimiento del mundo no permitidos.')
  if (!fields.size) throw new Error('La propuesta no contiene cambios en el movimiento del mundo.')
  if (fields.has('worldMove.status') && !['proposed', 'planned', 'realized', 'cancelled'].includes(fields.get('worldMove.status'))) throw new Error('El estado del movimiento del mundo no es válido.')
  for (const field of ['worldMove.objective', 'worldMove.motivation', 'worldMove.plannedAction', 'worldMove.activationCondition', 'worldMove.trigger', 'worldMove.potentialConsequences']) if (fields.has(field)) text(fields.get(field), field, 2000, true)
  if (fields.has('worldMove.clock')) {
    const clock = fields.get('worldMove.clock')
    if (clock !== null) {
      record(clock, 'El reloj narrativo')
      onlyKeys(clock, new Set(['label', 'current', 'total']), 'El reloj narrativo')
      text(clock.label, 'worldMove.clock.label', 120)
      if (!Number.isInteger(clock.total) || clock.total < 1 || clock.total > 12 || !Number.isInteger(clock.current) || clock.current < 0 || clock.current > clock.total) throw new Error('El avance del reloj narrativo no es válido.')
    }
  }
  if (!Array.isArray(proposal.expected.fields)) throw new Error('La propuesta necesita los valores actuales esperados del movimiento.')
  const expected = new Set(proposal.expected.fields.map(item => item.field))
  if (expected.size !== fields.size || [...expected].some(field => !fields.has(field))) throw new Error('Los valores esperados deben corresponder exactamente a los campos que cambian.')
}
function validateCreateWorldMove(proposal) {
  if (proposal.target !== null || !proposal.expected || !Number.isInteger(proposal.expected.revision) || proposal.expected.revision < 0) throw new Error('Crear movimiento del mundo requiere la revisión de la pizarra privada y no admite target.')
  const fields = changeMap(proposal)
  const allowed = new Set(['title', 'text', 'knownBy', 'worldMove.actor', 'worldMove.objective', 'worldMove.motivation', 'worldMove.plannedAction', 'worldMove.activationCondition', 'worldMove.trigger', 'worldMove.potentialConsequences', 'worldMove.status', 'worldMove.clock'])
  if ([...fields.keys()].some(field => !allowed.has(field))) throw new Error('La creación contiene campos de movimiento del mundo no permitidos.')
  text(fields.get('title'), 'title', 160)
  for (const field of ['text', 'knownBy', 'worldMove.objective', 'worldMove.motivation', 'worldMove.plannedAction', 'worldMove.activationCondition', 'worldMove.trigger', 'worldMove.potentialConsequences']) if (fields.has(field)) text(fields.get(field), field, field === 'text' ? 5000 : 2000, true)
  if (fields.has('worldMove.status') && !['proposed', 'planned', 'realized', 'cancelled'].includes(fields.get('worldMove.status'))) throw new Error('El estado del movimiento del mundo no es válido.')
  if (fields.has('worldMove.actor')) {
    const actor = fields.get('worldMove.actor')
    if (actor !== null) {
      record(actor, 'El actor del movimiento')
      onlyKeys(actor, new Set(['kind', 'id', 'cardId']), 'El actor del movimiento')
      if (!['story', 'card', 'library', 'resource'].includes(actor.kind) || typeof actor.id !== 'string' || !UUID.test(actor.id) || (actor.cardId !== undefined && (typeof actor.cardId !== 'string' || !UUID.test(actor.cardId)))) throw new Error('El actor debe ser una referencia persistente válida.')
    }
  }
  if (fields.has('worldMove.clock')) {
    const clock = fields.get('worldMove.clock')
    if (clock !== null) {
      record(clock, 'El reloj narrativo')
      onlyKeys(clock, new Set(['label', 'current', 'total']), 'El reloj narrativo')
      text(clock.label, 'worldMove.clock.label', 120)
      if (!Number.isInteger(clock.total) || clock.total < 1 || clock.total > 12 || !Number.isInteger(clock.current) || clock.current < 0 || clock.current > clock.total) throw new Error('El avance del reloj narrativo no es válido.')
    }
  }
}
function validateCreateRelationship(proposal) {
  if (proposal.target !== null || !proposal.expected || !Number.isInteger(proposal.expected.revision) || proposal.expected.revision < 0) throw new Error('Crear relación requiere la revisión del mapa privado y no admite target.')
  const fields = changeMap(proposal)
  const allowed = new Set(['fromCardId', 'toCardId', 'relationType', 'direction', 'label', 'customColor', ...[...RELATION_NARRATIVE_FIELDS].map(field => `narrative.${field}`)])
  if ([...fields.keys()].some(field => !allowed.has(field)) || !fields.size) throw new Error('La relación contiene campos no permitidos o está vacía.')
  for (const field of ['fromCardId', 'toCardId']) if (typeof fields.get(field) !== 'string' || !UUID.test(fields.get(field))) throw new Error('La relación debe identificar dos tarjetas existentes del mapa privado.')
  if (fields.get('fromCardId') === fields.get('toCardId')) throw new Error('Una relación necesita dos entidades distintas.')
  if (!['family','sire','mentor','friendship','alliance','love','rivalry','enemy','authority','debt','blood','manipulation','suspicion','custom'].includes(fields.get('relationType'))) throw new Error('El tipo de relación no es válido.')
  if (fields.has('direction') && !['forward','both','none'].includes(fields.get('direction'))) throw new Error('La dirección de la relación no es válida.')
  if (fields.has('label')) text(fields.get('label'), 'label', 120, true)
  if (fields.has('customColor') && fields.get('customColor') !== null && (typeof fields.get('customColor') !== 'string' || !/^#[0-9a-f]{6}$/i.test(fields.get('customColor')))) throw new Error('El color personalizado no es válido.')
  for (const [field, value] of fields) if (field.startsWith('narrative.')) {
    if (field === 'narrative.trustLevel') { if (value !== null && (!Number.isInteger(value) || value < 0 || value > 5)) throw new Error('El nivel de confianza debe estar entre 0 y 5 o ser null.') }
    else text(value, field, 2000, true)
  }
}
function validateUpdateStoryParticipant(proposal) {
  requireRevisionTarget(proposal, 'story')
  const fields = changeMap(proposal)
  const contextFields = new Set(['role', 'objective', 'motivation', 'hiddenInterest', 'knownInformation', 'hiddenInformation', 'willingness', 'participationStatus'])
  const allowed = new Set(['participant.id', 'participant.kind', ...[...contextFields].map(field => `participant.${field}`)])
  if ([...fields.keys()].some(field => !allowed.has(field))) throw new Error('La perspectiva contiene campos de participante no permitidos.')
  if (typeof fields.get('participant.id') !== 'string' || !UUID.test(fields.get('participant.id')) || !['character', 'npc', 'organization'].includes(fields.get('participant.kind'))) throw new Error('La perspectiva debe identificar un actor válido vinculado a la historia.')
  const changed = [...fields.keys()].filter(field => field.startsWith('participant.') && !['participant.id', 'participant.kind'].includes(field))
  if (!changed.length) throw new Error('La perspectiva no contiene campos que actualizar.')
  for (const field of changed) text(fields.get(field), field, 4000, true)
  if (!Array.isArray(proposal.expected.fields)) throw new Error('La perspectiva necesita comprobar si ya existe y sus valores anteriores.')
  const expected = new Map(proposal.expected.fields.map(item => [item.field, item.value]))
  if (typeof expected.get('participant.exists') !== 'boolean') throw new Error('Falta expected.fields participant.exists.')
  const names = new Set(proposal.expected.fields.map(item => item.field))
  const expectedChanges = new Set([...changed, 'participant.exists'])
  if (names.size !== expectedChanges.size || [...names].some(field => !expectedChanges.has(field))) throw new Error('Los valores esperados deben corresponder exactamente a la existencia y campos de la perspectiva.')
}

function validateMilestone(proposal) {
  if (!proposal.target || proposal.target.kind !== 'story' || proposal.expected === null || !Number.isInteger(proposal.expected.revision) || proposal.expected.revision < 1) throw new Error('La actualización de hito necesita una historia y su revisión esperada.')
  const fields = new Map(proposal.changes.map(change => [change.field, change.value]))
  if ([...fields.keys()].some(field => !['milestone.key', 'milestone.completed', 'milestone.status', 'milestone.note'].includes(field))) throw new Error('El hito contiene cambios no permitidos.')
  if (!MILESTONES.has(fields.get('milestone.key'))) throw new Error('El hito indicado no existe.')
  if (fields.has('milestone.completed') && typeof fields.get('milestone.completed') !== 'boolean') throw new Error('El estado del hito no es válido.')
  if (fields.has('milestone.status') && !['planned', 'achieved', 'discarded', 'modified'].includes(fields.get('milestone.status'))) throw new Error('El estado narrativo del hito no es válido.')
  if (fields.has('milestone.status') && fields.has('milestone.completed')) throw new Error('Usa milestone.status o milestone.completed, no ambos.')
  if (fields.has('milestone.note')) {
    if (fields.get('milestone.note') === null) throw new Error('La propuesta no puede borrar la nota actual del hito.')
    text(fields.get('milestone.note'), 'La nota del hito', 2000, true)
  }
  if (!fields.has('milestone.completed') && !fields.has('milestone.status') && !fields.has('milestone.note')) throw new Error('La propuesta no cambia ningún dato del hito.')
}

function validateResourceLink(proposal) {
  if (!proposal.target || proposal.target.kind !== 'scene' || proposal.expected !== null) throw new Error('Vincular recurso necesita una escena y no admite reemplazos esperados.')
  const fields = new Map(proposal.changes.map(change => [change.field, change.value]))
  if ([...fields.keys()].some(field => !['sessionId', 'resourceId', 'resourceKind'].includes(field))) throw new Error('El vínculo contiene cambios no permitidos.')
  if (typeof fields.get('sessionId') !== 'string' || !UUID.test(fields.get('sessionId')) || typeof fields.get('resourceId') !== 'string' || !UUID.test(fields.get('resourceId'))) throw new Error('El vínculo debe identificar la sesión y el recurso.')
  if (!['npc', 'location', 'organization', 'artifact', 'document'].includes(fields.get('resourceKind'))) throw new Error('El tipo del recurso no está permitido.')
}

const TEMPORARY_RESOURCE_KINDS = new Set(['npc', 'location', 'organization', 'artifact', 'document'])
function validateTempExpected(proposal, kind, expectedFields) {
  if (!proposal.target || proposal.target.kind !== kind || !proposal.expected || !Array.isArray(proposal.expected.fields)) throw new Error(`La operación necesita un destino ${kind} y valores actuales esperados.`)
  const expected = new Map(proposal.expected.fields.map(item => [item.field, item.value]))
  if (expected.size !== expectedFields.length || expectedFields.some(field => !expected.has(field))) throw new Error('Los valores esperados deben coincidir exactamente con el estado exportado.')
  return expected
}
function validateUuidList(value, label, max = 100) {
  if (!Array.isArray(value) || value.length > max || value.some(item => typeof item !== 'string' || !UUID.test(item)) || new Set(value).size !== value.length) throw new Error(`${label} debe contener UUID únicos (máximo ${max}).`)
}
function validateCreateTemporaryResourceSlot(proposal) {
  if (proposal.target !== null || proposal.expected !== null) throw new Error('Crear un espacio temporal no admite target ni expected.')
  const fields = changeMap(proposal)
  if ([...fields.keys()].some(field => !['kind', 'label'].includes(field)) || fields.size !== 2) throw new Error('El espacio temporal necesita únicamente kind y label.')
  if (!TEMPORARY_RESOURCE_KINDS.has(fields.get('kind'))) throw new Error('El tipo del espacio temporal no es válido.')
  text(fields.get('label'), 'label', 120)
}
function validateUpdateTemporaryResourceSlot(proposal) {
  const expected = validateTempExpected(proposal, 'temporary_resource_slot', ['slot.label'])
  const fields = changeMap(proposal)
  if (fields.size !== 1 || !fields.has('label')) throw new Error('Renombrar el espacio solo admite el campo label.')
  text(fields.get('label'), 'label', 120)
  text(expected.get('slot.label'), 'expected.slot.label', 120)
}
function validateInstantiateTemporaryResource(proposal) {
  const expected = validateTempExpected(proposal, 'temporary_resource_slot', ['slot.kind', 'slot.activeInstanceId'])
  const kind = expected.get('slot.kind')
  if (!TEMPORARY_RESOURCE_KINDS.has(kind)) throw new Error('El espacio no contiene un tipo de recurso permitido.')
  const activeId = expected.get('slot.activeInstanceId')
  if (activeId !== null && (typeof activeId !== 'string' || !UUID.test(activeId))) throw new Error('slot.activeInstanceId esperado no es válido.')
  if (activeId !== null) throw new Error('Solo se puede crear una identidad en un espacio actualmente libre.')
  const fields = changeMap(proposal)
  const allowed = new Set(['name', 'summary', 'narratorNotes', 'metadata', 'sessionIds', 'sceneIds', 'visibility', 'audienceUserIds'])
  if ([...fields.keys()].some(field => !allowed.has(field)) || !fields.has('name')) throw new Error('La identidad temporal contiene campos no permitidos o carece de nombre.')
  text(fields.get('name'), 'name', 160)
  if (fields.has('summary')) text(fields.get('summary'), 'summary', 5000, true)
  if (fields.has('narratorNotes')) text(fields.get('narratorNotes'), 'narratorNotes', 12000, true)
  if (fields.has('sessionIds')) validateUuidList(fields.get('sessionIds'), 'sessionIds')
  if (fields.has('sceneIds')) validateUuidList(fields.get('sceneIds'), 'sceneIds')
  if ((fields.get('sceneIds')?.length ?? 0) > 0 && (fields.get('sessionIds')?.length ?? 0) === 0) throw new Error('sceneIds necesita al menos una sesión vinculada.')
  if (fields.has('audienceUserIds')) validateUuidList(fields.get('audienceUserIds'), 'audienceUserIds')
  const visibility = fields.get('visibility') ?? 'narrator_only'
  if (!['narrator_only', 'chronicle_participants', 'selected_players'].includes(visibility)) throw new Error('La visibilidad del recurso temporal no es válida.')
  const audience = fields.get('audienceUserIds') ?? []
  if (visibility === 'selected_players' && audience.length === 0) throw new Error('selected_players requiere al menos un jugador autorizado.')
  if (visibility !== 'selected_players' && audience.length) throw new Error('audienceUserIds solo se admite con selected_players.')
  if (fields.has('metadata')) {
    const metadata = record(fields.get('metadata'), 'metadata')
    if (kind === 'npc') {
      onlyKeys(metadata, new Set(['npcDossier']), 'metadata de PNJ')
      if (metadata.npcDossier !== undefined) validateNpcDossier(metadata.npcDossier)
    } else validateResourceMetadata(kind, metadata)
  }
}
function validateAttachTemporaryResource(proposal) {
  const expected = validateTempExpected(proposal, 'temporary_resource_instance', ['instance.state'])
  if (expected.get('instance.state') !== 'IN_USE') throw new Error('Solo se puede vincular una identidad temporal que siga en uso.')
  const fields = changeMap(proposal)
  if ([...fields.keys()].some(field => !['sessionIds', 'sceneIds'].includes(field)) || !fields.size) throw new Error('La vinculación temporal requiere sessionIds o sceneIds.')
  for (const field of ['sessionIds', 'sceneIds']) if (fields.has(field)) validateUuidList(fields.get(field), field)
  if (!(fields.get('sessionIds')?.length || fields.get('sceneIds')?.length)) throw new Error('La vinculación debe incluir al menos una sesión o escena.')
  if ((fields.get('sceneIds')?.length ?? 0) > 0 && (fields.get('sessionIds')?.length ?? 0) === 0) throw new Error('sceneIds necesita al menos una sesión vinculada.')
}
function validateTemporaryResourceTransition(proposal, nextState) {
  const expected = validateTempExpected(proposal, 'temporary_resource_instance', ['instance.state'])
  if (expected.get('instance.state') !== 'IN_USE') throw new Error('La identidad temporal ya no está en uso.')
  const fields = changeMap(proposal)
  if (fields.size !== 1 || fields.get('state') !== nextState) throw new Error(`La transición solo puede establecer state=${nextState}.`)
}

function validateNpcDossier(value) {
  const dossier = record(value, 'El dossier del PNJ')
  onlyKeys(dossier, NPC_DOSSIER_FIELDS, 'El dossier del PNJ')
  for (const field of ['alias', 'clan', 'generation', 'sire', 'sect', 'title', 'territory', 'domain', 'faction', 'history']) {
    if (dossier[field] !== undefined && dossier[field] !== null) text(dossier[field], `npcDossier.${field}`, 5000, true)
  }
  for (const field of ['influence', 'resources']) if (dossier[field] !== undefined && (!Number.isInteger(dossier[field]) || dossier[field] < 0 || dossier[field] > 10)) throw new Error(`npcDossier.${field} debe estar entre 0 y 10.`)
  if (dossier.nature !== undefined && !['human', 'ghoul', 'vampire', 'thin_blood', 'other'].includes(dossier.nature)) throw new Error('npcDossier.nature no es válido.')
  for (const field of ['traits', 'disciplines', 'allies', 'rivals']) {
    const list = dossier[field]
    if (list !== undefined && (!Array.isArray(list) || list.length > 100 || list.some(item => typeof item !== 'string' || item.length > 160))) throw new Error(`npcDossier.${field} no es válido.`)
  }
  for (const [field, allowed] of [['attributes', NPC_ATTRIBUTES], ['skills', NPC_SKILLS]]) {
    const scores = dossier[field]
    if (scores === undefined) continue
    record(scores, `npcDossier.${field}`)
    onlyKeys(scores, allowed, `npcDossier.${field}`)
    if (Object.values(scores).some(value => !Number.isInteger(value) || value < 0 || value > 10)) throw new Error(`npcDossier.${field} debe contener puntuaciones de 0 a 10.`)
  }
  if (dossier.disciplineDetails !== undefined && (!Array.isArray(dossier.disciplineDetails) || dossier.disciplineDetails.length > 30 || dossier.disciplineDetails.some(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return true
    onlyKeys(item, new Set(['name', 'rating', 'powers']), 'npcDossier.disciplineDetails')
    return typeof item.name !== 'string' || item.name.length > 160 || !Number.isInteger(item.rating) || item.rating < 1 || item.rating > 10 || !Array.isArray(item.powers) || item.powers.length > 20 || item.powers.some(power => typeof power !== 'string' || power.length > 240)
  }))) throw new Error('npcDossier.disciplineDetails no es válido.')
  validateNpcStructuredMechanics(dossier)
  if (dossier.playerVisible !== undefined && (!Array.isArray(dossier.playerVisible) || dossier.playerVisible.length > NPC_PUBLIC_FIELDS.size || dossier.playerVisible.some(field => typeof field !== 'string' || !NPC_PUBLIC_FIELDS.has(field)) || new Set(dossier.playerVisible).size !== dossier.playerVisible.length)) throw new Error('npcDossier.playerVisible contiene campos públicos no permitidos.')
  if (dossier.narrative !== undefined) {
    const narrative = record(dossier.narrative, 'npcDossier.narrative')
    onlyKeys(narrative, NPC_NARRATIVE_FIELDS, 'npcDossier.narrative')
    for (const [field, value] of Object.entries(narrative)) text(value, `npcDossier.narrative.${field}`, 5000, true)
  }
}

function validateNpcStructuredMechanics(dossier) {
  const state = dossier.vampiricState
  if (state !== undefined) {
    record(state, 'npcDossier.vampiricState')
    onlyKeys(state, new Set(['bloodPotency', 'hunger', 'humanity', 'stains', 'health', 'willpower', 'clanBane', 'clanBaneSeverity', 'feedingRestrictions', 'compulsions']), 'npcDossier.vampiricState')
    for (const [field, max] of [['bloodPotency', 10], ['hunger', 5], ['humanity', 10], ['stains', 10]]) {
      const value = state[field]
      if (value !== undefined && value !== null && (!Number.isInteger(value) || value < 0 || value > max)) throw new Error(`npcDossier.vampiricState.${field} no es válido.`)
    }
    for (const track of ['health', 'willpower']) {
      const value = state[track]
      if (value === undefined) continue
      record(value, `npcDossier.vampiricState.${track}`)
      onlyKeys(value, new Set(['maximumOverride', 'superficialDamage', 'aggravatedDamage']), `npcDossier.vampiricState.${track}`)
      for (const field of ['maximumOverride', 'superficialDamage', 'aggravatedDamage']) {
        const score = value[field]
        if (score !== undefined && score !== null && (!Number.isInteger(score) || score < 0 || score > 30)) throw new Error(`npcDossier.vampiricState.${track}.${field} no es válido.`)
      }
    }
    for (const field of ['clanBane', 'feedingRestrictions', 'compulsions']) {
      const items = state[field]
      if (items !== undefined && (!Array.isArray(items) || items.length > 30 || items.some(item => typeof item !== 'string' || item.length > 1000))) throw new Error(`npcDossier.vampiricState.${field} no es válido.`)
    }
    const severity = state.clanBaneSeverity
    if (severity !== undefined && severity !== null && (!Number.isInteger(severity) || severity < 0 || severity > 10)) throw new Error('npcDossier.vampiricState.clanBaneSeverity no es válido.')
  }
  if (dossier.skillSpecialties !== undefined && (!Array.isArray(dossier.skillSpecialties) || dossier.skillSpecialties.length > 100 || dossier.skillSpecialties.some(item => !item || typeof item !== 'object' || Array.isArray(item) || Object.keys(item).some(key => !['skillKey', 'name'].includes(key)) || typeof item.skillKey !== 'string' || item.skillKey.length > 80 || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 160))) throw new Error('npcDossier.skillSpecialties no es válido.')
  if (dossier.advantages !== undefined && (!Array.isArray(dossier.advantages) || dossier.advantages.length > 100 || dossier.advantages.some(item => !item || typeof item !== 'object' || Array.isArray(item) || Object.keys(item).some(key => !['definitionKey', 'category', 'name', 'rating', 'details', 'specialization'].includes(key)) || typeof item.definitionKey !== 'string' || item.definitionKey.length > 160 || !['background', 'merit', 'flaw'].includes(item.category) || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 160 || !Number.isInteger(item.rating) || item.rating < 0 || item.rating > 10 || (item.details !== undefined && (typeof item.details !== 'string' || item.details.length > 2000)) || (item.specialization !== undefined && (typeof item.specialization !== 'string' || item.specialization.length > 160))))) throw new Error('npcDossier.advantages no es válido.')
  if (dossier.disciplineEntries !== undefined && (!Array.isArray(dossier.disciplineEntries) || dossier.disciplineEntries.length > 50 || dossier.disciplineEntries.some(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item) || Object.keys(item).some(key => !['key', 'name', 'rating', 'custom', 'powers'].includes(key)) || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 160) return true
    if (item.key !== undefined && (typeof item.key !== 'string' || item.key.length > 160)) return true
    if (item.rating !== undefined && item.rating !== null && (!Number.isInteger(item.rating) || item.rating < 1 || item.rating > 10)) return true
    if (item.custom !== undefined && typeof item.custom !== 'boolean') return true
    return !Array.isArray(item.powers) || item.powers.length > 30 || item.powers.some(power => !power || typeof power !== 'object' || Array.isArray(power) || Object.keys(power).some(key => !['key', 'name', 'custom', 'amalgam'].includes(key)) || typeof power.name !== 'string' || !power.name.trim() || power.name.length > 240 || (power.key !== undefined && (typeof power.key !== 'string' || power.key.length > 160)) || (power.custom !== undefined && typeof power.custom !== 'boolean') || (power.amalgam !== undefined && typeof power.amalgam !== 'string'))
  }))) throw new Error('npcDossier.disciplineEntries no es válido.')
  if (dossier.rituals !== undefined && (!Array.isArray(dossier.rituals) || dossier.rituals.length > 100 || dossier.rituals.some(item => !item || typeof item !== 'object' || Array.isArray(item) || Object.keys(item).some(key => !['kind', 'key', 'name', 'level', 'custom', 'notes'].includes(key)) || !['blood_sorcery_ritual', 'oblivion_ceremony', 'thin_blood_formula', 'custom'].includes(item.kind) || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 200 || (item.key !== undefined && (typeof item.key !== 'string' || item.key.length > 160)) || (item.level !== undefined && item.level !== null && (!Number.isInteger(item.level) || item.level < 0 || item.level > 10)) || (item.custom !== undefined && typeof item.custom !== 'boolean') || (item.notes !== undefined && (typeof item.notes !== 'string' || item.notes.length > 2000))))) throw new Error('npcDossier.rituals no es válido.')
}

function validateResourceMetadata(kind, raw) {
  if (raw === undefined || raw === null) return
  const metadata = record(raw, 'metadata')
  if (kind === 'location') {
    onlyKeys(metadata, new Set(['parentLocationId', 'locationDossier']), 'metadata de localización')
    if (metadata.parentLocationId !== undefined && metadata.parentLocationId !== null && (typeof metadata.parentLocationId !== 'string' || !UUID.test(metadata.parentLocationId))) throw new Error('metadata.parentLocationId no es un UUID válido.')
    validateResourceDossier(metadata.locationDossier, RESOURCE_DOSSIERS.location)
    return
  }
  if (kind === 'organization') {
    onlyKeys(metadata, new Set(['organizationDossier']), 'metadata de organización')
    if (metadata.organizationDossier === undefined) return
    const dossier = record(metadata.organizationDossier, 'organizationDossier')
    onlyKeys(dossier, new Set(['publicProfile', 'narrative', 'sharedFields']), 'organizationDossier')
    for (const [section, allowed] of [['publicProfile', ORG_PUBLIC_FIELDS], ['narrative', ORG_NARRATIVE_FIELDS]]) {
      if (dossier[section] === undefined) continue
      const entries = record(dossier[section], `organizationDossier.${section}`)
      onlyKeys(entries, allowed, `organizationDossier.${section}`)
      for (const [field, value] of Object.entries(entries)) text(value, `organizationDossier.${section}.${field}`, 5000, true)
    }
    if (dossier.sharedFields !== undefined && (!Array.isArray(dossier.sharedFields) || dossier.sharedFields.length > ORG_PUBLIC_FIELDS.size || dossier.sharedFields.some(field => typeof field !== 'string' || !ORG_PUBLIC_FIELDS.has(field)) || new Set(dossier.sharedFields).size !== dossier.sharedFields.length)) throw new Error('organizationDossier.sharedFields no es válido.')
    return
  }
  if (kind === 'artifact' || kind === 'document') {
    const config = RESOURCE_DOSSIERS[kind]
    onlyKeys(metadata, new Set([config.key]), `metadata de ${kind}`)
    validateResourceDossier(metadata[config.key], config)
    return
  }
  throw new Error('El tipo de recurso no está permitido.')
}

function validateResourceDossier(raw, config) {
  if (raw === undefined) return
  const dossier = record(raw, config.key)
  onlyKeys(dossier, new Set(['publicProfile', 'narrative', 'sharedFields']), config.key)
  for (const [section, allowed] of [['publicProfile', config.public], ['narrative', config.narrative]]) {
    if (dossier[section] === undefined) continue
    const entries = record(dossier[section], `${config.key}.${section}`)
    onlyKeys(entries, allowed, `${config.key}.${section}`)
    for (const [field, value] of Object.entries(entries)) text(value, `${config.key}.${section}.${field}`, 5000, true)
  }
  if (dossier.sharedFields !== undefined && (!Array.isArray(dossier.sharedFields) || dossier.sharedFields.length > config.public.size || dossier.sharedFields.some(field => typeof field !== 'string' || !config.public.has(field)) || new Set(dossier.sharedFields).size !== dossier.sharedFields.length)) throw new Error(`${config.key}.sharedFields no es válido.`)
}

function validateCreateResource(proposal) {
  if (proposal.target !== null || proposal.expected !== null) throw new Error('Crear recurso no admite target ni expected.')
  const fields = changeMap(proposal)
  const allowed = new Set(['kind', 'name', 'summary', 'narratorNotes', 'metadata'])
  if ([...fields.keys()].some(field => !allowed.has(field))) throw new Error('El recurso contiene campos no permitidos.')
  const kind = fields.get('kind')
  if (!RESOURCE_KINDS.has(kind)) throw new Error('create_resource admite localización, organización, artefacto o documento; usa create_npc para PNJ.')
  text(fields.get('name'), 'name', 160)
  if (fields.has('summary')) text(fields.get('summary'), 'summary', 5000, true)
  if (fields.has('narratorNotes')) text(fields.get('narratorNotes'), 'narratorNotes', 12000, true)
  if (fields.has('metadata')) validateResourceMetadata(kind, fields.get('metadata'))
}

function validateUpdateResource(proposal) {
  const kind = proposal.target?.kind
  if (!RESOURCE_KINDS.has(kind) || !proposal.target?.id) throw new Error('La actualización necesita el UUID de una localización, organización, artefacto o documento.')
  const fields = changeMap(proposal)
  const dossierConfig = RESOURCE_DOSSIERS[kind]
  const allowedFields = new Set(['name', 'summary', 'narratorNotes'])
  if (kind === 'location') allowedFields.add('metadata.parentLocationId')
  if (dossierConfig) {
    for (const field of [...dossierConfig.public]) allowedFields.add(`metadata.${dossierConfig.key}.publicProfile.${field}`)
    for (const field of [...dossierConfig.narrative]) allowedFields.add(`metadata.${dossierConfig.key}.narrative.${field}`)
    allowedFields.add(`metadata.${dossierConfig.key}.sharedFields`)
  }
  if (kind === 'organization') {
    for (const section of ['publicProfile', 'narrative']) {
      const allowed = section === 'publicProfile' ? ORG_PUBLIC_FIELDS : ORG_NARRATIVE_FIELDS
      for (const field of [...allowed]) allowedFields.add(`metadata.organizationDossier.${section}.${field}`)
    }
    allowedFields.add('metadata.organizationDossier.sharedFields')
  }
  if ([...fields.keys()].some(field => !allowedFields.has(field))) throw new Error('La actualización contiene campos que no se pueden importar.')
  if (fields.size === 0) throw new Error('La propuesta no contiene cambios.')
  for (const [field, value] of fields) {
    if (field === 'name') text(value, field, 160)
    else if (field === 'summary') text(value, field, 5000, true)
    else if (field === 'narratorNotes') text(value, field, 12000, true)
    else if (field === 'metadata.parentLocationId' && value !== null && (typeof value !== 'string' || !UUID.test(value))) throw new Error('metadata.parentLocationId no es un UUID válido.')
    else if (field.endsWith('.sharedFields')) {
      const shared = kind === 'organization' ? ORG_PUBLIC_FIELDS : dossierConfig?.public
      if (!Array.isArray(value) || !shared || value.length > shared.size || value.some(entry => typeof entry !== 'string' || !shared.has(entry)) || new Set(value).size !== value.length) throw new Error(`${field} no es válido.`)
    } else if (field.startsWith('metadata.')) text(value, field, 5000, true)
  }
  validateExpectedFields(proposal)
  const expected = new Set(proposal.expected.fields.map(item => item.field))
  if (expected.size !== fields.size || [...expected].some(field => !fields.has(field))) throw new Error('Los valores esperados deben corresponder exactamente a los campos que cambian.')
}

function changeMap(proposal) { return new Map(proposal.changes.map(change => [change.field, change.value])) }
function validateNpcFields(fields, { creation = false, motivationOnly = false } = {}) {
  const allowedBase = new Set(['name', 'summary', 'narratorNotes'])
  const narrative = [...fields.keys()].filter(field => field.startsWith('narrative.'))
  if (narrative.some(field => !NPC_NARRATIVE_FIELDS.has(field.slice('narrative.'.length)))) throw new Error('La propuesta contiene un campo narrativo de PNJ no permitido.')
  if (fields.has('npcDossier') && !creation) throw new Error('npcDossier completo solo se admite al crear un PNJ.')
  const dossierChanges = [...fields.keys()].filter(field => field.startsWith('npcDossier.'))
  if (dossierChanges.some(field => !NPC_DOSSIER_UPDATE_FIELDS.has(field.slice('npcDossier.'.length)))) throw new Error('La propuesta de PNJ contiene campos de dossier no permitidos.')
  if ([...fields.keys()].some(field => !allowedBase.has(field) && field !== 'npcDossier' && !field.startsWith('narrative.') && !field.startsWith('npcDossier.'))) throw new Error('La propuesta de PNJ contiene cambios no permitidos.')
  if (motivationOnly && [...fields.keys()].some(field => !field.startsWith('narrative.'))) throw new Error('La motivación solo puede cambiar campos narrativos privados del PNJ.')
  if (creation && (!fields.has('name') || typeof fields.get('name') !== 'string' || !fields.get('name').trim())) throw new Error('Crear PNJ requiere un nombre.')
  if (fields.has('npcDossier')) validateNpcDossier(fields.get('npcDossier'))
  for (const field of dossierChanges) validateNpcDossier({ [field.slice('npcDossier.'.length)]: fields.get(field) })
  for (const [field, value] of fields) {
    if (field === 'name') text(value, field, 160)
    else if (field === 'summary') text(value, field, 5000, true)
    else if (field === 'narratorNotes') text(value, field, 12000, true)
    else if (field.startsWith('narrative.')) text(value, field, 5000, true)
  }
  if (fields.has('npcDossier') && [...fields.keys()].some(field => field.startsWith('narrative.') && Object.hasOwn(fields.get('npcDossier')?.narrative ?? {}, field.slice('narrative.'.length)))) throw new Error('No repitas un campo narrativo dentro y fuera de npcDossier.')
}
function validateExpectedFields(proposal) {
  if (!proposal.expected || !Array.isArray(proposal.expected.fields)) throw new Error('La actualización necesita los valores actuales esperados para detectar conflictos.')
  const expected = new Set(proposal.expected.fields.map(item => item.field))
  for (const change of proposal.changes) if (!expected.has(change.field)) throw new Error(`Falta el valor esperado de ${change.field}.`)
}
function validateNpcWrite(proposal, motivationOnly = false) {
  if (!proposal.target || proposal.target.kind !== 'npc') throw new Error('La actualización necesita un PNJ canónico como destino.')
  const fields = changeMap(proposal)
  validateNpcFields(fields, { motivationOnly })
  validateExpectedFields(proposal)
  if (typeof proposal.expected?.updatedAt !== 'string' || Number.isNaN(Date.parse(proposal.expected.updatedAt))) throw new Error('Actualizar un PNJ requiere expected.updatedAt válido para evitar sobrescribir cambios concurrentes.')
}
function validateCreateNpc(proposal) {
  if (proposal.target !== null || proposal.expected !== null) throw new Error('Crear PNJ no admite target ni expected.')
  validateNpcFields(changeMap(proposal), { creation: true })
}
function validateCreateStory(proposal) {
  if (proposal.target !== null || proposal.expected !== null) throw new Error('Crear historia no admite target ni expected.')
  const fields = changeMap(proposal)
  const allowed = new Set(['title', 'type', 'premise', 'stakes', 'narratorNotes', 'narrativeContext'])
  if ([...fields.keys()].some(field => !allowed.has(field))) throw new Error('La historia contiene cambios no permitidos.')
  text(fields.get('title'), 'title', 160)
  if (fields.has('type') && !['main_arc', 'secondary_arc', 'personal_arc'].includes(fields.get('type'))) throw new Error('El tipo de historia no es válido.')
  for (const field of ['premise', 'stakes']) if (fields.has(field)) text(fields.get(field), field, 4000, true)
  if (fields.has('narratorNotes')) text(fields.get('narratorNotes'), 'narratorNotes', 12000, true)
  if (fields.has('narrativeContext')) {
    const context = record(fields.get('narrativeContext'), 'El contexto de historia')
    onlyKeys(context, new Set([...STORY_CONTEXT_FIELDS, 'participants']), 'El contexto de historia')
    for (const [key, value] of Object.entries(context)) {
      if (key === 'participants') validateStoryParticipants(value, 'narrativeContext.participants')
      else text(value, `narrativeContext.${key}`, 4000, true)
    }
  }
}
function validateStoryParticipants(value, label) {
  if (!Array.isArray(value) || value.length > 100) throw new Error(`${label} debe ser una lista de hasta 100 actores.`)
  const fields = new Set(['role', 'objective', 'motivation', 'hiddenInterest', 'knownInformation', 'hiddenInformation', 'willingness', 'participationStatus'])
  const seen = new Set()
  for (const [index, raw] of value.entries()) {
    const participant = record(raw, `${label}[${index}]`)
    onlyKeys(participant, new Set(['kind', 'id', ...fields]), `${label}[${index}]`)
    if (!['character', 'npc', 'organization'].includes(participant.kind) || typeof participant.id !== 'string' || !UUID.test(participant.id)) throw new Error(`${label}[${index}] debe identificar un actor vinculado mediante kind e ID persistente.`)
    const key = `${participant.kind}:${participant.id}`
    if (seen.has(key)) throw new Error(`${label} no admite actores duplicados.`)
    seen.add(key)
    for (const field of fields) if (Object.hasOwn(participant, field)) text(participant[field], `${label}[${index}].${field}`, 4000, true)
  }
}
function validateLinkStorySession(proposal) {
  requireRevisionTarget(proposal, 'story')
  const fields = changeMap(proposal)
  if (fields.size !== 1 || typeof fields.get('sessionId') !== 'string' || !UUID.test(fields.get('sessionId'))) throw new Error('Vincular sesión requiere un UUID de sesión y no admite otros cambios.')
  if (!Array.isArray(proposal.expected.fields) || proposal.expected.fields.length !== 1 || proposal.expected.fields[0].field !== 'sessionIds' || !Array.isArray(proposal.expected.fields[0].value) || proposal.expected.fields[0].value.some(id => typeof id !== 'string' || !UUID.test(id))) throw new Error('Vincular sesión requiere la lista actual de sesiones de la historia para comprobar el conflicto.')
  if (new Set(proposal.expected.fields[0].value).size !== proposal.expected.fields[0].value.length) throw new Error('La lista de sesiones esperada contiene duplicados.')
  if (proposal.expected.fields[0].value.includes(fields.get('sessionId'))) throw new Error('La sesión ya figura vinculada a esta historia en la exportación.')
}
function validateUpdateStorySessionProgress(proposal) {
  requireRevisionTarget(proposal, 'story')
  const fields = changeMap(proposal)
  if (typeof fields.get('sessionId') !== 'string' || !UUID.test(fields.get('sessionId')) || !fields.has('progressNotes')) throw new Error('El avance requiere identificar una sesión vinculada y su nota nueva.')
  if ([...fields.keys()].some(field => !['sessionId', 'progressNotes'].includes(field))) throw new Error('El avance no puede modificar campos ajenos a la nota de progreso.')
  text(fields.get('progressNotes'), 'progressNotes', 2000, true)
  if (!Array.isArray(proposal.expected.fields)) throw new Error('El avance necesita los valores actuales de la sesión.')
  const expected = new Map(proposal.expected.fields.map(item => [item.field, item.value]))
  if (expected.size !== 2 || expected.get('sessionId') !== fields.get('sessionId') || !expected.has('progressNotes')) throw new Error('El avance debe comparar exactamente la sesión y la nota de progreso anterior.')
  text(expected.get('progressNotes'), 'expected.progressNotes', 2000, true)
}
function validateUpdateStoryStatus(proposal) {
  requireRevisionTarget(proposal, 'story')
  const fields = changeMap(proposal)
  if (!['planned', 'active', 'completed', 'archived'].includes(fields.get('status')) || [...fields.keys()].some(field => !['status', 'resolution', 'confirmed'].includes(field))) throw new Error('El estado propuesto para la historia no es válido.')
  if (!Array.isArray(proposal.expected.fields) || proposal.expected.fields.length !== 1 || proposal.expected.fields[0].field !== 'status' || !['planned', 'active', 'completed', 'archived'].includes(proposal.expected.fields[0].value)) throw new Error('La transición necesita el estado actual esperado de la historia.')
  const from = proposal.expected.fields[0].value, to = fields.get('status')
  const allowed = (from === 'planned' && ['active', 'archived'].includes(to)) || (from === 'active' && ['completed', 'archived'].includes(to)) || (from === 'completed' && to === 'archived')
  if (!allowed) throw new Error(`La transición de historia ${from} → ${to} no está permitida.`)
  if (to === 'completed') { text(fields.get('resolution'), 'resolution', 8000); if (fields.get('confirmed') !== true) throw new Error('Completar requiere una resolución y confirmación explícita en la propuesta aprobada.') }
  else if (fields.has('resolution') || fields.has('confirmed')) throw new Error('Solo la transición a completada admite resolución y confirmación.')
}
function validateUpdateStoryContext(proposal) {
  requireRevisionTarget(proposal, 'story')
  const fields = changeMap(proposal)
  const allowed = new Set([...STORY_CONTEXT_FIELDS].map(field => `narrativeContext.${field}`))
  if ([...fields.keys()].some(field => !allowed.has(field))) throw new Error('La actualización contiene campos de contexto de historia no permitidos.')
  if (fields.size === 0) throw new Error('La propuesta no contiene cambios.')
  for (const [field, value] of fields) text(value, field, 4000, true)
  validateExpectedFields(proposal)
  const expected = new Set(proposal.expected.fields.map(item => item.field))
  if (expected.size !== fields.size || [...expected].some(field => !fields.has(field))) throw new Error('Los valores esperados deben corresponder exactamente a los campos que cambian.')
}
function validateUpdateStoryVisibility(proposal, version) {
  if (version !== '1.5.0') throw new Error('update_story_visibility requiere propuestas 1.5.0.')
  requireRevisionTarget(proposal, 'story')
  const fields = changeMap(proposal)
  const allowed = new Set(['visibility', 'audienceUserIds', 'sharedSummary'])
  if (!fields.has('visibility') || !fields.has('audienceUserIds') || [...fields.keys()].some(field => !allowed.has(field))) throw new Error('La publicación requiere visibility y audienceUserIds, y solo admite esos campos y sharedSummary.')
  const visibility = fields.get('visibility')
  if (!['narrator_only', 'chronicle_participants', 'selected_players'].includes(visibility)) throw new Error('La visibilidad de historia no es válida.')
  const audience = fields.get('audienceUserIds')
  if (!Array.isArray(audience) || audience.some(id => typeof id !== 'string' || !UUID.test(id)) || new Set(audience).size !== audience.length) throw new Error('audienceUserIds debe ser una lista de UUID únicos.')
  if (visibility === 'selected_players' && audience.length === 0) throw new Error('La audiencia selectiva requiere al menos un jugador.')
  if (visibility !== 'selected_players' && audience.length !== 0) throw new Error('Solo selected_players puede incluir destinatarios concretos.')
  if (fields.has('sharedSummary')) text(fields.get('sharedSummary'), 'sharedSummary', 8000, true)
  validateExpectedFields(proposal)
  const expected = new Set(proposal.expected.fields.map(item => item.field))
  if (expected.size !== fields.size || [...expected].some(field => !fields.has(field))) throw new Error('Los valores esperados deben corresponder exactamente a los campos que cambian.')
}

function validateUpdateStory(proposal) {
  requireRevisionTarget(proposal, 'story')
  const fields = changeMap(proposal)
  const scalar = new Set(['title', 'type', 'premise', 'stakes', 'narratorNotes', 'sharedSummary'])
  const context = new Set([...STORY_CONTEXT_FIELDS].map(field => `narrativeContext.${field}`))
  const allowed = new Set([...scalar, ...context, 'narrativeContext.participants'])
  if (!fields.size || [...fields.keys()].some(field => !allowed.has(field))) throw new Error('La actualización de historia contiene campos no permitidos o está vacía.')
  if (fields.has('title')) text(fields.get('title'), 'title', 160)
  if (fields.has('type') && !['main_arc', 'secondary_arc', 'personal_arc'].includes(fields.get('type'))) throw new Error('El tipo de historia no es válido.')
  for (const field of ['premise', 'stakes']) if (fields.has(field)) text(fields.get(field), field, 4000, true)
  if (fields.has('narratorNotes')) text(fields.get('narratorNotes'), 'narratorNotes', 12000, true)
  if (fields.has('sharedSummary')) text(fields.get('sharedSummary'), 'sharedSummary', 8000, true)
  for (const [field, value] of fields) {
    if (context.has(field)) text(value, field, 4000, true)
    if (field === 'narrativeContext.participants') validateStoryParticipants(value, field)
  }
  validateExpectedFields(proposal)
  const expected = new Set(proposal.expected.fields.map(item => item.field))
  if (expected.size !== fields.size || [...expected].some(field => !fields.has(field))) throw new Error('Los valores esperados deben corresponder exactamente a los campos que cambian.')
}
function validateGuideExpected(expected, changes, label) {
  if (!expected || typeof expected !== 'object' || Array.isArray(expected) || !changes || typeof changes !== 'object' || Array.isArray(changes)) throw new Error(`${label} necesita expected y changes.`)
  const expectedNames = Object.keys(expected).sort()
  const changedNames = Object.keys(changes).sort()
  if (!changedNames.length || expectedNames.length !== changedNames.length || expectedNames.some((name, index) => name !== changedNames[index])) throw new Error(`${label} debe comparar exactamente cada campo modificado.`)
}
function validateGuideConnectionLabel(value, label) {
  if (typeof value !== 'string' || value.length > 120) throw new Error(`${label} debe ser una cadena de hasta 120 caracteres (se admite "").`)
}
function validateGuideAction(raw, index, version) {
  const label = `guide.actions[${index}]`
  const action = record(raw, label)
  if (typeof action.type !== 'string') throw new Error(`${label}.type no es válido.`)
  if (action.type === 'add_page') {
    onlyKeys(action, new Set(['type', 'page']), label)
    const page = record(action.page, `${label}.page`); onlyKeys(page, new Set(['id', 'title']), `${label}.page`)
    if (typeof page.id !== 'string' || !UUID.test(page.id)) throw new Error(`${label}.page.id debe ser UUID.`)
    text(page.title, `${label}.page.title`, 120)
  } else if (action.type === 'update_page') {
    onlyKeys(action, new Set(['type', 'pageId', 'expected', 'changes']), label)
    if (typeof action.pageId !== 'string' || !UUID.test(action.pageId)) throw new Error(`${label}.pageId debe ser UUID.`)
    const changes = record(action.changes, `${label}.changes`); onlyKeys(changes, new Set(['title']), `${label}.changes`)
    validateGuideExpected(action.expected, changes, label); text(changes.title, `${label}.title`, 120)
  } else if (action.type === 'add_card') {
    onlyKeys(action, new Set(['type', 'card']), label)
    const card = record(action.card, `${label}.card`)
    onlyKeys(card, new Set(['id', 'kind', 'title', 'summary', 'narratorNote', 'x', 'y', 'pageId']), `${label}.card`)
    if (typeof card.id !== 'string' || !UUID.test(card.id) || !['clue', 'npc', 'location', 'document', 'event', 'decision', 'outcome'].includes(card.kind)) throw new Error(`${label}.card necesita un UUID y tipo válido.`)
    text(card.title, `${label}.card.title`, 140)
    for (const field of ['summary', 'narratorNote']) if (card[field] !== undefined) text(card[field], `${label}.card.${field}`, field === 'summary' ? 1200 : 4000, true)
    for (const field of ['x', 'y']) if (!Number.isFinite(card[field]) || card[field] < 0 || card[field] > 5000) throw new Error(`${label}.card.${field} debe estar entre 0 y 5000.`)
    if (card.pageId !== undefined && (typeof card.pageId !== 'string' || !UUID.test(card.pageId))) throw new Error(`${label}.card.pageId debe ser UUID.`)
  } else if (action.type === 'update_card') {
    onlyKeys(action, new Set(['type', 'cardId', 'expected', 'changes']), label)
    if (typeof action.cardId !== 'string' || !UUID.test(action.cardId)) throw new Error(`${label}.cardId debe ser UUID.`)
    const changes = record(action.changes, `${label}.changes`)
    onlyKeys(changes, new Set(['title', 'summary', 'narratorNote', 'pageId', ...(['1.2.0', '1.3.0'].includes(version) ? ['state'] : [])]), `${label}.changes`)
    validateGuideExpected(action.expected, changes, label)
    if (changes.title !== undefined) text(changes.title, `${label}.title`, 140)
    if (changes.summary !== undefined) text(changes.summary, `${label}.summary`, 1200)
    if (changes.narratorNote !== undefined) text(changes.narratorNote, `${label}.narratorNote`, 4000)
    if (changes.pageId !== undefined && changes.pageId !== null && (typeof changes.pageId !== 'string' || !UUID.test(changes.pageId))) throw new Error(`${label}.pageId debe ser UUID o null.`)
    if (changes.state !== undefined && (changes.state !== 'resolved' || typeof changes.narratorNote !== 'string' || !changes.narratorNote.trim())) throw new Error(`${label}.state solo puede clasificar una tarjeta resuelta con nota privada sobre la rama superada.`)
  } else if (action.type === 'move_card') {
    onlyKeys(action, new Set(['type', 'cardId', 'expected', 'x', 'y']), label)
    if (typeof action.cardId !== 'string' || !UUID.test(action.cardId) || !Number.isFinite(action.x) || action.x < 0 || action.x > 5000 || !Number.isFinite(action.y) || action.y < 0 || action.y > 5000) throw new Error(`${label} contiene una posición inválida.`)
    validateGuideExpected(action.expected, { x: action.x, y: action.y }, label)
  } else if (action.type === 'add_connection') {
    onlyKeys(action, new Set(['type', 'connection']), label)
    const edge = record(action.connection, `${label}.connection`); onlyKeys(edge, new Set(['id', 'from', 'to', 'label', 'color']), `${label}.connection`)
    for (const field of ['id', 'from', 'to']) if (typeof edge[field] !== 'string' || !UUID.test(edge[field])) throw new Error(`${label}.connection.${field} debe ser UUID.`)
    validateGuideConnectionLabel(edge.label, `${label}.connection.label`)
    if (!['rose', 'gold', 'blue', 'green'].includes(edge.color)) throw new Error(`${label}.connection.color no es válido.`)
  } else if (action.type === 'update_connection') {
    onlyKeys(action, new Set(['type', 'connectionId', 'expected', 'changes']), label)
    if (typeof action.connectionId !== 'string' || !UUID.test(action.connectionId)) throw new Error(`${label}.connectionId debe ser UUID.`)
    const changes = record(action.changes, `${label}.changes`); onlyKeys(changes, new Set(['from', 'to', 'label', 'color']), `${label}.changes`)
    validateGuideExpected(action.expected, changes, label)
    for (const field of ['from', 'to']) if (changes[field] !== undefined && (typeof changes[field] !== 'string' || !UUID.test(changes[field]))) throw new Error(`${label}.${field} debe ser UUID.`)
    if (changes.label !== undefined) validateGuideConnectionLabel(changes.label, `${label}.label`)
    if (changes.color !== undefined && !['rose', 'gold', 'blue', 'green'].includes(changes.color)) throw new Error(`${label}.color no es válido.`)
  } else if (action.type === 'remove_connection') {
    if (!['1.2.0', '1.3.0'].includes(version)) throw new Error(`${label}: remove_connection requiere el formato de propuestas 1.2.0 o posterior.`)
    onlyKeys(action, new Set(['type', 'connectionId', 'expected']), label)
    if (typeof action.connectionId !== 'string' || !UUID.test(action.connectionId)) throw new Error(`${label}.connectionId debe ser UUID.`)
    const expected = record(action.expected, `${label}.expected`)
    onlyKeys(expected, new Set(['from', 'to', 'label', 'color']), `${label}.expected`)
    if (Object.keys(expected).length !== 4 || ['from', 'to'].some(field => typeof expected[field] !== 'string' || !UUID.test(expected[field]))) throw new Error(`${label}.expected debe incluir exactamente extremos, etiqueta y color exportados.`)
    validateGuideConnectionLabel(expected.label, `${label}.expected.label`)
    if (!['rose', 'gold', 'blue', 'green'].includes(expected.color)) throw new Error(`${label}.expected.color no es válido.`)
  } else if (action.type === 'add_appearance') {
    onlyKeys(action, new Set(['type', 'cardId', 'appearance']), label)
    if (typeof action.cardId !== 'string' || !UUID.test(action.cardId)) throw new Error(`${label}.cardId debe ser UUID.`)
    const appearance = record(action.appearance, `${label}.appearance`); onlyKeys(appearance, new Set(['pageId', 'sourcePageId', 'x', 'y']), `${label}.appearance`)
    for (const field of ['pageId', 'sourcePageId']) if (typeof appearance[field] !== 'string' || !UUID.test(appearance[field])) throw new Error(`${label}.appearance.${field} debe ser UUID.`)
    for (const field of ['x', 'y']) if (!Number.isFinite(appearance[field]) || appearance[field] < 0 || appearance[field] > 5000) throw new Error(`${label}.appearance.${field} debe estar entre 0 y 5000.`)
  } else if (action.type === 'move_appearance') {
    onlyKeys(action, new Set(['type', 'cardId', 'pageId', 'sourcePageId', 'expected', 'x', 'y']), label)
    for (const field of ['cardId', 'pageId', 'sourcePageId']) if (typeof action[field] !== 'string' || !UUID.test(action[field])) throw new Error(`${label}.${field} debe ser UUID.`)
    for (const field of ['x', 'y']) if (!Number.isFinite(action[field]) || action[field] < 0 || action[field] > 5000) throw new Error(`${label}.${field} debe estar entre 0 y 5000.`)
    validateGuideExpected(action.expected, { x: action.x, y: action.y }, label)
  } else if (action.type === 'link_resource') {
    onlyKeys(action, new Set(['type', 'cardId', 'resourceId']), label)
    for (const field of ['cardId', 'resourceId']) if (typeof action[field] !== 'string' || !UUID.test(action[field])) throw new Error(`${label}.${field} debe ser UUID.`)
  } else if (action.type === 'unlink_resource') {
    if (version !== '1.3.0') throw new Error(`La versión de propuestas no compatible: unlink_resource requiere el formato de propuestas 1.3.0 (${label}).`)
    onlyKeys(action, new Set(['type', 'cardId', 'resourceId', 'expected']), label)
    for (const field of ['cardId', 'resourceId']) if (typeof action[field] !== 'string' || !UUID.test(action[field])) throw new Error(`${label}.${field} debe ser UUID.`)
    const expected = record(action.expected, `${label}.expected`)
    onlyKeys(expected, new Set(['linked']), `${label}.expected`)
    if (Object.keys(expected).length !== 1 || expected.linked !== true) throw new Error(`${label}.expected debe ser exactamente { linked: true }.`)
  } else if (action.type === 'link_story') {
    onlyKeys(action, new Set(['type', 'cardId', 'storyLink']), label)
    if (typeof action.cardId !== 'string' || !UUID.test(action.cardId)) throw new Error(`${label}.cardId debe ser UUID.`)
    const link = record(action.storyLink, `${label}.storyLink`); onlyKeys(link, new Set(['id', 'storyId', 'cardId', 'label']), `${label}.storyLink`)
    for (const field of ['id', 'storyId']) if (typeof link[field] !== 'string' || !UUID.test(link[field])) throw new Error(`${label}.storyLink.${field} debe ser UUID.`)
    if (link.cardId !== undefined && (typeof link.cardId !== 'string' || !UUID.test(link.cardId))) throw new Error(`${label}.storyLink.cardId debe ser UUID.`)
    text(link.label, `${label}.storyLink.label`, 160)
  } else throw new Error(`${label}: tipo desconocido; no se permiten borrados.`)
}
function validateUpdateStoryGuide(proposal, version) {
  requireRevisionTarget(proposal, 'story')
  const fields = changeMap(proposal)
  if (fields.size !== 1 || !fields.has('guide.actions')) throw new Error('update_story_guide requiere únicamente guide.actions.')
  const actions = fields.get('guide.actions')
  if (!Array.isArray(actions) || actions.length < 1 || actions.length > 30) throw new Error('guide.actions debe contener entre 1 y 30 acciones.')
  actions.forEach((action, index) => validateGuideAction(action, index, version))
  const resourcePairs = new Set()
  for (const action of actions) {
    if (!['link_resource', 'unlink_resource'].includes(action.type)) continue
    const key = JSON.stringify([action.cardId, action.resourceId])
    if (resourcePairs.has(key)) throw new Error('Una propuesta no puede repetir ni invertir el vínculo del mismo recurso y tarjeta.')
    resourcePairs.add(key)
  }
}
function validateCreateSession(proposal) {
  if (proposal.target !== null || proposal.expected !== null) throw new Error('Crear sesión no admite target ni expected.')
  const fields = changeMap(proposal)
  const allowed = new Set(['sessionNumber', 'title', 'realDate', 'summary', 'narratorNotes', 'objective', 'plannedSummary', 'narrativeContext'])
  if (!fields.size || [...fields.keys()].some(field => !allowed.has(field))) throw new Error('La sesión contiene campos no permitidos o está vacía.')
  if (fields.has('sessionNumber') && fields.get('sessionNumber') !== null && (!Number.isInteger(fields.get('sessionNumber')) || fields.get('sessionNumber') < 0)) throw new Error('El número de sesión debe ser un entero no negativo o null.')
  if (fields.has('realDate') && fields.get('realDate') !== null && (typeof fields.get('realDate') !== 'string' || Number.isNaN(Date.parse(fields.get('realDate'))))) throw new Error('La fecha de sesión no es válida.')
  for (const field of ['title', 'objective', 'plannedSummary']) if (fields.has(field)) text(fields.get(field), field, 2000, true)
  if (fields.has('summary')) throw new Error('Una sesión nueva queda en preparación; summary registra resultados de juego y no puede importarse al crearla.')
  if (fields.has('narratorNotes')) text(fields.get('narratorNotes'), 'narratorNotes', 12000, true)
  if (fields.has('narrativeContext')) {
    const context = record(fields.get('narrativeContext'), 'El contexto de sesión')
    onlyKeys(context, SESSION_CONTEXT_FIELDS, 'El contexto de sesión')
    for (const [field, value] of Object.entries(context)) text(value, `narrativeContext.${field}`, 4000, true)
  }
}
function validateCreateGlobalHistoryEntry(proposal) {
  if (proposal.target !== null || proposal.expected !== null) throw new Error('Crear entrada de historia global no admite target ni expected.')
  const fields = changeMap(proposal)
  if ([...fields.keys()].some(field => !GLOBAL_HISTORY_FIELDS.has(field)) || !fields.size) throw new Error('La entrada de historia global contiene campos no permitidos o está vacía.')
  validateGlobalHistoryFields(fields, true)
  validateGlobalHistoryDates(fields)
}
function validateGlobalHistoryFields(fields, requireTitle = false) {
  if (requireTitle || fields.has('title')) text(fields.get('title'), 'title', 160)
  if (fields.has('periodLabel')) text(fields.get('periodLabel'), 'periodLabel', 120, true)
  if (fields.has('category') && !GLOBAL_HISTORY_CATEGORIES.has(fields.get('category'))) throw new Error('La categoría de historia global no es válida.')
  if (fields.has('sourceKind') && !GLOBAL_HISTORY_SOURCE_KINDS.has(fields.get('sourceKind'))) throw new Error('La procedencia de historia global no es válida.')
  if (fields.has('summary')) text(fields.get('summary'), 'summary', 1000, true)
  if (fields.has('content')) text(fields.get('content'), 'content', 20000, true)
  for (const field of ['startYear', 'endYear']) if (fields.has(field) && fields.get(field) !== null && (!Number.isInteger(fields.get(field)) || fields.get(field) < -100000 || fields.get(field) > 100000)) throw new Error(`${field} debe estar entre -100000 y 100000 o ser null.`)
  for (const field of ['startMonth', 'endMonth']) if (fields.has(field) && fields.get(field) !== null && (!Number.isInteger(fields.get(field)) || fields.get(field) < 1 || fields.get(field) > 12)) throw new Error(`${field} debe estar entre 1 y 12 o ser null.`)
  for (const field of ['startDay', 'endDay']) if (fields.has(field) && fields.get(field) !== null && (!Number.isInteger(fields.get(field)) || fields.get(field) < 1 || fields.get(field) > 31)) throw new Error(`${field} debe estar entre 1 y 31 o ser null.`)
  if (fields.has('tags') && (!Array.isArray(fields.get('tags')) || fields.get('tags').length > 20 || fields.get('tags').some(tag => typeof tag !== 'string' || !tag.trim() || tag.trim().length > 40))) throw new Error('tags admite hasta 20 etiquetas de 1 a 40 caracteres.')
}
function validateUpdateGlobalHistoryEntry(proposal) {
  if (proposal.target?.kind !== 'global_history_entry' || !UUID.test(proposal.target.id)) throw new Error('La actualización necesita el UUID de una entrada de historia global.')
  const fields = changeMap(proposal)
  if (!fields.size || [...fields.keys()].some(field => !GLOBAL_HISTORY_FIELDS.has(field))) throw new Error('La actualización de historia global contiene campos no permitidos o está vacía.')
  if (typeof proposal.expected?.updatedAt !== 'string' || Number.isNaN(Date.parse(proposal.expected.updatedAt))) throw new Error('La actualización de historia global requiere expected.updatedAt válido.')
  validateGlobalHistoryFields(fields)
  validateExpectedFields(proposal)
  const expected = new Set(proposal.expected.fields.map(item => item.field))
  if (expected.size !== fields.size || [...expected].some(field => !fields.has(field))) throw new Error('Los valores esperados deben corresponder exactamente a los campos que cambian.')
}
function validateGlobalHistoryDates(fields) {
  for (const prefix of ['start', 'end']) {
    const year = fields.get(`${prefix}Year`) ?? null
    const month = fields.get(`${prefix}Month`) ?? null
    const day = fields.get(`${prefix}Day`) ?? null
    if (year === null && (month !== null || day !== null)) throw new Error(`${prefix}Month y ${prefix}Day requieren ${prefix}Year.`)
    if ((month === null) !== (day === null)) throw new Error(`${prefix}Month y ${prefix}Day deben indicarse juntos.`)
    if (month !== null && day !== null) {
      const monthLength = month === 2 ? (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31
      if (day > monthLength) throw new Error(`La fecha ${prefix} no existe en el calendario.`)
    }
  }
  const start = [fields.get('startYear'), fields.get('startMonth') ?? 1, fields.get('startDay') ?? 1]
  const end = [fields.get('endYear'), fields.get('endMonth') ?? 12, fields.get('endDay') ?? 31]
  if (start[0] !== null && start[0] !== undefined && end[0] !== null && end[0] !== undefined) {
    for (let index = 0; index < start.length; index += 1) {
      if (start[index] < end[index]) break
      if (start[index] > end[index]) throw new Error('La fecha final no puede ser anterior a la fecha inicial.')
    }
  }
}
function validateCreateEvent(proposal) {
  if (proposal.target !== null || proposal.expected !== null) throw new Error('Registrar suceso no admite target ni expected.')
  const fields = changeMap(proposal)
  const allowed = new Set(['title', 'description', 'narratorNotes', 'narrativeTimeLabel', 'realDate', 'confirmed', 'visibility', 'audienceUserIds'])
  if ([...fields.keys()].some(field => !allowed.has(field))) throw new Error('El suceso contiene cambios no permitidos.')
  text(fields.get('title'), 'title', 160)
  if (fields.get('confirmed') !== true) throw new Error('Solo se puede registrar un suceso confirmado; la planificación debe permanecer en sesiones, escenas o movimientos del mundo.')
  const visibility = fields.get('visibility')
  const audience = fields.has('audienceUserIds') ? fields.get('audienceUserIds') : []
  if (visibility !== undefined && !['narrator_only', 'chronicle_participants', 'selected_players'].includes(visibility)) throw new Error('La visibilidad del suceso no es válida.')
  if (!Array.isArray(audience) || audience.length > 100 || audience.some(id => typeof id !== 'string' || !UUID.test(id)) || new Set(audience).size !== audience.length) throw new Error('La audiencia del suceso no es válida.')
  if (visibility === 'selected_players' ? audience.length === 0 : audience.length > 0) throw new Error('La audiencia debe coincidir con la visibilidad seleccionada.')
  for (const field of ['description', 'narratorNotes', 'narrativeTimeLabel']) if (fields.has(field)) text(fields.get(field), field, field === 'narratorNotes' ? 12000 : 4000, true)
  if (fields.has('realDate') && fields.get('realDate') !== null && (typeof fields.get('realDate') !== 'string' || Number.isNaN(Date.parse(fields.get('realDate'))))) throw new Error('La fecha del suceso no es válida.')
}
const EVENT_TEXT_FIELDS = new Set(['title', 'description', 'narratorNotes', 'narrativeTimeLabel'])
const EVENT_RELATION_KINDS = new Set(['characterIds', 'npcIds', 'locationIds', 'resourceIds', 'organizationIds', 'artifactIds', 'documentIds', 'otherResourceIds', 'storyIds', 'sessionIds', 'sceneIds'])
function validateEventProposal(proposal) {
  requireRevisionTarget(proposal, 'event')
  const fields = changeMap(proposal)
  const expected = proposal.expected.fields
  if (!Array.isArray(expected)) throw new Error('La propuesta necesita precondiciones de campo.')
  const expectedMap = new Map(expected.map(item => [item.field, item.value]))
  const requireExpected = field => { if (!expectedMap.has(field)) throw new Error(`Falta la precondición actual de ${field}.`) }
  const operation = proposal.operation
  if (operation === 'update_event') {
    if ([...fields.keys()].some(field => !EVENT_TEXT_FIELDS.has(field) && field !== 'realDate')) throw new Error('La propuesta incluye campos no editables.')
    if (fields.has('title')) text(fields.get('title'), 'title', 160)
    for (const field of ['description', 'narratorNotes', 'narrativeTimeLabel']) if (fields.has(field)) text(fields.get(field), field, field === 'narratorNotes' ? 12000 : 4000, true)
    if (fields.has('realDate') && fields.get('realDate') !== null && (typeof fields.get('realDate') !== 'string' || Number.isNaN(Date.parse(fields.get('realDate'))))) throw new Error('La fecha no es válida.')
    for (const field of fields.keys()) requireExpected(field)
  } else if (operation === 'update_event_visibility') {
    if ([...fields.keys()].some(field => !['visibility', 'audienceUserIds'].includes(field)) || !['narrator_only', 'chronicle_participants', 'selected_players'].includes(fields.get('visibility'))) throw new Error('La visibilidad no es válida.')
    const audience = fields.get('audienceUserIds')
    if (!Array.isArray(audience) || audience.length > 100 || audience.some(id => typeof id !== 'string' || !UUID.test(id)) || new Set(audience).size !== audience.length) throw new Error('La audiencia no es válida.')
    requireExpected('visibility'); requireExpected('audienceUserIds')
    if (fields.get('visibility') === 'selected_players' && !audience.length) throw new Error('La audiencia seleccionada no puede estar vacía.')
  } else if (operation === 'reorder_event') {
    if (fields.size !== 1 || !Number.isSafeInteger(fields.get('timelineOrder')) || fields.get('timelineOrder') < 0) throw new Error('La posición narrativa no es válida.')
    requireExpected('timelineOrder'); requireExpected('timelineRevision')
    if (!Number.isSafeInteger(expectedMap.get('timelineRevision')) || expectedMap.get('timelineRevision') < 0) throw new Error('Falta una revisión de cronología válida.')
  } else if (operation === 'link_event_entities' || operation === 'unlink_event_entities') {
    if ([...fields.keys()].some(field => ![...EVENT_RELATION_KINDS].some(kind => field === `add.${kind}` || field === `remove.${kind}`))) throw new Error('Tipo de vínculo no permitido.')
    for (const [field, ids] of fields) {
      if (!Array.isArray(ids) || ids.length > 100 || ids.some(id => typeof id !== 'string' || !UUID.test(id)) || new Set(ids).size !== ids.length) throw new Error(`Lista no válida: ${field}.`)
      if ((operation === 'link_event_entities' && !field.startsWith('add.')) || (operation === 'unlink_event_entities' && !field.startsWith('remove.'))) throw new Error('Operación y cambio de vínculo no coinciden.')
      requireExpected(`relations.${field.slice(field.indexOf('.') + 1)}`)
      if (field.endsWith('.resourceIds')) {
        const previous = expectedMap.get('relations.resourceIds')
        if (!Array.isArray(previous) ||
            previous.some(id => typeof id !== 'string' || !UUID.test(id)) ||
            new Set(previous).size !== previous.length) {
          throw new Error('Precondicion de recursos antiguos no valida.')
        }
        if (field.startsWith('remove.') && ids.some(id => !previous.includes(id))) {
          throw new Error('El recurso no figura en las relaciones anteriores.')
        }
      }
    }
  } else if (operation === 'link_story_event' || operation === 'unlink_story_event') {
    if (fields.size !== 1 || typeof fields.get('storyId') !== 'string' || !UUID.test(fields.get('storyId'))) throw new Error('La historia vinculada no es válida.')
    requireExpected('relations.storyIds')
  } else if (operation === 'archive_event' || operation === 'restore_event') {
    const expectedStatus = operation === 'archive_event' ? 'active' : 'archived'
    const proposedStatus = operation === 'archive_event' ? 'archived' : 'active'
    if (fields.size !== 1 || fields.get('status') !== proposedStatus || expectedMap.get('status') !== expectedStatus) throw new Error('El estado esperado no coincide.')
  }
}
function requireRevisionTarget(proposal, kind) {
  if (!proposal.target || proposal.target.kind !== kind || !proposal.expected || !Number.isInteger(proposal.expected.revision) || proposal.expected.revision < 1) throw new Error(`La operación necesita un destino ${kind} y su revisión actual.`)
}
function validateRecordConsequence(proposal) {
  requireRevisionTarget(proposal, 'story')
  const fields = changeMap(proposal)
  if ([...fields.keys()].some(field => field !== 'consequence')) throw new Error('La consecuencia contiene campos no permitidos.')
  text(fields.get('consequence'), 'La consecuencia', 4000)
  if (!Array.isArray(proposal.expected.fields)) throw new Error('La consecuencia necesita el valor esperado actual.')
  if (!proposal.expected.fields.some(item => item.field === 'confirmedConsequences')) throw new Error('Falta el valor esperado de las consecuencias confirmadas.')
}
function validateResolveClue(proposal) {
  requireRevisionTarget(proposal, 'story')
  const fields = changeMap(proposal)
  if (fields.size !== 1 || fields.get('state') !== 'resolved') throw new Error('Resolver una pista solo permite pasarla al estado resolved.')
  if (!Array.isArray(proposal.expected.fields)) throw new Error('La resolución necesita la tarjeta y el estado esperado.')
  if (!proposal.expected.fields.some(item => item.field === 'card.state' && item.value === 'discovered')) throw new Error('Solo se puede resolver una pista que conste como descubierta.')
  if (!proposal.expected.fields.some(item => item.field === 'card.id')) throw new Error('Falta el identificador de la tarjeta esperada.')
}
function validateUpdateKnowledgeCard(proposal) {
  requireRevisionTarget(proposal, 'story')
  const fields = changeMap(proposal)
  const allowed = new Set(['knowledge.classification', 'knowledge.whoKnows', 'knowledge.knownBy', 'knowledge.references'])
  if (!fields.size || [...fields.keys()].some(field => !allowed.has(field))) throw new Error('La actualización de conocimiento contiene campos no permitidos o está vacía.')
  validateExpectedFields(proposal)
  const expected = new Set(proposal.expected.fields.map(item => item.field))
  if (!expected.has('card.id') || expected.size !== fields.size + 1 || [...fields.keys()].some(field => !expected.has(field))) throw new Error('La propuesta debe incluir el ID de la tarjeta y el valor previo de cada campo modificado.')
  const cardId = proposal.expected.fields.find(item => item.field === 'card.id')?.value
  if (typeof cardId !== 'string' || !UUID.test(cardId)) throw new Error('El ID de la tarjeta debe ser un UUID válido.')
  if (fields.has('knowledge.classification') && fields.get('knowledge.classification') !== null && !['confirmed', 'false', 'rumor', 'hypothesis'].includes(fields.get('knowledge.classification'))) throw new Error('La clasificación del conocimiento no es válida.')
  if (fields.has('knowledge.whoKnows')) text(fields.get('knowledge.whoKnows'), 'knowledge.whoKnows', 1000, true)
  if (fields.has('knowledge.references')) validateKnowledgeReferences(fields.get('knowledge.references'))
  if (fields.has('knowledge.knownBy')) validateKnowledgeActors(fields.get('knowledge.knownBy'))
}
function validateCreateKnowledgeCard(proposal) {
  requireRevisionTarget(proposal, 'story')
  const fields = changeMap(proposal)
  const allowed = new Set(['card.kind', 'card.title', 'card.summary', 'card.narratorNote', 'card.resourceIds', 'knowledge.classification', 'knowledge.whoKnows', 'knowledge.knownBy', 'knowledge.references'])
  if ([...fields.keys()].some(field => !allowed.has(field))) throw new Error('La tarjeta de conocimiento contiene campos no permitidos.')
  if (!['clue','document'].includes(fields.get('card.kind'))) throw new Error('Una tarjeta de conocimiento debe ser de tipo pista o documento.')
  text(fields.get('card.title'), 'card.title', 140)
  if (fields.has('card.summary')) text(fields.get('card.summary'), 'card.summary', 1200, true)
  if (fields.has('card.narratorNote')) text(fields.get('card.narratorNote'), 'card.narratorNote', 4000, true)
  if (fields.has('card.resourceIds')) {
    const ids = fields.get('card.resourceIds')
    if (!Array.isArray(ids) || ids.length > 12 || ids.some(id => typeof id !== 'string' || !UUID.test(id)) || new Set(ids).size !== ids.length) throw new Error('card.resourceIds debe contener hasta 12 recursos únicos existentes.')
  }
  if (fields.has('knowledge.classification') && fields.get('knowledge.classification') !== null && !['confirmed', 'false', 'rumor', 'hypothesis'].includes(fields.get('knowledge.classification'))) throw new Error('La clasificación del conocimiento no es válida.')
  if (fields.has('knowledge.whoKnows')) text(fields.get('knowledge.whoKnows'), 'knowledge.whoKnows', 1000, true)
  if (fields.has('knowledge.references')) validateKnowledgeReferences(fields.get('knowledge.references'))
  if (fields.has('knowledge.knownBy')) validateKnowledgeActors(fields.get('knowledge.knownBy'))
}
function validateLinkStoryParticipant(proposal) {
  requireRevisionTarget(proposal, 'story')
  const fields = changeMap(proposal)
  if ([...fields.keys()].some(field => !['participant.id', 'participant.kind'].includes(field)) || typeof fields.get('participant.id') !== 'string' || !UUID.test(fields.get('participant.id')) || !['character','npc','organization'].includes(fields.get('participant.kind'))) throw new Error('La vinculación debe identificar un personaje, PNJ u organización existente.')
  if (!Array.isArray(proposal.expected.fields) || proposal.expected.fields.length !== 1 || proposal.expected.fields[0].field !== 'participant.linked' || proposal.expected.fields[0].value !== false) throw new Error('La vinculación requiere confirmar que el actor todavía no está asociado a la historia.')
}
function validateKnowledgeReferences(value) {
  if (!Array.isArray(value) || value.length > 24) throw new Error('knowledge.references admite hasta 24 entidades.')
  const kinds = new Set(['character', 'npc', 'location', 'event', 'story', 'session', 'scene'])
  const seen = new Set()
  for (const [index, raw] of value.entries()) {
    const item = record(raw, `knowledge.references[${index}]`)
    onlyKeys(item, new Set(['kind', 'id']), `knowledge.references[${index}]`)
    if (!kinds.has(item.kind) || typeof item.id !== 'string' || !UUID.test(item.id)) throw new Error(`knowledge.references[${index}] no contiene un tipo e ID válidos.`)
    const key = `${item.kind}:${item.id}`
    if (seen.has(key)) throw new Error('knowledge.references no admite referencias duplicadas.')
    seen.add(key)
  }
}
function validateKnowledgeActors(value) {
  if (!Array.isArray(value) || value.length > 50) throw new Error('knowledge.knownBy admite hasta 50 actores.')
  const seen = new Set()
  for (const [index, raw] of value.entries()) {
    const actor = record(raw, `knowledge.knownBy[${index}]`)
    onlyKeys(actor, new Set(['kind', 'id', 'state']), `knowledge.knownBy[${index}]`)
    if (!['character', 'npc'].includes(actor.kind) || typeof actor.id !== 'string' || !UUID.test(actor.id) || !['knows', 'suspects', 'misled', 'unaware'].includes(actor.state)) throw new Error(`knowledge.knownBy[${index}] no es válido.`)
    const key = `${actor.kind}:${actor.id}`
    if (seen.has(key)) throw new Error('knowledge.knownBy no admite actores duplicados.')
    seen.add(key)
  }
}
function validateUpdateRelationship(proposal) {
  requireRevisionTarget(proposal, 'relationship')
  const fields = changeMap(proposal)
  const allowed = new Set(['label', 'relationType', 'direction', ...[...RELATION_NARRATIVE_FIELDS].map(field => `narrative.${field}`)])
  if ([...fields.keys()].some(field => !allowed.has(field))) throw new Error('La propuesta de relación contiene campos no permitidos.')
  if (!fields.size) throw new Error('La propuesta de relación no contiene cambios.')
  if (fields.has('label')) text(fields.get('label'), 'La etiqueta', 120, true)
  if (fields.has('relationType') && !['family','sire','mentor','friendship','alliance','love','rivalry','enemy','authority','debt','blood','manipulation','suspicion','custom'].includes(fields.get('relationType'))) throw new Error('El tipo de relación no es válido.')
  if (fields.has('direction') && !['forward','both','none'].includes(fields.get('direction'))) throw new Error('La dirección de relación no es válida.')
  for (const [field, value] of fields) if (field.startsWith('narrative.')) {
    if (field === 'narrative.trustLevel') {
      if (value !== null && (!Number.isInteger(value) || value < 0 || value > 5)) throw new Error('La confianza debe estar entre 0 y 5 o ser null.')
    } else text(value, field, 4000, true)
  }
  validateExpectedFields(proposal)
}
function validateUpdateNpcMechanics(proposal) {
  if (!proposal.target || proposal.target.kind !== 'npc') throw new Error('La actualización mecánica necesita un PNJ canónico como destino.')
  const fields = changeMap(proposal)
  const allowed = new Set(['npcDossier.attributes', 'npcDossier.skills', 'npcDossier.disciplines', 'npcDossier.disciplineDetails', 'npcDossier.disciplineEntries', 'npcDossier.influence', 'npcDossier.resources', 'npcDossier.nature', 'npcDossier.vampiricState', 'npcDossier.skillSpecialties', 'npcDossier.advantages', 'npcDossier.rituals'])
  if ([...fields.keys()].some(field => !allowed.has(field))) throw new Error('La propuesta mecánica contiene campos no permitidos.')
  if (!fields.size) throw new Error('La propuesta no contiene cambios mecánicos.')
  for (const [field, value] of fields) validateNpcDossier({ [field.slice('npcDossier.'.length)]: value })
  if (typeof proposal.expected?.updatedAt !== 'string' || Number.isNaN(Date.parse(proposal.expected.updatedAt))) throw new Error('La actualización mecánica necesita expected.updatedAt válido.')
  if (!Array.isArray(proposal.expected.fields)) throw new Error('La actualización mecánica necesita los valores actuales esperados.')
  const expected = new Set(proposal.expected.fields.map(item => item.field))
  if (expected.size !== fields.size || [...expected].some(field => !fields.has(field))) throw new Error('Los valores esperados deben corresponder exactamente a los campos que cambian.')
}

/** Parse and validate the exchange envelope. Unsupported catalog operations remain visible but cannot be applied. */
export function parseProposalDocument(source, chronicleId) {
  if (typeof source !== 'string' || new TextEncoder().encode(source).byteLength > MAX_PROPOSAL_BYTES) throw new Error('El archivo supera el límite de 1 MiB.')
  let parsed
  try { parsed = JSON.parse(source) } catch { throw new Error('El archivo no contiene JSON válido.') }
  const root = record(parsed, 'La propuesta')
  onlyKeys(root, new Set(['schema', 'schemaVersion', 'chronicleId', 'sourceExport', 'proposals']), 'El documento')
  if (root.schema !== PROPOSAL_SCHEMA || !PROPOSAL_VERSIONS.has(root.schemaVersion)) throw new Error('Formato o versión de propuestas no compatible.')
  if (!UUID.test(root.chronicleId) || root.chronicleId !== chronicleId) throw new Error('La propuesta no pertenece a esta crónica.')
  const sourceExport = record(root.sourceExport, 'sourceExport')
  onlyKeys(sourceExport, new Set(['schema', 'schemaVersion', 'generatedAt']), 'sourceExport')
  if (sourceExport.schema !== EXPORT_SCHEMA || !EXPORT_VERSIONS.has(sourceExport.schemaVersion) || typeof sourceExport.generatedAt !== 'string' || Number.isNaN(Date.parse(sourceExport.generatedAt))) throw new Error('La exportación de origen no es compatible.')
  if (!Array.isArray(root.proposals) || root.proposals.length < 1 || root.proposals.length > MAX_PROPOSALS) throw new Error(`El documento debe contener entre 1 y ${MAX_PROPOSALS} propuestas.`)
  const clientIds = new Set()
  const proposals = root.proposals.map((raw, index) => {
    const item = record(raw, `Propuesta ${index + 1}`)
    onlyKeys(item, new Set(['clientId', 'operation', 'target', 'expected', 'changes', 'reason', 'sourceRefs']), `Propuesta ${index + 1}`)
    text(item.clientId, 'clientId', 80)
    if (clientIds.has(item.clientId)) throw new Error(`clientId repetido: ${item.clientId}`)
    clientIds.add(item.clientId)
    if (typeof item.operation !== 'string' || !OPERATIONS.has(item.operation)) throw new Error(`Operación desconocida en ${item.clientId}.`)
    if (EVENT_OPERATIONS_V16.has(item.operation) && root.schemaVersion !== '1.6.0') throw new Error('Las operaciones avanzadas de cronología requieren propuestas 1.6.0.')
    if (EVENT_OPERATIONS_V16.has(item.operation) && sourceExport.schemaVersion !== '1.9.0') throw new Error('Las operaciones avanzadas de cronología requieren una exportación 1.9.0.')
    if (item.operation === 'update_story_guide' && !['1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.5.0', '1.6.0'].includes(root.schemaVersion)) throw new Error('Formato o versión de propuestas no compatible: update_story_guide requiere el formato de propuestas 1.1.0 o posterior.')
    if (['create_temporary_resource_slot', 'update_temporary_resource_slot', 'instantiate_temporary_resource', 'attach_temporary_resource', 'release_temporary_resource', 'promote_temporary_resource'].includes(item.operation)) {
      if (!['1.4.0', '1.5.0', '1.6.0'].includes(root.schemaVersion)) throw new Error('Las operaciones de ciclo de vida temporal requieren el formato de propuestas 1.4.0.')
    }
    if (item.target !== null) {
      const target = record(item.target, `target de ${item.clientId}`)
      onlyKeys(target, new Set(['kind', 'id']), `target de ${item.clientId}`)
      if (typeof target.kind !== 'string' || typeof target.id !== 'string' || !UUID.test(target.id)) throw new Error(`target no válido en ${item.clientId}.`)
    }
    if (item.expected !== null) {
      const expected = record(item.expected, `expected de ${item.clientId}`)
      onlyKeys(expected, new Set(['revision', 'updatedAt', 'fields']), `expected de ${item.clientId}`)
      if (expected.revision !== undefined && (!Number.isInteger(expected.revision) || expected.revision < 0)) throw new Error(`Revisión esperada no válida en ${item.clientId}.`)
      if (expected.updatedAt !== undefined && (typeof expected.updatedAt !== 'string' || Number.isNaN(Date.parse(expected.updatedAt)))) throw new Error(`expected.updatedAt no válido en ${item.clientId}.`)
      if (expected.fields !== undefined && (!Array.isArray(expected.fields) || expected.fields.length > 20)) throw new Error(`Campos esperados no válidos en ${item.clientId}.`)
      if (expected.fields !== undefined) {
        const expectedNames = new Set()
        for (const rawField of expected.fields) {
          const field = record(rawField, `expected.fields de ${item.clientId}`)
          onlyKeys(field, new Set(['field', 'value']), `expected.fields de ${item.clientId}`)
          if (typeof field.field !== 'string' || expectedNames.has(field.field) || !Object.hasOwn(field, 'value')) throw new Error(`Campo esperado no válido en ${item.clientId}.`)
          expectedNames.add(field.field)
        }
      }
    }
    if (!Array.isArray(item.changes) || item.changes.length < 1 || item.changes.length > 20) throw new Error(`changes no válido en ${item.clientId}.`)
    const fields = new Set()
    for (const [changeIndex, rawChange] of item.changes.entries()) {
      const change = record(rawChange, `change ${changeIndex + 1} de ${item.clientId}`)
      onlyKeys(change, new Set(['field', 'value']), `change de ${item.clientId}`)
      text(change.field, `field de ${item.clientId}`, 120)
      if (fields.has(change.field)) throw new Error(`Campo repetido en ${item.clientId}: ${change.field}`)
      fields.add(change.field)
      if (!Object.hasOwn(change, 'value')) throw new Error(`Falta value en ${item.clientId}.`)
    }
    if (item.reason !== undefined) text(item.reason, `reason de ${item.clientId}`, 1000, true)
    if (item.sourceRefs !== undefined) {
      if (!Array.isArray(item.sourceRefs) || item.sourceRefs.length > 20) throw new Error(`sourceRefs no válido en ${item.clientId}.`)
      item.sourceRefs.forEach((value, i) => ref(value, `sourceRef ${i + 1} de ${item.clientId}`))
    }
    if (item.operation === 'create_scene') validateCreateScene(item)
    if (item.operation === 'update_story_milestone') validateMilestone(item)
    if (item.operation === 'link_resources') validateResourceLink(item)
    if (item.operation === 'create_npc') validateCreateNpc(item)
    if (item.operation === 'create_resource') validateCreateResource(item)
    if (item.operation === 'update_resource') validateUpdateResource(item)
    if (item.operation === 'update_npc') validateNpcWrite(item)
    if (item.operation === 'update_npc_motivation') validateNpcWrite(item, true)
    if (item.operation === 'create_story') validateCreateStory(item)
    if (item.operation === 'create_event') validateCreateEvent(item)
    if (['update_event','reorder_event','link_event_entities','unlink_event_entities','link_story_event','unlink_story_event','archive_event','restore_event','update_event_visibility'].includes(item.operation)) validateEventProposal(item)
    if (item.operation === 'record_consequence') validateRecordConsequence(item)
    if (item.operation === 'resolve_clue') validateResolveClue(item)
    if (item.operation === 'update_knowledge_card') validateUpdateKnowledgeCard(item)
    if (item.operation === 'update_relationship') validateUpdateRelationship(item)
    if (item.operation === 'update_story_context') validateUpdateStoryContext(item)
    if (item.operation === 'link_story_session') validateLinkStorySession(item)
    if (item.operation === 'update_story_session_progress') validateUpdateStorySessionProgress(item)
    if (item.operation === 'update_story_status') validateUpdateStoryStatus(item)
    if (item.operation === 'update_scene') validateUpdateScene(item)
    if (item.operation === 'update_npc_mechanics') validateUpdateNpcMechanics(item)
    if (item.operation === 'update_session') validateUpdateSession(item)
    if (item.operation === 'create_session') validateCreateSession(item)
    if (item.operation === 'create_global_history_entry') validateCreateGlobalHistoryEntry(item)
    if (item.operation === 'update_global_history_entry') validateUpdateGlobalHistoryEntry(item)
    if (item.operation === 'update_story') validateUpdateStory(item)
    if (item.operation === 'update_story_visibility') validateUpdateStoryVisibility(item, root.schemaVersion)
    if (item.operation === 'update_story_guide') validateUpdateStoryGuide(item, root.schemaVersion)
    if (item.operation === 'update_world_move') validateUpdateWorldMove(item)
    if (item.operation === 'update_story_participant') validateUpdateStoryParticipant(item)
    if (item.operation === 'create_world_move') validateCreateWorldMove(item)
    if (item.operation === 'create_relationship') validateCreateRelationship(item)
    if (item.operation === 'create_knowledge_card') validateCreateKnowledgeCard(item)
    if (item.operation === 'link_story_participant') validateLinkStoryParticipant(item)
    if (item.operation === 'create_temporary_resource_slot') validateCreateTemporaryResourceSlot(item)
    if (item.operation === 'update_temporary_resource_slot') validateUpdateTemporaryResourceSlot(item)
    if (item.operation === 'instantiate_temporary_resource') validateInstantiateTemporaryResource(item)
    if (item.operation === 'attach_temporary_resource') validateAttachTemporaryResource(item)
    if (item.operation === 'release_temporary_resource') validateTemporaryResourceTransition(item, 'RELEASED')
    if (item.operation === 'promote_temporary_resource') validateTemporaryResourceTransition(item, 'PROMOTED')
    return { ...item, supported: ['create_scene', 'update_story_milestone', 'link_resources', 'create_npc', 'create_resource', 'update_resource', 'update_npc', 'update_npc_motivation', 'create_story', 'update_story', 'update_story_visibility', 'create_event', 'update_event', 'reorder_event', 'link_event_entities', 'unlink_event_entities', 'link_story_event', 'unlink_story_event', 'archive_event', 'restore_event', 'update_event_visibility', 'record_consequence', 'resolve_clue', 'update_relationship', 'update_story_context', 'update_scene', 'update_npc_mechanics', 'create_session', 'update_session', 'create_global_history_entry', 'update_global_history_entry', 'update_world_move', 'update_story_participant', 'link_story_session', 'update_story_session_progress', 'update_story_status', 'update_knowledge_card', 'create_world_move', 'create_relationship', 'create_knowledge_card', 'link_story_participant', 'update_story_guide', 'create_temporary_resource_slot', 'update_temporary_resource_slot', 'instantiate_temporary_resource', 'attach_temporary_resource', 'release_temporary_resource', 'promote_temporary_resource'].includes(item.operation) }
  })
  return { schema: root.schema, schemaVersion: root.schemaVersion, chronicleId: root.chronicleId, sourceExport, proposals }
}
