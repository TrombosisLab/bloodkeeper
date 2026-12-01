const PROPOSAL_SCHEMA = 'bloodkeeper.ai-proposals'
const PROPOSAL_VERSION = '1.0.0'
const EXPORT_SCHEMA = 'bloodkeeper.ai-narrative-context'
const EXPORT_VERSION = '1.0.0'
export const MAX_PROPOSAL_BYTES = 1_048_576
export const MAX_PROPOSALS = 50

const OPERATIONS = new Set([
  'create_npc', 'update_npc', 'create_story', 'update_story_milestone', 'create_scene',
  'link_resources', 'create_event', 'update_npc_motivation', 'record_consequence',
  'resolve_clue', 'update_relationship',
])
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const MILESTONES = new Set(['hook', 'first_turn', 'revelation', 'climax', 'resolution'])
const SCENE_FIELDS = new Set([
  'activationCondition', 'sensoryReferences', 'interactiveElements', 'clueAvailability',
  'suggestedRolls', 'successConsequences', 'failureConsequences', 'complications',
  'alternativesAndTransitions',
])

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
    for (const [key, value] of Object.entries(context)) text(value, `narrativeContext.${key}`, 2000, true)
  }
}

function validateMilestone(proposal) {
  if (!proposal.target || proposal.target.kind !== 'story' || proposal.expected === null || !Number.isInteger(proposal.expected.revision) || proposal.expected.revision < 1) throw new Error('La actualización de hito necesita una historia y su revisión esperada.')
  const fields = new Map(proposal.changes.map(change => [change.field, change.value]))
  if ([...fields.keys()].some(field => !['milestone.key', 'milestone.completed', 'milestone.note'].includes(field))) throw new Error('El hito contiene cambios no permitidos.')
  if (!MILESTONES.has(fields.get('milestone.key'))) throw new Error('El hito indicado no existe.')
  if (fields.has('milestone.completed') && typeof fields.get('milestone.completed') !== 'boolean') throw new Error('El estado del hito no es válido.')
  if (fields.has('milestone.note')) {
    if (fields.get('milestone.note') === null) throw new Error('La propuesta no puede borrar la nota actual del hito.')
    text(fields.get('milestone.note'), 'La nota del hito', 2000, true)
  }
  if (!fields.has('milestone.completed') && !fields.has('milestone.note')) throw new Error('La propuesta no cambia ningún dato del hito.')
}

function validateResourceLink(proposal) {
  if (!proposal.target || proposal.target.kind !== 'scene' || proposal.expected !== null) throw new Error('Vincular recurso necesita una escena y no admite reemplazos esperados.')
  const fields = new Map(proposal.changes.map(change => [change.field, change.value]))
  if ([...fields.keys()].some(field => !['sessionId', 'resourceId', 'resourceKind'].includes(field))) throw new Error('El vínculo contiene cambios no permitidos.')
  if (typeof fields.get('sessionId') !== 'string' || !UUID.test(fields.get('sessionId')) || typeof fields.get('resourceId') !== 'string' || !UUID.test(fields.get('resourceId'))) throw new Error('El vínculo debe identificar la sesión y el recurso.')
  if (!['npc', 'location', 'organization', 'artifact', 'document'].includes(fields.get('resourceKind'))) throw new Error('El tipo del recurso no está permitido.')
}

/** Parse and validate the exchange envelope. Unsupported catalog operations remain visible but cannot be applied. */
export function parseProposalDocument(source, chronicleId) {
  if (typeof source !== 'string' || new TextEncoder().encode(source).byteLength > MAX_PROPOSAL_BYTES) throw new Error('El archivo supera el límite de 1 MiB.')
  let parsed
  try { parsed = JSON.parse(source) } catch { throw new Error('El archivo no contiene JSON válido.') }
  const root = record(parsed, 'La propuesta')
  onlyKeys(root, new Set(['schema', 'schemaVersion', 'chronicleId', 'sourceExport', 'proposals']), 'El documento')
  if (root.schema !== PROPOSAL_SCHEMA || root.schemaVersion !== PROPOSAL_VERSION) throw new Error('Formato o versión de propuestas no compatible.')
  if (!UUID.test(root.chronicleId) || root.chronicleId !== chronicleId) throw new Error('La propuesta no pertenece a esta crónica.')
  const sourceExport = record(root.sourceExport, 'sourceExport')
  onlyKeys(sourceExport, new Set(['schema', 'schemaVersion', 'generatedAt']), 'sourceExport')
  if (sourceExport.schema !== EXPORT_SCHEMA || sourceExport.schemaVersion !== EXPORT_VERSION || typeof sourceExport.generatedAt !== 'string' || Number.isNaN(Date.parse(sourceExport.generatedAt))) throw new Error('La exportación de origen no es compatible.')
  if (!Array.isArray(root.proposals) || root.proposals.length < 1 || root.proposals.length > MAX_PROPOSALS) throw new Error(`El documento debe contener entre 1 y ${MAX_PROPOSALS} propuestas.`)
  const clientIds = new Set()
  const proposals = root.proposals.map((raw, index) => {
    const item = record(raw, `Propuesta ${index + 1}`)
    onlyKeys(item, new Set(['clientId', 'operation', 'target', 'expected', 'changes', 'reason', 'sourceRefs']), `Propuesta ${index + 1}`)
    text(item.clientId, 'clientId', 80)
    if (clientIds.has(item.clientId)) throw new Error(`clientId repetido: ${item.clientId}`)
    clientIds.add(item.clientId)
    if (typeof item.operation !== 'string' || !OPERATIONS.has(item.operation)) throw new Error(`Operación desconocida en ${item.clientId}.`)
    if (item.target !== null) {
      const target = record(item.target, `target de ${item.clientId}`)
      onlyKeys(target, new Set(['kind', 'id']), `target de ${item.clientId}`)
      if (typeof target.kind !== 'string' || typeof target.id !== 'string' || !UUID.test(target.id)) throw new Error(`target no válido en ${item.clientId}.`)
    }
    if (item.expected !== null) {
      const expected = record(item.expected, `expected de ${item.clientId}`)
      onlyKeys(expected, new Set(['revision', 'fields']), `expected de ${item.clientId}`)
      if (expected.revision !== undefined && (!Number.isInteger(expected.revision) || expected.revision < 1)) throw new Error(`Revisión esperada no válida en ${item.clientId}.`)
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
    return { ...item, supported: ['create_scene', 'update_story_milestone', 'link_resources'].includes(item.operation) }
  })
  return { schema: root.schema, schemaVersion: root.schemaVersion, chronicleId: root.chronicleId, sourceExport, proposals }
}
