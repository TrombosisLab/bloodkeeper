import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'

import type {
  ChronicleParticipantApiSnapshot,
  ChronicleCharacterApiSummary,
  ChronicleEventApiSnapshot,
  ChronicleSessionApiSnapshot,
} from '../types/chronicle-api.types'
import type {
  ChronicleStoryApiSnapshot,
  ChronicleStoryApiStatus,
  ChronicleStoryApiType,
  ChronicleStoryApiVisibility,
  ChronicleStoryMilestoneApiKey,
  ChronicleStoryMilestoneApiStatus,
  ChronicleStoryMilestoneApiSnapshot,
  ChronicleStoryGuide,
  ChronicleStoryNarrativeContext,
  ChronicleStoryNarrativeField,
  ChronicleStoryNarrativeParticipant,
  ChronicleStoryNarrativeParticipantField,
  ChronicleStoryNarrativeParticipantKind,
} from '../types/chronicle-story-api.types'
import { createChronicleGateway } from '../infrastructure/chronicle.api'
import {
  ChronicleStoryApiError,
  createChronicleStoryGateway,
} from '../infrastructure/chronicle-story.api'
import { ChronicleStoryGuideWorkspace } from './ChronicleStoryGuideWorkspace'

import './chronicle-story-workspace.css'

const storyGateway = createChronicleStoryGateway()
const chronicleGateway = createChronicleGateway()

const milestoneLabels: Readonly<Record<ChronicleStoryMilestoneApiKey, string>> = {
  hook: 'Gancho',
  first_turn: 'Primer giro',
  revelation: 'Revelación',
  climax: 'Clímax',
  resolution: 'Resolución',
}
const milestoneStatusLabels: Readonly<Record<ChronicleStoryMilestoneApiStatus, string>> = {
  planned: 'Planificado', achieved: 'Alcanzado', discarded: 'Descartado', modified: 'Modificado',
}

const statusLabels: Readonly<Record<ChronicleStoryApiStatus, string>> = {
  planned: 'Planificada',
  active: 'En curso',
  completed: 'Completada',
  archived: 'Archivada',
}

const typeLabels: Readonly<Record<ChronicleStoryApiType, string>> = {
  main_arc: 'Arco principal',
  secondary_arc: 'Arco secundario',
  personal_arc: 'Arco personal',
}

const storyNarrativeGroups: readonly { readonly title: string; readonly fields: readonly { readonly key: ChronicleStoryNarrativeField; readonly label: string; readonly hint: string }[] }[] = [
  { title: 'La verdad detrás del conflicto', fields: [
    { key: 'apparentObjective', label: 'Objetivo aparente', hint: 'Qué creen los personajes que deben conseguir.' },
    { key: 'hiddenTruth', label: 'Verdad oculta', hint: 'Qué ocurre realmente, solo para el Narrador.' },
    { key: 'conflictOrigin', label: 'Origen del conflicto', hint: 'Qué hechos pusieron esta situación en marcha.' },
    { key: 'conflictMotivation', label: 'Motivo del conflicto', hint: 'Por qué sigue existiendo el enfrentamiento.' },
    { key: 'opposingInterests', label: 'Intereses enfrentados', hint: 'Qué busca cada parte y dónde chocan.' },
    { key: 'hiddenIntentions', label: 'Intenciones ocultas', hint: 'Planes que todavía no se han revelado.' },
  ] },
  { title: 'Riesgos y revelaciones', fields: [
    { key: 'beneficiaries', label: 'Quién se beneficia', hint: 'Quién gana si la historia avanza de cierta manera.' },
    { key: 'atRisk', label: 'Qué está en riesgo', hint: 'Personas, recursos o principios que podrían perderse.' },
    { key: 'inactionConsequences', label: 'Si nadie interviene', hint: 'Consecuencias posibles; todavía no son hechos.' },
    { key: 'pendingRevelations', label: 'Revelaciones pendientes', hint: 'Verdades que aún podrían descubrirse.' },
    { key: 'resolutionConditions', label: 'Condiciones de resolución', hint: 'Qué tendría que ocurrir para dar el conflicto por resuelto.' },
  ] },
  { title: 'Estado y evolución', fields: [
    { key: 'currentState', label: 'Estado actual', hint: 'Situación confirmada de la historia en este momento.' },
    { key: 'plannedNextMoves', label: 'Próximos movimientos planificados', hint: 'Planes, no hechos: solo se confirmarán después de jugarse.' },
    { key: 'confirmedConsequences', label: 'Consecuencias confirmadas', hint: 'Resultados que realmente ya han sucedido.' },
  ] },
]

const participantNarrativeFields: readonly { readonly key: ChronicleStoryNarrativeParticipantField; readonly label: string }[] = [
  { key: 'role', label: 'Papel en esta historia' },
  { key: 'objective', label: 'Objetivo particular' },
  { key: 'motivation', label: 'Motivación en este conflicto' },
  { key: 'hiddenInterest', label: 'Interés oculto' },
  { key: 'knownInformation', label: 'Qué sabe' },
  { key: 'hiddenInformation', label: 'Qué oculta' },
  { key: 'willingness', label: 'Qué está dispuesto a hacer' },
  { key: 'participationStatus', label: 'Estado de su participación' },
]

function emptyStoryNarrativeContext(): ChronicleStoryNarrativeContext {
  return {
    apparentObjective: null, hiddenTruth: null, conflictOrigin: null,
    conflictMotivation: null, opposingInterests: null, hiddenIntentions: null,
    beneficiaries: null, atRisk: null, inactionConsequences: null,
    pendingRevelations: null, resolutionConditions: null, currentState: null,
    plannedNextMoves: null, confirmedConsequences: null, participants: [],
  }
}

function emptyStoryNarrativeParticipant(kind: ChronicleStoryNarrativeParticipantKind, id: string): ChronicleStoryNarrativeParticipant {
  return { kind, id, role: null, objective: null, motivation: null, hiddenInterest: null, knownInformation: null, hiddenInformation: null, willingness: null, participationStatus: null }
}

interface Props {
  readonly chronicleId: string
  readonly associatedCharacters: readonly ChronicleCharacterApiSummary[]
  readonly createRequestKey?: number
  readonly onOpenBackdrop?: (storyId: string) => void
}

interface ContextSelection {
  readonly sessionIds: readonly string[]
  readonly eventIds: readonly string[]
  readonly characterIds: readonly string[]
  readonly npcIds: readonly string[]
  readonly locationIds: readonly string[]
  readonly organizationIds: readonly string[]
}

