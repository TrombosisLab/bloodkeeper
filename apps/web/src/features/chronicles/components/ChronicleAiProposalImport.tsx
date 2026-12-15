import { useMemo, useRef, useState } from 'react'
import type { ChronicleApiSnapshot, ChronicleSessionApiSnapshot } from '../types/chronicle-api.types.ts'
import type { ChronicleStoryApiSnapshot, ChronicleStoryApiVisibility, ChronicleStoryMilestoneApiKey, ChronicleStoryNarrativeParticipant, ChronicleStoryNarrativeParticipantField, ChronicleStoryNarrativeParticipantKind } from '../types/chronicle-story-api.types.ts'
import { createChronicleGateway } from '../infrastructure/chronicle.api.ts'
import { chronicleEventRelationsApi } from '../infrastructure/chronicle-event-relations.api.ts'
import { createChronicleStoryGateway } from '../infrastructure/chronicle-story.api.ts'
import { sessionWorkspaceApi } from '../infrastructure/chronicle-session-workspace.api.ts'
import { createChronicleAiProposalAuditApi } from '../infrastructure/chronicle-ai-proposal-audit.api.ts'
import { loadBackdrop, saveBackdrop } from '../infrastructure/chronicle-backdrop.api.ts'
import { backdropId } from '../domain/chronicle-backdrop.ts'
import type { BackdropSnapshot, BackdropState, BackdropWorldMove } from '../domain/chronicle-backdrop.ts'
import { relationshipMapApi } from '../../chronicle-space/infrastructure/relationship-map.api.ts'
import type { RelationEdge, RelationMap, RelationSnapshot } from '../../chronicle-space/domain/relationship-map.ts'
import { globalHistoryGateway } from '../../history/infrastructure/global-history.api.ts'
import type { GlobalHistoryEntry } from '../../history/types/global-history.types.ts'
import { MAX_PROPOSAL_BYTES, parseProposalDocument } from '../domain/chronicle-ai-proposals.mjs'
import { buildRecoveryProposals } from '../domain/chronicle-ai-proposal-recovery.mjs'
import { chronicleStoryMilestoneExpectedMismatch } from '../domain/chronicle-ai-proposal-milestone.mjs'
import { normalizeChronicleEventRelationChanges, applyChronicleEventRelationChanges, normalizeLegacyChronicleEventResourceChanges } from '../domain/chronicle-ai-event-relation-kind.mjs'
import { applyStoryGuideActions, storyGuideResourceKinds } from '../domain/story-guide-ai-actions.mjs'
import type { ChronicleAiProposal, ChronicleAiProposalDocument } from '../domain/chronicle-ai-proposals.mjs'
import { readNpcNarrative } from '../domain/npc-narrative.mjs'
import { synchronizeNpcBackgroundCompatibility } from '../../resources/domain/npc-dossier-mechanics.mjs'
import './chronicle-ai-proposal-import.css'

