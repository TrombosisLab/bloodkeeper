import { useMemo, useRef, useState } from 'react'
import type { ChronicleApiSnapshot, ChronicleSessionApiSnapshot } from '../types/chronicle-api.types.ts'
import type { ChronicleStoryApiSnapshot, ChronicleStoryMilestoneApiKey } from '../types/chronicle-story-api.types.ts'
import { createChronicleGateway } from '../infrastructure/chronicle.api.ts'
import { createChronicleStoryGateway } from '../infrastructure/chronicle-story.api.ts'
import { sessionWorkspaceApi } from '../infrastructure/chronicle-session-workspace.api.ts'
import { MAX_PROPOSAL_BYTES, parseProposalDocument } from '../domain/chronicle-ai-proposals.mjs'
import type { ChronicleAiProposal, ChronicleAiProposalDocument } from '../domain/chronicle-ai-proposals.mjs'
import './chronicle-ai-proposal-import.css'

const chronicleGateway = createChronicleGateway()
const storyGateway = createChronicleStoryGateway()
const operationLabels: Record<string, string> = {
  create_npc: 'Crear PNJ', update_npc: 'Actualizar PNJ', create_story: 'Crear historia',
  update_story_milestone: 'Actualizar hito de historia', create_scene: 'Crear escena',
  link_resources: 'Vincular recursos', create_event: 'Crear suceso',
  update_npc_motivation: 'Actualizar motivación de PNJ', record_consequence: 'Registrar consecuencia',
  resolve_clue: 'Resolver pista', update_relationship: 'Actualizar relación',
}
const milestoneLabels: Record<ChronicleStoryMilestoneApiKey, string> = {
  hook: 'Gancho', first_turn: 'Primer giro', revelation: 'Revelación', climax: 'Clímax', resolution: 'Resolución',
}
const fieldLabels: Record<string, string> = {
  sessionId: 'Sesión', title: 'Título', purpose: 'Objetivo narrativo', narrativePhase: 'Fase narrativa',
  intensity: 'Intensidad', narrativeContext: 'Detalles de escena', 'milestone.key': 'Hito',
  'milestone.completed': 'Alcanzado', 'milestone.note': 'Descripción del hito',
}
type WorkspaceBySession = Record<string, Awaited<ReturnType<typeof sessionWorkspaceApi.load>>>
type LinkedResourcesByScene = Record<string, readonly { readonly id: string; readonly name: string }[] | null>
type ReviewResult = { readonly level: 'ready' | 'blocked' | 'unsupported'; readonly message: string; readonly before?: string; readonly after?: string }
type AppliedState = Record<string, 'done' | 'failed'>

function valueLabel(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  if (typeof value === 'object') return JSON.stringify(value, null, 2)
  return String(value)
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
  resources: ReadonlyMap<string, string>,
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
    if (milestone.revision !== proposal.expected?.revision) return { level: 'blocked', message: 'La revisión del hito cambió desde que se preparó la propuesta. Exporta el contexto de nuevo y revísala.' }
    for (const expected of proposal.expected?.fields ?? []) {
      const current = expected.field === 'milestone.note' ? milestone.note : expected.field === 'milestone.completed' ? milestone.completed : expected.field === 'milestone.revision' ? milestone.revision : undefined
      if (current !== expected.value) return { level: 'blocked', message: `El valor actual de ${expected.field} ya no coincide con el esperado.` }
    }
    const nextCompleted = typeof changes['milestone.completed'] === 'boolean' ? changes['milestone.completed'] : milestone.completed
    const nextNote = typeof changes['milestone.note'] === 'string' ? changes['milestone.note'] : milestone.note
    return {
      level: 'ready', message: `Se actualizará el hito «${milestoneLabels[key]}» de «${story.title}».`,
      before: `${milestone.completed ? 'Alcanzado' : 'Pendiente'} · ${milestone.note ?? 'Sin descripción'}`,
      after: `${nextCompleted ? 'Alcanzado' : 'Pendiente'} · ${nextNote ?? 'Sin descripción'}`,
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
    const resourceName = resources.get(resourceId)
    if (!resourceName) return { level: 'blocked', message: 'No se pudo confirmar que el recurso esté activo y vinculado a esta crónica.' }
    if ((linkedResources[scene.id] ?? []).some(item => item.id === resourceId)) return { level: 'blocked', message: 'Ese recurso ya está vinculado a la escena.' }
    return { level: 'ready', message: `Se vinculará «${resourceName}» con la escena «${scene.title}».`, before: 'Sin vínculo en esta escena', after: resourceName }
  }
  return { level: 'unsupported', message: 'Operación aún no habilitada.' }
}

