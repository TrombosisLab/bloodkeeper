import { useMemo, useRef, useState } from 'react'
import type { ChronicleApiSnapshot, ChronicleSessionApiSnapshot } from '../types/chronicle-api.types.ts'
import type { ChronicleStoryApiSnapshot, ChronicleStoryMilestoneApiKey } from '../types/chronicle-story-api.types.ts'
import { createChronicleGateway } from '../infrastructure/chronicle.api.ts'
import { createChronicleStoryGateway } from '../infrastructure/chronicle-story.api.ts'
import { sessionWorkspaceApi } from '../infrastructure/chronicle-session-workspace.api.ts'
import { relationshipMapApi } from '../../chronicle-space/infrastructure/relationship-map.api.ts'
import type { RelationEdge, RelationMap, RelationSnapshot } from '../../chronicle-space/domain/relationship-map.ts'
import { MAX_PROPOSAL_BYTES, parseProposalDocument } from '../domain/chronicle-ai-proposals.mjs'
import type { ChronicleAiProposal, ChronicleAiProposalDocument } from '../domain/chronicle-ai-proposals.mjs'
import { mergeNpcDossier, readNpcNarrative } from '../domain/npc-narrative.mjs'
import './chronicle-ai-proposal-import.css'

const chronicleGateway = createChronicleGateway()
const storyGateway = createChronicleStoryGateway()
const operationLabels: Record<string, string> = {
  create_npc: 'Crear PNJ', create_resource: 'Crear recurso', update_resource: 'Actualizar recurso', update_npc: 'Actualizar PNJ', create_story: 'Crear historia',
  update_story_milestone: 'Actualizar hito de historia', create_scene: 'Crear escena',
  link_resources: 'Vincular recursos', create_event: 'Crear suceso',
  update_npc_motivation: 'Actualizar motivación de PNJ', record_consequence: 'Registrar consecuencia',
  resolve_clue: 'Resolver pista', update_relationship: 'Actualizar relación',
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
}
type WorkspaceBySession = Record<string, Awaited<ReturnType<typeof sessionWorkspaceApi.load>>>
type LinkedResourcesByScene = Record<string, readonly { readonly id: string; readonly name: string }[] | null>
type NpcResource = { readonly id: string; readonly name: string; readonly summary: string | null; readonly narratorNotes: string | null; readonly metadata: Record<string, unknown>; readonly status: string }
type ResourceReference = { readonly name: string; readonly kind: string }
type EditableResource = { readonly id: string; readonly kind: string; readonly name: string; readonly summary: string | null; readonly narratorNotes: string | null; readonly metadata: Record<string, unknown> | null; readonly updatedAt: string; readonly status: string }
type ReviewResult = { readonly level: 'ready' | 'blocked' | 'unsupported'; readonly message: string; readonly before?: string; readonly after?: string }
type AppliedState = Record<string, 'done' | 'failed'>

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
function readResourceField(resource: EditableResource, field: string): unknown {
  if (field === 'name' || field === 'summary' || field === 'narratorNotes') return resource[field]
  if (!field.startsWith('metadata.')) return undefined
  return field.slice('metadata.'.length).split('.').reduce<unknown>((value, key) => value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined, resource.metadata ?? {}) ?? null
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
): ReviewResult {
  if (!proposal.supported) return { level: 'unsupported', message: 'Esta operación está reconocida por el formato, pero todavía no está habilitada para aplicar.' }
  const changes = changesOf(proposal)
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
  if (proposal.operation === 'update_story_milestone') {
    const story = stories.find(item => item.id === proposal.target?.id)
    if (!story) return { level: 'blocked', message: 'La historia no existe en esta crónica o no es accesible.' }
    const key = changes['milestone.key'] as ChronicleStoryMilestoneApiKey
    const milestone = story.milestones.find(item => item.key === key)
    if (!milestone) return { level: 'blocked', message: 'No se encontró el hito en la historia.' }
    if (story.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La revisión de la historia cambió desde que se preparó la propuesta. Exporta el contexto de nuevo y revísala.' }
    for (const expected of proposal.expected?.fields ?? []) {
      const current = expected.field === 'milestone.note' ? milestone.note : expected.field === 'milestone.completed' ? milestone.completed : expected.field === 'milestone.status' ? milestone.status : expected.field === 'milestone.revision' ? milestone.revision : undefined
      if (current !== expected.value) return { level: 'blocked', message: `El valor actual de ${expected.field} ya no coincide con el esperado.` }
    }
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
    const narrative = readNpcNarrative(npc.metadata)
    for (const expected of proposal.expected?.fields ?? []) {
      const current = expected.field.startsWith('narrative.') ? narrative[expected.field.slice('narrative.'.length)] ?? null
        : expected.field === 'name' ? npc.name : expected.field === 'summary' ? npc.summary : expected.field === 'narratorNotes' ? npc.narratorNotes : undefined
      if (current !== expected.value) return { level: 'blocked', message: `El campo ${expected.field} cambió desde que se preparó la propuesta.` }
    }
    const before = proposal.changes.map(change => `${change.field}: ${valueLabel(proposal.expected?.fields?.find(item => item.field === change.field)?.value)}`).join('\n')
    const after = proposal.changes.map(change => `${change.field}: ${valueLabel(change.value)}`).join('\n')
    return { level: 'ready', message: proposal.operation === 'update_npc_motivation' ? `Se actualizará la motivación privada de «${npc.name}».` : `Se actualizará «${npc.name}» en su recurso canónico.`, before, after }
  }
  if (proposal.operation === 'create_story') {
    const title = String(changes.title).trim()
    if (stories.some(item => item.title.trim().toLocaleLowerCase() === title.toLocaleLowerCase())) return { level: 'blocked', message: 'Ya existe una historia con ese título en esta crónica.' }
    return { level: 'ready', message: 'Se creará una historia planificada y privada del narrador. Sus hitos permanecerán pendientes.', before: 'No existe', after: title }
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
  return { level: 'unsupported', message: 'Operación aún no habilitada.' }
}

function reviewProposals(
  proposals: readonly ChronicleAiProposal[], sessions: readonly ChronicleSessionApiSnapshot[],
  stories: readonly ChronicleStoryApiSnapshot[], workspaces: WorkspaceBySession,
  linkedResources: LinkedResourcesByScene, resources: ReadonlyMap<string, ResourceReference>,
  editableResources: ReadonlyMap<string, EditableResource>,
  npcResources: ReadonlyMap<string, NpcResource>, events: Awaited<ReturnType<typeof chronicleGateway.events>>,
  relationSnapshot: RelationSnapshot | null,
): Map<string, ReviewResult> {
  const result = new Map<string, ReviewResult>()
  const seen = new Set<string>()
  for (const proposal of proposals) {
    let review = inspectProposal(proposal, sessions, stories, workspaces, linkedResources, resources, editableResources, npcResources, events, relationSnapshot)
    const fields = changesOf(proposal)
    const duplicateKey = proposal.operation === 'create_scene'
      ? `scene:${String(fields.sessionId)}:${String(fields.title).trim().toLocaleLowerCase()}`
      : proposal.operation === 'link_resources'
        ? `link:${proposal.target?.id}:${String(fields.resourceId)}`
        : proposal.operation === 'update_story_milestone'
          ? `milestone:${proposal.target?.id}:${String(fields['milestone.key'])}`
          : proposal.operation === 'create_story' ? `story:${String(fields.title).trim().toLocaleLowerCase()}`
            : proposal.operation === 'create_event' ? `event:${String(fields.title).trim().toLocaleLowerCase()}`
        : proposal.operation === 'create_npc' ? `npc:${String(fields.name).trim().toLocaleLowerCase()}`
          : proposal.operation === 'create_resource' ? `resource:${String(fields.kind)}:${String(fields.name).trim().toLocaleLowerCase()}`
            : proposal.operation === 'update_resource' ? `resource:${proposal.target?.id}`
                : proposal.operation === 'update_npc' || proposal.operation === 'update_npc_motivation' ? `npc:${proposal.target?.id}`
                  : proposal.operation === 'record_consequence' ? `consequence:${proposal.target?.id}`
                    : proposal.operation === 'resolve_clue' ? `clue:${proposal.target?.id}:${String(proposal.expected?.fields?.find(item => item.field === 'card.id')?.value)}`
                      : proposal.operation === 'update_relationship' ? `relationship:${proposal.target?.id}`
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
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  const [applied, setApplied] = useState<AppliedState>({})
  const [busy, setBusy] = useState(false)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')

  const reviews = useMemo(() => reviewProposals(document?.proposals ?? [], sessions, stories, workspaces, linkedResources, resources, editableResources, npcResources, events, relationSnapshot), [document, sessions, stories, workspaces, linkedResources, resources, editableResources, npcResources, events, relationSnapshot])
  const selectable = document?.proposals.filter(item => reviews.get(item.clientId)?.level === 'ready' && !applied[item.clientId]) ?? []
  const exportAgeDays = document ? Math.floor((Date.now() - Date.parse(document.sourceExport.generatedAt)) / 86_400_000) : 0

  function open() {
    setDocument(null); setSessions([]); setStories([]); setEvents([]); setWorkspaces({}); setLinkedResources({}); setResources(new Map()); setEditableResources(new Map()); setNpcResources(new Map()); setRelationSnapshot(null); setSelected(new Set()); setApplied({}); setError('')
    dialog.current?.showModal()
  }
  async function loadFile(file: File | undefined) {
    if (!file) return
    setError(''); setDocument(null); setSelected(new Set()); setApplied({}); setRelationSnapshot(null); setBusy(true)
    try {
      if (file.size > MAX_PROPOSAL_BYTES) throw new Error('El archivo supera el límite de 1 MiB.')
      const parsed = parseProposalDocument(await file.text(), chronicle.id)
      const needsStories = parsed.proposals.some(item => ['update_story_milestone', 'create_story', 'record_consequence', 'resolve_clue'].includes(item.operation))
      const needsEvents = parsed.proposals.some(item => item.operation === 'create_event')
      const needsNpcs = parsed.proposals.some(item => ['create_npc', 'update_npc', 'update_npc_motivation'].includes(item.operation))
      const needsResourceUpdates = parsed.proposals.some(item => item.operation === 'update_resource')
      const needsRelations = parsed.proposals.some(item => item.operation === 'update_relationship')
      const [storyPage, eventItems, sessionItems, npcItems, relationData] = await Promise.all([
        needsStories ? storyGateway.list(chronicle.id) : Promise.resolve({ items: [], nextOffset: null }),
        needsEvents ? chronicleGateway.events(chronicle.id) : Promise.resolve([]),
        loadAllSessions(chronicle.id),
        needsNpcs ? fetch(`/api/library/resources/for-chronicle/${chronicle.id}?kind=npc`, { credentials: 'include', headers: { Accept: 'application/json' } }).then(async response => {
          if (!response.ok) throw new Error('No se pudo consultar el catálogo canónico de PNJ.')
          const value = await response.json()
          return Array.isArray(value?.items) ? value.items.filter((item: unknown) => item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string' && typeof (item as { name?: unknown }).name === 'string') as NpcResource[] : []
        }) : Promise.resolve([]),
        needsRelations ? relationshipMapApi.me(chronicle.id) : Promise.resolve(null),
      ])
      const sceneSessionIds = [...new Set(parsed.proposals.filter(item => item.operation === 'create_scene' || item.operation === 'link_resources').map(item => String(changesOf(item).sessionId)))]
      const workspaceEntries = await Promise.all(sceneSessionIds.map(async id => {
        const session = sessionItems.find(item => item.id === id)
        if (!session || session.status !== 'preparation') return [id, null] as const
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
      const resourceKinds = [...new Set([...linkItems.map(item => String(changesOf(item).resourceKind)), ...parsed.proposals.filter(item => item.operation === 'create_resource').map(item => String(changesOf(item).kind)), ...parsed.proposals.filter(item => item.operation === 'update_resource').map(item => String(item.target?.kind)), ...(needsNpcs ? ['npc'] : [])])]
      const resourcePages = await Promise.all(resourceKinds.map(async kind => {
        const response = await fetch(`/api/library/resources/for-chronicle/${chronicle.id}?kind=${encodeURIComponent(kind)}`, { credentials: 'include', headers: { Accept: 'application/json' } })
        if (!response.ok) return []
        const value = await response.json().catch(() => null)
        return Array.isArray(value?.items) ? value.items.filter((item: unknown): item is { id: string; name: string } => Boolean(item) && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string' && typeof (item as { name?: unknown }).name === 'string').map((item: { id: string; name: string }) => ({ ...item, kind })) : []
      }))
      const editablePages = needsResourceUpdates ? await Promise.all([...new Set(parsed.proposals.filter(item => item.operation === 'update_resource').map(item => String(item.target?.kind)))].map(kind => loadAllEditableResources(chronicle.id, kind))) : []
      setDocument(parsed); setSessions(sessionItems); setStories(storyPage.items); setEvents(eventItems); setWorkspaces(loadedWorkspaces); setLinkedResources(linkedByScene); setResources(new Map<string, ResourceReference>(resourcePages.flat().map(item => [item.id, { name: item.name, kind: item.kind }] as const))); setEditableResources(new Map(editablePages.flat().map(item => [item.id, item] as const))); setNpcResources(new Map<string, NpcResource>(npcItems.map(item => [item.id, item] as const))); setRelationSnapshot(relationData)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo leer el archivo de propuestas.')
    } finally { setBusy(false); if (input.current) input.current.value = '' }
  }
  function toggle(clientId: string) {
    setSelected(current => { const next = new Set(current); if (next.has(clientId)) next.delete(clientId); else next.add(clientId); return next })
  }
  async function applySelected() {
    if (!document || applying || selected.size === 0) return
    setApplying(true); setError('')
    for (const proposal of document.proposals.filter(item => selected.has(item.clientId))) {
      try {
        const fields = changesOf(proposal)
        if (proposal.operation === 'create_scene') {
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
        } else if (proposal.operation === 'create_npc') {
          const currentResponse = await fetch(`/api/library/resources/for-chronicle/${chronicle.id}?kind=npc`, { credentials: 'include', headers: { Accept: 'application/json' } })
          if (!currentResponse.ok) throw new Error('No se pudo volver a validar el catálogo de PNJ.')
          const currentPayload = await currentResponse.json()
          if (!Array.isArray(currentPayload?.items) || currentPayload.items.length >= 100) throw new Error('El catálogo de PNJ alcanzó el límite consultable; no se creó nada.')
          if (currentPayload.items.some((item: NpcResource) => item.name.trim().toLocaleLowerCase() === String(fields.name).trim().toLocaleLowerCase())) throw new Error('Ya existe un PNJ con ese nombre; no se creó un duplicado.')
          const dossier = fields.npcDossier && typeof fields.npcDossier === 'object' ? fields.npcDossier as Record<string, unknown> : {}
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
          window.dispatchEvent(new CustomEvent('bk:chronicle-resource-updated', { detail: { chronicleId: chronicle.id, kind, resourceId: latest.id } }))
        } else if ((proposal.operation === 'update_npc' || proposal.operation === 'update_npc_motivation') && proposal.target) {
          const npc = npcResources.get(proposal.target.id)
          if (!npc) throw new Error('El PNJ dejó de estar disponible en la crónica.')
          const freshResponse = await fetch(`/api/library/resources/for-chronicle/${chronicle.id}?kind=npc`, { credentials: 'include', headers: { Accept: 'application/json' } })
          if (!freshResponse.ok) throw new Error('No se pudo volver a validar el PNJ.')
          const freshPayload = await freshResponse.json()
          const fresh = Array.isArray(freshPayload?.items) ? freshPayload.items.find((item: NpcResource) => item.id === npc.id) as NpcResource | undefined : undefined
          if (!fresh) throw new Error('El PNJ ya no está vinculado a esta crónica.')
          const narrative = readNpcNarrative(fresh.metadata)
          for (const expected of proposal.expected?.fields ?? []) {
            const current = expected.field.startsWith('narrative.') ? narrative[expected.field.slice('narrative.'.length)] ?? null
              : expected.field === 'name' ? fresh.name : expected.field === 'summary' ? fresh.summary : expected.field === 'narratorNotes' ? fresh.narratorNotes : undefined
            if (current !== expected.value) throw new Error(`El campo ${expected.field} cambió; no se escribió nada.`)
          }
          const nextNarrative = { ...narrative, ...Object.fromEntries(proposal.changes.filter(change => change.field.startsWith('narrative.')).map(change => [change.field.slice('narrative.'.length), change.value])) }
          const updateResponse = await fetch(`/api/library/resources/${fresh.id}`, { method: 'PATCH', credentials: 'include', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ name: typeof fields.name === 'string' ? fields.name : fresh.name, summary: typeof fields.summary === 'string' ? fields.summary : fresh.summary, narratorNotes: typeof fields.narratorNotes === 'string' ? fields.narratorNotes : fresh.narratorNotes, metadata: mergeNpcDossier(fresh.metadata, nextNarrative) }) })
          if (!updateResponse.ok) throw new Error(`No se pudo actualizar el PNJ (HTTP ${updateResponse.status}).`)
        } else if (proposal.operation === 'create_story') {
          const currentStories = await storyGateway.list(chronicle.id)
          if (currentStories.items.some(item => item.title.trim().toLocaleLowerCase() === String(fields.title).trim().toLocaleLowerCase())) throw new Error('Ya existe una historia con ese título; no se creó un duplicado.')
          const contextFields = fields.narrativeContext && typeof fields.narrativeContext === 'object' ? fields.narrativeContext as Record<string, unknown> : null
          const keys = ['apparentObjective','hiddenTruth','conflictOrigin','conflictMotivation','opposingInterests','hiddenIntentions','beneficiaries','atRisk','inactionConsequences','pendingRevelations','resolutionConditions','currentState','plannedNextMoves','confirmedConsequences']
          const narrativeContext = contextFields ? ({ ...Object.fromEntries(keys.map(key => [key, typeof contextFields[key] === 'string' ? contextFields[key] : null])), participants: [] } as unknown as NonNullable<Parameters<typeof storyGateway.create>[1]['narrativeContext']>) : undefined
          await storyGateway.create(chronicle.id, { title: String(fields.title), type: (fields.type ?? 'main_arc') as 'main_arc' | 'secondary_arc' | 'personal_arc', premise: typeof fields.premise === 'string' ? fields.premise : null, stakes: typeof fields.stakes === 'string' ? fields.stakes : null, narratorNotes: typeof fields.narratorNotes === 'string' ? fields.narratorNotes : null, narrativeContext, sharedSummary: null, visibility: 'narrator_only' })
        } else if (proposal.operation === 'create_event') {
          const currentEvents = await chronicleGateway.events(chronicle.id)
          if (currentEvents.some(item => item.title.trim().toLocaleLowerCase() === String(fields.title).trim().toLocaleLowerCase())) throw new Error('Ya se registró un suceso con ese título; no se duplicó.')
          await chronicleGateway.createEvent(chronicle.id, { title: String(fields.title), description: typeof fields.description === 'string' ? fields.description : null, narratorNotes: typeof fields.narratorNotes === 'string' ? fields.narratorNotes : null, narrativeTimeLabel: typeof fields.narrativeTimeLabel === 'string' ? fields.narrativeTimeLabel : null, realDate: typeof fields.realDate === 'string' ? fields.realDate : null })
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
        } else if (proposal.operation === 'resolve_clue' && proposal.target) {
          const currentStories = await storyGateway.list(chronicle.id)
          const story = currentStories.items.find(item => item.id === proposal.target?.id)
          if (!story || story.revision !== proposal.expected?.revision || !story.narratorGuide) throw new Error('La historia cambió; vuelve a cargar y revisar esta propuesta.')
          const cardId = String(proposal.expected.fields?.find(item => item.field === 'card.id')?.value ?? '')
          const card = story.narratorGuide.cards.find(item => item.id === cardId)
          if (!card || card.kind !== 'clue' || card.state !== 'discovered') throw new Error('La tarjeta ya no es una pista descubierta; no se modificó.')
          const guide = { ...story.narratorGuide, cards: story.narratorGuide.cards.map(item => item.id === cardId ? { ...item, state: 'resolved' as const } : item) }
          await storyGateway.update(chronicle.id, story.id, { expectedRevision: story.revision, narratorGuide: guide })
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
          await storyGateway.milestone(chronicle.id, proposal.target.id, key, {
            expectedRevision: story.revision,
            ...(typeof fields['milestone.status'] === 'string'
              ? { status: fields['milestone.status'] as 'planned' | 'achieved' | 'discarded' | 'modified' }
              : { completed: typeof fields['milestone.completed'] === 'boolean' ? fields['milestone.completed'] : milestone.completed }),
            ...(typeof fields['milestone.note'] === 'string' ? { note: fields['milestone.note'] } : {}),
          })
        } else if (proposal.operation === 'link_resources' && proposal.target) {
          const sessionId = String(fields.sessionId)
          const response = await fetch(`/api/chronicles/${chronicle.id}/sessions/${sessionId}/workspace/scenes/${proposal.target.id}/resources`, {
            method: 'POST', credentials: 'include', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify({ resourceId: fields.resourceId }),
          })
          if (!response.ok) throw new Error(`El servidor rechazó el vínculo (HTTP ${response.status}).`)
        }
        setApplied(current => ({ ...current, [proposal.clientId]: 'done' }))
        setSelected(current => { const next = new Set(current); next.delete(proposal.clientId); return next })
      } catch (cause) {
        setApplied(current => ({ ...current, [proposal.clientId]: 'failed' }))
        setError(`${proposal.clientId}: ${cause instanceof Error ? cause.message : 'No se pudo aplicar.'}`)
      }
    }
    setApplying(false)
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
                <p>{review.message}</p>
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