type ContextFocus = 'sessions' | 'events' | 'cast' | 'locations' | 'all'

interface StoryResourceOption { readonly id: string; readonly name: string; readonly visibility: 'narrator_only' | 'chronicle_participants' | 'selected_players'; readonly audienceUserIds: readonly string[] }

const emptyContext: ContextSelection = {
  sessionIds: [],
  eventIds: [],
  characterIds: [],
  npcIds: [],
  locationIds: [],
  organizationIds: [],
}

function storyError(error: unknown): string {
  if (error instanceof ChronicleStoryApiError) {
    if (error.code === 'CHRONICLE_STORY_REVISION_CONFLICT') return 'La historia cambió. Se ha recargado el estado más reciente.'
    if (error.code === 'CHRONICLE_STORY_READ_ONLY') return 'La historia está cerrada y ya no admite cambios.'
    if (error.code === 'CHRONICLE_STORY_PERMISSION_DENIED') return 'Solo el Narrador contextual puede gestionar historias.'
    if (error.code === 'CHRONICLE_STORY_COMPLETION_PRECONDITION_FAILED') return 'La historia no cumple las condiciones de cierre. Revisa las sesiones vinculadas y la resoluciÃ³n.'
    if (error.code === 'CHRONICLE_STORY_COMPLETION_OPERATION_CONFLICT') return 'La operaciÃ³n de cierre ya pertenece a otra historia.'
  }
  return 'No se pudo completar la operación.'
}

function storyDate(value: string | null): string {
  if (value === null) return 'Sin fecha'
  return new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium' }).format(new Date(value))
}

function toggleId(values: readonly string[], id: string): readonly string[] {
  return values.includes(id) ? values.filter((value) => value !== id) : [...values, id]
}

async function loadAllOffsetItems<T>(
  loader: (offset: number) => Promise<{
    readonly items: readonly T[]
    readonly nextOffset: number | null
  }>,
): Promise<readonly T[]> {
  const items: T[] = []
  let offset: number | null = 0
  while (offset !== null) {
    const page = await loader(offset)
    items.push(...page.items)
    offset = page.nextOffset
  }
  return items
}

async function loadStoryResources(chronicleId: string, kind: 'npc' | 'location' | 'organization'): Promise<readonly StoryResourceOption[]> {
  const items: StoryResourceOption[] = []
  let offset = 0
  while (true) {
    const response = await fetch(`/api/chronicles/${chronicleId}/resources?kind=${kind}&limit=100&offset=${offset}`, { credentials: 'include', headers: { Accept: 'application/json' } })
    const payload = await response.json().catch(() => null) as { readonly items?: readonly unknown[]; readonly nextOffset?: number | null } | null
    if (!response.ok || payload === null || !Array.isArray(payload.items)) throw new Error('STORY_RESOURCE_CATALOG_FAILED')
    for (const value of payload.items) {
      if (typeof value !== 'object' || value === null) throw new Error('STORY_RESOURCE_CATALOG_INVALID')
      const item = value as Record<string, unknown>
      if (typeof item.id !== 'string' || typeof item.name !== 'string') throw new Error('STORY_RESOURCE_CATALOG_INVALID')
      const visibility = item.visibility
      if (visibility !== 'narrator_only' && visibility !== 'chronicle_participants' && visibility !== 'selected_players') throw new Error('STORY_RESOURCE_CATALOG_INVALID')
      items.push({ id: item.id, name: item.name, visibility, audienceUserIds: Array.isArray(item.audienceUserIds) ? item.audienceUserIds.filter((id): id is string => typeof id === 'string') : [] })
    }
    if (payload.nextOffset === null || payload.nextOffset === undefined) return items
    if (!Number.isInteger(payload.nextOffset) || payload.nextOffset <= offset) throw new Error('STORY_RESOURCE_CATALOG_INVALID')
    offset = payload.nextOffset
  }
}
function resourceVisibilityLabel(resource: StoryResourceOption): string {
  if (resource.visibility === 'narrator_only') return 'Solo Narrador'
  if (resource.visibility === 'chronicle_participants') return 'Todos los jugadores'
  return `Jugadores seleccionados${resource.audienceUserIds.length ? ` (${resource.audienceUserIds.length})` : ''}`
}

function storyCompletionOperationId(): string {
  const bytes = new Uint8Array(16)
  if (globalThis.crypto?.getRandomValues !== undefined) {
    globalThis.crypto.getRandomValues(bytes)
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256)
    }
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80
  const hexadecimal = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('')
  return `${hexadecimal.slice(0, 8)}-${hexadecimal.slice(8, 12)}-${hexadecimal.slice(12, 16)}-${hexadecimal.slice(16, 20)}-${hexadecimal.slice(20)}`
}