const chronicleGateway = createChronicleGateway()
const storyGateway = createChronicleStoryGateway()
const auditApi = createChronicleAiProposalAuditApi()
const operationLabels: Record<string, string> = {
  create_npc: 'Crear PNJ', create_resource: 'Crear recurso', update_resource: 'Actualizar recurso', update_npc: 'Actualizar PNJ', create_story: 'Crear historia', update_story: 'Actualizar historia', update_story_visibility: 'Cambiar publicación de historia',
  update_story_milestone: 'Actualizar hito de historia', link_story_session: 'Vincular sesión a historia', update_story_session_progress: 'Actualizar avance de sesión', update_story_status: 'Actualizar estado de historia', create_scene: 'Crear escena',
  link_resources: 'Vincular recursos', create_event: 'Crear suceso', update_event: 'Actualizar suceso', reorder_event: 'Reordenar suceso', link_event_entities: 'Vincular entidades', unlink_event_entities: 'Desvincular entidades', link_story_event: 'Vincular historia', unlink_story_event: 'Desvincular historia', archive_event: 'Archivar suceso', restore_event: 'Restaurar suceso', update_event_visibility: 'Cambiar visibilidad del suceso',
  update_npc_motivation: 'Actualizar motivación de PNJ', record_consequence: 'Registrar consecuencia', create_session: 'Crear sesión planificada', update_session: 'Actualizar sesión', update_world_move: 'Actualizar movimiento del mundo',
  resolve_clue: 'Resolver pista', update_relationship: 'Actualizar relación', update_story_context: 'Actualizar trasfondo de historia', update_story_participant: 'Actualizar perspectiva de participante', update_scene: 'Actualizar escena', update_npc_mechanics: 'Actualizar capacidades de PNJ',
  create_global_history_entry: 'Crear entrada en la historia global', update_global_history_entry: 'Actualizar entrada en la historia global',
  create_world_move: 'Crear movimiento del mundo', create_relationship: 'Crear relación privada', create_knowledge_card: 'Crear tarjeta de conocimiento', link_story_participant: 'Vincular participante a historia', update_story_guide: 'Actualizar mesa de dirección',
  create_temporary_resource_slot: 'Crear espacio temporal', update_temporary_resource_slot: 'Configurar espacio temporal', instantiate_temporary_resource: 'Crear identidad temporal', attach_temporary_resource: 'Vincular identidad temporal', release_temporary_resource: 'Liberar espacio temporal', promote_temporary_resource: 'Promover identidad temporal',
}
const milestoneLabels: Record<ChronicleStoryMilestoneApiKey, string> = {
  hook: 'Gancho', first_turn: 'Primer giro', revelation: 'Revelación', climax: 'Clímax', resolution: 'Resolución',
}
const milestoneStatusLabels: Record<'planned' | 'achieved' | 'discarded' | 'modified', string> = {
  planned: 'Planificado', achieved: 'Alcanzado', discarded: 'Descartado', modified: 'Modificado',
}
const fieldLabels: Record<string, string> = {
  sessionId: 'Sesión', title: 'Título', purpose: 'Objetivo narrativo', narrativePhase: 'Fase narrativa',
  intensity: 'Intensidad', narrativeContext: 'Detalles de escena', 'milestone.key': 'Hito',
  'milestone.completed': 'Alcanzado', 'milestone.note': 'Descripción del hito',
  'milestone.status': 'Estado narrativo',
  name: 'Nombre', summary: 'Resumen', narratorNotes: 'Notas privadas del narrador', type: 'Tipo', kind: 'Tipo de recurso',
  metadata: 'Ficha estructurada', npcDossier: 'Dossier completo del PNJ',
  premise: 'Premisa', stakes: 'Lo que está en juego', description: 'Descripción confirmada',
  narrativeTimeLabel: 'Fecha narrativa', realDate: 'Fecha real', confirmed: 'Suceso confirmado',
  consequence: 'Consecuencia confirmada', state: 'Estado', 'card.id': 'Tarjeta', label: 'Etiqueta',
  relationType: 'Tipo de relación', direction: 'Dirección',
  'worldMove.objective': 'Objetivo del movimiento', 'worldMove.motivation': 'Motivación', 'worldMove.plannedAction': 'Acción prevista', 'worldMove.activationCondition': 'Condición de activación', 'worldMove.trigger': 'Plazo o desencadenante', 'worldMove.potentialConsequences': 'Consecuencias potenciales', 'worldMove.status': 'Estado del movimiento', 'worldMove.clock': 'Reloj narrativo',
  'participant.role': 'Papel', 'participant.objective': 'Objetivo', 'participant.motivation': 'Motivación', 'participant.hiddenInterest': 'Interés oculto', 'participant.knownInformation': 'Información conocida', 'participant.hiddenInformation': 'Información oculta', 'participant.willingness': 'Disposición', 'participant.participationStatus': 'Estado de participación',
  'participant.id': 'Actor', 'participant.kind': 'Tipo de actor', 'participant.linked': 'Vinculado a la historia',
  fromCardId: 'Entidad de origen', toCardId: 'Entidad relacionada', 'card.kind': 'Tipo de tarjeta', 'card.title': 'Título de tarjeta', 'card.summary': 'Resumen', 'card.narratorNote': 'Nota privada', 'card.resourceIds': 'Recursos vinculados',
  slot: 'Espacio temporal', 'slot.label': 'Nombre del espacio', 'slot.kind': 'Tipo del espacio', 'slot.activeInstanceId': 'Identidad activa', 'instance.state': 'Estado de identidad',
  sessionIds: 'Sesiones', sceneIds: 'Escenas', visibility: 'Visibilidad', audienceUserIds: 'Jugadores autorizados',
}
type WorkspaceBySession = Record<string, Awaited<ReturnType<typeof sessionWorkspaceApi.load>>>
type LinkedResourcesByScene = Record<string, readonly { readonly id: string; readonly name: string }[] | null>
type NpcResource = { readonly id: string; readonly name: string; readonly summary: string | null; readonly narratorNotes: string | null; readonly metadata: Record<string, unknown>; readonly status: string; readonly updatedAt: string }
type ResourceReference = { readonly name: string; readonly kind: string }
type EditableResource = { readonly id: string; readonly kind: string; readonly name: string; readonly summary: string | null; readonly narratorNotes: string | null; readonly metadata: Record<string, unknown> | null; readonly updatedAt: string; readonly status: string }
type ReviewResult = { readonly level: 'ready' | 'blocked' | 'unsupported'; readonly message: string; readonly before?: string; readonly after?: string }
type AppliedState = Record<string, 'done' | 'failed'>
type GlobalHistoryState = { readonly canManage: boolean; readonly items: readonly GlobalHistoryEntry[] }
type TemporaryResourceSlot = { readonly id: string; readonly kind: string; readonly label: string; readonly instances: readonly { readonly id: string; readonly state: 'IN_USE' | 'RELEASED' | 'PROMOTED'; readonly resource: { readonly id: string; readonly name: string; readonly kind?: string; readonly status?: string } }[] }
async function loadTemporaryResourceSlots(chronicleId: string): Promise<TemporaryResourceSlot[]> {
  const response = await fetch(`/api/chronicles/${chronicleId}/temporary-resource-slots`, { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error('No se pudieron consultar los espacios temporales privados.')
  const value = await response.json().catch(() => null)
  if (!Array.isArray(value?.items)) throw new Error('La lista de espacios temporales no es válida.')
  return value.items.filter((slot: unknown): slot is TemporaryResourceSlot => Boolean(slot) && typeof slot === 'object' && typeof (slot as TemporaryResourceSlot).id === 'string' && Array.isArray((slot as TemporaryResourceSlot).instances))
}
async function temporaryResourceRequest<T>(url: string, method: 'POST' | 'PATCH', body: unknown): Promise<T> {
  const response = await fetch(url, { method, credentials: 'include', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const value = await response.json().catch(() => null)
  if (!response.ok) throw new Error(value?.message || value?.code || `El servidor rechazó la operación temporal (HTTP ${response.status}).`)
  return value as T
}
function createProposalUuid(): string {
  const cryptoApi = globalThis.crypto
  if (typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID()
  if (typeof cryptoApi.getRandomValues !== 'function') throw new Error('Este navegador necesita HTTPS para crear identificadores seguros.')
  const bytes = cryptoApi.getRandomValues(new Uint8Array(16))
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}


function valueLabel(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  if (typeof value === 'object') return JSON.stringify(value, null, 2)
  return String(value)
}
function sameValue(left: unknown, right: unknown): boolean {
  const normalize = (value: unknown): unknown => Array.isArray(value) ? value.map(normalize)
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, normalize(item)]))
      : value
  return JSON.stringify(normalize(left)) === JSON.stringify(normalize(right))
}
function readNpcMechanicsDossier(metadata: unknown): Record<string, unknown> {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return {}
  const dossier = (metadata as Record<string, unknown>)['npcDossier']
  return dossier && typeof dossier === 'object' && !Array.isArray(dossier) ? synchronizeNpcBackgroundCompatibility(dossier as Record<string, unknown>) : {}
}
function applyNpcDossierChanges(dossier: Record<string, unknown>, changes: readonly { field: string; value: unknown }[]) {
  const dossierChanges = changes.filter(change => change.field.startsWith('npcDossier.'))
  const next = { ...dossier, ...Object.fromEntries(dossierChanges.map(change => [change.field.slice('npcDossier.'.length), change.value])) }
  const changesAdvantages = dossierChanges.some(change => change.field === 'npcDossier.advantages')
  const legacyFields = dossierChanges.filter(change => ['npcDossier.influence', 'npcDossier.resources'].includes(change.field)).map(change => change.field.slice('npcDossier.'.length))
  return synchronizeNpcBackgroundCompatibility(next, changesAdvantages ? 'advantages' : legacyFields.length ? 'legacy' : 'merge', legacyFields)
}

async function loadAllSessions(chronicleId: string) {
  const items: ChronicleSessionApiSnapshot[] = []
  let offset: number | null = 0
  while (offset !== null) {
    const page = await chronicleGateway.sessions(chronicleId, { limit: 50, offset })
    items.push(...page.items)
    if (page.nextOffset !== null && (!Number.isInteger(page.nextOffset) || page.nextOffset <= offset)) {
      throw new Error('La paginación de sesiones no es válida; no se puede revisar la propuesta con seguridad.')
    }
    offset = page.nextOffset
  }
  return items
}
async function loadChronicleBackdrop(chronicleId: string): Promise<BackdropSnapshot> {
  const controller = new AbortController()
  try { return await loadBackdrop(chronicleId, controller.signal) }
  finally { controller.abort() }
}
async function saveChronicleBackdrop(chronicleId: string, snapshot: BackdropSnapshot): Promise<BackdropSnapshot> {
  const controller = new AbortController()
  try { return await saveBackdrop(chronicleId, snapshot.state, snapshot.revision, controller.signal) }
  finally { controller.abort() }
}
async function loadAllEditableResources(chronicleId: string, kind: string): Promise<EditableResource[]> {
  const items: EditableResource[] = []
  let offset: number | null = 0
  while (offset !== null) {
    const response = await fetch(`/api/chronicles/${chronicleId}/resources?kind=${encodeURIComponent(kind)}&limit=100&offset=${offset}`, { credentials: 'include', headers: { Accept: 'application/json' } })
    if (!response.ok) throw new Error(`No se pudo consultar los recursos ${kind} de esta crónica.`)
    const page = await response.json()
    if (!Array.isArray(page?.items)) throw new Error('La respuesta del catálogo de recursos no es válida.')
    items.push(...page.items.filter((item: unknown): item is EditableResource => Boolean(item) && typeof item === 'object' && typeof (item as EditableResource).id === 'string' && typeof (item as EditableResource).updatedAt === 'string'))
    if (page.nextOffset !== null && (!Number.isInteger(page.nextOffset) || page.nextOffset <= offset)) throw new Error('La paginación de recursos no es válida; no se puede revisar con seguridad.')
    offset = page.nextOffset
  }
  return items
}
async function responseUpdatedAt(response: Response): Promise<string | undefined> {
  const payload = await response.json().catch(() => null)
  return typeof payload?.updatedAt === 'string' && !Number.isNaN(Date.parse(payload.updatedAt)) ? payload.updatedAt : undefined
}
function readResourceField(resource: EditableResource, field: string): unknown {
  if (field === 'name' || field === 'summary' || field === 'narratorNotes') return resource[field]
  if (!field.startsWith('metadata.')) return undefined
  return field.slice('metadata.'.length).split('.').reduce<unknown>((value, key) => value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined, resource.metadata ?? {}) ?? null
}
function readGlobalHistoryField(entry: GlobalHistoryEntry, field: string): unknown {
  return (entry as unknown as Record<string, unknown>)[field] ?? null
}
function globalHistoryDatesRemainValid(entry: GlobalHistoryEntry, changes: Record<string, unknown>): boolean {
  const part = (field: string): number | null => {
    const value = Object.hasOwn(changes, field) ? changes[field] : (entry as unknown as Record<string, unknown>)[field]
    return typeof value === 'number' && Number.isInteger(value) ? value : null
  }
  const startYear = part('startYear')
  const endYear = part('endYear')
  for (const prefix of ['start', 'end']) {
    const year = part(`${prefix}Year`)
    const month = part(`${prefix}Month`)
    const day = part(`${prefix}Day`)
    if (year === null || year === undefined) { if (month != null || day != null) return false; continue }
    if ((month == null) !== (day == null)) return false
    if (month != null && day != null) {
      const monthLength = month === 2 ? (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31
      if (day > monthLength) return false
    }
  }
  if (startYear === null || endYear === null) return true
  const start = [startYear, part('startMonth') ?? 1, part('startDay') ?? 1]
  const end = [endYear, part('endMonth') ?? 12, part('endDay') ?? 31]
  for (let index = 0; index < 3; index += 1) {
    if (start[index] < end[index]) return true
    if (start[index] > end[index]) return false
  }
  return true
}
function writeResourceField(metadata: Record<string, unknown>, field: string, value: unknown): Record<string, unknown> {
  if (!field.startsWith('metadata.')) return metadata
  const parts = field.slice('metadata.'.length).split('.')
  const next = structuredClone(metadata)
  let cursor: Record<string, unknown> = next
  for (const part of parts.slice(0, -1)) {
    const child = cursor[part]
    cursor[part] = child && typeof child === 'object' && !Array.isArray(child) ? { ...(child as Record<string, unknown>) } : {}
    cursor = cursor[part] as Record<string, unknown>
  }
  cursor[parts[parts.length - 1]] = value
  return next
}
function changesOf(proposal: ChronicleAiProposal): Record<string, unknown> {
  return Object.fromEntries(proposal.changes.map(change => [change.field, change.value]))
}
function inspectProposal(
  proposal: ChronicleAiProposal,
  sessions: readonly ChronicleSessionApiSnapshot[],
  stories: readonly ChronicleStoryApiSnapshot[],
  workspaces: WorkspaceBySession,
  linkedResources: LinkedResourcesByScene,
  resources: ReadonlyMap<string, ResourceReference>,
  editableResources: ReadonlyMap<string, EditableResource>,
  npcResources: ReadonlyMap<string, NpcResource>,
  events: Awaited<ReturnType<typeof chronicleGateway.events>>,
  relationSnapshot: RelationSnapshot | null,
  backdropSnapshot: BackdropSnapshot | null,
  globalHistory: GlobalHistoryState | null,
  temporarySlots: readonly TemporaryResourceSlot[],
): ReviewResult {
  if (!proposal.supported) return { level: 'unsupported', message: 'Esta operación está reconocida por el formato, pero todavía no está habilitada para aplicar.' }
  const changes = changesOf(proposal)
  if (['update_event','reorder_event','link_event_entities','unlink_event_entities','link_story_event','unlink_story_event','archive_event','restore_event','update_event_visibility'].includes(proposal.operation)) {
    const event = events.find(item => item.id === proposal.target?.id)
    if (!event || proposal.target?.kind !== 'event') return { level: 'blocked', message: 'El acontecimiento no existe o no pertenece a esta crónica.' }
    const restore = proposal.operation === 'restore_event'
    if ((restore && event.status !== 'archived') || (!restore && event.status !== 'active')) return { level: 'blocked', message: 'El estado del acontecimiento cambió; vuelve a exportar.' }
    if (event.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'El acontecimiento cambió desde la exportación. Vuelve a exportar y revisar.' }
    for (const expected of proposal.expected?.fields ?? []) {
      if (expected.field.startsWith('relations.')) continue
      const current = expected.field === 'timelineRevision'
        ? event.timelineRevision ?? null
        : (event as unknown as Record<string, unknown>)[expected.field] ?? null
      if (!sameValue(current, expected.value)) return { level: 'blocked', message: `El campo ${expected.field} cambió desde la exportación.` }
    }
    const legacyResourceAdds = proposal.changes.filter(change => change.field === 'add.resourceIds')
    let legacyResourceNote = ''

    if (legacyResourceAdds.length) {
      try {
        const classified = normalizeLegacyChronicleEventResourceChanges(
          legacyResourceAdds, resources, {},
        )
        legacyResourceNote = ` Los recursos antiguos se clasificaran en: ${classified.map(change => change.field.slice(4)).join(', ')}.`
      } catch (cause) {
        return {
          level: 'blocked',
          message: cause instanceof Error ? cause.message : 'No se pudo clasificar el recurso antiguo.',
        }
      }
    }

    if (proposal.changes.some(change => change.field === 'remove.resourceIds')) {
      legacyResourceNote += ' Se comprobara la categoria de cada vinculo existente antes de retirarlo.'
    }

    const libraryLocationCount = proposal.changes
      .filter(change => /^(add|remove)\.locationIds$/.test(change.field))
      .flatMap(change => Array.isArray(change.value) ? change.value : [])
      .filter((id): id is string => typeof id === 'string' && resources.get(id)?.kind.toLowerCase() === 'location').length
    const locationNote = libraryLocationCount ? ` ${libraryLocationCount} localización(es) de biblioteca se guardarán como recurso(s) vinculado(s).` : ''
    return { level: 'ready', message: `Se aplicará «${operationLabels[proposal.operation] ?? proposal.operation}» a «${event.title}». Se comprobarán revisión, precondiciones y vínculos antes de guardar.${locationNote}${legacyResourceNote}`, before: proposal.changes.map(change => `${fieldLabels[change.field] ?? change.field}: ${valueLabel(proposal.expected?.fields?.find(item => item.field === change.field)?.value)}`).join('\n'), after: proposal.changes.map(change => `${fieldLabels[change.field] ?? change.field}: ${valueLabel(change.value)}`).join('\n') }
  }
  if (proposal.operation === 'create_scene') {
    const sessionId = String(changes.sessionId)
    const session = sessions.find(item => item.id === sessionId)
    if (!session) return { level: 'blocked', message: 'La sesión no existe en esta crónica o no es accesible.' }
    if (session.status !== 'preparation') return { level: 'blocked', message: 'Solo se pueden añadir escenas a una sesión en preparación.' }
    const workspace = workspaces[sessionId]
    if (!workspace) return { level: 'blocked', message: 'No se pudo consultar la preparación actual de esta sesión.' }
    const title = String(changes.title).trim()
    if (workspace.scenes.some(scene => scene.title.trim().toLocaleLowerCase() === title.toLocaleLowerCase())) return { level: 'blocked', message: 'Ya existe una escena con ese título en la sesión.' }
    return { level: 'ready', message: `Se creará una escena pendiente en «${session.title ?? `Sesión ${session.sessionNumber ?? ''}`}».`, before: 'No existe', after: title }
  }
  if (proposal.operation === 'update_scene' && proposal.target) {
    const sessionId = String(changes.sessionId)
    const session = sessions.find(item => item.id === sessionId)
    if (!session || session.status !== 'preparation') return { level: 'blocked', message: 'La sesión ya no está en preparación o no pertenece a esta crónica.' }
    const scene = workspaces[sessionId]?.scenes.find(item => item.id === proposal.target?.id)
    if (!scene) return { level: 'blocked', message: 'La escena no existe en la preparación actual de esta sesión.' }
    if (scene.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La escena cambió desde la exportación. Vuelve a cargar la preparación y revisa la propuesta.' }
    for (const expected of proposal.expected?.fields ?? []) {
      const current = expected.field === 'completed' ? scene.status === 'completed' : expected.field.startsWith('narrativeContext.') ? scene.narrativeContext?.[expected.field.slice('narrativeContext.'.length) as keyof NonNullable<typeof scene.narrativeContext>] ?? null : (scene as unknown as Record<string, unknown>)[expected.field] ?? null
      const expectedValue = expected.field === 'completed' && expected.value === null ? false : expected.value
      if (!sameValue(current, expectedValue)) return { level: 'blocked', message: `El campo ${expected.field} cambió desde la exportación.` }
    }
    const proposedTitle = changes.title
    if (typeof proposedTitle === 'string' && workspaces[sessionId]?.scenes.some(item => item.id !== scene.id && item.title.trim().toLocaleLowerCase() === proposedTitle.trim().toLocaleLowerCase())) return { level: 'blocked', message: 'Ya existe otra escena con el título propuesto en esta sesión.' }
    return { level: 'ready', message: `Se actualizará «${scene.title}» en «${session.title ?? 'la sesión'}». El estado operativo solo cambiará si la propuesta lo indica.`, before: proposal.changes.filter(change => change.field !== 'sessionId').map(change => `${change.field}: ${valueLabel(proposal.expected?.fields?.find(item => item.field === change.field)?.value)}`).join('\n'), after: proposal.changes.filter(change => change.field !== 'sessionId').map(change => `${change.field}: ${valueLabel(change.value)}`).join('\n') }
  }
  if (proposal.operation === 'update_session' && proposal.target) {
    const session = sessions.find(item => item.id === proposal.target?.id)
    if (!session || session.status === 'archived') return { level: 'blocked', message: 'La sesión ya no existe, está archivada o no pertenece a esta crónica.' }
    if (session.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La sesión cambió desde la exportación. Vuelve a exportar y revisar la propuesta.' }
    if (typeof changes.sessionNumber === 'number' && sessions.some(item => item.id !== session.id && item.sessionNumber === changes.sessionNumber)) return { level: 'blocked', message: 'Ese número ya pertenece a otra sesión de la crónica.' }
    for (const expected of proposal.expected?.fields ?? []) {
      const current = expected.field.startsWith('narrativeContext.') ? session.narrativeContext?.[expected.field.slice('narrativeContext.'.length) as keyof NonNullable<typeof session.narrativeContext>] ?? null : (session as unknown as Record<string, unknown>)[expected.field]
      if (!sameValue(current, expected.value)) return { level: 'blocked', message: `El campo ${expected.field} cambió desde la exportación.` }
    }
    return { level: 'ready', message: `Se actualizará la preparación de «${session.title ?? `Sesión ${session.sessionNumber ?? ''}`}». El estado de la sesión no cambia.`, before: proposal.changes.map(change => `${change.field}: ${valueLabel(proposal.expected?.fields?.find(item => item.field === change.field)?.value)}`).join('\n'), after: proposal.changes.map(change => `${change.field}: ${valueLabel(change.value)}`).join('\n') }
  }
  if (proposal.operation === 'create_session') {
    if (typeof changes.sessionNumber === 'number' && sessions.some(item => item.sessionNumber === changes.sessionNumber)) return { level: 'blocked', message: 'Ese número ya pertenece a otra sesión de la crónica.' }
    return { level: 'ready', message: 'Se creará una sesión en preparación. El resumen de resultados quedará vacío; la planificación se guardará en objetivo, resumen previsto y contexto. No se marcará como jugada.', before: 'No existe', after: String(changes.title || (changes.sessionNumber == null ? 'Sesión sin número' : `Sesión ${changes.sessionNumber}`)) }
  }
  if (proposal.operation === 'create_world_move') {
    if (!backdropSnapshot || backdropSnapshot.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La pizarra privada cambió desde la exportación. Vuelve a exportar y revisar el movimiento.' }
    const title = String(changes.title).trim()
    if (backdropSnapshot.state.notes.some(note => note.title.trim().toLocaleLowerCase() === title.toLocaleLowerCase())) return { level: 'blocked', message: 'Ya existe una tarjeta con ese título en la pizarra privada.' }
    return { level: 'ready', message: 'Se añadirá un movimiento privado del narrador como posibilidad futura. No se registra como acontecimiento ni se publica a jugadores.', before: 'No existe', after: title }
  }
  if (proposal.operation === 'update_world_move' && proposal.target) {
    const note = backdropSnapshot?.state.notes.find(item => item.id === proposal.target?.id)
    if (!backdropSnapshot || !note?.worldMove) return { level: 'blocked', message: 'El movimiento ya no existe en la pizarra privada del narrador.' }
    if (backdropSnapshot.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La pizarra cambió desde la exportación. Vuelve a exportar y revisar el movimiento.' }
    for (const expected of proposal.expected?.fields ?? []) {
      const current = expected.field === 'worldMove.clock' ? note.worldMove.clock : note.worldMove[expected.field.slice('worldMove.'.length) as keyof NonNullable<typeof note.worldMove>]
      if (!sameValue(current ?? null, expected.value)) return { level: 'blocked', message: `El campo ${expected.field} cambió desde la exportación.` }
    }
    return { level: 'ready', message: `Se actualizará el movimiento «${note.title}». El avance del reloj y el estado solo cambiarán con tu aprobación; no generan acontecimientos automáticamente.`, before: proposal.changes.map(change => `${fieldLabels[change.field] ?? change.field}: ${valueLabel(proposal.expected?.fields?.find(item => item.field === change.field)?.value)}`).join('\n'), after: proposal.changes.map(change => `${fieldLabels[change.field] ?? change.field}: ${valueLabel(change.value)}`).join('\n') }
  }
  if (proposal.operation === 'update_story_milestone') {
    const story = stories.find(item => item.id === proposal.target?.id)
    if (!story) return { level: 'blocked', message: 'La historia no existe en esta crónica o no es accesible.' }
    const key = changes['milestone.key'] as ChronicleStoryMilestoneApiKey
    const milestone = story.milestones.find(item => item.key === key)
    if (!milestone) return { level: 'blocked', message: 'No se encontró el hito en la historia.' }
    if (story.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La revisión de la historia cambió desde que se preparó la propuesta. Exporta el contexto de nuevo y revísala.' }
    const mismatch = chronicleStoryMilestoneExpectedMismatch(milestone, proposal.expected?.fields ?? [])
    if (mismatch) return { level: 'blocked', message: `El valor actual de ${mismatch} ya no coincide con el esperado.` }
    const nextStatus = typeof changes['milestone.status'] === 'string' ? changes['milestone.status'] : typeof changes['milestone.completed'] === 'boolean' ? (changes['milestone.completed'] ? 'achieved' : 'planned') : milestone.status
    const nextNote = typeof changes['milestone.note'] === 'string' ? changes['milestone.note'] : milestone.note
    return {
      level: 'ready', message: `Se actualizará el hito «${milestoneLabels[key]}» de «${story.title}».`,
      before: `${milestoneStatusLabels[milestone.status]} · ${milestone.note ?? 'Sin descripción'}`,
      after: `${milestoneStatusLabels[nextStatus as keyof typeof milestoneStatusLabels] ?? 'Estado no reconocido'} · ${nextNote ?? 'Sin descripción'}`,
    }
  }
  if (proposal.operation === 'link_resources' && proposal.target) {
    const sessionId = String(changes.sessionId)
    const session = sessions.find(item => item.id === sessionId)
    if (!session || session.status !== 'preparation') return { level: 'blocked', message: 'La sesión no está en preparación o no pertenece a esta crónica.' }
    const scene = workspaces[sessionId]?.scenes.find(item => item.id === proposal.target?.id)
    if (!scene) return { level: 'blocked', message: 'La escena no existe en la preparación actual de esta sesión.' }
    if (linkedResources[scene.id] === null || linkedResources[scene.id] === undefined) return { level: 'blocked', message: 'No se pudo consultar si el recurso ya está vinculado.' }
    const resourceId = String(changes.resourceId)
    const resource = resources.get(resourceId)
    if (!resource) return { level: 'blocked', message: 'No se pudo confirmar que el recurso esté activo y vinculado a esta crónica.' }
    if (temporarySlots.some(slot => slot.instances.some(instance => instance.resource.id === resourceId && instance.state === 'RELEASED'))) return { level: 'blocked', message: 'Una identidad temporal liberada es histórica y no puede volver a vincularse.' }
    if ((linkedResources[scene.id] ?? []).some(item => item.id === resourceId)) return { level: 'blocked', message: 'Ese recurso ya está vinculado a la escena.' }
    if (resource.kind !== changes.resourceKind) return { level: 'blocked', message: 'El tipo del recurso no coincide con la propuesta.' }
    return { level: 'ready', message: `Se vinculará «${resource.name}» con la escena «${scene.title}».`, before: 'Sin vínculo en esta escena', after: resource.name }
  }
  if (proposal.operation === 'create_npc') {
    const name = String(changes.name).trim()
    if (npcResources.size >= 100) return { level: 'blocked', message: 'El catálogo de PNJ alcanza el límite consultable; no se puede descartar un duplicado con seguridad.' }
    if ([...npcResources.values()].some(item => item.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) return { level: 'blocked', message: 'Ya existe un PNJ con ese nombre en esta crónica. Vincula el recurso existente en lugar de duplicarlo.' }
    return { level: 'ready', message: 'Se creará un PNJ en la biblioteca canónica y se vinculará a esta crónica como privado del narrador.', before: 'No existe', after: name }
  }
  if (proposal.operation === 'create_resource') {
    const kind = String(changes.kind)
    const name = String(changes.name).trim()
    const candidates = [...resources.values()].filter(item => item.kind === kind)
    if (candidates.length >= 100) return { level: 'blocked', message: 'El catálogo de este tipo alcanza el límite consultable; no se puede descartar un duplicado con seguridad.' }
    if (candidates.some(item => item.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) return { level: 'blocked', message: `Ya existe un recurso ${kind} con ese nombre en esta crónica.` }
    const metadata = changes.metadata && typeof changes.metadata === 'object' ? changes.metadata as Record<string, unknown> : {}
    const parentId = kind === 'location' && typeof metadata.parentLocationId === 'string' ? metadata.parentLocationId : null
    if (parentId && resources.get(parentId)?.kind !== 'location') return { level: 'blocked', message: 'La localización superior no está activa y vinculada a esta crónica.' }
    return { level: 'ready', message: `Se creará «${name}» en la biblioteca y se vinculará a esta crónica como Solo Narrador.`, before: 'No existe', after: name }
  }
  if (proposal.operation === 'update_resource' && proposal.target) {
    const resource = editableResources.get(proposal.target.id)
    if (!resource || resource.status !== 'active' || resource.kind !== proposal.target.kind) return { level: 'blocked', message: 'El recurso no está activo, vinculado y disponible en esta crónica.' }
    if (temporarySlots.some(slot => slot.instances.some(instance => instance.resource.id === resource.id && instance.state === 'RELEASED'))) return { level: 'blocked', message: 'La identidad temporal liberada es un registro histórico inmutable.' }
    const parentChange = proposal.changes.find(change => change.field === 'metadata.parentLocationId')
    if (parentChange?.value === resource.id) return { level: 'blocked', message: 'Una localización no puede ser su propia localización superior.' }
    if (typeof parentChange?.value === 'string' && editableResources.get(parentChange.value)?.kind !== 'location') return { level: 'blocked', message: 'La localización superior no está activa y vinculada a esta crónica.' }
    for (const expected of proposal.expected?.fields ?? []) {
      if (!sameValue(readResourceField(resource, expected.field), expected.value)) return { level: 'blocked', message: `El campo ${expected.field} cambió desde que se preparó la propuesta.` }
    }
    const before = proposal.changes.map(change => `${change.field}: ${valueLabel(readResourceField(resource, change.field))}`).join('\n')
    const after = proposal.changes.map(change => `${change.field}: ${valueLabel(change.value)}`).join('\n')
    const sharingChange = proposal.changes.some(change => change.field.endsWith('.sharedFields'))
    return { level: 'ready', message: sharingChange
      ? `Se actualizará «${resource.name}» (${resource.kind}) y cambiará qué campos públicos pueden ver los jugadores. Revísalo con especial atención.`
      : `Se actualizará «${resource.name}» (${resource.kind}) en esta crónica. La visibilidad y los permisos del recurso no cambiarán.`, before, after }
  }
  if ((proposal.operation === 'update_npc' || proposal.operation === 'update_npc_motivation') && proposal.target) {
    const npc = npcResources.get(proposal.target.id)
    if (!npc || npc.status !== 'active') return { level: 'blocked', message: 'El PNJ no existe como recurso canónico activo vinculado a esta crónica.' }
    if (temporarySlots.some(slot => slot.instances.some(instance => instance.resource.id === npc.id && instance.state === 'RELEASED'))) return { level: 'blocked', message: 'La identidad temporal liberada es un registro histórico inmutable.' }
    if (proposal.expected?.updatedAt !== npc.updatedAt) return { level: 'blocked', message: 'La ficha del PNJ cambió desde la exportación. Vuelve a exportar y revisar.' }
    const narrative = readNpcNarrative(npc.metadata)
    const dossier = readNpcMechanicsDossier(npc.metadata)
    try { applyNpcDossierChanges(dossier, proposal.changes) } catch (error) { return { level: 'blocked', message: error instanceof Error ? error.message : 'La sincronización mecánica del PNJ no es segura.' } }
    for (const expected of proposal.expected?.fields ?? []) {
      const current = expected.field.startsWith('narrative.') ? narrative[expected.field.slice('narrative.'.length)] ?? null
        : expected.field.startsWith('npcDossier.') ? dossier[expected.field.slice('npcDossier.'.length)] ?? null
        : expected.field === 'name' ? npc.name : expected.field === 'summary' ? npc.summary : expected.field === 'narratorNotes' ? npc.narratorNotes : undefined
      if (!sameValue(current, expected.value)) return { level: 'blocked', message: `El campo ${expected.field} cambió desde que se preparó la propuesta.` }
    }
    const before = proposal.changes.map(change => `${change.field}: ${valueLabel(proposal.expected?.fields?.find(item => item.field === change.field)?.value)}`).join('\n')
    const after = proposal.changes.map(change => `${change.field}: ${valueLabel(change.value)}`).join('\n')
    const playerVisible = Array.isArray(dossier.playerVisible) ? dossier.playerVisible : []
    const changedPublicFields = proposal.changes.filter(change => change.field.startsWith('npcDossier.')).map(change => change.field.slice('npcDossier.'.length)).filter(field => playerVisible.includes(field))
    return { level: 'ready', message: proposal.operation === 'update_npc_motivation' ? `Se actualizará la motivación privada de «${npc.name}».` : changedPublicFields.length ? `Se actualizará «${npc.name}». Los campos ${changedPublicFields.join(', ')} ya están configurados para ser visibles a jugadores; esa configuración no cambiará.` : `Se actualizará «${npc.name}» en su recurso canónico. Sus permisos y campos visibles no cambiarán.`, before, after }
  }
  if (proposal.operation === 'update_npc_mechanics' && proposal.target) {
    const npc = npcResources.get(proposal.target.id)
    if (!npc || npc.status !== 'active' || !npc.updatedAt) return { level: 'blocked', message: 'El PNJ no está activo, vinculado o no se pudo comprobar su revisión.' }
    if (temporarySlots.some(slot => slot.instances.some(instance => instance.resource.id === npc.id && instance.state === 'RELEASED'))) return { level: 'blocked', message: 'La identidad temporal liberada es un registro histórico inmutable.' }
    if (proposal.expected?.updatedAt !== npc.updatedAt) return { level: 'blocked', message: 'La ficha mecánica cambió desde la exportación. Vuelve a exportar y revisar.' }
    const dossier = readNpcMechanicsDossier(npc.metadata)
    try { applyNpcDossierChanges(dossier, proposal.changes) } catch (error) { return { level: 'blocked', message: error instanceof Error ? error.message : 'La sincronización mecánica del PNJ no es segura.' } }
    for (const expected of proposal.expected?.fields ?? []) {
      const field = expected.field.slice('npcDossier.'.length)
      if (!sameValue(dossier[field] ?? null, expected.value)) return { level: 'blocked', message: `El campo ${expected.field} cambió desde la exportación.` }
    }
    const playerVisible = Array.isArray(dossier.playerVisible) ? dossier.playerVisible : []
    const publicFields = proposal.changes.map(change => change.field.slice('npcDossier.'.length)).filter(field => playerVisible.includes(field))
    return { level: 'ready', message: publicFields.length ? `Se actualizará la ficha de «${npc.name}». Atención: ${publicFields.join(', ')} está marcado para mostrarse a los jugadores.` : `Se actualizarán capacidades mecánicas de «${npc.name}». La visibilidad configurada no cambiará.`, before: proposal.changes.map(change => `${change.field}: ${valueLabel(proposal.expected?.fields?.find(item => item.field === change.field)?.value)}`).join('\n'), after: proposal.changes.map(change => `${change.field}: ${valueLabel(change.value)}`).join('\n') }
  }
  if (proposal.operation === 'create_story') {
    const title = String(changes.title).trim()
    if (stories.some(item => item.title.trim().toLocaleLowerCase() === title.toLocaleLowerCase())) return { level: 'blocked', message: 'Ya existe una historia con ese título en esta crónica.' }
    return { level: 'ready', message: 'Se creará una historia planificada y privada del narrador. Sus hitos permanecerán pendientes.', before: 'No existe', after: title }
  }
  if (['link_story_session', 'update_story_session_progress', 'update_story_status'].includes(proposal.operation) && proposal.target) {
    const story = stories.find(item => item.id === proposal.target?.id)
    if (!story) return { level: 'blocked', message: 'La historia no existe en esta crónica o no es accesible.' }
    if (story.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La historia cambió desde la exportación. Vuelve a exportar y revisar.' }
    const values = changesOf(proposal)
    if (proposal.operation === 'link_story_session') {
      const expectedIds = proposal.expected?.fields?.find(item => item.field === 'sessionIds')?.value
      if (!Array.isArray(expectedIds) || !sameValue(story.sessions.map(item => item.id), expectedIds)) return { level: 'blocked', message: 'Los vínculos de sesión cambiaron desde la exportación.' }
      if (!sessions.some(item => item.id === values.sessionId)) return { level: 'blocked', message: 'La sesión ya no existe en esta crónica.' }
      if (story.sessions.some(item => item.id === values.sessionId)) return { level: 'blocked', message: 'La sesión ya está vinculada a esta historia.' }
      return { level: 'ready', message: `Se vinculará a «${story.title}». Se conservarán el resto de sesiones y participantes.`, before: 'Sin vínculo', after: sessions.find(item => item.id === values.sessionId)?.title ?? String(values.sessionId) }
    }
    if (proposal.operation === 'update_story_session_progress') {
      const session = story.sessions.find(item => item.id === values.sessionId)
      if (!session) return { level: 'blocked', message: 'La sesión ya no está vinculada a esta historia.' }
      const expected = new Map((proposal.expected?.fields ?? []).map(item => [item.field, item.value]))
      if (expected.get('sessionId') !== session.id || !sameValue(session.progressNotes ?? null, expected.get('progressNotes'))) return { level: 'blocked', message: 'La nota de avance cambió desde la exportación.' }
      return { level: 'ready', message: `Solo se actualizará el avance de «${session.title ?? 'Sesión'}» en «${story.title}». No se tocarán notas ni estado de la sesión.`, before: valueLabel(session.progressNotes), after: valueLabel(values.progressNotes) }
    }
    const expectedStatus = proposal.expected?.fields?.find(item => item.field === 'status')?.value
    if (story.status !== expectedStatus) return { level: 'blocked', message: 'El estado de la historia cambió desde la exportación.' }
    return { level: 'ready', message: `La historia «${story.title}» cambiará de ${story.status} a ${String(values.status)} mediante la transición canónica. No se modificarán hitos ni vínculos.`, before: story.status, after: String(values.status) }
  }
  if (proposal.operation === 'update_story_visibility' && proposal.target) {
    const story = stories.find(item => item.id === proposal.target?.id)
    if (!story) return { level: 'blocked', message: 'La historia no existe en esta crónica o no es accesible.' }
    if (story.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La historia cambió desde la exportación. Vuelve a exportar y revisar.' }
    for (const expected of proposal.expected?.fields ?? []) {
      const current = (story as unknown as Record<string, unknown>)[expected.field] ?? null
      if (!sameValue(current, expected.value)) return { level: 'blocked', message: `El campo ${expected.field} cambió desde la exportación.` }
    }
    const visibility = changes.visibility
    const audience = changes.audienceUserIds as readonly string[]
    const sharing = visibility === 'narrator_only' ? 'dejará de compartirse' : visibility === 'selected_players' ? `se compartirá solo con ${audience.length} jugadores seleccionados` : 'se compartirá con todos los participantes activos'
    return { level: 'ready', message: `La historia «${story.title}» ${sharing}. Solo se publica su proyección compartida; notas, trasfondo y guion del Narrador continúan privados.`, before: `${story.visibility} · ${story.audienceUserIds.length} destinatarios`, after: `${String(visibility)} · ${audience.length} destinatarios` }
  }
  if (proposal.operation === 'update_story' && proposal.target) {
    const story = stories.find(item => item.id === proposal.target?.id)
    if (!story) return { level: 'blocked', message: 'La historia no existe en esta crónica o no es accesible.' }
    if (story.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La historia cambió desde la exportación. Vuelve a exportar y revisar.' }
    for (const expected of proposal.expected?.fields ?? []) {
      const current = expected.field.startsWith('narrativeContext.')
        ? expected.field === 'narrativeContext.participants' ? story.narrativeContext?.participants ?? [] : story.narrativeContext?.[expected.field.slice('narrativeContext.'.length) as keyof NonNullable<typeof story.narrativeContext>] ?? null
        : (story as unknown as Record<string, unknown>)[expected.field] ?? null
      if (!sameValue(current, expected.value)) return { level: 'blocked', message: `El campo ${expected.field} cambió desde la exportación.` }
    }
    const proposedTitle = changes.title
    if (typeof proposedTitle === 'string' && stories.some(item => item.id !== story.id && item.title.trim().toLocaleLowerCase() === proposedTitle.trim().toLocaleLowerCase())) return { level: 'blocked', message: 'Ya existe otra historia con ese título en esta crónica.' }
    if (Array.isArray(changes['narrativeContext.participants'])) {
      for (const participant of changes['narrativeContext.participants'] as readonly ChronicleStoryNarrativeParticipant[]) {
        const linked = participant.kind === 'character' ? story.characters.some(item => item.id === participant.id)
          : participant.kind === 'npc' ? story.npcs.some(item => item.id === participant.id)
            : (story.organizations ?? []).some(item => item.id === participant.id)
        if (!linked) return { level: 'blocked', message: `El participante ${participant.kind}:${participant.id} no está vinculado a esta historia.` }
      }
    }
    const shared = Object.hasOwn(changes, 'sharedSummary') && story.visibility !== 'narrator_only'
    return { level: 'ready', message: shared ? `Se actualizará «${story.title}». El resumen compartido puede ser visible a participantes según la visibilidad actual; no se cambiarán permisos ni estado.` : `Se actualizará «${story.title}». La historia conservará estado y visibilidad; se comprobará la revisión al guardar.`, before: proposal.changes.map(change => `${fieldLabels[change.field] ?? change.field}: ${valueLabel(proposal.expected?.fields?.find(item => item.field === change.field)?.value)}`).join('\n'), after: proposal.changes.map(change => `${fieldLabels[change.field] ?? change.field}: ${valueLabel(change.value)}`).join('\n') }
  }
  if (proposal.operation === 'create_global_history_entry') {
    if (!globalHistory?.canManage) return { level: 'blocked', message: 'No se pudo confirmar el permiso para crear entradas en la historia global.' }
    const title = String(changes.title).trim().toLocaleLowerCase()
    if (globalHistory.items.some(item => item.title.trim().toLocaleLowerCase() === title)) return { level: 'blocked', message: 'Ya existe una entrada con ese título en la historia global.' }
    return { level: 'ready', message: 'Se creará como borrador Solo narradores, sin publicar, sin vincular a crónicas y sin referencias ni imágenes.', before: 'No existe', after: String(changes.title) }
  }
  if (proposal.operation === 'update_global_history_entry' && proposal.target) {
    const entry = globalHistory?.items.find(item => item.id === proposal.target?.id)
    if (!globalHistory?.canManage || !entry?.canEdit) return { level: 'blocked', message: 'La entrada no existe o no tienes permiso para modificarla.' }
    if (entry.updatedAt !== proposal.expected?.updatedAt) return { level: 'blocked', message: 'La entrada cambió desde la exportación. Vuelve a cargarla y revisar.' }
    for (const expected of proposal.expected?.fields ?? []) if (!sameValue(readGlobalHistoryField(entry, expected.field), expected.value)) return { level: 'blocked', message: `El campo ${expected.field} cambió desde la exportación.` }
    if (!globalHistoryDatesRemainValid(entry, changes)) return { level: 'blocked', message: 'Las fechas resultantes no forman un intervalo válido.' }
    const publicationChange = Object.keys(changes).some(field => ['visibility', 'status', 'chronicleIds', 'references'].includes(field))
    return { level: 'ready', message: publicationChange ? 'No se permite cambiar publicación, visibilidad ni vínculos desde una propuesta.' : 'Se actualizará la entrada global. Se conservarán su estado, visibilidad, referencias y vínculos; el servidor rechazará cambios concurrentes.', before: proposal.changes.map(change => `${fieldLabels[change.field] ?? change.field}: ${valueLabel(proposal.expected?.fields?.find(item => item.field === change.field)?.value)}`).join('\n'), after: proposal.changes.map(change => `${fieldLabels[change.field] ?? change.field}: ${valueLabel(change.value)}`).join('\n') }
  }
  if (proposal.operation === 'create_knowledge_card' && proposal.target) {
    const story = stories.find(item => item.id === proposal.target?.id)
    if (!story) return { level: 'blocked', message: 'La historia no existe en esta crónica o no es accesible.' }
    if (story.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La historia cambió desde la exportación. Vuelve a exportar antes de revisar esta propuesta.' }
    if ((story.narratorGuide?.cards.length ?? 0) >= 120) return { level: 'blocked', message: 'La mesa de dirección alcanzó el límite de tarjetas.' }
    for (const change of proposal.changes) {
      if (change.field === 'card.resourceIds' && (change.value as readonly string[]).some(id => !resources.has(id))) return { level: 'blocked', message: 'Uno de los recursos vinculados ya no está activo en esta crónica.' }
      if (change.field === 'knowledge.references') for (const reference of change.value as readonly { kind: string; id: string }[]) {
        const linked = reference.kind === 'character' ? story.characters.some(item => item.id === reference.id)
          : reference.kind === 'npc' ? story.npcs.some(item => item.id === reference.id)
            : reference.kind === 'location' ? story.locations.some(item => item.id === reference.id)
              : reference.kind === 'event' ? story.events.some(item => item.id === reference.id)
                : reference.kind === 'session' ? story.sessions.some(item => item.id === reference.id)
                  : reference.kind === 'scene' ? story.sessions.some(session => workspaces[session.id]?.scenes.some(scene => scene.id === reference.id))
                    : reference.kind === 'story' ? reference.id !== story.id && stories.some(item => item.id === reference.id && item.chronicleId === story.chronicleId) : false
        if (!linked) return { level: 'blocked', message: `La referencia ${reference.kind}:${reference.id} no está vinculada a esta crónica.` }
      }
      if (change.field === 'knowledge.knownBy') for (const actor of change.value as readonly { kind: string; id: string }[]) {
        const linked = actor.kind === 'character' ? story.characters.some(item => item.id === actor.id) : actor.kind === 'npc' && story.npcs.some(item => item.id === actor.id)
        if (!linked) return { level: 'blocked', message: `El actor ${actor.kind}:${actor.id} no está vinculado a esta historia.` }
      }
    }
    return { level: 'ready', message: `Se añadirá una tarjeta privada de conocimiento a «${story.title}». Empezará oculta; no se marcará como descubierta ni resuelta.`, before: 'No existe', after: String(changes['card.title']) }
  }
  if (proposal.operation === 'update_knowledge_card' && proposal.target) {
    const story = stories.find(item => item.id === proposal.target?.id)
    if (!story) return { level: 'blocked', message: 'La historia no existe en esta crónica o no es accesible.' }
    if (story.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La historia cambió desde la exportación. Vuelve a exportar antes de revisar esta propuesta.' }
    const cardId = String(proposal.expected.fields?.find(item => item.field === 'card.id')?.value ?? '')
    const card = story.narratorGuide?.cards.find(item => item.id === cardId)
    if (!card || !['clue', 'document'].includes(card.kind)) return { level: 'blocked', message: 'La tarjeta de pista o documento ya no existe en esta historia.' }
    for (const expected of proposal.expected.fields ?? []) {
      if (expected.field === 'card.id') continue
      const field = expected.field.slice('knowledge.'.length) as keyof NonNullable<typeof card.knowledge>
      if (!expected.field.startsWith('knowledge.') || !sameValue(card.knowledge?.[field] ?? null, expected.value)) return { level: 'blocked', message: `El campo ${expected.field} cambió desde la exportación.` }
    }
    for (const change of proposal.changes) {
      if (change.field === 'knowledge.references') for (const reference of change.value as readonly { kind: string; id: string }[]) {
        const linked = reference.kind === 'character' ? story.characters.some(item => item.id === reference.id)
          : reference.kind === 'npc' ? story.npcs.some(item => item.id === reference.id)
            : reference.kind === 'location' ? story.locations.some(item => item.id === reference.id)
              : reference.kind === 'event' ? story.events.some(item => item.id === reference.id)
                : reference.kind === 'session' ? story.sessions.some(item => item.id === reference.id)
                  : reference.kind === 'scene' ? story.sessions.some(session => workspaces[session.id]?.scenes.some(scene => scene.id === reference.id))
                    : reference.kind === 'story' ? reference.id !== story.id && stories.some(item => item.id === reference.id && item.chronicleId === story.chronicleId) : false
        if (!linked) return { level: 'blocked', message: `La referencia ${reference.kind}:${reference.id} no está vinculada a esta crónica.` }
      }
      if (change.field === 'knowledge.knownBy') for (const actor of change.value as readonly { kind: string; id: string }[]) {
        const linked = actor.kind === 'character' ? story.characters.some(item => item.id === actor.id) : actor.kind === 'npc' && story.npcs.some(item => item.id === actor.id)
        if (!linked) return { level: 'blocked', message: `El actor ${actor.kind}:${actor.id} no está vinculado a esta historia.` }
      }
    }
    return { level: 'ready', message: `Se actualizará conocimiento privado de «${card.title}» en «${story.title}».`, before: proposal.changes.map(change => `${change.field}: ${valueLabel(proposal.expected?.fields?.find(item => item.field === change.field)?.value)}`).join('\n'), after: proposal.changes.map(change => `${change.field}: ${valueLabel(change.value)}`).join('\n') }
  }
  if (proposal.operation === 'update_story_context' && proposal.target) {
    const story = stories.find(item => item.id === proposal.target?.id)
    if (!story) return { level: 'blocked', message: 'La historia no existe en esta crónica o no es accesible.' }
    if (story.status === 'completed' || story.status === 'archived') return { level: 'blocked', message: 'La historia está cerrada y ya no admite cambios.' }
    if (story.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La historia cambió desde la exportación. Vuelve a exportar antes de revisar esta propuesta.' }
    for (const expected of proposal.expected?.fields ?? []) {
      const key = expected.field.slice('narrativeContext.'.length) as keyof NonNullable<ChronicleStoryApiSnapshot['narrativeContext']>
      if (!sameValue(story.narrativeContext?.[key] ?? null, expected.value)) return { level: 'blocked', message: `El campo ${expected.field} cambió desde la exportación.` }
    }
    return { level: 'ready', message: `Se actualizará el trasfondo privado de «${story.title}».`, before: proposal.changes.map(change => `${change.field}: ${valueLabel(proposal.expected?.fields?.find(item => item.field === change.field)?.value)}`).join('\n'), after: proposal.changes.map(change => `${change.field}: ${valueLabel(change.value)}`).join('\n') }
  }
  if (proposal.operation === 'update_story_guide' && proposal.target) {
    const story = stories.find(item => item.id === proposal.target?.id)
    if (!story) return { level: 'blocked', message: 'La historia no existe en esta crónica o no es accesible.' }
    if (story.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La historia cambió desde la exportación. Vuelve a exportar y revisar.' }
    try {
      applyStoryGuideActions(story.narratorGuide ?? { cards: [], connections: [] }, changesOf(proposal)['guide.actions'] as readonly unknown[], { storyId: story.id, resourceIds: [...resources.keys()], stories })
    } catch (cause) {
      return { level: 'blocked', message: cause instanceof Error ? cause.message : 'La guía no supera las comprobaciones actuales.' }
    }
    const actions = changesOf(proposal)['guide.actions'] as readonly unknown[]
    const guideCards = story.narratorGuide?.cards ?? []
    const guideConnections = story.narratorGuide?.connections ?? []
    const cardById = new Map(guideCards.map(card => [card.id, card]))
    const removed = actions.flatMap(action => {
      if (!action || typeof action !== 'object' || Array.isArray(action)) return []
      const item = action as Record<string, unknown>
      if (item.type !== 'remove_connection') return []
      const edge = guideConnections.find(connection => connection.id === item.connectionId)
      if (!edge) return ['Retirar conexión no identificada en la vista previa']
      const from = cardById.get(edge.from)?.title ?? edge.from
      const to = cardById.get(edge.to)?.title ?? edge.to
      return [`Retirar conexión: «${from}» — ${edge.label} → «${to}»`]
    })
    const unlinked = actions.flatMap(action => {
      if (!action || typeof action !== 'object' || Array.isArray(action)) return []
      const item = action as Record<string, unknown>
      if (item.type !== 'unlink_resource') return []
      const card = cardById.get(String(item.cardId))
      const resource = resources.get(String(item.resourceId))
      return [`Desvincular de «${card?.title ?? item.cardId}» el recurso «${resource?.name ?? item.resourceId}» (el recurso se conserva; solo se retira este vínculo).`]
    })
    const resolved = actions.flatMap(action => {
      if (!action || typeof action !== 'object' || Array.isArray(action)) return []
      const item = action as Record<string, unknown>
      const changes = item.changes && typeof item.changes === 'object' && !Array.isArray(item.changes) ? item.changes as Record<string, unknown> : null
      if (item.type !== 'update_card' || changes?.state !== 'resolved') return []
      const card = cardById.get(String(item.cardId))
      return [`Marcar rama como Resuelto: «${card?.title ?? item.cardId}»`]
    })
    const details = [...removed, ...resolved, ...unlinked]
    const unlinkNotice = unlinked.length ? ' Los recursos permanecen en el catálogo y en los demás vínculos.' : ''
    return { level: 'ready', message: `Se aplicarán ${actions.length} cambios a la mesa privada de «${story.title}» en una sola revisión. No se borrarán tarjetas o páginas ni se descubrirán pistas.${unlinkNotice}`, before: `${guideCards.length} tarjetas · ${story.narratorGuide?.pages?.length ?? 0} páginas · ${guideConnections.length} conexiones`, after: [`${actions.length} acciones con referencias y valores previos comprobados`, ...details].join('\n') }
  }
  if (proposal.operation === 'link_story_participant' && proposal.target) {
    const story = stories.find(item => item.id === proposal.target?.id)
    if (!story) return { level: 'blocked', message: 'La historia no existe en esta crónica o no es accesible.' }
    if (story.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La historia cambió desde la exportación. Vuelve a exportar antes de revisar esta propuesta.' }
    const actorId = String(changes['participant.id'])
    const actorKind = String(changes['participant.kind'])
    const linked = actorKind === 'character' ? story.characters.some(item => item.id === actorId)
      : actorKind === 'npc' ? story.npcs.some(item => item.id === actorId)
        : (story.organizations ?? []).some(item => item.id === actorId)
    if (linked) return { level: 'blocked', message: 'El actor ya está vinculado a esta historia; usa update_story_participant para añadir su perspectiva.' }
    const catalogued = actorKind === 'character' ? resources.get(actorId)?.kind === 'character'
      : actorKind === 'npc' ? npcResources.has(actorId)
        : resources.get(actorId)?.kind === 'organization'
    if (!catalogued) return { level: 'blocked', message: 'No se pudo confirmar que el actor activo pertenezca a esta crónica.' }
    const actor = resources.get(actorId) ?? npcResources.get(actorId)
    return { level: 'ready', message: `Se vinculará el actor a «${story.title}». En una importación posterior podrás añadir o actualizar su perspectiva narrativa.`, before: 'No vinculado', after: `${actorKind}: ${actor?.name ?? actorId}` }
  }
  if (proposal.operation === 'update_story_participant' && proposal.target) {
    const story = stories.find(item => item.id === proposal.target?.id)
    if (!story) return { level: 'blocked', message: 'La historia no existe en esta crónica o no es accesible.' }
    if (story.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La historia cambió desde la exportación. Vuelve a exportar antes de revisar esta propuesta.' }
    const actorId = String(changes['participant.id'])
    const actorKind = changes['participant.kind'] as ChronicleStoryNarrativeParticipantKind
    const linked = actorKind === 'character' ? story.characters.some(item => item.id === actorId)
      : actorKind === 'npc' ? story.npcs.some(item => item.id === actorId)
        : actorKind === 'organization' ? (story.organizations ?? []).some(item => item.id === actorId) : false
    if (!linked) return { level: 'blocked', message: 'El personaje, PNJ u organización no está vinculado a esta historia.' }
    const current = story.narrativeContext?.participants.find(item => item.kind === actorKind && item.id === actorId)
    const expected = new Map((proposal.expected?.fields ?? []).map(item => [item.field, item.value]))
    if ((current !== undefined) !== expected.get('participant.exists')) return { level: 'blocked', message: 'La perspectiva del participante cambió desde la exportación.' }
    for (const change of proposal.changes) {
      if (!change.field.startsWith('participant.') || ['participant.id', 'participant.kind'].includes(change.field)) continue
      const field = change.field.slice('participant.'.length) as ChronicleStoryNarrativeParticipantField
      if (!sameValue(current?.[field] ?? null, expected.get(change.field))) return { level: 'blocked', message: `El campo ${change.field} cambió desde la exportación.` }
    }
    const actor = actorKind === 'character' ? story.characters.find(item => item.id === actorId)
      : actorKind === 'npc' ? story.npcs.find(item => item.id === actorId)
        : story.organizations?.find(item => item.id === actorId)
    const actorName = actor && 'name' in actor && typeof actor.name === 'string' ? actor.name : actorKind === 'character' ? 'personaje' : actorKind === 'npc' ? 'PNJ' : 'organización'
    return { level: 'ready', message: `Se actualizará la perspectiva privada de ${actorName} en «${story.title}».`, before: proposal.changes.filter(change => change.field.startsWith('participant.') && !['participant.id', 'participant.kind'].includes(change.field)).map(change => `${fieldLabels[change.field] ?? change.field}: ${valueLabel(proposal.expected?.fields?.find(item => item.field === change.field)?.value)}`).join('\n'), after: proposal.changes.filter(change => change.field.startsWith('participant.') && !['participant.id', 'participant.kind'].includes(change.field)).map(change => `${fieldLabels[change.field] ?? change.field}: ${valueLabel(change.value)}`).join('\n') }
  }
  if (proposal.operation === 'create_event') {
    const title = String(changes.title).trim()
    if (events.some(item => item.title.trim().toLocaleLowerCase() === title.toLocaleLowerCase())) return { level: 'blocked', message: 'Ya existe un suceso con ese título en esta crónica.' }
    return { level: 'ready', message: 'Se registrará como suceso confirmado de la cronología. No uses esta operación para planificación.', before: 'No existe', after: title }
  }
  if (proposal.operation === 'record_consequence' && proposal.target) {
    const story = stories.find(item => item.id === proposal.target?.id)
    if (!story) return { level: 'blocked', message: 'La historia no existe en esta crónica o no es accesible.' }
    if (story.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La historia cambió desde que se preparó la propuesta. Exporta el contexto de nuevo.' }
    const current = story.narrativeContext?.confirmedConsequences ?? null
    if (current !== proposal.expected?.fields?.find(item => item.field === 'confirmedConsequences')?.value) return { level: 'blocked', message: 'Las consecuencias confirmadas cambiaron desde la exportación.' }
    const consequence = String(changes.consequence)
    const after = current ? `${current}\n• ${consequence}` : consequence
    if (after.length > 4000) return { level: 'blocked', message: 'El texto resultante supera el límite del campo; edita la propuesta.' }
    return { level: 'ready', message: `Se añadirá a las consecuencias confirmadas de «${story.title}».`, before: current ?? 'Sin consecuencias registradas', after }
  }
  if (proposal.operation === 'resolve_clue' && proposal.target) {
    const story = stories.find(item => item.id === proposal.target?.id)
    if (!story || story.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La historia ya no está disponible en la revisión esperada.' }
    const cardId = String(proposal.expected?.fields?.find(item => item.field === 'card.id')?.value ?? '')
    const card = story.narratorGuide?.cards.find(item => item.id === cardId)
    if (!card || card.kind !== 'clue' || card.state !== 'discovered') return { level: 'blocked', message: 'Solo se puede resolver una pista existente que figure como descubierta.' }
    if (changes.state !== 'resolved') return { level: 'blocked', message: 'Estado de resolución no válido.' }
    return { level: 'ready', message: `La pista «${card.title}» pasará de descubierta a resuelta en «${story.title}».`, before: card.state, after: 'resolved' }
  }
  if (proposal.operation === 'create_relationship') {
    const map = relationSnapshot?.privateMap
    if (!relationSnapshot || relationSnapshot.revision !== proposal.expected?.revision || !map) return { level: 'blocked', message: 'No se pudo confirmar la revisión del mapa privado de relaciones.' }
    const from = map.cards.find(item => item.id === changes.fromCardId)
    const to = map.cards.find(item => item.id === changes.toCardId)
    if (!from || !to) return { level: 'blocked', message: 'Ambas entidades deben existir ya como tarjetas del mapa privado del narrador.' }
    if (map.connections.some(edge => edge.from === from.id && edge.to === to.id && edge.relationType === changes.relationType)) return { level: 'blocked', message: 'Ya existe una relación de ese tipo y dirección entre esas tarjetas.' }
    return { level: 'ready', message: `Se añadirá una relación privada entre «${from.title}» y «${to.title}». No se publicará a jugadores.`, before: 'No existe', after: String(changes.label || changes.relationType) }
  }
  if (proposal.operation === 'update_relationship' && proposal.target) {
    const map = relationSnapshot?.privateMap
    if (!relationSnapshot || relationSnapshot.revision !== proposal.expected?.revision || !map) return { level: 'blocked', message: 'No se pudo confirmar la revisión del mapa privado de relaciones.' }
    const edge = map.connections.find(item => item.id === proposal.target?.id) as RelationEdge | undefined
    if (!edge) return { level: 'blocked', message: 'La relación no existe en tu mapa privado.' }
    for (const expected of proposal.expected?.fields ?? []) {
      const current = expected.field.startsWith('narrative.') ? edge.narrative?.[expected.field.slice('narrative.'.length) as keyof NonNullable<RelationEdge['narrative']>] ?? null : (edge as unknown as Record<string, unknown>)[expected.field]
      if (current !== expected.value) return { level: 'blocked', message: `El campo ${expected.field} de la relación cambió.` }
    }
    return { level: 'ready', message: 'Se actualizará únicamente tu mapa privado; no se publicará a jugadores.', before: proposal.changes.map(item => `${item.field}: ${valueLabel(proposal.expected?.fields?.find(value => value.field === item.field)?.value)}`).join('\n'), after: proposal.changes.map(item => `${item.field}: ${valueLabel(item.value)}`).join('\n') }
  }
  if (proposal.operation === 'create_temporary_resource_slot') {
    const kind = String(changes.kind)
    const label = String(changes.label).trim()
    if (temporarySlots.some(slot => slot.kind === kind && slot.label.trim().toLocaleLowerCase() === label.toLocaleLowerCase())) return { level: 'blocked', message: 'Ya existe un espacio temporal con ese tipo y nombre.' }
    return { level: 'ready', message: 'Se creará un espacio privado y reutilizable del tipo indicado. No se crea todavía una identidad ni se vincula a jugadores.', before: 'No existe', after: `${kind} · ${label}` }
  }
  if (proposal.operation === 'update_temporary_resource_slot' && proposal.target) {
    const slot = temporarySlots.find(item => item.id === proposal.target?.id)
    const expectedLabel = proposal.expected?.fields?.find(item => item.field === 'slot.label')?.value
    if (!slot || slot.label !== expectedLabel) return { level: 'blocked', message: 'El espacio ya no existe o su nombre cambió desde la exportación.' }
    const label = String(changes.label).trim()
    if (temporarySlots.some(item => item.id !== slot.id && item.kind === slot.kind && item.label.trim().toLocaleLowerCase() === label.toLocaleLowerCase())) return { level: 'blocked', message: 'Ya existe otro espacio de ese tipo con el nombre propuesto.' }
    return { level: 'ready', message: 'Se cambiará únicamente la etiqueta del espacio; las identidades históricas no se modifican.', before: slot.label, after: label }
  }
  if (proposal.operation === 'instantiate_temporary_resource' && proposal.target) {
    const slot = temporarySlots.find(item => item.id === proposal.target?.id)
    const expected = new Map((proposal.expected?.fields ?? []).map(item => [item.field, item.value]))
    const active = slot?.instances.find(item => item.state === 'IN_USE') ?? null
    if (!slot) return { level: 'blocked', message: 'El espacio temporal no existe o no pertenece a esta crónica.' }
    if (slot.kind !== expected.get('slot.kind') || (active?.id ?? null) !== expected.get('slot.activeInstanceId')) return { level: 'blocked', message: 'El tipo o la disponibilidad del espacio cambió desde la exportación.' }
    if (active) return { level: 'blocked', message: 'El espacio ya tiene una identidad activa; no se sobrescribirá.' }
    const name = String(changes.name).trim()
    if ([...resources.values()].some(item => item.kind === slot.kind && item.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) return { level: 'blocked', message: `Ya existe un recurso ${slot.kind} con ese nombre. Revisa la identidad antes de crearla.` }
    const sessionIds = Array.isArray(changes.sessionIds) ? changes.sessionIds as string[] : []
    const sceneIds = Array.isArray(changes.sceneIds) ? changes.sceneIds as string[] : []
    if (sessionIds.some(id => !sessions.some(session => session.id === id && session.status === 'preparation'))) return { level: 'blocked', message: 'Una de las sesiones vinculadas ya no está en preparación.' }
    for (const id of sceneIds) if (!sessionIds.some(sessionId => workspaces[sessionId]?.scenes.some(scene => scene.id === id))) return { level: 'blocked', message: 'Cada escena debe pertenecer a una sesión indicada y accesible.' }
    return { level: 'ready', message: `Se creará una nueva identidad ${slot.kind} en «${slot.label}». Las instancias liberadas permanecerán intactas; se guardarán visibilidad y vínculos solicitados.`, before: 'Espacio disponible', after: name }
  }
  if (proposal.operation === 'attach_temporary_resource' && proposal.target) {
    const slot = temporarySlots.find(item => item.instances.some(instance => instance.id === proposal.target?.id))
    const instance = slot?.instances.find(item => item.id === proposal.target?.id)
    if (!instance || instance.state !== 'IN_USE' || proposal.expected?.fields?.find(item => item.field === 'instance.state')?.value !== 'IN_USE') return { level: 'blocked', message: 'La identidad dejó de estar en uso; no se añadirán vínculos a una instancia histórica.' }
    const sessionIds = Array.isArray(changes.sessionIds) ? changes.sessionIds as string[] : []
    const sceneIds = Array.isArray(changes.sceneIds) ? changes.sceneIds as string[] : []
    if (sessionIds.some(id => !sessions.some(session => session.id === id && session.status === 'preparation'))) return { level: 'blocked', message: 'Una sesión propuesta ya no está en preparación.' }
    for (const id of sceneIds) if (!sessionIds.some(sessionId => workspaces[sessionId]?.scenes.some(scene => scene.id === id))) return { level: 'blocked', message: 'Una escena no pertenece a las sesiones indicadas o no se pudo cargar.' }
    return { level: 'ready', message: `Se añadirán vínculos a la identidad activa «${instance.resource.name}». Las escenas deben pertenecer a las sesiones enumeradas.`, before: 'Vínculos existentes conservados', after: `Sesiones: ${sessionIds.length} · escenas: ${sceneIds.length}` }
  }
  if (proposal.operation === 'release_temporary_resource' || proposal.operation === 'promote_temporary_resource') {
    const instanceId = proposal.target?.id
    const slot = temporarySlots.find(item => item.instances.some(instance => instance.id === instanceId))
    const instance = slot?.instances.find(item => item.id === instanceId)
    if (!instance || instance.state !== 'IN_USE' || proposal.expected?.fields?.find(item => item.field === 'instance.state')?.value !== 'IN_USE') return { level: 'blocked', message: 'La identidad ya no está activa; no se cambiará su estado.' }
    const promote = proposal.operation === 'promote_temporary_resource'
    return { level: 'ready', message: promote ? 'La identidad conservará su UUID y vínculos al pasar a la biblioteca permanente.' : 'La API impedirá liberar el espacio mientras haya sesiones abiertas; la identidad liberada quedará como historial inmutable.', before: 'IN_USE', after: promote ? 'PROMOTED' : 'RELEASED' }
  }
  return { level: 'unsupported', message: 'Operación aún no habilitada.' }
}

function reviewProposals(
  proposals: readonly ChronicleAiProposal[], sessions: readonly ChronicleSessionApiSnapshot[],
  stories: readonly ChronicleStoryApiSnapshot[], workspaces: WorkspaceBySession,
  linkedResources: LinkedResourcesByScene, resources: ReadonlyMap<string, ResourceReference>,
  editableResources: ReadonlyMap<string, EditableResource>,
  npcResources: ReadonlyMap<string, NpcResource>, events: Awaited<ReturnType<typeof chronicleGateway.events>>,
  relationSnapshot: RelationSnapshot | null,
  backdropSnapshot: BackdropSnapshot | null,
  globalHistory: GlobalHistoryState | null,
  temporarySlots: readonly TemporaryResourceSlot[],
): Map<string, ReviewResult> {
  const result = new Map<string, ReviewResult>()
  const seen = new Set<string>()
  for (const proposal of proposals) {
    let review = inspectProposal(proposal, sessions, stories, workspaces, linkedResources, resources, editableResources, npcResources, events, relationSnapshot, backdropSnapshot, globalHistory, temporarySlots)
    const fields = changesOf(proposal)
    const duplicateKey = proposal.operation === 'create_temporary_resource_slot'
      ? `temporary-slot-label:${String(fields.kind)}:${String(fields.label).trim().toLocaleLowerCase()}`
      : ['update_temporary_resource_slot', 'instantiate_temporary_resource'].includes(proposal.operation)
        ? `temporary-slot:${proposal.target?.id}`
        : ['attach_temporary_resource', 'release_temporary_resource', 'promote_temporary_resource'].includes(proposal.operation)
          ? `temporary-instance:${proposal.target?.id}`
      : proposal.operation === 'create_scene'
      ? `scene:${String(fields.sessionId)}:${String(fields.title).trim().toLocaleLowerCase()}`
      : proposal.operation === 'update_scene' ? `scene-update:${proposal.target?.id}`
      : proposal.operation === 'update_session' ? `session:${proposal.target?.id}`
      : proposal.operation === 'create_session' && typeof fields.sessionNumber === 'number' ? `session-number:${fields.sessionNumber}`
      : proposal.operation === 'update_world_move' || proposal.operation === 'create_world_move' ? 'world-move-board'
      : proposal.operation === 'link_resources'
        ? `link:${proposal.target?.id}:${String(fields.resourceId)}`
          : ['link_story_session','update_story_session_progress','update_story_status'].includes(proposal.operation) || proposal.operation === 'update_story_milestone' || proposal.operation === 'record_consequence' || proposal.operation === 'resolve_clue' || proposal.operation === 'update_story_context' || proposal.operation === 'update_story_participant' || proposal.operation === 'link_story_participant' || proposal.operation === 'update_knowledge_card' || proposal.operation === 'create_knowledge_card' || proposal.operation === 'update_story' || proposal.operation === 'update_story_guide'
          ? `story:${proposal.target?.id}`
          : proposal.operation === 'create_story' ? `story:${String(fields.title).trim().toLocaleLowerCase()}`
            : proposal.operation === 'create_event' ? `event:${String(fields.title).trim().toLocaleLowerCase()}`
        : proposal.operation === 'create_npc' ? `npc:${String(fields.name).trim().toLocaleLowerCase()}`
          : proposal.operation === 'create_resource' ? `resource:${String(fields.kind)}:${String(fields.name).trim().toLocaleLowerCase()}`
            : proposal.operation === 'update_resource' ? `resource:${proposal.target?.id}`
                : proposal.operation === 'update_npc' || proposal.operation === 'update_npc_motivation' || proposal.operation === 'update_npc_mechanics' ? `npc:${proposal.target?.id}`
                  : proposal.operation === 'update_relationship' || proposal.operation === 'create_relationship' ? 'relationship-map'
                    : proposal.operation === 'update_global_history_entry' ? `global-history:${proposal.target?.id}`
                      : proposal.operation === 'create_global_history_entry' ? `global-history-title:${String(fields.title).trim().toLocaleLowerCase()}`
                    : null
    if (duplicateKey && seen.has(duplicateKey) && review.level === 'ready') review = { level: 'blocked', message: 'Otra propuesta del mismo archivo ya modifica este elemento. Aplica una y vuelve a revisar la siguiente.' }
    if (duplicateKey) seen.add(duplicateKey)
    result.set(proposal.clientId, review)
  }
  return result
}

export function ChronicleAiProposalImport({ chronicle }: { readonly chronicle: ChronicleApiSnapshot }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [document, setDocument] = useState<ChronicleAiProposalDocument | null>(null)
  const [sessions, setSessions] = useState<readonly ChronicleSessionApiSnapshot[]>([])
  const [stories, setStories] = useState<readonly ChronicleStoryApiSnapshot[]>([])
  const [events, setEvents] = useState<Awaited<ReturnType<typeof chronicleGateway.events>>>([])
  const [workspaces, setWorkspaces] = useState<WorkspaceBySession>({})
  const [linkedResources, setLinkedResources] = useState<LinkedResourcesByScene>({})
  const [resources, setResources] = useState<ReadonlyMap<string, ResourceReference>>(new Map())
  const [editableResources, setEditableResources] = useState<ReadonlyMap<string, EditableResource>>(new Map())
  const [npcResources, setNpcResources] = useState<ReadonlyMap<string, NpcResource>>(new Map())
  const [relationSnapshot, setRelationSnapshot] = useState<RelationSnapshot | null>(null)
  const [backdropSnapshot, setBackdropSnapshot] = useState<BackdropSnapshot | null>(null)
  const [globalHistory, setGlobalHistory] = useState<GlobalHistoryState | null>(null)
  const [temporarySlots, setTemporarySlots] = useState<readonly TemporaryResourceSlot[]>([])
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  const [applied, setApplied] = useState<AppliedState>({})
  const [busy, setBusy] = useState(false)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')
  const [auditHistory, setAuditHistory] = useState<Awaited<ReturnType<typeof auditApi.list>>['items'] | null>(null)
  const [auditLoading, setAuditLoading] = useState(false)

  const reviews = useMemo(() => reviewProposals(document?.proposals ?? [], sessions, stories, workspaces, linkedResources, resources, editableResources, npcResources, events, relationSnapshot, backdropSnapshot, globalHistory, temporarySlots), [document, sessions, stories, workspaces, linkedResources, resources, editableResources, npcResources, events, relationSnapshot, backdropSnapshot, globalHistory, temporarySlots])
  const selectable = document?.proposals.filter(item => reviews.get(item.clientId)?.level === 'ready' && !applied[item.clientId]) ?? []
  const exportAgeDays = document ? Math.floor((Date.now() - Date.parse(document.sourceExport.generatedAt)) / 86_400_000) : 0

  function open() {
    setDocument(null); setSessions([]); setStories([]); setEvents([]); setWorkspaces({}); setLinkedResources({}); setResources(new Map()); setEditableResources(new Map()); setNpcResources(new Map()); setRelationSnapshot(null); setBackdropSnapshot(null); setGlobalHistory(null); setTemporarySlots([]); setSelected(new Set()); setApplied({}); setAuditHistory(null); setError('')
    dialog.current?.showModal()
  }
  async function loadFile(file: File | undefined) {
    if (!file) return
    setError(''); setDocument(null); setSelected(new Set()); setApplied({}); setRelationSnapshot(null); setBackdropSnapshot(null); setBusy(true)
    try {
      if (file.size > MAX_PROPOSAL_BYTES) throw new Error('El archivo supera el límite de 1 MiB.')
      const parsed = parseProposalDocument(await file.text(), chronicle.id)
      const needsStories = parsed.proposals.some(item => ['update_story_guide', 'update_story', 'update_story_visibility', 'update_story_milestone', 'create_story', 'record_consequence', 'resolve_clue', 'update_story_context', 'update_story_participant', 'update_knowledge_card', 'create_knowledge_card', 'link_story_participant', 'link_story_session', 'update_story_session_progress', 'update_story_status'].includes(item.operation))
      const needsEvents = parsed.proposals.some(item => ['create_event','update_event','reorder_event','link_event_entities','unlink_event_entities','link_story_event','unlink_story_event','archive_event','restore_event','update_event_visibility'].includes(item.operation))
      const needsEventLocationKinds = parsed.proposals.some(item => ['link_event_entities', 'unlink_event_entities'].includes(item.operation) && item.changes.some(change => /^(add|remove)\.locationIds$/.test(change.field)))
      const needsLegacyEventResourceKinds = parsed.proposals.some(item =>
        item.operation === 'link_event_entities' &&
        item.changes.some(change => change.field === 'add.resourceIds'),
      )
      const needsTemporaryResources = parsed.proposals.some(item => ['create_temporary_resource_slot', 'update_temporary_resource_slot', 'instantiate_temporary_resource', 'attach_temporary_resource', 'release_temporary_resource', 'promote_temporary_resource', 'update_resource', 'update_npc', 'update_npc_motivation', 'update_npc_mechanics', 'link_resources'].includes(item.operation))
      const needsNpcs = parsed.proposals.some(item => ['create_npc', 'update_npc', 'update_npc_motivation', 'update_npc_mechanics', 'link_story_participant', 'instantiate_temporary_resource'].includes(item.operation))
      const needsStoryCharacters = parsed.proposals.some(item => item.operation === 'link_story_participant' && changesOf(item)['participant.kind'] === 'character')
      const needsResourceUpdates = parsed.proposals.some(item => item.operation === 'update_resource')
      const needsRelations = parsed.proposals.some(item => ['update_relationship', 'create_relationship'].includes(item.operation))
      const needsBackdrop = parsed.proposals.some(item => ['update_world_move', 'create_world_move'].includes(item.operation))
      const needsGlobalHistory = parsed.proposals.some(item => item.operation === 'create_global_history_entry' || item.operation === 'update_global_history_entry')
      const [storyPage, eventItems, sessionItems, npcItems, relationData, backdropData, globalHistoryData, characterItems] = await Promise.all([
        needsStories ? storyGateway.list(chronicle.id) : Promise.resolve({ items: [], nextOffset: null }),
        needsEvents ? chronicleGateway.events(chronicle.id) : Promise.resolve([]),
        loadAllSessions(chronicle.id),
        needsNpcs ? fetch(`/api/library/resources/for-chronicle/${chronicle.id}?kind=npc`, { credentials: 'include', headers: { Accept: 'application/json' } }).then(async response => {
          if (!response.ok) throw new Error('No se pudo consultar el catálogo canónico de PNJ.')
          const value = await response.json()
          return Array.isArray(value?.items) ? value.items.filter((item: unknown) => item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string' && typeof (item as { name?: unknown }).name === 'string' && typeof (item as { updatedAt?: unknown }).updatedAt === 'string') as NpcResource[] : []
        }) : Promise.resolve([]),
        needsRelations ? relationshipMapApi.me(chronicle.id) : Promise.resolve(null),
        needsBackdrop ? loadChronicleBackdrop(chronicle.id) : Promise.resolve(null),
        needsGlobalHistory ? globalHistoryGateway.list() : Promise.resolve(null),
        needsStoryCharacters ? chronicleGateway.characters(chronicle.id) : Promise.resolve([]),
      ])
      const temporarySlotItems = needsTemporaryResources ? await loadTemporaryResourceSlots(chronicle.id) : []
      const knowledgeSceneStoryIds = new Set(parsed.proposals
        .filter(item => ['create_knowledge_card', 'update_knowledge_card'].includes(item.operation) && Array.isArray(changesOf(item)['knowledge.references']) && (changesOf(item)['knowledge.references'] as readonly { kind?: string }[]).some(reference => reference.kind === 'scene'))
        .map(item => item.target?.id).filter((id): id is string => Boolean(id)))
      const storySceneSessionIds = storyPage.items.filter(story => knowledgeSceneStoryIds.has(story.id)).flatMap(story => story.sessions.map(session => session.id))
      const proposalSceneSessionIds = parsed.proposals.flatMap(item => {
        const fields = changesOf(item)
        if (['create_scene', 'update_scene', 'link_resources'].includes(item.operation)) return [String(fields.sessionId)]
        if (item.operation === 'instantiate_temporary_resource' || item.operation === 'attach_temporary_resource') return Array.isArray(fields.sessionIds) ? fields.sessionIds.filter((value): value is string => typeof value === 'string') : []
        return []
      })
      const sceneSessionIds = [...new Set([...proposalSceneSessionIds, ...storySceneSessionIds])]
      const workspaceEntries = await Promise.all(sceneSessionIds.map(async id => {
        const session = sessionItems.find(item => item.id === id)
        if (!session) return [id, null] as const
        try { return [id, await sessionWorkspaceApi.load(chronicle.id, id)] as const } catch { return [id, null] as const }
      }))
      const loadedWorkspaces: WorkspaceBySession = {}
      for (const [id, workspace] of workspaceEntries) if (workspace !== null) loadedWorkspaces[id] = workspace
      const linkItems = parsed.proposals.filter(item => item.operation === 'link_resources')
      const sceneIds = [...new Set(linkItems.map(item => item.target?.id).filter((id): id is string => Boolean(id)))]
      const linkedEntries = await Promise.all(sceneIds.map(async sceneId => {
        const sessionId = String(changesOf(linkItems.find(item => item.target?.id === sceneId)!).sessionId)
        const response = await fetch(`/api/chronicles/${chronicle.id}/sessions/${sessionId}/workspace/scenes/${sceneId}/resources`, { credentials: 'include', headers: { Accept: 'application/json' } })
        if (!response.ok) return [sceneId, null] as const
        const value = await response.json().catch(() => null)
        if (!Array.isArray(value)) return [sceneId, null] as const
        return [sceneId, value.filter(item => item && typeof item.id === 'string' && typeof item.name === 'string').map(item => ({ id: item.id as string, name: item.name as string }))] as const
      }))
      const linkedByScene = Object.fromEntries(linkedEntries)
      const needsKnowledgeResources = parsed.proposals.some(item => item.operation === 'create_knowledge_card')
      const needsStoryOrganizations = parsed.proposals.some(item => item.operation === 'link_story_participant' && changesOf(item)['participant.kind'] === 'organization')
      const resourceKinds = [...new Set([...linkItems.map(item => String(changesOf(item).resourceKind)), ...parsed.proposals.filter(item => item.operation === 'create_resource').map(item => String(changesOf(item).kind)), ...parsed.proposals.filter(item => item.operation === 'update_resource').map(item => String(item.target?.kind)), ...(needsNpcs ? ['npc'] : []), ...(needsEventLocationKinds ? ['location'] : []), ...(needsLegacyEventResourceKinds ? ['npc','location','organization','artifact','document'] : []), ...temporarySlotItems.map(slot => slot.kind), ...(needsStoryOrganizations ? ['organization'] : []), ...(needsKnowledgeResources ? ['npc','location','organization','artifact','document'] : []), ...storyGuideResourceKinds(parsed.proposals)])]
      const resourcePages = await Promise.all(resourceKinds.map(async kind => {
        const response = await fetch(`/api/library/resources/for-chronicle/${chronicle.id}?kind=${encodeURIComponent(kind)}`, { credentials: 'include', headers: { Accept: 'application/json' } })
        if (!response.ok) {
          if (needsLegacyEventResourceKinds && ['npc','location','organization','artifact','document'].includes(kind)) {
            throw new Error('No se pudo comprobar el tipo de los recursos antiguos.')
          }
          if (kind === 'location' && needsEventLocationKinds) throw new Error('No se pudo comprobar el tipo de las localizaciones propuestas.')
          return []
        }
        const value = await response.json().catch(() => null)
        return Array.isArray(value?.items) ? value.items.filter((item: unknown): item is { id: string; name: string } => Boolean(item) && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string' && typeof (item as { name?: unknown }).name === 'string').map((item: { id: string; name: string }) => ({ ...item, kind })) : []
      }))
      const editablePages = needsResourceUpdates ? await Promise.all([...new Set(parsed.proposals.filter(item => item.operation === 'update_resource').map(item => String(item.target?.kind)))].map(kind => loadAllEditableResources(chronicle.id, kind))) : []
      setDocument(parsed); setSessions(sessionItems); setStories(storyPage.items); setEvents(eventItems); setWorkspaces(loadedWorkspaces); setLinkedResources(linkedByScene); setResources(new Map<string, ResourceReference>([...resourcePages.flat().map(item => [item.id, { name: item.name, kind: item.kind }] as const), ...characterItems.filter(item => item.status === 'active').map(item => [item.characterId, { name: item.name, kind: 'character' }] as const)])); setEditableResources(new Map(editablePages.flat().map(item => [item.id, item] as const))); setNpcResources(new Map<string, NpcResource>(npcItems.map(item => [item.id, item] as const))); setRelationSnapshot(relationData); setBackdropSnapshot(backdropData); setGlobalHistory(globalHistoryData ? { canManage: globalHistoryData.canManage, items: globalHistoryData.items } : null); setTemporarySlots(temporarySlotItems)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo leer el archivo de propuestas.')
    } finally { setBusy(false); if (input.current) input.current.value = '' }
  }
  function toggle(clientId: string) {
    setSelected(current => { const next = new Set(current); if (next.has(clientId)) next.delete(clientId); else next.add(clientId); return next })
  }
  async function loadAuditHistory() {
    setAuditLoading(true)
    try { setAuditHistory((await auditApi.list(chronicle.id)).items) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo consultar la auditoría privada.') }
    finally { setAuditLoading(false) }
  }
  async function downloadRecoveryProposal(batchId: string) {
    try {
      const batch = await auditApi.detail(chronicle.id, batchId)
      const proposals = buildRecoveryProposals(batch.items)
      if (!proposals.length) throw new Error('No hay actualizaciones aplicadas con valores previos y una revisión posterior disponible para crear una propuesta de recuperación segura. Las creaciones y las operaciones aditivas requieren corrección manual.')
      const recovery = { schema: 'bloodkeeper.ai-proposals', schemaVersion: document?.schemaVersion ?? '1.0.0', chronicleId: chronicle.id, sourceExport: { schema: 'bloodkeeper.ai-narrative-context', schemaVersion: '1.7.0', generatedAt: new Date().toISOString() }, proposals }
      const url = URL.createObjectURL(new Blob([JSON.stringify(recovery, null, 2)], { type: 'application/json' }))
      const anchor = globalThis.document.createElement('a')
      anchor.href = url; anchor.download = `bloodkeeper-revision-${batchId}.json`; anchor.click(); URL.revokeObjectURL(url)
      setError('Archivo de recuperación descargado. Es una nueva propuesta: vuelve a revisarla y aprobarla; el servidor la bloqueará si el recurso cambió después de la operación original.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo generar la propuesta de recuperación.') }
  }
  async function applySelected() {
    if (!document || applying || selected.size === 0) return
    setApplying(true); setError('')
    const selectedProposals = document.proposals.filter(item => selected.has(item.clientId))
    let auditBatch: Awaited<ReturnType<typeof auditApi.create>>
    try { auditBatch = await auditApi.create(chronicle.id, document, selectedProposals) }
    catch (cause) {
      setError(`${cause instanceof Error ? cause.message : 'No se pudo iniciar la auditoría.'} No se aplicó ninguna propuesta.`)
      setApplying(false)
      return
    }
    const auditIds = new Map(auditBatch.items.map(item => [item.clientId, item.id]))
    if (auditIds.size !== selectedProposals.length || selectedProposals.some(item => !auditIds.has(item.clientId))) {
      await Promise.all(auditBatch.items.map(item => auditApi.record(chronicle.id, auditBatch.id, item.id, 'failed', 'AUDIT_PROTOCOL_ERROR').catch(() => undefined)))
      setError('La auditoría no devolvió todas las referencias esperadas. No se aplicó ninguna propuesta.')
      setApplying(false)
      return
    }
    for (const proposal of selectedProposals) {
      let resultUpdatedAt: string | undefined
      try {
        const fields = changesOf(proposal)
        if (proposal.operation === 'create_temporary_resource_slot') {
          const currentSlots = await loadTemporaryResourceSlots(chronicle.id)
          const kind = String(fields.kind), label = String(fields.label).trim()
          if (currentSlots.some(slot => slot.kind === kind && slot.label.trim().toLocaleLowerCase() === label.toLocaleLowerCase())) throw new Error('Ya existe un espacio temporal con ese tipo y nombre.')
          await temporaryResourceRequest(`/api/chronicles/${chronicle.id}/temporary-resource-slots`, 'POST', { kind, label })
          setTemporarySlots(await loadTemporaryResourceSlots(chronicle.id))
        } else if (proposal.operation === 'update_temporary_resource_slot' && proposal.target) {
          const base = `/api/chronicles/${chronicle.id}/temporary-resource-slots`
          const currentSlots = await loadTemporaryResourceSlots(chronicle.id)
          const slot = currentSlots.find(item => item.id === proposal.target?.id)
          const expectedLabel = proposal.expected?.fields?.find(item => item.field === 'slot.label')?.value
          if (!slot || slot.label !== expectedLabel) throw new Error('El nombre del espacio cambió; no se ha modificado.')
          const label = String(fields.label).trim()
          if (currentSlots.some(item => item.id !== slot.id && item.kind === slot.kind && item.label.trim().toLocaleLowerCase() === label.toLocaleLowerCase())) throw new Error('Ya existe otro espacio de ese tipo con ese nombre.')
          await temporaryResourceRequest(`${base}/${slot.id}`, 'PATCH', { label, expectedLabel })
          setTemporarySlots(await loadTemporaryResourceSlots(chronicle.id))
        } else if (proposal.operation === 'instantiate_temporary_resource' && proposal.target) {
          const base = `/api/chronicles/${chronicle.id}/temporary-resource-slots`
          const currentSlots = await loadTemporaryResourceSlots(chronicle.id)
          const slot = currentSlots.find(item => item.id === proposal.target?.id)
          const expected = new Map((proposal.expected?.fields ?? []).map(item => [item.field, item.value]))
          if (!slot || slot.kind !== expected.get('slot.kind') || (slot.instances.find(item => item.state === 'IN_USE')?.id ?? null) !== expected.get('slot.activeInstanceId')) throw new Error('El espacio temporal cambió desde que revisaste la propuesta.')
          if (slot.instances.some(item => item.state === 'IN_USE')) throw new Error('El espacio ya tiene una identidad activa; no se sobrescribió.')
          const sessionIds = Array.isArray(fields.sessionIds) ? fields.sessionIds as string[] : []
          const sceneIds = Array.isArray(fields.sceneIds) ? fields.sceneIds as string[] : []
          const currentSessions = await loadAllSessions(chronicle.id)
          if (sessionIds.some(id => !currentSessions.some(session => session.id === id && session.status === 'preparation'))) throw new Error('Una sesión dejó de estar en preparación.')
          for (const id of sceneIds) {
            const parentSession = sessionIds.find(sessionId => workspaces[sessionId]?.scenes.some(scene => scene.id === id))
            if (!parentSession || !(await sessionWorkspaceApi.load(chronicle.id, parentSession)).scenes.some(scene => scene.id === id)) throw new Error('Una escena ya no pertenece a una sesión válida.')
          }
          const currentResources = await loadAllEditableResources(chronicle.id, slot.kind)
          const name = String(fields.name).trim()
          if (currentResources.some(item => item.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) throw new Error('Ya existe un recurso de ese tipo con ese nombre; no se creó un duplicado.')
          await temporaryResourceRequest(`${base}/${slot.id}/instances`, 'POST', { kind: slot.kind, name, summary: fields.summary ?? null, narratorNotes: fields.narratorNotes ?? null, metadata: fields.metadata ?? {}, sessionIds, sceneIds, visibility: fields.visibility ?? 'narrator_only', audienceUserIds: fields.audienceUserIds ?? [] })
          setTemporarySlots(await loadTemporaryResourceSlots(chronicle.id))
        } else if (proposal.operation === 'attach_temporary_resource' && proposal.target) {
          const base = `/api/chronicles/${chronicle.id}/temporary-resource-slots`
          const currentSlots = await loadTemporaryResourceSlots(chronicle.id)
          const slot = currentSlots.find(item => item.instances.some(instance => instance.id === proposal.target?.id))
          const instance = slot?.instances.find(item => item.id === proposal.target?.id)
          if (!slot || !instance || instance.state !== 'IN_USE' || proposal.expected?.fields?.find(item => item.field === 'instance.state')?.value !== 'IN_USE') throw new Error('La identidad dejó de estar activa; no se modificaron sus vínculos.')
          const sessionIds = Array.isArray(fields.sessionIds) ? fields.sessionIds as string[] : []
          const sceneIds = Array.isArray(fields.sceneIds) ? fields.sceneIds as string[] : []
          const currentSessions = await loadAllSessions(chronicle.id)
          if (sessionIds.some(id => !currentSessions.some(session => session.id === id && session.status === 'preparation'))) throw new Error('Una sesión dejó de estar en preparación.')
          await temporaryResourceRequest(`${base}/${slot.id}/instances/${instance.id}/attach`, 'POST', { sessionIds, sceneIds })
          setTemporarySlots(await loadTemporaryResourceSlots(chronicle.id))
        } else if ((proposal.operation === 'release_temporary_resource' || proposal.operation === 'promote_temporary_resource') && proposal.target) {
          const base = `/api/chronicles/${chronicle.id}/temporary-resource-slots`
          const currentSlots = await loadTemporaryResourceSlots(chronicle.id)
          const slot = currentSlots.find(item => item.instances.some(instance => instance.id === proposal.target?.id))
          const instance = slot?.instances.find(item => item.id === proposal.target?.id)
          if (!slot || !instance || instance.state !== 'IN_USE' || proposal.expected?.fields?.find(item => item.field === 'instance.state')?.value !== 'IN_USE') throw new Error('La identidad ya no está activa.')
          const action = proposal.operation === 'release_temporary_resource' ? 'release' : 'promote'
          await temporaryResourceRequest(`${base}/${slot.id}/instances/${instance.id}/${action}`, 'POST', {})
          setTemporarySlots(await loadTemporaryResourceSlots(chronicle.id))
        } else if (proposal.operation === 'create_scene') {
          const sessionId = String(fields.sessionId)
          const currentSessions = await loadAllSessions(chronicle.id)
          const currentSession = currentSessions.find(item => item.id === sessionId)
          if (!currentSession || currentSession.status !== 'preparation') throw new Error('La sesión ya no está disponible o dejó de estar en preparación; no se creó la escena.')
          const currentWorkspace = await sessionWorkspaceApi.load(chronicle.id, sessionId)
          const currentTitle = String(fields.title).trim().toLocaleLowerCase()
          if (currentWorkspace.scenes.some(scene => scene.title.trim().toLocaleLowerCase() === currentTitle)) throw new Error('Ya existe una escena con ese título; no se creó un duplicado.')
          await sessionWorkspaceApi.createScene(chronicle.id, sessionId, {
            title: String(fields.title),
            purpose: typeof fields.purpose === 'string' ? fields.purpose : null,
            narrativePhase: typeof fields.narrativePhase === 'string' ? fields.narrativePhase : null,
            intensity: typeof fields.intensity === 'number' ? fields.intensity : null,
            narrativeContext: fields.narrativeContext && typeof fields.narrativeContext === 'object' ? Object.fromEntries(Object.entries(fields.narrativeContext).filter((entry): entry is [string, string] => typeof entry[1] === 'string')) as NonNullable<Parameters<typeof sessionWorkspaceApi.createScene>[2]['narrativeContext']> : null,
            completed: false,
          })
        } else if (proposal.operation === 'update_session' && proposal.target) {
          const currentSessions = await loadAllSessions(chronicle.id)
          const session = currentSessions.find(item => item.id === proposal.target?.id)
          if (!session || session.status === 'archived' || session.revision !== proposal.expected?.revision) throw new Error('La sesión cambió o dejó de estar disponible; vuelve a exportar y revisar la propuesta.')
          if (typeof fields.sessionNumber === 'number' && currentSessions.some(item => item.id !== session.id && item.sessionNumber === fields.sessionNumber)) throw new Error('Ese número ya pertenece a otra sesión de la crónica; no se modificó nada.')
          for (const expected of proposal.expected?.fields ?? []) {
            const current = expected.field.startsWith('narrativeContext.') ? session.narrativeContext?.[expected.field.slice('narrativeContext.'.length) as keyof NonNullable<typeof session.narrativeContext>] ?? null : (session as unknown as Record<string, unknown>)[expected.field]
            if (!sameValue(current, expected.value)) throw new Error(`El campo ${expected.field} cambió; no se escribió nada.`)
          }
          const contextChanges = Object.fromEntries(proposal.changes.filter(change => change.field.startsWith('narrativeContext.')).map(change => [change.field.slice('narrativeContext.'.length), change.value]))
          const narrativeContext = Object.keys(contextChanges).length ? { ...(session.narrativeContext ?? {}), ...contextChanges } as NonNullable<typeof session.narrativeContext> : session.narrativeContext
          const update = Object.fromEntries(proposal.changes.filter(change => !change.field.startsWith('narrativeContext.')).map(change => [change.field, change.value]))
          const updated = await chronicleGateway.updateSession(chronicle.id, session.id, { ...update, ...(Object.keys(contextChanges).length ? { narrativeContext } : {}), expectedRevision: session.revision } as Parameters<typeof chronicleGateway.updateSession>[2])
          setSessions(current => current.map(item => item.id === updated.id ? updated : item))
        } else if (proposal.operation === 'update_world_move' && proposal.target) {
          const currentBackdrop = await loadChronicleBackdrop(chronicle.id)
          if (currentBackdrop.revision !== proposal.expected?.revision) throw new Error('La pizarra cambió durante la revisión. Vuelve a exportar y revisar el movimiento.')
          const note = currentBackdrop.state.notes.find(item => item.id === proposal.target?.id)
          if (!note?.worldMove) throw new Error('El movimiento ya no existe en la pizarra privada del narrador.')
          for (const expected of proposal.expected?.fields ?? []) {
            const current = expected.field === 'worldMove.clock' ? note.worldMove.clock : note.worldMove[expected.field.slice('worldMove.'.length) as keyof NonNullable<typeof note.worldMove>]
            if (!sameValue(current ?? null, expected.value)) throw new Error(`El campo ${expected.field} cambió; no se escribió nada.`)
          }
          const nextMove = { ...note.worldMove, ...Object.fromEntries(proposal.changes.map(change => [change.field.slice('worldMove.'.length), change.value])) } as NonNullable<typeof note.worldMove>
          const nextState = { ...currentBackdrop.state, notes: currentBackdrop.state.notes.map(item => item.id === note.id ? { ...item, worldMove: nextMove } : item) }
          setBackdropSnapshot(await saveChronicleBackdrop(chronicle.id, { revision: currentBackdrop.revision, state: nextState }))
        } else if (proposal.operation === 'create_world_move') {
          const currentBackdrop = await loadChronicleBackdrop(chronicle.id)
          if (currentBackdrop.revision !== proposal.expected?.revision) throw new Error('La pizarra privada cambió durante la revisión. Vuelve a exportar y revisar el movimiento.')
          const title = String(fields.title).trim()
          if (currentBackdrop.state.notes.some(note => note.title.trim().toLocaleLowerCase() === title.toLocaleLowerCase())) throw new Error('Ya existe una tarjeta con ese título en la pizarra privada.')
          const actor = (fields['worldMove.actor'] ?? null) as BackdropWorldMove['actor']
          const worldMove: BackdropWorldMove = {
            actor,
            objective: typeof fields['worldMove.objective'] === 'string' ? fields['worldMove.objective'] : '',
            motivation: typeof fields['worldMove.motivation'] === 'string' ? fields['worldMove.motivation'] : '',
            plannedAction: typeof fields['worldMove.plannedAction'] === 'string' ? fields['worldMove.plannedAction'] : '',
            activationCondition: typeof fields['worldMove.activationCondition'] === 'string' ? fields['worldMove.activationCondition'] : '',
            trigger: typeof fields['worldMove.trigger'] === 'string' ? fields['worldMove.trigger'] : '',
            potentialConsequences: typeof fields['worldMove.potentialConsequences'] === 'string' ? fields['worldMove.potentialConsequences'] : '',
            status: (fields['worldMove.status'] ?? 'proposed') as BackdropWorldMove['status'],
            clock: (fields['worldMove.clock'] ?? null) as BackdropWorldMove['clock'],
          }
          const actorReference = actor ? { ...actor } : null
          const index = currentBackdrop.state.notes.length
          const note = {
            id: backdropId(), title,
            text: typeof fields.text === 'string' ? fields.text : '',
            status: 'idea' as const, time: 'future' as const,
            knownBy: typeof fields.knownBy === 'string' ? fields.knownBy : 'Narrador',
            x: Math.min(4400, 80 + (index % 6) * 280), y: Math.min(4400, 80 + Math.floor(index / 6) * 180),
            groupId: null, references: actorReference ? [actorReference] : [], worldMove,
          }
          const nextState = { ...currentBackdrop.state, notes: [...currentBackdrop.state.notes, note] } as BackdropState
          setBackdropSnapshot(await saveChronicleBackdrop(chronicle.id, { revision: currentBackdrop.revision, state: nextState }))
        } else if (proposal.operation === 'update_scene' && proposal.target) {
          const sessionId = String(fields.sessionId)
          const currentSessions = await loadAllSessions(chronicle.id)
          const currentSession = currentSessions.find(item => item.id === sessionId)
          if (!currentSession || currentSession.status !== 'preparation') throw new Error('La sesión ya no está en preparación; no se modificó la escena.')
          const currentWorkspace = await sessionWorkspaceApi.load(chronicle.id, sessionId)
          const scene = currentWorkspace.scenes.find(item => item.id === proposal.target?.id)
          if (!scene || scene.revision !== proposal.expected?.revision) throw new Error('La escena cambió; vuelve a cargar y revisar esta propuesta.')
          for (const expected of proposal.expected?.fields ?? []) {
            const current = expected.field === 'completed' ? scene.status === 'completed' : expected.field.startsWith('narrativeContext.') ? scene.narrativeContext?.[expected.field.slice('narrativeContext.'.length) as keyof NonNullable<typeof scene.narrativeContext>] ?? null : (scene as unknown as Record<string, unknown>)[expected.field] ?? null
            const expectedValue = expected.field === 'completed' && expected.value === null ? false : expected.value
            if (!sameValue(current, expectedValue)) throw new Error(`El campo ${expected.field} cambió; no se escribió nada.`)
          }
          const proposedTitle = fields.title
          if (typeof proposedTitle === 'string' && currentWorkspace.scenes.some(item => item.id !== scene.id && item.title.trim().toLocaleLowerCase() === proposedTitle.trim().toLocaleLowerCase())) throw new Error('Ya existe otra escena con el título propuesto; no se modificó nada.')
          const contextFields = Object.fromEntries(proposal.changes.filter(change => change.field.startsWith('narrativeContext.')).map(change => [change.field.slice('narrativeContext.'.length), change.value]))
          const narrativeContext = Object.keys(contextFields).length ? { ...(scene.narrativeContext ?? {}), ...contextFields } as NonNullable<typeof scene.narrativeContext> : scene.narrativeContext ?? null
          await sessionWorkspaceApi.updateScene(chronicle.id, sessionId, scene.id, scene.revision, {
            title: typeof fields.title === 'string' ? fields.title : scene.title,
            purpose: Object.hasOwn(fields, 'purpose') ? fields.purpose as string | null : scene.purpose,
            narrativePhase: Object.hasOwn(fields, 'narrativePhase') ? fields.narrativePhase as string | null : scene.narrativePhase,
            intensity: Object.hasOwn(fields, 'intensity') ? fields.intensity as number | null : scene.intensity,
            narrativeContext,
            completed: typeof fields.completed === 'boolean' ? fields.completed : scene.status === 'completed',
          })
        } else if (proposal.operation === 'create_npc') {
          const currentResponse = await fetch(`/api/library/resources/for-chronicle/${chronicle.id}?kind=npc`, { credentials: 'include', headers: { Accept: 'application/json' } })
          if (!currentResponse.ok) throw new Error('No se pudo volver a validar el catálogo de PNJ.')
          const currentPayload = await currentResponse.json()
          if (!Array.isArray(currentPayload?.items) || currentPayload.items.length >= 100) throw new Error('El catálogo de PNJ alcanzó el límite consultable; no se creó nada.')
          if (currentPayload.items.some((item: NpcResource) => item.name.trim().toLocaleLowerCase() === String(fields.name).trim().toLocaleLowerCase())) throw new Error('Ya existe un PNJ con ese nombre; no se creó un duplicado.')
          const dossier = synchronizeNpcBackgroundCompatibility(fields.npcDossier && typeof fields.npcDossier === 'object' ? fields.npcDossier as Record<string, unknown> : {})
          const narrative = { ...(dossier.narrative && typeof dossier.narrative === 'object' ? dossier.narrative as Record<string, unknown> : {}), ...Object.fromEntries(proposal.changes.filter(change => change.field.startsWith('narrative.')).map(change => [change.field.slice('narrative.'.length), change.value])) }
          const createdResponse = await fetch(`/api/library/resources/for-chronicle/${chronicle.id}`, { method: 'POST', credentials: 'include', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'npc', name: String(fields.name), summary: typeof fields.summary === 'string' ? fields.summary : null, narratorNotes: typeof fields.narratorNotes === 'string' ? fields.narratorNotes : null, metadata: { npcDossier: { ...dossier, narrative, playerVisible: Array.isArray(dossier.playerVisible) ? dossier.playerVisible : [] } } }) })
          if (!createdResponse.ok) throw new Error(`No se pudo crear y vincular el PNJ de forma segura (HTTP ${createdResponse.status}).`)
        } else if (proposal.operation === 'create_resource') {
          const kind = String(fields.kind)
          const currentResponse = await fetch(`/api/library/resources/for-chronicle/${chronicle.id}?kind=${encodeURIComponent(kind)}`, { credentials: 'include', headers: { Accept: 'application/json' } })
          if (!currentResponse.ok) throw new Error(`No se pudo volver a validar el catálogo de ${kind}.`)
          const currentPayload = await currentResponse.json()
          if (!Array.isArray(currentPayload?.items) || currentPayload.items.length >= 100) throw new Error(`El catálogo de ${kind} alcanzó el límite consultable; no se creó nada.`)
          if (currentPayload.items.some((item: { name?: unknown }) => typeof item.name === 'string' && item.name.trim().toLocaleLowerCase() === String(fields.name).trim().toLocaleLowerCase())) throw new Error(`Ya existe un recurso ${kind} con ese nombre; no se creó un duplicado.`)
          const metadata = fields.metadata && typeof fields.metadata === 'object' ? { ...(fields.metadata as Record<string, unknown>) } : {}
          if (kind === 'organization' && metadata.organizationDossier && typeof metadata.organizationDossier === 'object') {
            const dossier = metadata.organizationDossier as Record<string, unknown>
            metadata.organizationDossier = { ...dossier, sharedFields: Array.isArray(dossier.sharedFields) ? dossier.sharedFields : [] }
          }
          const createdResponse = await fetch(`/api/library/resources/for-chronicle/${chronicle.id}`, { method: 'POST', credentials: 'include', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, name: String(fields.name), summary: typeof fields.summary === 'string' ? fields.summary : null, narratorNotes: typeof fields.narratorNotes === 'string' ? fields.narratorNotes : null, metadata }) })
          if (!createdResponse.ok) throw new Error(`No se pudo crear y vincular el recurso de forma segura (HTTP ${createdResponse.status}).`)
        } else if (proposal.operation === 'update_resource' && proposal.target) {
          const kind = proposal.target.kind
          const currentResources = await loadAllEditableResources(chronicle.id, kind)
          const latest = currentResources.find(item => item.id === proposal.target?.id)
          if (!latest || latest.status !== 'active' || latest.kind !== kind) throw new Error('El recurso dejó de estar activo o vinculado a esta crónica.')
          const parentChange = proposal.changes.find(change => change.field === 'metadata.parentLocationId')
          if (parentChange?.value === latest.id || (typeof parentChange?.value === 'string' && currentResources.find(item => item.id === parentChange.value)?.kind !== 'location')) throw new Error('La localización superior dejó de estar disponible; no se escribió nada.')
          for (const expected of proposal.expected?.fields ?? []) {
            if (!sameValue(readResourceField(latest, expected.field), expected.value)) throw new Error(`El campo ${expected.field} cambió; no se escribió nada.`)
          }
          const patch: Record<string, unknown> = { expectedUpdatedAt: latest.updatedAt }
          let metadata = latest.metadata && typeof latest.metadata === 'object' ? latest.metadata : {}
          for (const change of proposal.changes) {
            if (change.field === 'name' || change.field === 'summary' || change.field === 'narratorNotes') patch[change.field] = change.value
            else metadata = writeResourceField(metadata as Record<string, unknown>, change.field, change.value)
          }
          if (proposal.changes.some(change => change.field.startsWith('metadata.'))) patch.metadata = metadata
          const updateResponse = await fetch(`/api/chronicles/${chronicle.id}/resources/${latest.id}`, { method: 'PATCH', credentials: 'include', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(patch) })
          if (updateResponse.status === 409) throw new Error('El recurso cambió durante la aplicación. Vuelve a exportar y revisar la propuesta.')
          if (!updateResponse.ok) throw new Error(`No se pudo actualizar el recurso (HTTP ${updateResponse.status}).`)
          resultUpdatedAt = await responseUpdatedAt(updateResponse)
          window.dispatchEvent(new CustomEvent('bk:chronicle-resource-updated', { detail: { chronicleId: chronicle.id, kind, resourceId: latest.id } }))
        } else if ((proposal.operation === 'update_npc' || proposal.operation === 'update_npc_motivation') && proposal.target) {
          const npc = npcResources.get(proposal.target.id)
          if (!npc) throw new Error('El PNJ dejó de estar disponible en la crónica.')
          const freshResponse = await fetch(`/api/library/resources/for-chronicle/${chronicle.id}?kind=npc`, { credentials: 'include', headers: { Accept: 'application/json' } })
          if (!freshResponse.ok) throw new Error('No se pudo volver a validar el PNJ.')
          const freshPayload = await freshResponse.json()
          const fresh = Array.isArray(freshPayload?.items) ? freshPayload.items.find((item: NpcResource) => item.id === npc.id) as NpcResource | undefined : undefined
          if (!fresh) throw new Error('El PNJ ya no está vinculado a esta crónica.')
          if (fresh.updatedAt !== proposal.expected?.updatedAt) throw new Error('La ficha del PNJ cambió durante la revisión; vuelve a exportar y revisar.')
          const narrative = readNpcNarrative(fresh.metadata)
          const dossier = readNpcMechanicsDossier(fresh.metadata)
          for (const expected of proposal.expected?.fields ?? []) {
            const current = expected.field.startsWith('narrative.') ? narrative[expected.field.slice('narrative.'.length)] ?? null
              : expected.field.startsWith('npcDossier.') ? dossier[expected.field.slice('npcDossier.'.length)] ?? null
              : expected.field === 'name' ? fresh.name : expected.field === 'summary' ? fresh.summary : expected.field === 'narratorNotes' ? fresh.narratorNotes : undefined
            if (!sameValue(current, expected.value)) throw new Error(`El campo ${expected.field} cambió; no se escribió nada.`)
          }
          const nextNarrative = { ...narrative, ...Object.fromEntries(proposal.changes.filter(change => change.field.startsWith('narrative.')).map(change => [change.field.slice('narrative.'.length), change.value])) }
          const nextDossier = { ...applyNpcDossierChanges(dossier, proposal.changes), narrative: nextNarrative }
          const patch: Record<string, unknown> = { expectedUpdatedAt: fresh.updatedAt, metadata: { ...(fresh.metadata ?? {}), npcDossier: nextDossier } }
          for (const field of ['name', 'summary', 'narratorNotes']) if (Object.hasOwn(fields, field)) patch[field] = fields[field]
          const updateResponse = await fetch(`/api/chronicles/${chronicle.id}/resources/${fresh.id}`, { method: 'PATCH', credentials: 'include', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(patch) })
          if (updateResponse.status === 409) throw new Error('La ficha del PNJ cambió durante la aplicación. Vuelve a exportar y revisar la propuesta.')
          if (!updateResponse.ok) throw new Error(`No se pudo actualizar el PNJ (HTTP ${updateResponse.status}).`)
          resultUpdatedAt = await responseUpdatedAt(updateResponse)
          window.dispatchEvent(new CustomEvent('bk:chronicle-resource-updated', { detail: { chronicleId: chronicle.id, kind: 'npc', resourceId: fresh.id } }))
        } else if (proposal.operation === 'update_npc_mechanics' && proposal.target) {
          const npc = npcResources.get(proposal.target.id)
          if (!npc) throw new Error('El PNJ dejó de estar disponible en la crónica.')
          const freshResponse = await fetch(`/api/library/resources/for-chronicle/${chronicle.id}?kind=npc`, { credentials: 'include', headers: { Accept: 'application/json' } })
          if (!freshResponse.ok) throw new Error('No se pudo volver a validar la ficha mecánica del PNJ.')
          const freshPayload = await freshResponse.json()
          const fresh = Array.isArray(freshPayload?.items) ? freshPayload.items.find((item: NpcResource) => item.id === npc.id) as NpcResource | undefined : undefined
          if (!fresh || fresh.updatedAt !== proposal.expected?.updatedAt) throw new Error('La ficha mecánica cambió; vuelve a exportar y revisar la propuesta.')
          const metadata = fresh.metadata && typeof fresh.metadata === 'object' ? fresh.metadata : {}
          const existingDossier = readNpcMechanicsDossier(metadata)
          for (const expected of proposal.expected?.fields ?? []) {
            const key = expected.field.slice('npcDossier.'.length)
            if (!sameValue(existingDossier[key] ?? null, expected.value)) throw new Error(`El campo ${expected.field} cambió; no se escribió nada.`)
          }
          const nextDossier = applyNpcDossierChanges(existingDossier, proposal.changes)
          const updateResponse = await fetch(`/api/chronicles/${chronicle.id}/resources/${fresh.id}`, { method: 'PATCH', credentials: 'include', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedUpdatedAt: fresh.updatedAt, metadata: { ...metadata, npcDossier: nextDossier } }) })
          if (updateResponse.status === 409) throw new Error('La ficha cambió durante la aplicación. Vuelve a exportar y revisar la propuesta.')
          if (!updateResponse.ok) throw new Error(`No se pudieron actualizar las capacidades del PNJ (HTTP ${updateResponse.status}).`)
          resultUpdatedAt = await responseUpdatedAt(updateResponse)
          window.dispatchEvent(new CustomEvent('bk:chronicle-resource-updated', { detail: { chronicleId: chronicle.id, kind: 'npc', resourceId: fresh.id } }))
        } else if (proposal.operation === 'create_story') {
          const currentStories = await storyGateway.list(chronicle.id)
          if (currentStories.items.some(item => item.title.trim().toLocaleLowerCase() === String(fields.title).trim().toLocaleLowerCase())) throw new Error('Ya existe una historia con ese título; no se creó un duplicado.')
          const contextFields = fields.narrativeContext && typeof fields.narrativeContext === 'object' ? fields.narrativeContext as Record<string, unknown> : null
          const keys = ['apparentObjective','hiddenTruth','conflictOrigin','conflictMotivation','opposingInterests','hiddenIntentions','beneficiaries','atRisk','inactionConsequences','pendingRevelations','resolutionConditions','currentState','plannedNextMoves','confirmedConsequences']
          const narrativeContext = contextFields ? ({ ...Object.fromEntries(keys.map(key => [key, typeof contextFields[key] === 'string' ? contextFields[key] : null])), participants: Array.isArray(contextFields.participants) ? contextFields.participants : [] } as unknown as NonNullable<Parameters<typeof storyGateway.create>[1]['narrativeContext']>) : undefined
          await storyGateway.create(chronicle.id, { title: String(fields.title), type: (fields.type ?? 'main_arc') as 'main_arc' | 'secondary_arc' | 'personal_arc', premise: typeof fields.premise === 'string' ? fields.premise : null, stakes: typeof fields.stakes === 'string' ? fields.stakes : null, narratorNotes: typeof fields.narratorNotes === 'string' ? fields.narratorNotes : null, narrativeContext, sharedSummary: null, visibility: 'narrator_only' })
        } else if (proposal.operation === 'create_session') {
          const currentSessions = await loadAllSessions(chronicle.id)
          if (typeof fields.sessionNumber === 'number' && currentSessions.some(item => item.sessionNumber === fields.sessionNumber)) throw new Error('Ese número ya pertenece a otra sesión; no se creó la sesión.')
          const contextFields = fields.narrativeContext && typeof fields.narrativeContext === 'object' ? fields.narrativeContext as Record<string, unknown> : null
          const contextKeys = ['openingHook', 'startingSituation', 'plannedRevelations', 'keyConflicts', 'importantDecisions', 'possibleClosures', 'confirmedEvents', 'consequences', 'openThreads'] as const
          const narrativeContext = contextFields ? Object.fromEntries(contextKeys.map(key => [key, typeof contextFields[key] === 'string' ? contextFields[key] : null])) as NonNullable<Parameters<typeof chronicleGateway.createSession>[1]['narrativeContext']> : null
          const created = await chronicleGateway.createSession(chronicle.id, {
            sessionNumber: typeof fields.sessionNumber === 'number' ? fields.sessionNumber : null,
            title: typeof fields.title === 'string' ? fields.title : null,
            realDate: typeof fields.realDate === 'string' ? fields.realDate : null,
            summary: null,
            narratorNotes: typeof fields.narratorNotes === 'string' ? fields.narratorNotes : null,
            objective: typeof fields.objective === 'string' ? fields.objective : null,
            plannedSummary: typeof fields.plannedSummary === 'string' ? fields.plannedSummary : null,
            narrativeContext,
          })
          setSessions(current => [...current, created])
        } else if (proposal.operation === 'create_global_history_entry') {
          const current = await globalHistoryGateway.list()
          if (!current.canManage) throw new Error('No tienes permiso para crear entradas en la historia global.')
          if (current.items.some(item => item.title.trim().toLocaleLowerCase() === String(fields.title).trim().toLocaleLowerCase())) throw new Error('Ya existe una entrada con ese título; no se creó un duplicado.')
          const created = await globalHistoryGateway.create({
            references: [], imageCaption: null, imageCredit: null,
            title: String(fields.title), periodLabel: typeof fields.periodLabel === 'string' ? fields.periodLabel : null,
            startYear: typeof fields.startYear === 'number' ? fields.startYear : null,
            startMonth: typeof fields.startMonth === 'number' ? fields.startMonth : null,
            startDay: typeof fields.startDay === 'number' ? fields.startDay : null,
            endYear: typeof fields.endYear === 'number' ? fields.endYear : null,
            endMonth: typeof fields.endMonth === 'number' ? fields.endMonth : null,
            endDay: typeof fields.endDay === 'number' ? fields.endDay : null,
            category: (fields.category ?? 'event') as GlobalHistoryEntry['category'],
            summary: typeof fields.summary === 'string' ? fields.summary : null,
            content: typeof fields.content === 'string' ? fields.content : '',
            sourceKind: (fields.sourceKind ?? 'custom') as GlobalHistoryEntry['sourceKind'],
            visibility: 'narrators_only', status: 'draft', tags: Array.isArray(fields.tags) ? fields.tags as string[] : [], chronicleIds: [],
          })
          setGlobalHistory({ canManage: true, items: [...current.items, created] })
        } else if (proposal.operation === 'update_global_history_entry' && proposal.target) {
          const current = await globalHistoryGateway.list()
          const entry = current.items.find(item => item.id === proposal.target?.id)
          if (!current.canManage || !entry?.canEdit || entry.updatedAt !== proposal.expected?.updatedAt) throw new Error('La entrada cambió o dejó de estar disponible para edición; no se modificó.')
          for (const expected of proposal.expected?.fields ?? []) if (!sameValue(readGlobalHistoryField(entry, expected.field), expected.value)) throw new Error(`El campo ${expected.field} cambió; no se escribió nada.`)
          const updated = await globalHistoryGateway.update(entry.id, { ...fields, expectedUpdatedAt: entry.updatedAt })
          resultUpdatedAt = updated.updatedAt
          setGlobalHistory({ canManage: current.canManage, items: current.items.map(item => item.id === updated.id ? updated : item) })
        } else if (['update_event','update_event_visibility'].includes(proposal.operation) && proposal.target) {
          const event = await chronicleGateway.event(chronicle.id, proposal.target.id)
          if (event.revision !== proposal.expected?.revision || event.status !== 'active') throw new Error('El acontecimiento cambió o está archivado; no se modificó.')
          for (const expected of proposal.expected?.fields ?? []) if (!expected.field.startsWith('relations.') && expected.field !== 'timelineRevision' && !sameValue((event as unknown as Record<string, unknown>)[expected.field] ?? null, expected.value)) throw new Error(`El campo ${expected.field} cambió; no se escribió nada.`)
          const request = Object.fromEntries(proposal.changes.map(change => [change.field, change.value]))
          await chronicleGateway.updateEvent(chronicle.id, event.id, { ...request, expectedRevision: event.revision })
          setEvents(await chronicleGateway.events(chronicle.id))
        } else if (['reorder_event','archive_event','restore_event'].includes(proposal.operation) && proposal.target) {
          const currentEvents = await chronicleGateway.events(chronicle.id)
          const event = currentEvents.find(item => item.id === proposal.target?.id)
          const restore = proposal.operation === 'restore_event'
          const expectedStatus = restore ? 'archived' : 'active'
          if (!event || event.revision !== proposal.expected?.revision || event.status !== expectedStatus) throw new Error('El acontecimiento cambió de estado o revisión; no se modificó.')
          const currentTimelineRevision = event.timelineRevision ?? null
          for (const expected of proposal.expected?.fields ?? []) {
            if (expected.field.startsWith('relations.')) continue
            const current = expected.field === 'timelineRevision' ? currentTimelineRevision : (event as unknown as Record<string, unknown>)[expected.field] ?? null
            if (!sameValue(current, expected.value)) throw new Error(`El campo ${expected.field} cambió; no se escribió nada.`)
          }
          if (proposal.operation === 'reorder_event') {
            if (typeof currentTimelineRevision !== 'number' || !Number.isSafeInteger(currentTimelineRevision) || typeof fields.timelineOrder !== 'number' || !Number.isSafeInteger(fields.timelineOrder)) throw new Error('No se pudo verificar la revisión o posición de la cronología.')
            const active = currentEvents.filter(item => item.status === 'active')
            const oldIndex = active.findIndex(item => item.id === event.id)
            const newIndex = fields.timelineOrder
            if (oldIndex < 0 || newIndex < 0 || newIndex >= active.length) throw new Error('La posición solicitada ya no existe; no se reordenó la cronología.')
            const reordered = [...active]
            reordered.splice(oldIndex, 1)
            reordered.splice(newIndex, 0, event)
            await chronicleGateway.reorderEvents(chronicle.id, { eventIds: reordered.map(item => item.id), expectedTimelineRevision: currentTimelineRevision })
            setEvents(await chronicleGateway.events(chronicle.id))
          } else if (proposal.operation === 'archive_event') {
            await chronicleGateway.archiveEvent(chronicle.id, event.id, event.revision)
            setEvents(await chronicleGateway.events(chronicle.id))
          } else {
            await chronicleGateway.restoreEvent(chronicle.id, event.id, event.revision)
            setEvents(await chronicleGateway.events(chronicle.id))
          }
        } else if (['link_event_entities','unlink_event_entities','link_story_event','unlink_story_event'].includes(proposal.operation) && proposal.target) {
          const event = await chronicleGateway.event(chronicle.id, proposal.target.id)
          const rel = await chronicleEventRelationsApi.load(chronicle.id, event.id)
          if (event.revision !== proposal.expected?.revision || rel.revision !== event.revision || event.status !== 'active') throw new Error('El acontecimiento o sus vínculos cambiaron; vuelve a exportar.')
          const current = { ...rel } as Record<string, unknown>
          for (const expected of proposal.expected?.fields ?? []) {
            const value = expected.field.startsWith('relations.') ? current[expected.field.slice('relations.'.length)] : (event as unknown as Record<string, unknown>)[expected.field]
            const matches = expected.field === 'relations.resourceIds'
              && Array.isArray(value) && Array.isArray(expected.value)
              ? sameValue([...value].sort(), [...expected.value].sort())
              : sameValue(value ?? null, expected.value)
            if (!matches) throw new Error(`El campo ${expected.field} cambió; no se escribió nada.`)
          }
          const next = { ...rel } as Record<string, unknown>
          if (proposal.operation === 'link_story_event' || proposal.operation === 'unlink_story_event') {
            const ids = new Set(rel.storyIds)
            if (proposal.operation === 'link_story_event') ids.add(String(fields.storyId)); else ids.delete(String(fields.storyId))
            next.storyIds = [...ids]
          } else {
            Object.assign(next, applyChronicleEventRelationChanges(
              next,
              normalizeLegacyChronicleEventResourceChanges(
                normalizeChronicleEventRelationChanges(proposal.changes, resources),
                resources,
                current,
              ),
            ))
          }
          next.resourceIds = [...new Set([...(next.organizationIds as string[]), ...(next.artifactIds as string[]), ...(next.documentIds as string[]), ...(next.otherResourceIds as string[])])]
          const saved = await chronicleEventRelationsApi.replace(chronicle.id, event.id, { ...next, revision: rel.revision } as Awaited<ReturnType<typeof chronicleEventRelationsApi.load>>)
          const updated = await chronicleGateway.event(chronicle.id, event.id)
          if (saved.revision !== updated.revision) throw new Error('La revisión de los vínculos no coincide; vuelve a exportar.')
          setEvents(await chronicleGateway.events(chronicle.id))
        } else if (proposal.operation === 'create_event') {
          const currentEvents = await chronicleGateway.events(chronicle.id)
          if (currentEvents.some(item => item.title.trim().toLocaleLowerCase() === String(fields.title).trim().toLocaleLowerCase())) throw new Error('Ya se registró un suceso con ese título; no se duplicó.')
          await chronicleGateway.createEvent(chronicle.id, { title: String(fields.title), description: typeof fields.description === 'string' ? fields.description : null, narratorNotes: typeof fields.narratorNotes === 'string' ? fields.narratorNotes : null, narrativeTimeLabel: typeof fields.narrativeTimeLabel === 'string' ? fields.narrativeTimeLabel : null, realDate: typeof fields.realDate === 'string' ? fields.realDate : null, ...(typeof fields.visibility === 'string' ? { visibility: fields.visibility as 'narrator_only' | 'chronicle_participants' | 'selected_players' } : {}), ...(Array.isArray(fields.audienceUserIds) ? { audienceUserIds: fields.audienceUserIds as string[] } : {}) })
          setEvents(await chronicleGateway.events(chronicle.id))
        } else if (proposal.operation === 'link_story_session' && proposal.target) {
          const currentStories = await storyGateway.list(chronicle.id)
          const story = currentStories.items.find(item => item.id === proposal.target?.id)
          const expectedIds = proposal.expected?.fields?.find(item => item.field === 'sessionIds')?.value
          const sessionId = String(fields.sessionId)
          if (!story || story.revision !== proposal.expected?.revision || !Array.isArray(expectedIds) || !sameValue(story.sessions.map(item => item.id), expectedIds)) throw new Error('La historia o sus vínculos de sesión cambiaron; vuelve a exportar y revisar.')
          if (!sessions.some(item => item.id === sessionId)) throw new Error('La sesión ya no existe en esta crónica.')
          if (story.sessions.some(item => item.id === sessionId)) throw new Error('La sesión ya está vinculada a esta historia.')
          const updated = await storyGateway.replaceContext(chronicle.id, story.id, { expectedRevision: story.revision, sessionIds: [...story.sessions.map(item => item.id), sessionId], eventIds: story.events.map(item => item.id), characterIds: story.characters.map(item => item.id), npcIds: story.npcs.map(item => item.id), locationIds: story.locations.map(item => item.id), organizationIds: (story.organizations ?? []).map(item => item.id) })
          setStories(current => current.map(item => item.id === updated.id ? updated : item))
        } else if (proposal.operation === 'update_story_session_progress' && proposal.target) {
          const currentStories = await storyGateway.list(chronicle.id)
          const story = currentStories.items.find(item => item.id === proposal.target?.id)
          const sessionId = String(fields.sessionId)
          const session = story?.sessions.find(item => item.id === sessionId)
          const expected = new Map((proposal.expected?.fields ?? []).map(item => [item.field, item.value]))
          if (!story || story.revision !== proposal.expected?.revision || !session) throw new Error('La historia o su sesión vinculada cambiaron; vuelve a exportar y revisar.')
          if (expected.get('sessionId') !== sessionId || !sameValue(session.progressNotes ?? null, expected.get('progressNotes'))) throw new Error('La nota de avance cambió; no se escribió nada.')
          const updated = await storyGateway.updateSessionProgress(chronicle.id, story.id, sessionId, { expectedRevision: story.revision, progressNotes: fields.progressNotes as string | null })
          setStories(current => current.map(item => item.id === updated.id ? updated : item))
        } else if (proposal.operation === 'update_story_status' && proposal.target) {
          const currentStories = await storyGateway.list(chronicle.id)
          const story = currentStories.items.find(item => item.id === proposal.target?.id)
          const expectedStatus = proposal.expected?.fields?.find(item => item.field === 'status')?.value
          if (!story || story.revision !== proposal.expected?.revision || story.status !== expectedStatus) throw new Error('La historia cambió; vuelve a exportar y revisar la transición.')
          const nextStatus = fields.status
          const updated = nextStatus === 'active' ? await storyGateway.activate(chronicle.id, story.id, story.revision)
            : nextStatus === 'archived' ? await storyGateway.archive(chronicle.id, story.id, story.revision)
              : await storyGateway.complete(chronicle.id, story.id, { expectedRevision: story.revision, operationId: createProposalUuid(), resolution: String(fields.resolution), confirmed: true })
          setStories(current => current.map(item => item.id === updated.id ? updated : item))
        } else if (proposal.operation === 'update_story_context' && proposal.target) {
          const currentStories = await storyGateway.list(chronicle.id)
          const story = currentStories.items.find(item => item.id === proposal.target?.id)
          if (!story) throw new Error('La historia dejó de estar disponible; vuelve a exportar y revisar esta propuesta.')
          if (story.status === 'completed' || story.status === 'archived') throw new Error('La historia está cerrada y ya no admite cambios.')
          if (story.revision !== proposal.expected?.revision) throw new Error('La historia cambió; vuelve a exportar y revisar esta propuesta.')
          const currentContext = story.narrativeContext
          for (const expected of proposal.expected?.fields ?? []) {
            const key = expected.field.slice('narrativeContext.'.length) as keyof NonNullable<typeof currentContext>
            if (!sameValue(currentContext?.[key] ?? null, expected.value)) throw new Error(`El campo ${expected.field} cambió; no se escribió nada.`)
          }
          const contextKeys = ['apparentObjective','hiddenTruth','conflictOrigin','conflictMotivation','opposingInterests','hiddenIntentions','beneficiaries','atRisk','inactionConsequences','pendingRevelations','resolutionConditions','currentState','plannedNextMoves','confirmedConsequences'] as const
          const nextContext = { ...Object.fromEntries(contextKeys.map(key => [key, currentContext?.[key] ?? null])), ...Object.fromEntries(proposal.changes.map(change => [change.field.slice('narrativeContext.'.length), change.value])), participants: currentContext?.participants ?? [] }
          await storyGateway.update(chronicle.id, story.id, { expectedRevision: story.revision, narrativeContext: nextContext as NonNullable<Parameters<typeof storyGateway.update>[2]['narrativeContext']> })
        } else if (proposal.operation === 'update_story_visibility' && proposal.target) {
          const currentStories = await storyGateway.list(chronicle.id)
          const story = currentStories.items.find(item => item.id === proposal.target?.id)
          if (!story || story.revision !== proposal.expected?.revision) throw new Error('La historia cambió; vuelve a exportar y revisar esta propuesta.')
          for (const expected of proposal.expected?.fields ?? []) {
            const current = (story as unknown as Record<string, unknown>)[expected.field] ?? null
            if (!sameValue(current, expected.value)) throw new Error(`El campo ${expected.field} cambió; no se escribió nada.`)
          }
          const values = changesOf(proposal)
          const updated = await storyGateway.update(chronicle.id, story.id, { expectedRevision: story.revision, visibility: values.visibility as ChronicleStoryApiVisibility, audienceUserIds: values.audienceUserIds as readonly string[], sharedSummary: values.sharedSummary as string | null })
          setStories(current => current.map(item => item.id === updated.id ? updated : item))
        } else if (proposal.operation === 'update_story' && proposal.target) {
          const currentStories = await storyGateway.list(chronicle.id)
          const story = currentStories.items.find(item => item.id === proposal.target?.id)
          if (!story || story.revision !== proposal.expected?.revision) throw new Error('La historia cambió; vuelve a exportar y revisar esta propuesta.')
          for (const expected of proposal.expected?.fields ?? []) {
            const current = expected.field.startsWith('narrativeContext.')
              ? expected.field === 'narrativeContext.participants' ? story.narrativeContext?.participants ?? [] : story.narrativeContext?.[expected.field.slice('narrativeContext.'.length) as keyof NonNullable<typeof story.narrativeContext>] ?? null
              : (story as unknown as Record<string, unknown>)[expected.field] ?? null
            if (!sameValue(current, expected.value)) throw new Error(`El campo ${expected.field} cambió; no se escribió nada.`)
          }
          const update: Record<string, unknown> = { expectedRevision: story.revision }
          for (const change of proposal.changes) if (!change.field.startsWith('narrativeContext.')) update[change.field] = change.value
          const contextChanges = proposal.changes.filter(change => change.field.startsWith('narrativeContext.'))
          if (contextChanges.length) {
            const currentContext = story.narrativeContext
            const contextKeys = ['apparentObjective','hiddenTruth','conflictOrigin','conflictMotivation','opposingInterests','hiddenIntentions','beneficiaries','atRisk','inactionConsequences','pendingRevelations','resolutionConditions','currentState','plannedNextMoves','confirmedConsequences'] as const
            const nextContext: Record<string, unknown> = Object.fromEntries(contextKeys.map(key => [key, currentContext?.[key] ?? null]))
            nextContext.participants = currentContext?.participants ?? []
            for (const change of contextChanges) nextContext[change.field.slice('narrativeContext.'.length)] = change.value
            if (Array.isArray(nextContext.participants)) {
              for (const participant of nextContext.participants as ChronicleStoryNarrativeParticipant[]) {
                const linked = participant.kind === 'character' ? story.characters.some(item => item.id === participant.id)
                  : participant.kind === 'npc' ? story.npcs.some(item => item.id === participant.id)
                    : (story.organizations ?? []).some(item => item.id === participant.id)
                if (!linked) throw new Error(`El participante ${participant.kind}:${participant.id} ya no está vinculado a la historia.`)
              }
            }
            update.narrativeContext = nextContext
          }
          await storyGateway.update(chronicle.id, story.id, update as unknown as Parameters<typeof storyGateway.update>[2])
        } else if (proposal.operation === 'update_story_guide' && proposal.target) {
          const currentStories = await storyGateway.list(chronicle.id)
          const story = currentStories.items.find(item => item.id === proposal.target?.id)
          if (!story || story.revision !== proposal.expected?.revision) throw new Error('La mesa de dirección cambió; vuelve a exportar y revisar la propuesta.')
          const narratorGuide = applyStoryGuideActions(story.narratorGuide ?? { cards: [], connections: [] }, fields['guide.actions'] as readonly unknown[], { storyId: story.id, resourceIds: [...resources.keys()], stories: currentStories.items }) as unknown as NonNullable<ChronicleStoryApiSnapshot['narratorGuide']>
          const updated = await storyGateway.update(chronicle.id, story.id, { expectedRevision: story.revision, narratorGuide })
          setStories(current => current.map(item => item.id === updated.id ? updated : item))
        } else if (proposal.operation === 'link_story_participant' && proposal.target) {
          const currentStories = await storyGateway.list(chronicle.id)
          const story = currentStories.items.find(item => item.id === proposal.target?.id)
          if (!story || story.revision !== proposal.expected?.revision) throw new Error('La historia cambió; vuelve a exportar y revisar esta propuesta.')
          const actorId = String(fields['participant.id'])
          const actorKind = fields['participant.kind'] as ChronicleStoryNarrativeParticipantKind
          const alreadyLinked = actorKind === 'character' ? story.characters.some(item => item.id === actorId)
            : actorKind === 'npc' ? story.npcs.some(item => item.id === actorId)
              : (story.organizations ?? []).some(item => item.id === actorId)
          if (alreadyLinked) throw new Error('El actor ya está vinculado a esta historia; no se modificó nada.')
          const updated = await storyGateway.replaceContext(chronicle.id, story.id, {
            expectedRevision: story.revision,
            sessionIds: story.sessions.map(item => item.id),
            eventIds: story.events.map(item => item.id),
            characterIds: [...story.characters.map(item => item.id), ...(actorKind === 'character' ? [actorId] : [])],
            npcIds: [...story.npcs.map(item => item.id), ...(actorKind === 'npc' ? [actorId] : [])],
            locationIds: story.locations.map(item => item.id),
            organizationIds: [...(story.organizations ?? []).map(item => item.id), ...(actorKind === 'organization' ? [actorId] : [])],
          })
          setStories(current => current.map(item => item.id === updated.id ? updated : item))
        } else if (proposal.operation === 'update_story_participant' && proposal.target) {
          const currentStories = await storyGateway.list(chronicle.id)
          const story = currentStories.items.find(item => item.id === proposal.target?.id)
          if (!story || story.revision !== proposal.expected?.revision) throw new Error('La historia cambió; vuelve a exportar y revisar esta propuesta.')
          const actorId = String(fields['participant.id'])
          const actorKind = fields['participant.kind'] as ChronicleStoryNarrativeParticipantKind
          const linked = actorKind === 'character' ? story.characters.some(item => item.id === actorId)
            : actorKind === 'npc' ? story.npcs.some(item => item.id === actorId)
              : actorKind === 'organization' ? (story.organizations ?? []).some(item => item.id === actorId) : false
          if (!linked) throw new Error('El actor ya no está vinculado a la historia; no se modificó.')
          const participants = [...(story.narrativeContext?.participants ?? [])]
          const index = participants.findIndex(item => item.kind === actorKind && item.id === actorId)
          const current = index >= 0 ? participants[index] : undefined
          const expected = new Map((proposal.expected?.fields ?? []).map(item => [item.field, item.value]))
          if ((current !== undefined) !== expected.get('participant.exists')) throw new Error('La perspectiva del participante cambió; vuelve a exportar y revisar.')
          for (const change of proposal.changes) {
            if (!change.field.startsWith('participant.') || ['participant.id', 'participant.kind'].includes(change.field)) continue
            const field = change.field.slice('participant.'.length) as ChronicleStoryNarrativeParticipantField
            if (!sameValue(current?.[field] ?? null, expected.get(change.field))) throw new Error(`El campo ${change.field} cambió; no se escribió nada.`)
          }
          const participant = {
            kind: actorKind, id: actorId,
            role: current?.role ?? null, objective: current?.objective ?? null, motivation: current?.motivation ?? null,
            hiddenInterest: current?.hiddenInterest ?? null, knownInformation: current?.knownInformation ?? null,
            hiddenInformation: current?.hiddenInformation ?? null, willingness: current?.willingness ?? null,
            participationStatus: current?.participationStatus ?? null,
            ...Object.fromEntries(proposal.changes.filter(change => change.field.startsWith('participant.') && !['participant.id', 'participant.kind'].includes(change.field)).map(change => [change.field.slice('participant.'.length), change.value])),
          } as ChronicleStoryNarrativeParticipant
          const nextParticipants = index >= 0 ? participants.map((item, itemIndex) => itemIndex === index ? participant : item) : [...participants, participant]
          const contextFields = ['apparentObjective','hiddenTruth','conflictOrigin','conflictMotivation','opposingInterests','hiddenIntentions','beneficiaries','atRisk','inactionConsequences','pendingRevelations','resolutionConditions','currentState','plannedNextMoves','confirmedConsequences'] as const
          const narrativeContext = { ...Object.fromEntries(contextFields.map(key => [key, story.narrativeContext?.[key] ?? null])), participants: nextParticipants }
          await storyGateway.update(chronicle.id, story.id, { expectedRevision: story.revision, narrativeContext: narrativeContext as unknown as NonNullable<Parameters<typeof storyGateway.update>[2]['narrativeContext']> })
        } else if (proposal.operation === 'record_consequence' && proposal.target) {
          const currentStories = await storyGateway.list(chronicle.id)
          const story = currentStories.items.find(item => item.id === proposal.target?.id)
          if (!story || story.revision !== proposal.expected?.revision) throw new Error('La historia cambió; vuelve a cargar y revisar esta propuesta.')
          const context = story.narrativeContext
          const previous = context?.confirmedConsequences ?? null
          if (previous !== proposal.expected?.fields?.find(item => item.field === 'confirmedConsequences')?.value) throw new Error('Las consecuencias confirmadas cambiaron; no se escribió nada.')
          const next = previous ? `${previous}\n• ${String(fields.consequence)}` : String(fields.consequence)
          if (next.length > 4000) throw new Error('El texto resultante supera el límite de 4000 caracteres.')
          const keys = ['apparentObjective','hiddenTruth','conflictOrigin','conflictMotivation','opposingInterests','hiddenIntentions','beneficiaries','atRisk','inactionConsequences','pendingRevelations','resolutionConditions','currentState','plannedNextMoves','confirmedConsequences']
          const nextContext = Object.fromEntries(keys.map(key => [key, key === 'confirmedConsequences' ? next : context?.[key as keyof typeof context] ?? null]))
          await storyGateway.update(chronicle.id, story.id, { expectedRevision: story.revision, narrativeContext: { ...nextContext, participants: context?.participants ?? [] } as NonNullable<Parameters<typeof storyGateway.update>[2]['narrativeContext']> })
        } else if (proposal.operation === 'create_knowledge_card' && proposal.target) {
          const currentStories = await storyGateway.list(chronicle.id)
          const story = currentStories.items.find(item => item.id === proposal.target?.id)
          if (!story || story.revision !== proposal.expected?.revision) throw new Error('La historia cambió; vuelve a exportar y revisar la tarjeta.')
          const oldGuide = story.narratorGuide ?? { cards: [], connections: [] } as NonNullable<ChronicleStoryApiSnapshot['narratorGuide']>
          if (oldGuide.cards.length >= 120) throw new Error('La mesa de dirección alcanzó el límite de tarjetas.')
          const title = String(fields['card.title']).trim()
          const kind = fields['card.kind'] as 'clue' | 'document'
          if (oldGuide.cards.some(card => card.kind === kind && card.title.trim().toLocaleLowerCase() === title.toLocaleLowerCase())) throw new Error('Ya existe una tarjeta de ese tipo con el mismo título en esta historia.')
          const resourceIds = (fields['card.resourceIds'] ?? []) as string[]
          if (resourceIds.some(id => !resources.has(id))) throw new Error('Uno de los recursos ya no está activo en esta crónica.')
          const knowledgeEntries = Object.fromEntries(proposal.changes.filter(change => change.field.startsWith('knowledge.')).map(change => [change.field.slice('knowledge.'.length), change.value]))
          const index = oldGuide.cards.length
          const card = {
            id: createProposalUuid(), kind, state: 'hidden' as const, title,
            summary: typeof fields['card.summary'] === 'string' ? fields['card.summary'] : '',
            narratorNote: typeof fields['card.narratorNote'] === 'string' ? fields['card.narratorNote'] : '',
            x: Math.min(4800, 120 + (index % 5) * 260), y: Math.min(4800, 120 + Math.floor(index / 5) * 180),
            ...(oldGuide.pages?.[0] ? { pageId: oldGuide.pages[0].id } : {}),
            ...(resourceIds.length ? { resourceIds } : {}),
            ...(Object.keys(knowledgeEntries).length ? { knowledge: knowledgeEntries } : {}),
          } as unknown as NonNullable<ChronicleStoryApiSnapshot['narratorGuide']>['cards'][number]
          const narratorGuide = { ...oldGuide, cards: [...oldGuide.cards, card] }
          const updated = await storyGateway.update(chronicle.id, story.id, { expectedRevision: story.revision, narratorGuide })
          setStories(current => current.map(item => item.id === updated.id ? updated : item))
        } else if (proposal.operation === 'update_knowledge_card' && proposal.target) {
          const currentStories = await storyGateway.list(chronicle.id)
          const story = currentStories.items.find(item => item.id === proposal.target?.id)
          if (!story || story.revision !== proposal.expected?.revision || !story.narratorGuide) throw new Error('La historia cambió; vuelve a cargar y revisar esta propuesta.')
          const cardId = String(proposal.expected.fields?.find(item => item.field === 'card.id')?.value ?? '')
          const card = story.narratorGuide.cards.find(item => item.id === cardId)
          if (!card || !['clue', 'document'].includes(card.kind)) throw new Error('La pista o el documento ya no existe en la historia.')
          for (const expected of proposal.expected.fields ?? []) {
            if (expected.field === 'card.id') continue
            const field = expected.field.slice('knowledge.'.length) as keyof NonNullable<typeof card.knowledge>
            if (!expected.field.startsWith('knowledge.') || !sameValue(card.knowledge?.[field] ?? null, expected.value)) throw new Error(`El campo ${expected.field} cambió; no se escribió nada.`)
          }
          const nextKnowledge = { ...(card.knowledge ?? {}) } as Record<string, unknown>
          for (const change of proposal.changes) {
            const field = change.field.slice('knowledge.'.length)
            if (change.value === null) delete nextKnowledge[field]
            else nextKnowledge[field] = change.value
          }
          const guide = { ...story.narratorGuide, cards: story.narratorGuide.cards.map(item => item.id === cardId ? { ...item, knowledge: Object.keys(nextKnowledge).length ? nextKnowledge as typeof card.knowledge : undefined } : item) }
          await storyGateway.update(chronicle.id, story.id, { expectedRevision: story.revision, narratorGuide: guide })
        } else if (proposal.operation === 'resolve_clue' && proposal.target) {
          const currentStories = await storyGateway.list(chronicle.id)
          const story = currentStories.items.find(item => item.id === proposal.target?.id)
          if (!story || story.revision !== proposal.expected?.revision || !story.narratorGuide) throw new Error('La historia cambió; vuelve a cargar y revisar esta propuesta.')
          const cardId = String(proposal.expected.fields?.find(item => item.field === 'card.id')?.value ?? '')
          const card = story.narratorGuide.cards.find(item => item.id === cardId)
          if (!card || card.kind !== 'clue' || card.state !== 'discovered') throw new Error('La tarjeta ya no es una pista descubierta; no se modificó.')
          const guide = { ...story.narratorGuide, cards: story.narratorGuide.cards.map(item => item.id === cardId ? { ...item, state: 'resolved' as const } : item) }
          await storyGateway.update(chronicle.id, story.id, { expectedRevision: story.revision, narratorGuide: guide })
        } else if (proposal.operation === 'create_relationship') {
          const currentRelationSnapshot = await relationshipMapApi.me(chronicle.id)
          if (currentRelationSnapshot.revision !== proposal.expected?.revision) throw new Error('El mapa privado cambió; vuelve a exportar y revisar la relación.')
          const from = String(fields.fromCardId)
          const to = String(fields.toCardId)
          if (!currentRelationSnapshot.privateMap.cards.some(item => item.id === from) || !currentRelationSnapshot.privateMap.cards.some(item => item.id === to)) throw new Error('Una de las entidades ya no está en el mapa privado.')
          if (currentRelationSnapshot.privateMap.connections.some(item => item.from === from && item.to === to && item.relationType === fields.relationType)) throw new Error('La relación ya existe; no se creó un duplicado.')
          const narrative = Object.fromEntries(proposal.changes.filter(change => change.field.startsWith('narrative.')).map(change => [change.field.slice('narrative.'.length), change.value]))
          const edge = {
            id: createProposalUuid(), from, to,
            label: typeof fields.label === 'string' && fields.label.trim() ? fields.label : String(fields.relationType),
            color: 'rose' as const,
            relationType: fields.relationType as RelationEdge['relationType'],
            direction: (fields.direction ?? 'both') as RelationEdge['direction'],
            ...(typeof fields.customColor === 'string' ? { customColor: fields.customColor } : {}),
            ...(Object.keys(narrative).length ? { narrative } : {}),
          } as RelationEdge
          const nextMap = { ...currentRelationSnapshot.privateMap, connections: [...currentRelationSnapshot.privateMap.connections, edge] } as RelationMap
          setRelationSnapshot(await relationshipMapApi.save(chronicle.id, 'private', currentRelationSnapshot.revision, nextMap))
        } else if (proposal.operation === 'update_relationship' && proposal.target) {
          const currentRelationSnapshot = await relationshipMapApi.me(chronicle.id)
          if (currentRelationSnapshot.revision !== proposal.expected?.revision) throw new Error('El mapa privado cambió; vuelve a cargarlo antes de aplicar.')
          const edge = currentRelationSnapshot.privateMap.connections.find(item => item.id === proposal.target?.id) as RelationEdge | undefined
          if (!edge) throw new Error('La relación ya no existe en tu mapa privado.')
          for (const expected of proposal.expected?.fields ?? []) {
            const current = expected.field.startsWith('narrative.') ? edge.narrative?.[expected.field.slice('narrative.'.length) as keyof NonNullable<RelationEdge['narrative']>] ?? null : (edge as unknown as Record<string, unknown>)[expected.field]
            if (current !== expected.value) throw new Error(`El campo ${expected.field} cambió; no se escribió nada.`)
          }
          const narrativeChanges = Object.fromEntries(proposal.changes.filter(change => change.field.startsWith('narrative.')).map(change => [change.field.slice('narrative.'.length), change.value]))
          const updatedEdge = { ...edge, ...Object.fromEntries(proposal.changes.filter(change => !change.field.startsWith('narrative.')).map(change => [change.field, change.value])), ...(Object.keys(narrativeChanges).length ? { narrative: { ...(edge.narrative ?? {}), ...narrativeChanges } } : {}) } as RelationEdge
          const nextMap = { ...currentRelationSnapshot.privateMap, connections: currentRelationSnapshot.privateMap.connections.map(item => item.id === edge.id ? updatedEdge : item) } as RelationMap
          setRelationSnapshot(await relationshipMapApi.save(chronicle.id, 'private', currentRelationSnapshot.revision, nextMap))
        } else if (proposal.operation === 'update_story_milestone' && proposal.target) {
          const currentStories = await storyGateway.list(chronicle.id)
          const story = currentStories.items.find(item => item.id === proposal.target?.id)
          const key = fields['milestone.key'] as ChronicleStoryMilestoneApiKey
          const milestone = story?.milestones.find(item => item.key === key)
          if (!story || !milestone || story.revision !== proposal.expected?.revision) throw new Error('La historia cambió; vuelve a cargar y revisar esta propuesta.')
          const mismatch = chronicleStoryMilestoneExpectedMismatch(milestone, proposal.expected?.fields ?? [])
          if (mismatch) throw new Error(`El valor actual de ${mismatch} ya no coincide con el esperado; no se escribió nada.`)
          await storyGateway.milestone(chronicle.id, proposal.target.id, key, {
            expectedRevision: story.revision,
            ...(typeof fields['milestone.status'] === 'string'
              ? { status: fields['milestone.status'] as 'planned' | 'achieved' | 'discarded' | 'modified' }
              : { completed: typeof fields['milestone.completed'] === 'boolean' ? fields['milestone.completed'] : milestone.completed }),
            ...(typeof fields['milestone.note'] === 'string' ? { note: fields['milestone.note'] } : {}),
          })
        } else if (proposal.operation === 'link_resources' && proposal.target) {
          const sessionId = String(fields.sessionId)
          const currentSlots = await loadTemporaryResourceSlots(chronicle.id)
          if (currentSlots.some(slot => slot.instances.some(instance => instance.resource.id === fields.resourceId && instance.state === 'RELEASED'))) throw new Error('Una identidad temporal liberada es un registro histórico y no se puede volver a vincular.')
          const response = await fetch(`/api/chronicles/${chronicle.id}/sessions/${sessionId}/workspace/scenes/${proposal.target.id}/resources`, {
            method: 'POST', credentials: 'include', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify({ resourceId: fields.resourceId }),
          })
          if (!response.ok) throw new Error(`El servidor rechazó el vínculo (HTTP ${response.status}).`)
        }
        setApplied(current => ({ ...current, [proposal.clientId]: 'done' }))
        const auditItemId = auditIds.get(proposal.clientId)
        if (auditItemId) {
          try { await auditApi.record(chronicle.id, auditBatch.id, auditItemId, 'applied', 'APPLIED', resultUpdatedAt) }
          catch { setError(`${proposal.clientId} se aplicó, pero no se pudo cerrar su registro de auditoría. Conserva este aviso y consulta el historial.`) }
        }
        setSelected(current => { const next = new Set(current); next.delete(proposal.clientId); return next })
      } catch (cause) {
        setApplied(current => ({ ...current, [proposal.clientId]: 'failed' }))
        const auditItemId = auditIds.get(proposal.clientId)
        let auditWarning = ''
        if (auditItemId) {
          try { await auditApi.record(chronicle.id, auditBatch.id, auditItemId, 'failed', 'APPLY_FAILED') }
          catch { auditWarning = ' No se pudo guardar el resultado fallido en la auditoría.' }
        }
        setError(`${proposal.clientId}: ${cause instanceof Error ? cause.message : 'No se pudo aplicar.'}${auditWarning}`)
      }
    }
    setApplying(false)
    void loadAuditHistory()
  }

  return <>
    <button className="summary-inline-button" type="button" onClick={open}>Revisar propuestas IA</button>
    <dialog ref={dialog} className="chronicle-ai-proposals" aria-labelledby="chronicle-ai-proposals-title">
      <header className="chronicle-ai-proposals__header"><div><small>PRIVADO · SOLO NARRADOR</small><h2 id="chronicle-ai-proposals-title">Revisar propuesta de IA</h2></div><button type="button" onClick={() => dialog.current?.close()}>Cerrar</button></header>
      <div className="chronicle-ai-proposals__body">
        <p>Importa un JSON del formato BloodKeeper. Nada se guarda hasta que selecciones propuestas y pulses «Aplicar».</p>
        <p className="chronicle-ai-proposals__warning">Trata el archivo como privado: puede contener secretos. El texto se muestra como contenido, nunca se ejecuta como instrucciones.</p>
        <button type="button" className="chronicle-ai-proposals__choose" disabled={busy || applying} onClick={() => input.current?.click()}>{busy ? 'Validando y consultando la crónica…' : 'Elegir archivo JSON'}</button>
        <input ref={input} hidden type="file" accept="application/json,.json" onChange={event => void loadFile(event.currentTarget.files?.[0])} />
        {error ? <p role="alert" className="chronicle-ai-proposals__error">{error}</p> : null}
        <details className="chronicle-ai-proposals__audit">
          <summary onClick={(event) => { if (!auditHistory && !auditLoading) { event.preventDefault(); void loadAuditHistory() } }}>Historial privado de importaciones</summary>
          {auditLoading ? <p>Consultando el historial…</p> : auditHistory ? auditHistory.length ? <><p>El archivo de recuperación solo invierte propuestas de actualización con valores previos y revisión. Las creaciones y cambios no invertibles deben corregirse manualmente.</p><ul>{auditHistory.map(batch => <li key={batch.id}><strong>{new Date(batch.createdAt).toLocaleString('es-ES')}</strong><span>{batch.items.filter(item => item.status === 'applied').length}/{batch.proposalCount} aplicadas · {batch.items.filter(item => item.status === 'failed').length} fallidas</span><button type="button" disabled={!batch.items.some(item => item.status === 'applied')} onClick={() => void downloadRecoveryProposal(batch.id)}>Descargar propuesta de recuperación</button></li>)}</ul></> : <p>Aún no hay importaciones registradas.</p> : <p>El registro solo lo puede ver el narrador de esta crónica.</p>}
        </details>
        {document ? <>
          <div className="chronicle-ai-proposals__summary"><strong>{document.proposals.length} propuestas</strong><span>{selectable.length} listas para revisar y aplicar · Exportación: {new Date(document.sourceExport.generatedAt).toLocaleString('es-ES')}</span><button type="button" onClick={() => setSelected(new Set(selectable.map(item => item.clientId)))} disabled={!selectable.length || applying}>Seleccionar las disponibles</button></div>
          {exportAgeDays > 14 ? <p className="chronicle-ai-proposals__warning">El contexto se exportó hace {exportAgeDays} días. Comprueba los datos actuales con cuidado antes de aprobar cambios.</p> : null}
          <ul className="chronicle-ai-proposals__list">
            {document.proposals.map(proposal => {
              const review = reviews.get(proposal.clientId)!
              const isApplied = applied[proposal.clientId]
              return <li className={`chronicle-ai-proposals__item chronicle-ai-proposals__item--${review.level}`} key={proposal.clientId}>
                <div className="chronicle-ai-proposals__item-heading">
                  {review.level === 'ready' && !isApplied ? <input type="checkbox" aria-label={`Aprobar ${proposal.clientId}`} checked={selected.has(proposal.clientId)} disabled={applying} onChange={() => toggle(proposal.clientId)} /> : <span aria-hidden="true">{isApplied === 'done' ? '✓' : review.level === 'unsupported' ? '…' : '!'}</span>}
                  <div><strong>{operationLabels[proposal.operation] ?? proposal.operation}</strong><small>{proposal.clientId} · {isApplied === 'done' ? 'Aplicada' : isApplied === 'failed' ? 'Falló; revisar estado' : review.level === 'ready' ? 'Lista para revisión' : review.level === 'blocked' ? 'Bloqueada' : 'Pendiente de implementar'}</small></div>
                </div>
                {review.before !== undefined ? <div className="chronicle-ai-proposals__diff"><div><small>ANTES</small><pre>{review.before}</pre></div><div><small>PROPUESTA</small><pre>{review.after}</pre></div></div> : null}
                <p>{isApplied === 'done' ? 'Aplicada correctamente. Exporta de nuevo para revisar y preparar cambios sucesivos.' : review.message}</p>
                {proposal.reason ? <details><summary>Motivo indicado por la IA</summary><p>{proposal.reason}</p></details> : null}
                {proposal.sourceRefs?.length ? <div className="chronicle-ai-proposals__source-refs"><small>Referencias de origen (no verificadas contra la crónica): {proposal.sourceRefs.map(item => `${item.kind} · ${item.id}`).join(' / ')}</small></div> : null}
                <details><summary>Detalle de campos</summary><p>El valor previo solo se muestra si la propuesta lo incluye. La revisión de arriba indica si los datos comparables siguen coincidiendo.</p><dl>{proposal.changes.map(change => {
                  const expected = proposal.expected?.fields?.find(item => item.field === change.field)
                  return <div key={change.field}><dt>{fieldLabels[change.field] ?? change.field}</dt><dd>{expected ? <small>Valor previo esperado: {valueLabel(expected.value)}</small> : <small>Sin valor previo indicado en la propuesta</small>}<pre>Propuesta: {valueLabel(change.value)}</pre></dd></div>
                })}</dl></details>
              </li>
            })}
          </ul>
        </> : null}
      </div>
      <footer className="chronicle-ai-proposals__footer"><span>{selected.size ? `${selected.size} seleccionada(s)` : 'No se aplica nada automáticamente.'}</span><button type="button" disabled={applying || selected.size === 0} onClick={() => void applySelected()}>{applying ? 'Aplicando…' : `Aplicar ${selected.size || ''} propuesta${selected.size === 1 ? '' : 's'}`}</button></footer>
    </dialog>
  </>
}