function reviewProposals(
  proposals: readonly ChronicleAiProposal[], sessions: readonly ChronicleSessionApiSnapshot[],
  stories: readonly ChronicleStoryApiSnapshot[], workspaces: WorkspaceBySession,
  linkedResources: LinkedResourcesByScene, resources: ReadonlyMap<string, string>,
): Map<string, ReviewResult> {
  const result = new Map<string, ReviewResult>()
  const seen = new Set<string>()
  for (const proposal of proposals) {
    let review = inspectProposal(proposal, sessions, stories, workspaces, linkedResources, resources)
    const fields = changesOf(proposal)
    const duplicateKey = proposal.operation === 'create_scene'
      ? `scene:${String(fields.sessionId)}:${String(fields.title).trim().toLocaleLowerCase()}`
      : proposal.operation === 'link_resources'
        ? `link:${proposal.target?.id}:${String(fields.resourceId)}`
        : proposal.operation === 'update_story_milestone'
          ? `milestone:${proposal.target?.id}:${String(fields['milestone.key'])}`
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
  const [workspaces, setWorkspaces] = useState<WorkspaceBySession>({})
  const [linkedResources, setLinkedResources] = useState<LinkedResourcesByScene>({})
  const [resources, setResources] = useState<ReadonlyMap<string, string>>(new Map())
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  const [applied, setApplied] = useState<AppliedState>({})
  const [busy, setBusy] = useState(false)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')

  const reviews = useMemo(() => reviewProposals(document?.proposals ?? [], sessions, stories, workspaces, linkedResources, resources), [document, sessions, stories, workspaces, linkedResources, resources])
  const selectable = document?.proposals.filter(item => reviews.get(item.clientId)?.level === 'ready' && !applied[item.clientId]) ?? []
  const exportAgeDays = document ? Math.floor((Date.now() - Date.parse(document.sourceExport.generatedAt)) / 86_400_000) : 0

  function open() {
    setDocument(null); setSessions([]); setStories([]); setWorkspaces({}); setLinkedResources({}); setResources(new Map()); setSelected(new Set()); setApplied({}); setError('')
    dialog.current?.showModal()
  }
  async function loadFile(file: File | undefined) {
    if (!file) return
    setError(''); setDocument(null); setSelected(new Set()); setApplied({}); setBusy(true)
    try {
      if (file.size > MAX_PROPOSAL_BYTES) throw new Error('El archivo supera el límite de 1 MiB.')
      const parsed = parseProposalDocument(await file.text(), chronicle.id)
      const needsStories = parsed.proposals.some(item => item.operation === 'update_story_milestone')
      const [storyPage, firstSessions] = await Promise.all([
        needsStories ? storyGateway.list(chronicle.id) : Promise.resolve({ items: [], nextOffset: null }),
        chronicleGateway.sessions(chronicle.id, { limit: 50, offset: 0 }),
      ])
      const sessionItems = [...firstSessions.items]
      let offset = firstSessions.nextOffset
      while (offset !== null) {
        const page = await chronicleGateway.sessions(chronicle.id, { limit: 50, offset })
        sessionItems.push(...page.items); offset = page.nextOffset
      }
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
      const resourceKinds = [...new Set(linkItems.map(item => String(changesOf(item).resourceKind)))]
      const resourcePages = await Promise.all(resourceKinds.map(async kind => {
        const response = await fetch(`/api/library/resources/for-chronicle/${chronicle.id}?kind=${encodeURIComponent(kind)}`, { credentials: 'include', headers: { Accept: 'application/json' } })
        if (!response.ok) return []
        const value = await response.json().catch(() => null)
        return Array.isArray(value?.items) ? value.items.filter((item: unknown) => item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string' && typeof (item as { name?: unknown }).name === 'string') as { id: string; name: string }[] : []
      }))
      setDocument(parsed); setSessions(sessionItems); setStories(storyPage.items); setWorkspaces(loadedWorkspaces); setLinkedResources(linkedByScene); setResources(new Map<string, string>(resourcePages.flat().map(item => [item.id, item.name] as const)))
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
          await sessionWorkspaceApi.createScene(chronicle.id, sessionId, {
            title: String(fields.title),
            purpose: typeof fields.purpose === 'string' ? fields.purpose : null,
            narrativePhase: typeof fields.narrativePhase === 'string' ? fields.narrativePhase : null,
            intensity: typeof fields.intensity === 'number' ? fields.intensity : null,
            narrativeContext: fields.narrativeContext && typeof fields.narrativeContext === 'object' ? Object.fromEntries(Object.entries(fields.narrativeContext).filter((entry): entry is [string, string] => typeof entry[1] === 'string')) as NonNullable<Parameters<typeof sessionWorkspaceApi.createScene>[2]['narrativeContext']> : null,
            completed: false,
          })
        } else if (proposal.operation === 'update_story_milestone' && proposal.target) {
          const story = stories.find(item => item.id === proposal.target?.id)
          const key = fields['milestone.key'] as ChronicleStoryMilestoneApiKey
          const milestone = story?.milestones.find(item => item.key === key)
          if (!milestone || milestone.revision !== proposal.expected?.revision) throw new Error('El hito cambió; vuelve a cargar y revisar esta propuesta.')
          await storyGateway.milestone(chronicle.id, proposal.target.id, key, {
            expectedRevision: milestone.revision,
            completed: typeof fields['milestone.completed'] === 'boolean' ? fields['milestone.completed'] : milestone.completed,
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
                {proposal.sourceRefs?.length ? <small>Referencias de origen: {proposal.sourceRefs.map(item => `${item.kind} · ${item.id}`).join(' / ')}</small> : null}
                {review.level === 'ready' && proposal.operation === 'create_scene' ? <details><summary>Campos propuestos</summary><dl>{proposal.changes.filter(change => change.field !== 'sessionId').map(change => <div key={change.field}><dt>{fieldLabels[change.field] ?? change.field}</dt><dd><pre>{valueLabel(change.value)}</pre></dd></div>)}</dl></details> : null}
              </li>
            })}
          </ul>
        </> : null}
      </div>
      <footer className="chronicle-ai-proposals__footer"><span>{selected.size ? `${selected.size} seleccionada(s)` : 'No se aplica nada automáticamente.'}</span><button type="button" disabled={applying || selected.size === 0} onClick={() => void applySelected()}>{applying ? 'Aplicando…' : `Aplicar ${selected.size || ''} propuesta${selected.size === 1 ? '' : 's'}`}</button></footer>
    </dialog>
  </>
}