export function ChronicleStoryWorkspace({ chronicleId, associatedCharacters, createRequestKey = 0, onOpenBackdrop }: Props) {
  const [stories, setStories] = useState<readonly ChronicleStoryApiSnapshot[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [sessions, setSessions] = useState<readonly ChronicleSessionApiSnapshot[]>([])
  const [events, setEvents] = useState<readonly ChronicleEventApiSnapshot[]>([])
  const [npcs, setNpcs] = useState<readonly StoryResourceOption[]>([])
  const [locations, setLocations] = useState<readonly StoryResourceOption[]>([])
  const [organizations, setOrganizations] = useState<readonly StoryResourceOption[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [operation, setOperation] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [showContext, setShowContext] = useState(false)
  const [contextCatalogLoading, setContextCatalogLoading] = useState(false)
  const [contextCatalogError, setContextCatalogError] = useState<string | null>(null)
  const [contextFocus, setContextFocus] = useState<ContextFocus>('all')
  const [context, setContext] = useState<ContextSelection>(emptyContext)
  const [reminderText, setReminderText] = useState('')
  const [titleDraft, setTitleDraft] = useState('')
  const [typeDraft, setTypeDraft] = useState<ChronicleStoryApiType>('main_arc')
  const [premiseDraft, setPremiseDraft] = useState('')
  const [stakesDraft, setStakesDraft] = useState('')
  const [notesDraft, setNotesDraft] = useState('')
  const [narrativeDraft, setNarrativeDraft] = useState<ChronicleStoryNarrativeContext>(emptyStoryNarrativeContext)
  const [sharedSummaryDraft, setSharedSummaryDraft] = useState('')
  const [visibilityDraft, setVisibilityDraft] = useState<ChronicleStoryApiVisibility>('narrator_only')
  const [audiencePlayers, setAudiencePlayers] = useState<readonly ChronicleParticipantApiSnapshot[]>([])
  const [audienceDraft, setAudienceDraft] = useState<readonly string[]>([])
  const [resolutionDraft, setResolutionDraft] = useState('')
  const [completionConfirmed, setCompletionConfirmed] = useState(false)
  const [completionOperationId, setCompletionOperationId] = useState(storyCompletionOperationId)
  const [sessionNotes, setSessionNotes] = useState<Readonly<Record<string, string>>>({})
  const [selectedMilestoneKey, setSelectedMilestoneKey] = useState<ChronicleStoryMilestoneApiKey | null>(null)
  const [storyView, setStoryView] = useState<'story' | 'guide'>('story')
  const linkNavigation = useRef(false)
  const [guideDestination, setGuideDestination] = useState<{ storyId: string; cardId?: string } | null>(null)
  const [guideDirty, setGuideDirty] = useState(false)
  const [guidePage, setGuidePage] = useState<{ storyId: string; pageId: string } | null>(null)
  const [milestoneNoteDrafts, setMilestoneNoteDrafts] = useState<Readonly<Partial<Record<ChronicleStoryMilestoneApiKey, string>>>>({})

  const selected = stories.find((story) => story.id === selectedId) ?? null
  const narrativeCast = selected === null ? [] : [
    ...selected.characters.map((link) => {
      const character = associatedCharacters.find((item) => item.characterId === link.id)
      return { kind: 'character' as const, id: link.id, name: character?.name || 'Personaje sin nombre' }
    }),
    ...selected.npcs.map((npc) => ({ kind: 'npc' as const, id: npc.id, name: npc.name })),
    ...(selected.organizations ?? []).map((organization) => ({ kind: 'organization' as const, id: organization.id, name: organization.name })),
  ]
  const narrativeContextToSave: ChronicleStoryNarrativeContext = {
    ...narrativeDraft,
    participants: narrativeDraft.participants.filter((participant) => narrativeCast.some((actor) => actor.kind === participant.kind && actor.id === participant.id)),
  }
  const filteredStories = useMemo(() => stories.filter((story) => {
    const matchesTitle = story.title.toLocaleLowerCase('es').includes(search.trim().toLocaleLowerCase('es'))
    return matchesTitle && (statusFilter.length === 0 || story.status === statusFilter)
  }), [stories, search, statusFilter])

  function storeStory(story: ChronicleStoryApiSnapshot) {
    setStories((current) => current.map((item) => item.id === story.id ? story : item))
    setSelectedId(story.id)
  }

  function updateNarrativeParticipant(kind: ChronicleStoryNarrativeParticipantKind, id: string, field: ChronicleStoryNarrativeParticipantField, value: string) {
    setNarrativeDraft((current) => {
      const participants = [...current.participants]
      const index = participants.findIndex((item) => item.kind === kind && item.id === id)
      const participant = index < 0 ? emptyStoryNarrativeParticipant(kind, id) : participants[index]!
      const updated = { ...participant, [field]: value.trim() ? value : null }
      if (index < 0) participants.push(updated)
      else participants[index] = updated
      return { ...current, participants }
    })
  }

  async function openContext(focus: ContextFocus) {
    setContextFocus(focus)
    setShowContext(true)
    setContextCatalogError(null)
    if (focus !== 'cast' && focus !== 'locations' && focus !== 'all') return
    setContextCatalogLoading(true)
    try {
      const [loadedNpcs, loadedLocations, loadedOrganizations] = await Promise.all([
        focus === 'cast' || focus === 'all' ? loadStoryResources(chronicleId, 'npc') : Promise.resolve(npcs),
        focus === 'locations' || focus === 'all' ? loadStoryResources(chronicleId, 'location') : Promise.resolve(locations),
        focus === 'cast' || focus === 'all' ? loadStoryResources(chronicleId, 'organization') : Promise.resolve(organizations),
      ])
      setNpcs(loadedNpcs)
      setLocations(loadedLocations)
      setOrganizations(loadedOrganizations)
    } catch {
      setContextCatalogError('No se pudieron cargar los recursos de la crónica. Revisa el catálogo de Recursos e inténtalo de nuevo.')
    } finally {
      setContextCatalogLoading(false)
    }
  }

  async function load() {
    setLoading(true)
    setError(null)
    try {
      const [storyPage, sessionPage, loadedEvents, loadedNpcs, loadedLocations, loadedOrganizations] = await Promise.all([
        storyGateway.list(chronicleId),
        loadAllOffsetItems((offset) => chronicleGateway.sessions(chronicleId, { limit: 50, offset })),
        chronicleGateway.events(chronicleId),
        loadStoryResources(chronicleId, 'npc'),
        loadStoryResources(chronicleId, 'location'),
        loadStoryResources(chronicleId, 'organization'),
      ])
      setStories(storyPage.items)
      setSessions(sessionPage)
      setEvents(loadedEvents)
      setNpcs(loadedNpcs)
      setLocations(loadedLocations)
      setOrganizations(loadedOrganizations)
      setSelectedId((current) => storyPage.items.some((story) => story.id === current) ? current : storyPage.items[0]?.id ?? null)
    } catch (loadError: unknown) {
      setError(storyError(loadError))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [chronicleId])

  useEffect(() => {
    if (createRequestKey > 0) setShowCreate(true)
  }, [createRequestKey])

  useEffect(() => {
    setSelectedMilestoneKey(null)
    setStoryView(linkNavigation.current ? 'guide' : 'story')
    linkNavigation.current = false
    setGuideDirty(false)
  }, [selectedId])

  useEffect(() => {
    let active = true
    void chronicleGateway.participants(chronicleId).then(items => {
      if (active) setAudiencePlayers(items.filter(item => item.role === 'player' && item.status === 'active'))
    }).catch(() => { if (active) setAudiencePlayers([]) })
    return () => { active = false }
  }, [chronicleId])

  function leaveGuideAllowed(): boolean {
    if (!guideDirty) return true
    const discard = globalThis.confirm('Hay cambios del guion sin guardar. ¿Quieres descartarlos?')
    if (discard) setGuideDirty(false)
    return discard
  }

  useEffect(() => {
    if (selected === null) return
    setTitleDraft(selected.title)
    setTypeDraft(selected.type)
    setPremiseDraft(selected.premise ?? '')
    setStakesDraft(selected.stakes ?? '')
    setNotesDraft(selected.narratorNotes ?? '')
    setNarrativeDraft(selected.narrativeContext ?? emptyStoryNarrativeContext())
    setSharedSummaryDraft(selected.sharedSummary ?? '')
    setVisibilityDraft(selected.visibility)
    setAudienceDraft(selected.audienceUserIds ?? [])
    setResolutionDraft(selected.resolution ?? '')
    setCompletionConfirmed(false)
    setCompletionOperationId(storyCompletionOperationId())
    setSessionNotes(Object.fromEntries(selected.sessions.map((session) => [session.id, session.progressNotes ?? ''])))
    setMilestoneNoteDrafts(Object.fromEntries(selected.milestones.map((milestone) => [milestone.key, milestone.note ?? ''])) as Partial<Record<ChronicleStoryMilestoneApiKey, string>>)
    setContext({
      sessionIds: selected.sessions.map((item) => item.id),
      eventIds: selected.events.map((item) => item.id),
      characterIds: selected.characters.map((item) => item.id),
      npcIds: selected.npcs.map((item) => item.id),
      locationIds: selected.locations.map((item) => item.id),
      organizationIds: (selected.organizations ?? []).map((item) => item.id),
    })
  }, [selectedId, selected?.revision])

  async function perform(name: string, action: () => Promise<ChronicleStoryApiSnapshot>) {
    setOperation(name)
    setError(null)
    try {
      storeStory(await action())
    } catch (operationError: unknown) {
      setError(storyError(operationError))
      if (operationError instanceof ChronicleStoryApiError && operationError.code === 'CHRONICLE_STORY_REVISION_CONFLICT') await load()
    } finally {
      setOperation(null)
    }
  }

  async function saveNarratorGuide(guide: ChronicleStoryGuide): Promise<boolean> {
    if (selected === null || readOnly) return false
    setOperation('guide')
    setError(null)
    try {
      storeStory(await storyGateway.update(chronicleId, selected.id, {
        expectedRevision: selected.revision,
        narratorGuide: guide,
      }))
      return true
    } catch (saveError: unknown) {
      setError(storyError(saveError))
      if (saveError instanceof ChronicleStoryApiError && saveError.code === 'CHRONICLE_STORY_REVISION_CONFLICT') await load()
      return false
    } finally {
      setOperation(null)
    }
  }

  function saveMilestoneNote(milestone: ChronicleStoryMilestoneApiSnapshot) {
    if (selected === null) return
    const note = milestoneNoteDrafts[milestone.key]?.trim() || null
    void perform('milestone-note:' + milestone.key, () => storyGateway.milestone(chronicleId, selected.id, milestone.key, {
      expectedRevision: selected.revision,
      status: milestone.status,
      note,
    }))
  }

  async function createStory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const title = String(data.get('title') ?? '').trim()
    if (title.length === 0) return
    setOperation('create')
    setError(null)
    try {
      const created = await storyGateway.create(chronicleId, {
        title,
        type: String(data.get('type')) as ChronicleStoryApiType,
        premise: null,
        stakes: null,
        narratorNotes: null,
        sharedSummary: null,
        visibility: 'narrator_only',
      })
      setStories((current) => [...current, created])
      setSelectedId(created.id)
      setShowCreate(false)
      form.reset()
    } catch (createError: unknown) {
      setError(storyError(createError))
    } finally {
      setOperation(null)
    }
  }

  if (loading) return <div className="story-workspace story-workspace--state">Cargando historias…</div>

  const readOnly = selected?.status === 'completed' || selected?.status === 'archived'
  const hasCompletedClosure = selected !== null && selected.closure.completion !== null
  const closureEligible = selected !== null &&
    selected.status === 'active' &&
    selected.closure.hasEligibleSession &&
    !selected.closure.hasPreparationSession &&
    resolutionDraft.trim().length > 0 &&
    completionConfirmed
  const selectedMilestone = selected?.milestones.find((milestone) => milestone.key === selectedMilestoneKey) ?? null

  return (
    <section className={`story-workspace${storyView === 'guide' ? ' story-workspace--guide' : ''}`} aria-label="Historias de la crónica">
      {error !== null ? <div className="story-workspace__alert" role="alert">{error}<button type="button" onClick={() => setError(null)}>Cerrar</button></div> : null}

      <aside className="story-browser">
        <div className="story-browser__heading"><div><span>Crónica</span><h2>Historias</h2></div><span className="story-pill">{filteredStories.length}</span></div>
        <label className="story-search"><span aria-hidden="true">⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar historias" aria-label="Buscar historias" /></label>
        <select className="story-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filtrar historias por estado">
          <option value="">Todos los estados</option><option value="planned">Planificadas</option><option value="active">En curso</option><option value="completed">Completadas</option><option value="archived">Archivadas</option>
        </select>
        <button type="button" className="story-primary story-browser__new" onClick={() => setShowCreate((value) => !value)}>＋ Nueva historia</button>
        {showCreate ? <form className="story-create" onSubmit={createStory}><input name="title" maxLength={160} required placeholder="Título de la historia" /><select name="type" defaultValue="main_arc"><option value="main_arc">Arco principal</option><option value="secondary_arc">Arco secundario</option><option value="personal_arc">Arco personal</option></select><button type="submit" disabled={operation === 'create'}>{operation === 'create' ? 'Creando…' : 'Crear historia'}</button></form> : null}
        <div className="story-browser__list">
          {filteredStories.map((story) => <button type="button" key={story.id} className={`story-card${story.id === selectedId ? ' story-card--selected' : ''}`} onClick={() => { if (story.id !== selectedId && (storyView !== 'guide' || leaveGuideAllowed())) setSelectedId(story.id) }}>
            <span className="story-card__top"><strong>{story.title}</strong><span className={`story-status story-status--${story.status}`}>{statusLabels[story.status]}</span></span>
            <small>{typeLabels[story.type]}</small><span className="story-card__progress"><i style={{ width: `${story.progress.percentage}%` }} /></span><span className="story-card__meta">{story.progress.completed}/5 hitos · {story.counts.sessions} sesiones</span>
            {story.status === 'completed' ? <span className="story-card__xp">✓ +1 XP · {story.closure.completion?.grantedCount ?? 0} personaje{story.closure.completion?.grantedCount === 1 ? '' : 's'}</span> : null}
          </button>)}
          {filteredStories.length === 0 ? <p className="story-empty">No hay historias con estos filtros.</p> : null}
        </div>
        <footer>{filteredStories.length} resultado{filteredStories.length === 1 ? '' : 's'}</footer>
      </aside>

      <main className="story-detail">
        {selected === null ? <div className="story-detail__empty"><span>♜</span><h2>Crea la primera historia</h2><p>Aquí aparecerán sus hitos, sesiones, reparto y localizaciones.</p></div> : <>
          <header className="story-detail__header">
            <div className="story-detail__title"><span>Historia seleccionada</span><input value={titleDraft} disabled={readOnly} onChange={(event) => setTitleDraft(event.target.value)} aria-label="Título de la historia" /><select value={typeDraft} disabled={readOnly} onChange={(event) => setTypeDraft(event.target.value as ChronicleStoryApiType)}><option value="main_arc">Arco principal</option><option value="secondary_arc">Arco secundario</option><option value="personal_arc">Arco personal</option></select></div>
            <div className="story-detail__header-actions"><span className={`story-status story-status--${selected.status}`}>{statusLabels[selected.status]}</span>{selected.status === 'planned' ? <button type="button" onClick={() => void perform('activate', () => storyGateway.activate(chronicleId, selected.id, selected.revision))}>Activar</button> : null}<button type="button" disabled={readOnly || operation !== null} onClick={() => void perform('save-main', () => storyGateway.update(chronicleId, selected.id, { expectedRevision: selected.revision, title: titleDraft, type: typeDraft, premise: premiseDraft.trim() || null, stakes: stakesDraft.trim() || null }))}>Guardar cambios</button></div>
          </header>

          <nav className="story-detail__subnav" aria-label="Vistas de la historia">
            <button type="button" className={storyView === 'story' ? 'is-active' : ''} aria-pressed={storyView === 'story'} onClick={() => { if (storyView !== 'guide' || leaveGuideAllowed()) setStoryView('story') }}>Ficha de historia</button>
            <button type="button" className={storyView === 'guide' ? 'is-active' : ''} aria-pressed={storyView === 'guide'} onClick={() => setStoryView('guide')}>✦ Guion privado del Narrador</button>
          </nav>

          {storyView === 'guide' ? <ChronicleStoryGuideWorkspace
            key={`${selected.id}-${selected.revision}`}
            storyId={selected.id}
            chronicleId={chronicleId}
            stories={stories}
            onOpenBackdrop={onOpenBackdrop}
            initialCardId={guideDestination?.storyId === selected.id ? guideDestination.cardId : undefined}
            onStoryLink={(storyId, cardId) => {
              if (!leaveGuideAllowed()) return
              const target = stories.find((item) => item.id === storyId)
              if (!target) return
              const card = target.narratorGuide?.cards.find((item) => item.id === cardId)
              if (cardId !== undefined && !card) return
              linkNavigation.current = true
              setGuideDestination({ storyId, ...(cardId === undefined ? {} : { cardId }) })
              setGuidePage({ storyId, pageId: card?.pageId ?? target.narratorGuide?.pages?.[0]?.id ?? '00000000-0000-4000-8000-000000000001' })
              setSelectedId(storyId)
            }}
            guide={selected.narratorGuide}
            initialPageId={guidePage?.storyId === selected.id ? guidePage.pageId : undefined}
            onPageChange={(pageId) => setGuidePage({ storyId: selected.id, pageId })}
            readOnly={readOnly}
            saving={operation === 'guide'}
            onDirtyChange={setGuideDirty}
            onSave={saveNarratorGuide}
          /> : <>

          <section className="story-premise-grid">
            <label><span>Premisa</span><textarea value={premiseDraft} disabled={readOnly} onChange={(event) => setPremiseDraft(event.target.value)} placeholder="¿Qué pone esta historia en movimiento?" /></label>
            <label><span>En juego</span><textarea value={stakesDraft} disabled={readOnly} onChange={(event) => setStakesDraft(event.target.value)} placeholder="¿Qué se puede ganar o perder?" /></label>
          </section>

          <section className="story-section story-narrative" aria-labelledby="story-narrative-title">
            <div className="story-section__heading"><div><span>Solo Narrador · privado</span><h3 id="story-narrative-title">Trasfondo oculto e intereses</h3></div><button type="button" disabled={readOnly || operation !== null} onClick={() => void perform('narrative', () => storyGateway.update(chronicleId, selected.id, { expectedRevision: selected.revision, narrativeContext: narrativeContextToSave }))}>{operation === 'narrative' ? 'Guardando…' : 'Guardar trasfondo'}</button></div>
            <details className="story-narrative__disclosure">
              <summary><span>Preparación narrativa</span><small>Verdad, actores, decisiones y consecuencias · plegado para mantener ligera la ficha</small></summary>
              <div className="story-narrative__groups">
                {storyNarrativeGroups.map((group) => <details className="story-narrative__group" key={group.title}>
                  <summary>{group.title}</summary>
                  <div className="story-narrative__fields">{group.fields.map((field) => <label key={field.key}><span>{field.label}</span><small>{field.hint}</small><textarea value={narrativeDraft[field.key] ?? ''} disabled={readOnly} maxLength={4000} onChange={(event) => setNarrativeDraft((current) => ({ ...current, [field.key]: event.target.value.trim() ? event.target.value : null }))} /></label>)}</div>
                </details>)}
                <details className="story-narrative__group story-narrative__participants">
                  <summary>Intereses de los participantes <small>{narrativeCast.length} vinculados</small></summary>
                  {narrativeCast.length === 0 ? <p className="story-empty">Vincula PJ o PNJ al reparto para definir su papel en esta historia.</p> : <div className="story-narrative__cast">{narrativeCast.map((actor) => {
                    const actorDraft = narrativeDraft.participants.find((item) => item.kind === actor.kind && item.id === actor.id) ?? emptyStoryNarrativeParticipant(actor.kind, actor.id)
                    return <details className="story-narrative__actor" key={`${actor.kind}:${actor.id}`}>
                      <summary><span>{actor.name}</span><small>{actor.kind === 'character' ? 'PJ' : actor.kind === 'npc' ? 'PNJ' : 'Organización'}</small></summary>
                      <div className="story-narrative__fields">{participantNarrativeFields.map((field) => <label key={field.key}><span>{field.label}</span><textarea value={actorDraft[field.key] ?? ''} disabled={readOnly} maxLength={4000} onChange={(event) => updateNarrativeParticipant(actor.kind, actor.id, field.key, event.target.value)} /></label>)}</div>
                    </details>
                  })}</div>}
                </details>
              </div>
              <p className="story-narrative__notice">Los movimientos planificados no se consideran hechos. Las consecuencias confirmadas se registran aparte.</p>
            </details>
          </section>

                    <section className="story-section story-milestones">
            <div className="story-section__heading"><div><span>Progreso narrativo</span><h3>Hitos de la historia</h3></div><strong>{selected.progress.percentage}%</strong></div>
            <div className="story-milestones__track">
              {selected.milestones.map((milestone, index) => {
                const isSelected = selectedMilestoneKey === milestone.key
                return (
                  <article key={milestone.key} className={'story-milestone' + (isSelected ? ' is-selected' : '')}>
                    <button
                      type="button"
                      className={'story-milestone__status' + (milestone.completed ? ' is-complete' : '')}
                      disabled={readOnly || operation !== null}
                      aria-label={milestone.completed ? 'Reabrir ' + milestoneLabels[milestone.key] : 'Completar ' + milestoneLabels[milestone.key]}
                      aria-pressed={milestone.completed}
                      onClick={() => void perform('milestone:' + milestone.key, () => storyGateway.milestone(chronicleId, selected.id, milestone.key, {
                        expectedRevision: selected.revision,
                        status: milestone.completed ? 'planned' : 'achieved',
                        note: milestoneNoteDrafts[milestone.key]?.trim() || null,
                      }))}
                    >
                      <span>{milestone.completed ? '✓' : index + 1}</span>
                    </button>
                    <button
                      type="button"
                      className="story-milestone__select"
                      aria-expanded={isSelected}
                      aria-label={'Editar ' + milestoneLabels[milestone.key]}
                      onClick={() => setSelectedMilestoneKey(isSelected ? null : milestone.key)}
                    >
                      <strong>{milestoneLabels[milestone.key]}</strong>
                    </button>
                    <small>{milestoneStatusLabels[milestone.status]}</small>
                  </article>
                )
              })}
            </div>
            {selectedMilestone !== null ? (
              <div className="story-milestone-editor" aria-label={'Editar ' + milestoneLabels[selectedMilestone.key]}>
                <div className="story-milestone-editor__heading"><div><span>Descripción del hito</span><strong>{milestoneLabels[selectedMilestone.key]}</strong></div><button type="button" aria-label="Cerrar edición del hito" onClick={() => setSelectedMilestoneKey(null)}>×</button></div>
                <label className="story-milestone-editor__status"><span>Estado narrativo</span><select value={selectedMilestone.status} disabled={readOnly || operation !== null} onChange={(event) => void perform('milestone-status:' + selectedMilestone.key, () => storyGateway.milestone(chronicleId, selected.id, selectedMilestone.key, { expectedRevision: selected.revision, status: event.target.value as ChronicleStoryMilestoneApiStatus, note: milestoneNoteDrafts[selectedMilestone.key]?.trim() || null }))}><option value="planned">Planificado</option><option value="achieved">Alcanzado</option><option value="discarded">Descartado</option><option value="modified">Modificado</option></select><small>Solo «Alcanzado» se registra como hito cumplido; los demás estados no afirman que ocurriera.</small></label>
                <textarea
                  value={milestoneNoteDrafts[selectedMilestone.key] ?? ''}
                  disabled={readOnly}
                  maxLength={2000}
                  aria-label={'Descripción de ' + milestoneLabels[selectedMilestone.key]}
                  placeholder="Describe qué ocurre en este punto de la historia…"
                  onChange={(event) => setMilestoneNoteDrafts((current) => ({ ...current, [selectedMilestone.key]: event.target.value }))}
                />
                <div className="story-milestone-editor__actions"><small>La descripción es opcional y puede completarse más adelante.</small><button type="button" disabled={readOnly || operation !== null} onClick={() => saveMilestoneNote(selectedMilestone)}>{operation === 'milestone-note:' + selectedMilestone.key ? 'Guardando…' : 'Guardar hito'}</button></div>
              </div>
            ) : null}
          </section><section className="story-section"><div className="story-section__heading"><div><span>Desarrollo</span><h3>Sesiones vinculadas</h3></div><button type="button" onClick={() => openContext('sessions')} disabled={readOnly}>＋ Vincular sesión</button></div><div className="story-session-list">{selected.sessions.map((session) => <article key={session.id}><div className="story-resource-icon">◫</div><div><strong>{session.sessionNumber === null ? 'Sesión' : `Sesión ${session.sessionNumber}`}: {session.title ?? 'Sin título'}</strong><small>{storyDate(session.realDate)} · {session.status}</small><textarea value={sessionNotes[session.id] ?? ''} disabled={readOnly} onChange={(event) => setSessionNotes((current) => ({ ...current, [session.id]: event.target.value }))} placeholder="Qué avanzó en esta historia…" /><button type="button" disabled={readOnly || operation !== null} onClick={() => void perform(`session:${session.id}`, () => storyGateway.updateSessionProgress(chronicleId, selected.id, session.id, { expectedRevision: selected.revision, progressNotes: sessionNotes[session.id]?.trim() || null }))}>Guardar avance</button></div></article>)}{selected.sessions.length === 0 ? <button type="button" className="story-add-card" onClick={() => openContext('sessions')}>＋ Añadir sesión relacionada</button> : null}</div></section>

          <section className="story-section"><div className="story-section__heading"><div><span>Cronología</span><h3>Sucesos registrados</h3></div><button type="button" onClick={() => openContext('events')} disabled={readOnly}>＋ Añadir suceso</button></div><div className="story-compact-grid">{selected.events.map((event) => <article key={event.id}><span className="story-resource-icon">◇</span><div><strong>{event.title}</strong><small>{event.narrativeTimeLabel ?? storyDate(event.realDate)}</small></div></article>)}{selected.events.length === 0 ? <button type="button" className="story-add-card" onClick={() => openContext('events')}>＋ Relacionar suceso</button> : null}</div></section>

          <section className="story-section story-cast"><div className="story-section__heading"><div><span>Reparto</span><h3>Personajes implicados</h3></div><button type="button" onClick={() => openContext('cast')} disabled={readOnly}>＋ Gestionar reparto</button></div><div className="story-cast__columns"><div><h4>Personajes jugadores</h4>{selected.characters.map((link) => { const character = associatedCharacters.find((item) => item.characterId === link.id); return <article key={link.id}><span className="story-avatar">PJ</span><div><strong>{character?.name || 'Personaje sin nombre'}</strong><small>{character?.concept ?? 'Sin concepto'}</small></div></article> })}{selected.characters.length === 0 ? <p className="story-empty">Ningún PJ implicado.</p> : null}</div><div><h4>PNJ</h4>{selected.npcs.map((npc) => <article key={npc.id}><span className="story-avatar story-avatar--npc">PNJ</span><div><strong>{npc.name}</strong><small>{npc.narrativeRole ?? npc.category ?? 'Sin rol definido'}</small></div></article>)}{selected.npcs.length === 0 ? <p className="story-empty">Ningún PNJ implicado.</p> : null}</div></div></section>

          <section className="story-section"><div className="story-section__heading"><div><span>Escenarios</span><h3>Localizaciones</h3></div><button type="button" onClick={() => openContext('locations')} disabled={readOnly}>＋ Añadir localización</button></div><div className="story-compact-grid">{selected.locations.map((location) => <article key={location.id}><span className="story-resource-icon">⌂</span><div><strong>{location.name}</strong><small>{location.category ?? 'Localización'}</small></div></article>)}{selected.locations.length === 0 ? <button type="button" className="story-add-card" onClick={() => openContext('locations')}>＋ Relacionar localización</button> : null}</div></section>
          </>}
        </>}
      </main>

      {storyView !== 'guide' ? <aside className="story-sidebar">
        {selected === null ? <div className="story-sidebar__placeholder">Selecciona una historia para ver su resumen.</div> : <>
          <section className="story-side-card story-summary"><div className="story-side-card__heading"><span>◈</span><h3>Resumen</h3></div><div className="story-summary__metrics"><div><strong>{selected.counts.sessions}</strong><small>Sesiones vinculadas</small></div><div><strong>{selected.counts.characters}</strong><small>Personajes implicados</small></div><div><strong>{selected.counts.events}</strong><small>Sucesos registrados</small></div></div></section>
          <section className="story-side-card story-sharing"><div className="story-side-card__heading"><span>◇</span><div><h3>Publicación</h3><small>Visibilidad para participantes</small></div></div><label><span>Acceso</span><select aria-label="Visibilidad de la historia" value={visibilityDraft} disabled={readOnly} onChange={(event) => setVisibilityDraft(event.target.value as ChronicleStoryApiVisibility)}><option value="narrator_only">Solo Narrador</option><option value="chronicle_participants">Participantes de la Crónica</option><option value="selected_players">Jugadores seleccionados</option></select></label>{visibilityDraft === 'selected_players' ? <fieldset className="story-sharing__audience"><legend>Destinatarios de esta historia</legend>{audiencePlayers.map(player => <label key={player.userId}><input type="checkbox" checked={audienceDraft.includes(player.userId)} disabled={readOnly} onChange={() => setAudienceDraft(current => toggleId(current, player.userId))} /><span>{player.displayName || player.username}</span></label>)}{audiencePlayers.length === 0 ? <p>No hay jugadores activos disponibles.</p> : null}</fieldset> : null}<label><span>Resumen compartido</span><textarea aria-label="Resumen compartido" value={sharedSummaryDraft} disabled={readOnly} onChange={(event) => setSharedSummaryDraft(event.target.value)} placeholder="Lo que los participantes pueden conocer sobre este arco…" maxLength={8000} /></label><p>{visibilityDraft === 'chronicle_participants' ? 'Esta Historia aparecerá en la vista de los participantes activos.' : visibilityDraft === 'selected_players' ? `Solo ${audienceDraft.length} jugador(es) seleccionado(s) podrán consultar la proyección compartida; las notas y el guion del Narrador siguen privados.` : 'La Historia y este resumen permanecen privados.'}</p><button type="button" disabled={readOnly || operation !== null || (visibilityDraft === 'selected_players' && audienceDraft.length === 0)} onClick={() => void perform('sharing', () => storyGateway.update(chronicleId, selected.id, { expectedRevision: selected.revision, visibility: visibilityDraft, audienceUserIds: visibilityDraft === 'selected_players' ? audienceDraft : [], sharedSummary: sharedSummaryDraft.trim() || null }))}>{operation === 'sharing' ? 'Guardando…' : 'Guardar publicación'}</button></section>
          <section className="story-side-card story-notes"><div className="story-side-card__heading"><span>✦</span><div><h3>Notas del Narrador</h3><small>Solo Narrador</small></div></div><textarea value={notesDraft} disabled={readOnly} onChange={(event) => setNotesDraft(event.target.value)} placeholder="Secretos, pistas y próximos movimientos…" /><button type="button" disabled={readOnly || operation !== null} onClick={() => void perform('notes', () => storyGateway.update(chronicleId, selected.id, { expectedRevision: selected.revision, narratorNotes: notesDraft.trim() || null }))}>Guardar notas</button><div className="story-reminders"><h4>Recordatorios</h4>{selected.reminders.map((reminder) => <div key={reminder.id} className={reminder.resolved ? 'is-resolved' : ''}><button type="button" aria-label="Cambiar estado" disabled={readOnly} onClick={() => void perform(`reminder:${reminder.id}`, () => storyGateway.updateReminder(chronicleId, selected.id, reminder.id, { expectedRevision: selected.revision, resolved: !reminder.resolved }))}>{reminder.resolved ? '✓' : '○'}</button><span>{reminder.text}</span><button type="button" aria-label="Eliminar recordatorio" disabled={readOnly} onClick={() => void perform(`remove:${reminder.id}`, () => storyGateway.removeReminder(chronicleId, selected.id, reminder.id, selected.revision))}>×</button></div>)}<form onSubmit={(event) => { event.preventDefault(); const text = reminderText.trim(); if (text.length > 0) void perform('add-reminder', () => storyGateway.addReminder(chronicleId, selected.id, { expectedRevision: selected.revision, text })).then(() => setReminderText('')) }}><input value={reminderText} disabled={readOnly} onChange={(event) => setReminderText(event.target.value)} placeholder="Añadir recordatorio" /><button type="submit" disabled={readOnly}>＋</button></form></div></section>
          <section className="story-side-card story-closure"><div className="story-side-card__heading"><span>♜</span><h3>Cierre de historia</h3></div><p>{hasCompletedClosure ? `Historia cerrada: ${selected.closure.completion?.grantedCount ?? 0} concesiones de +1 XP registradas.` : selected.status === 'archived' ? selected.startedAt === null ? 'Esta planificación fue archivada sin iniciarse y no generó experiencia.' : 'Esta historia se archivó sin completar el cierre y no generó experiencia.' : selected.closure.eligibleCharacterCount === 0 ? 'No hay personajes elegibles. Puedes cerrar, pero no se concederá experiencia.' : 'El cierre otorgará +1 XP según la asistencia real a las sesiones de esta historia.'}</p><ul><li className={selected.progress.completed === 5 ? 'is-ready' : ''}>{selected.progress.completed}/5 hitos completados</li><li className={selected.closure.hasEligibleSession && !selected.closure.hasPreparationSession ? 'is-ready' : ''}>Sesiones finalizadas, sin sesiones en preparación</li><li className={selected.closure.hasEligibleSession ? 'is-ready' : ''}>{selected.closure.eligibleCharacterCount} personajes elegibles por asistencia</li></ul>{selected.status === 'active' ? <><label className="story-closure__resolution"><span>Resolución narrativa</span><textarea value={resolutionDraft} disabled={readOnly} onChange={(event) => setResolutionDraft(event.target.value)} placeholder="Cómo termina esta historia…" maxLength={8000} /></label><label className={`story-closure__confirm${selected.closure.eligibleCharacterCount === 0 ? ' is-warning' : ''}`}><input type="checkbox" checked={completionConfirmed} disabled={readOnly} onChange={(event) => setCompletionConfirmed(event.target.checked)} /><span>{selected.closure.eligibleCharacterCount === 0 ? 'Confirmo el cierre sin conceder experiencia' : `Confirmo el cierre y la concesión de +1 XP a ${selected.closure.eligibleCharacterCount} personaje${selected.closure.eligibleCharacterCount === 1 ? '' : 's'}`}</span></label><button type="button" className="story-closure__button" disabled={!closureEligible || operation !== null} onClick={() => void perform('complete', () => storyGateway.complete(chronicleId, selected.id, { expectedRevision: selected.revision, operationId: completionOperationId, resolution: resolutionDraft.trim(), confirmed: true }))}>{operation === 'complete' ? 'Cerrando historia…' : 'Cerrar historia · +1 XP'}</button></> : hasCompletedClosure ? <button type="button" className="story-closure__button" disabled>✓ Historia cerrada · +1 XP</button> : null}{selected.status === 'completed' || selected.status === 'archived' ? selected.resolution?.trim() ? <div className="story-closure__resolution-readonly"><span>Resolución narrativa</span><p>{selected.resolution}</p></div> : null : null}{selected.status === 'planned' || selected.status === 'completed' ? <button type="button" className="story-archive" disabled={operation !== null} onClick={() => void perform('archive', () => storyGateway.archive(chronicleId, selected.id, selected.revision))}>{selected.status === 'planned' ? 'Archivar planificación' : 'Archivar historia cerrada'}</button> : null}</section>
        </>}
      </aside> : null}

      {showContext && selected !== null ? <div className="story-modal" role="dialog" aria-modal="true" aria-labelledby="story-context-title"><div className="story-modal__panel"><header><div><span>Relaciones de la historia</span><h3 id="story-context-title">Vincular contenido</h3></div><button type="button" onClick={() => setShowContext(false)} aria-label="Cerrar">×</button></header><div className="story-modal__grid">
        {contextFocus === 'sessions' || contextFocus === 'all' ? <ContextGroup title="Sesiones" items={sessions.map((item) => ({ id: item.id, label: `${item.sessionNumber === null ? 'Sesión' : `Sesión ${item.sessionNumber}`} · ${item.title ?? 'Sin título'}` }))} selected={context.sessionIds} onToggle={(id) => setContext((current) => ({ ...current, sessionIds: toggleId(current.sessionIds, id) }))} /> : null}
        {contextFocus === 'events' || contextFocus === 'all' ? <ContextGroup title="Sucesos" items={events.map((item) => ({ id: item.id, label: item.title }))} selected={context.eventIds} onToggle={(id) => setContext((current) => ({ ...current, eventIds: toggleId(current.eventIds, id) }))} /> : null}
        {contextFocus === 'cast' || contextFocus === 'all' ? <ContextGroup title="Personajes jugadores" items={associatedCharacters.map((item) => ({ id: item.characterId, label: item.name || 'Personaje sin nombre' }))} selected={context.characterIds} onToggle={(id) => setContext((current) => ({ ...current, characterIds: toggleId(current.characterIds, id) }))} /> : null}
        {contextFocus === 'cast' || contextFocus === 'all' ? <ContextGroup title="PNJ" items={npcs.map((item) => ({ id: item.id, label: `${item.name} · ${resourceVisibilityLabel(item)}` }))} selected={context.npcIds} onToggle={(id) => setContext((current) => ({ ...current, npcIds: toggleId(current.npcIds, id) }))} loading={contextCatalogLoading} error={contextCatalogError} /> : null}
        {contextFocus === 'cast' || contextFocus === 'all' ? <ContextGroup title="Organizaciones" items={organizations.map((item) => ({ id: item.id, label: `${item.name} · ${resourceVisibilityLabel(item)}` }))} selected={context.organizationIds} onToggle={(id) => setContext((current) => ({ ...current, organizationIds: toggleId(current.organizationIds, id) }))} loading={contextCatalogLoading} error={contextCatalogError} /> : null}
        {contextFocus === 'locations' || contextFocus === 'all' ? <ContextGroup title="Localizaciones" items={locations.map((item) => ({ id: item.id, label: `${item.name} · ${resourceVisibilityLabel(item)}` }))} selected={context.locationIds} onToggle={(id) => setContext((current) => ({ ...current, locationIds: toggleId(current.locationIds, id) }))} loading={contextCatalogLoading} error={contextCatalogError} /> : null}
      </div><footer><button type="button" onClick={() => setShowContext(false)}>Cancelar</button><button type="button" className="story-primary" disabled={operation !== null} onClick={() => void perform('context', () => storyGateway.replaceContext(chronicleId, selected.id, { expectedRevision: selected.revision, ...context })).then(() => setShowContext(false))}>Guardar relaciones</button></footer></div></div> : null}
    </section>
  )
}

function ContextGroup({ title, items, selected, onToggle, loading = false, error = null }: { readonly title: string; readonly items: readonly { readonly id: string; readonly label: string }[]; readonly selected: readonly string[]; readonly onToggle: (id: string) => void; readonly loading?: boolean; readonly error?: string | null }) {
  return <fieldset><legend>{title}</legend>{items.map((item) => <label key={item.id}><input type="checkbox" checked={selected.includes(item.id)} onChange={() => onToggle(item.id)} /><span>{item.label}</span></label>)}{loading ? <p>Cargando recursos…</p> : error ? <p role="alert">{error}</p> : items.length === 0 ? <p>No hay recursos vinculados a esta crónica.</p> : null}</fieldset>
}

// CHRONICLE_STORY_MILESTONE_EDITOR_V1
