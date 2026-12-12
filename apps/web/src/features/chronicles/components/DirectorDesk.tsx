import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { sessionWorkspaceApi, type SessionWorkspaceScene } from '../infrastructure/chronicle-session-workspace.api.ts'
import { DiceRollPanel } from '../../dice/components/DiceRollPanel'
import { DiceHistoryPanel } from '../../dice/components/DiceHistoryPanel'
import { useDiceReveal } from '../../dice/reveal/DiceReveal'
import { bloodkeeperReveal } from '../../dice/reveal/presentation.mjs'
import './director-desk.css'
import { DirectorResourceSheet } from './DirectorResourceSheet'
import { parseSceneSuggestedRolls, type SceneRollSuggestion } from '../domain/scene-suggested-rolls.mjs'
import { resolveSceneDynamicRoll } from '../domain/scene-suggested-roll-resolver.mjs'
import { readSceneResource } from './director-resource-reader.mjs'
import { createChronicleCharacterReadGateways } from '../../character-sheet/infrastructure/chronicle-character-read.api'

const types = { npc: 'PNJ', location: 'Localización', artifact: 'Objeto', document: 'Documento', organization: 'Organización' }
type Kind = keyof typeof types
type Resource = { id: string; kind: Kind; name: string }
type SceneTab = 'direction' | 'read-aloud' | 'locations' | 'clues' | 'npcs' | 'rolls' | 'consequences' | 'resources'
const sceneTabs: readonly { id: SceneTab; label: string }[] = [
  { id: 'direction', label: 'Dirección' }, { id: 'read-aloud', label: 'Lectura en mesa' },
  { id: 'locations', label: 'Localizaciones' }, { id: 'clues', label: 'Pistas' },
  { id: 'npcs', label: 'PNJ' }, { id: 'rolls', label: 'Tiradas' },
  { id: 'consequences', label: 'Consecuencias' }, { id: 'resources', label: 'Recursos' },
]
const sceneTabLabels: Record<SceneTab, string> = Object.fromEntries(sceneTabs.map(tab => [tab.id, tab.label])) as Record<SceneTab, string>
async function request<T>(url: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { credentials: 'include', ...opts })
  const value = await res.json().catch(() => null)
  if (!res.ok || value === null) throw new Error(typeof value?.message === 'string' ? value.message : 'No se pudo completar la operación.')
  return value as T
}
type DeskProps = { chronicleId: string; sessionId: string; editable: boolean; onBack: () => void }
export function DirectorDesk({ chronicleId, sessionId, editable, onBack }: DeskProps) {
  const selectedStorageKey = `bk:director-scene:${chronicleId}:${sessionId}`
  const [scenes, setScenes] = useState<readonly SessionWorkspaceScene[] | null>(null)
  const [id, select] = useState('')
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [error, fail] = useState('')
  const [notice, inform] = useState('')
  const [attempt, retry] = useState(0)
  const [activeTab, setActiveTab] = useState<SceneTab>('direction')
  const [diceLauncherOpen, setDiceLauncherOpen] = useState(false)
  const [selectedRoll, setSelectedRoll] = useState<SceneRollSuggestion | null>(null)
  const [selectedPreset, setSelectedPreset] = useState<{ pool: number; hunger: number; difficulty?: number; description: string; visibility: 'private' | 'contextual' } | null>(null)
  const [rollLoadingId, setRollLoadingId] = useState<string | null>(null)
  const [rollError, setRollError] = useState('')
  const rollRequest = useRef(0)
  const rollController = useRef<AbortController | null>(null)
  const [diceHistoryReload, setDiceHistoryReload] = useState(0)
  const reveal = useDiceReveal(JSON.stringify([chronicleId, sessionId, id]), 'director-manual', diceLauncherOpen, () => setDiceLauncherOpen(false))
  const [resourceSummaries, setResourceSummaries] = useState<Record<string, readonly Resource[]>>({})
  const sceneDialog = useRef<HTMLDialogElement>(null)
  const dialogTrigger = useRef<HTMLElement | null>(null)
  const previousScroll = useRef<{ x: number; y: number } | null>(null)
  const sceneHeadingId = useId()
  const sceneTabPanelId = useId()
  function selectScene(sceneId: string) {
    select(sceneId)
    try { window.localStorage.setItem(selectedStorageKey, sceneId) } catch { /* La selección sigue siendo útil durante esta sesión. */ }
  }
  useEffect(() => {
    const controller = new AbortController()
    fail('')
    sessionWorkspaceApi.load(chronicleId, sessionId, controller.signal).then(({ scenes: items }) => {
      if (controller.signal.aborted) return
      setScenes(items)
      let saved = ''
      try { saved = window.localStorage.getItem(selectedStorageKey) ?? '' } catch { /* El almacenamiento local puede estar deshabilitado. */ }
      const selected = items.find(item => item.id === saved) ?? items.find(s => s.status === 'pending') ?? items[0]
      selectScene(selected?.id ?? '')
      setAdding(editable && items.length === 0)
    }).catch(() => { if (!controller.signal.aborted) fail('No se pudieron cargar las escenas.') })
    return () => controller.abort()
  }, [chronicleId, sessionId, editable, attempt])
  async function updateSceneStatus(current: SessionWorkspaceScene) {
    if (!editable || busy || lock.current) return
    lock.current = true; setBusy(true); fail(''); inform('')
    const completed = current.status !== 'completed'
    try {
      const updated = await sessionWorkspaceApi.updateScene(chronicleId, sessionId, current.id, current.revision, {
        title: current.title, purpose: current.purpose, narrativePhase: current.narrativePhase,
        intensity: current.intensity, narrativeContext: current.narrativeContext ?? null, completed,
      })
      setScenes(previous => (previous ?? []).map(item => item.id === updated.id ? updated : item))
      inform(completed ? 'Escena marcada como realizada.' : 'Escena marcada como pendiente.')
    } catch (reason) {
      if (reason instanceof Error && reason.message === 'SESSION_WORKSPACE_REVISION_CONFLICT') {
        try {
          const latest = await sessionWorkspaceApi.load(chronicleId, sessionId)
          setScenes(latest.scenes)
          selectScene(latest.scenes.some(item => item.id === current.id) ? current.id : (latest.scenes[0]?.id ?? ''))
          fail('La escena cambió en otra pestaña. Se recargó su estado; revisa antes de volver a modificarla.')
        } catch { fail('La escena cambió en otra pestaña y no se pudo recargar. Usa «Recargar escenas».') }
      } else fail('No se pudo guardar el estado de la escena. Revisa la conexión y vuelve a cargar antes de reintentar.')
    } finally { lock.current = false; setBusy(false) }
  }
  async function createScene() {
    if (!editable || busy || lock.current || !title.trim()) return
    lock.current = true; setBusy(true); fail('')
    try {
      const s = await sessionWorkspaceApi.createScene(chronicleId, sessionId, { title: title.trim(), purpose: null, narrativePhase: null, intensity: null, narrativeContext: null, completed: false })
      setScenes(prev => [...(prev ?? []), s]); selectScene(s.id); setAdding(false); setTitle('')
    } catch { fail('No se pudo confirmar la escena. Consulta la lista antes de volver a crearla.') }
    finally { lock.current = false; setBusy(false) }
  }
  const scene = scenes?.find(s => s.id === id)
  const suggestedRolls = parseSceneSuggestedRolls(scene?.narrativeContext?.suggestedRolls)
  useEffect(() => {
    rollRequest.current += 1
    rollController.current?.abort()
    rollController.current = null
    setSelectedRoll(null); setSelectedPreset(null); setRollLoadingId(null); setRollError(''); setDiceLauncherOpen(false)
  }, [chronicleId, sessionId, id])
  async function launchSuggestedRoll(roll: SceneRollSuggestion) {
    const requestId = ++rollRequest.current
    rollController.current?.abort()
    setSelectedRoll(roll); setSelectedPreset(null); setRollError(''); setDiceLauncherOpen(false)
    if (roll.mode === 'static') {
      setSelectedPreset({ pool: roll.pool, hunger: roll.hunger, ...(roll.difficulty === undefined ? {} : { difficulty: roll.difficulty }), description: roll.description ?? roll.title, visibility: roll.visibility })
      setDiceLauncherOpen(true)
      return
    }
    const controller = new AbortController()
    rollController.current = controller
    setRollLoadingId(roll.id)
    try {
      if (!scene) throw new Error('Selecciona una escena antes de preparar la tirada.')
      const actor = roll.actorKind === 'npc'
        ? await readSceneResource(chronicleId, scene.id, { id: roll.actorId, kind: 'npc' }, controller.signal)
        : await createChronicleCharacterReadGateways(chronicleId).character.load(roll.actorId)
      if (requestId !== rollRequest.current || controller.signal.aborted) return
      setSelectedPreset(resolveSceneDynamicRoll(roll, actor))
      setDiceLauncherOpen(true)
    } catch (reason) {
      if (requestId === rollRequest.current && !controller.signal.aborted) setRollError(reason instanceof Error ? reason.message : 'No se pudo leer la ficha actual.')
    } finally {
      if (requestId === rollRequest.current) setRollLoadingId(null)
    }
  }
  const sceneIndex = scenes?.findIndex(item => item.id === id) ?? -1
  const resourceUrl = scene ? `/api/chronicles/${chronicleId}/sessions/${sessionId}/workspace/scenes/${scene.id}/resources` : ''
  const onResourcesChange = useCallback((items: readonly Resource[]) => {
    setResourceSummaries(previous => ({ ...previous, [id]: items }))
  }, [id])
  function openSceneDialog(trigger: HTMLElement, initialTab: SceneTab = 'direction') {
    const node = sceneDialog.current
    if (!node || node.open) return
    dialogTrigger.current = trigger
    previousScroll.current = { x: window.scrollX, y: window.scrollY }
    setActiveTab(initialTab)
    node.showModal()
  }
  function restoreSceneDialogContext() {
    const trigger = dialogTrigger.current
    const scroll = previousScroll.current
    requestAnimationFrame(() => {
      if (trigger?.isConnected) trigger.focus({ preventScroll: true })
      if (scroll) window.scrollTo(scroll.x, scroll.y)
    })
  }
  function closeSceneDialog() { sceneDialog.current?.close() }
  function handleTabKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const current = sceneTabs.findIndex(tab => tab.id === activeTab)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? sceneTabs.length - 1 : (current + (event.key === 'ArrowRight' ? 1 : sceneTabs.length - 1)) % sceneTabs.length
    const tab = sceneTabs[next]
    setActiveTab(tab.id)
    sceneDialog.current?.querySelector<HTMLButtonElement>(`[data-scene-tab="${tab.id}"]`)?.focus()
  }
  async function copyReadAloud() {
    const text = scene?.narrativeContext?.readAloud?.trim()
    if (!text) return
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(text)
      inform('Texto para leer copiado.')
      fail('')
    } catch { fail('No se pudo copiar el texto para leer en voz alta.') }
  }
  return <section className="director-desk" aria-label="Mesa del narrador">
    <div className="director-bar"><div><small>SOLO NARRADOR</small><h3>Mesa de dirección</h3></div><button type="button" disabled={busy} onClick={onBack}>Volver a preparación</button></div>
    {error && <p role="alert">{error} <button disabled={busy} onClick={()=>retry(n=>n+1)}>Recargar escenas</button></p>}
    {!scenes && !error && <p role="status">Cargando escenas…</p>}
    <p className="director-progress" aria-live="polite">{scenes ? `Escenas realizadas: ${scenes.filter(item => item.status === 'completed').length} de ${scenes.length}` : ''}</p>
    <p role="status">{notice}</p>
    {scenes && <><div className="director-bar">
      {scenes.length > 0 && <label>Escena en tu mesa<select disabled={busy} value={id} onChange={e=>{selectScene(e.target.value);setAdding(false)}}>{scenes.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>}
      {editable && !adding && <button type="button" disabled={busy} onClick={()=>setAdding(true)}>＋ Nueva escena</button>}
    </div>
    {editable && adding && <form onSubmit={e=>{e.preventDefault();void createScene()}}>
      <label>Título de la nueva escena<input autoFocus required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Ej.: El almacén del puerto"/></label>
      <div className="director-actions"><button disabled={busy || !title.trim()}>Crear y abrir</button><button type="button" disabled={busy} onClick={()=>setAdding(false)}>Cancelar</button></div>
    </form>}
    {scene && !adding ? <section className="director-scene" aria-labelledby="director-scene-title">
      <div className="director-scene-heading"><div><small>ESCENA {sceneIndex + 1} DE {scenes?.length ?? 0} · {scene.status === 'completed' ? 'REALIZADA' : 'PENDIENTE'}</small><h4 id="director-scene-title">{scene.title}</h4>{scene.purpose && <p>{scene.purpose}</p>}</div>
        <div className="director-scene-actions"><button type="button" className="director-primary" onClick={event => openSceneDialog(event.currentTarget)}>Dirigir escena</button>{editable && <button type="button" disabled={busy} onClick={() => void updateSceneStatus(scene)}>{scene.status === 'completed' ? 'Marcar como pendiente' : 'Marcar como realizada'}</button>}</div>
      </div>
      <nav className="director-scene-nav" aria-label="Navegación de escenas"><button type="button" disabled={sceneIndex <= 0} onClick={() => selectScene(scenes?.[sceneIndex - 1]?.id ?? '')}>← Anterior</button><button type="button" disabled={sceneIndex < 0 || sceneIndex >= (scenes?.length ?? 0) - 1} onClick={() => selectScene(scenes?.[sceneIndex + 1]?.id ?? '')}>Siguiente →</button></nav>
      <div className="director-scene-resource-summary">{resourceSummaries[scene.id] ? <><span>{resourceSummaries[scene.id].length ? `${resourceSummaries[scene.id].length} recursos vinculados` : 'Sin recursos vinculados'}</span><button type="button" onClick={event => openSceneDialog(event.currentTarget, 'resources')}>Ver recursos</button></> : scene.resourceIds?.length ? <span>{scene.resourceIds.length} recursos vinculados</span> : <span>Recursos y detalle narrativo dentro de «Dirigir escena».</span>}</div>
      <dialog ref={sceneDialog} className="director-scene-dialog" aria-labelledby={sceneHeadingId} onClose={restoreSceneDialogContext}
        onClick={event => { if (event.target === event.currentTarget) { const box = event.currentTarget.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeSceneDialog() } }}>
        <header className="director-scene-dialog-header"><div><small>ESCENA {sceneIndex + 1} DE {scenes?.length ?? 0} · {scene.status === 'completed' ? 'REALIZADA' : 'PENDIENTE'}</small><h2 id={sceneHeadingId}>{scene.title}</h2>{scene.purpose && <p>{scene.purpose}</p>}</div><button type="button" aria-label="Cerrar dirección de escena" onClick={closeSceneDialog}>Cerrar</button></header>
        <div className="director-scene-tabs" role="tablist" aria-label="Apartados de la escena" onKeyDown={handleTabKey}>{sceneTabs.map(tab => <button key={tab.id} type="button" role="tab" data-scene-tab={tab.id} id={`${sceneTabPanelId}-tab-${tab.id}`} aria-selected={activeTab === tab.id} aria-controls={sceneTabPanelId} tabIndex={activeTab === tab.id ? 0 : -1} onClick={() => setActiveTab(tab.id)}>{tab.label}</button>)}</div>
        <div className="director-scene-dialog-scroll" role="tabpanel" id={sceneTabPanelId} aria-labelledby={`${sceneTabPanelId}-tab-${activeTab}`}>
          {activeTab === 'direction' && <section className="director-tab-content" aria-label="Dirección"><div className="director-scene-metrics">{scene.narrativePhase && <p><strong>Fase narrativa</strong><span>{scene.narrativePhase}</span></p>}{scene.intensity !== null && <p><strong>Intensidad</strong><span>{scene.intensity}/5</span></p>}</div><SceneField title="Condición de activación" value={scene.narrativeContext?.activationCondition}/><SceneField title="Referencias sensoriales" value={scene.narrativeContext?.sensoryReferences}/><SceneField title="Elementos interactivos" value={scene.narrativeContext?.interactiveElements}/><SceneField title="Alternativas y transiciones" value={scene.narrativeContext?.alternativesAndTransitions}/></section>}
          {activeTab === 'read-aloud' && <section className="director-tab-content" aria-label="Lectura en mesa"><div className="director-read-aloud"><small>LECTURA EN MESA · PARA LEER A LOS JUGADORES</small><h3>Texto de escena</h3>{scene.narrativeContext?.readAloud?.trim() ? <blockquote>{scene.narrativeContext.readAloud}</blockquote> : <p>No hay texto de lectura en mesa para esta escena.</p>}{scene.narrativeContext?.readAloud?.trim() && <button type="button" onClick={() => void copyReadAloud()}>Copiar solo este texto</button>}</div></section>}
          {activeTab === 'locations' && <section className="director-tab-content" aria-label="Localizaciones"><SceneResources key={scene.id} chronicleId={chronicleId} sceneId={scene.id} url={resourceUrl} editable={editable} onBusy={setBusy} onLinksChange={onResourcesChange} category="location" addEnabled={false}/></section>}
          {activeTab === 'clues' && <section className="director-tab-content" aria-label="Pistas"><SceneField title="Disponibilidad de pistas" value={scene.narrativeContext?.clueAvailability}/><SceneResources key={scene.id} chronicleId={chronicleId} sceneId={scene.id} url={resourceUrl} editable={editable} onBusy={setBusy} onLinksChange={onResourcesChange} category="clue" addEnabled={false}/></section>}
          {activeTab === 'npcs' && <section className="director-tab-content" aria-label="PNJ"><SceneResources key={scene.id} chronicleId={chronicleId} sceneId={scene.id} url={resourceUrl} editable={editable} onBusy={setBusy} onLinksChange={onResourcesChange} category="npc" addEnabled={false}/></section>}
          {activeTab === 'rolls' && <section className="director-tab-content" aria-label="Tiradas">{suggestedRolls.length ? <section className="director-roll-suggestions"><h3>Tiradas sugeridas</h3><ul>{suggestedRolls.map(roll => <li key={roll.id}><div><strong>{roll.title}</strong><span>{roll.mode === 'static' ? `${roll.pool} dados · Hambre ${roll.hunger}` : `Reserva dinámica${roll.reserveHint ? ` · orientativa ${roll.reserveHint}` : ''} · ${roll.actorKind === 'npc' ? 'PNJ' : 'PJ'}`}{roll.difficulty ? ' · Dificultad ' + roll.difficulty : ''}</span></div><button type="button" className="director-primary" disabled={rollLoadingId !== null} onClick={() => void launchSuggestedRoll(roll)}>{rollLoadingId === roll.id ? 'Leyendo ficha…' : 'Preparar tirada'}</button></li>)}</ul></section> : <SceneField title="Tiradas sugeridas" value={scene.narrativeContext?.suggestedRolls}/>}<p>Las tiradas se preparan y registran con el motor V5 existente. Las sugerencias antiguas en texto siguen disponibles como referencia.</p>{rollError ? <p role="alert">{rollError}</p> : null}<button type="button" className="director-primary" onClick={() => { rollRequest.current += 1; rollController.current?.abort(); setSelectedRoll(null); setSelectedPreset(null); setRollError(''); setDiceLauncherOpen(true) }}>Preparar tirada libre</button>{diceLauncherOpen ? <DiceRollPanel key={selectedRoll?.id ?? 'scene-free-roll'} mode="manual" manualTitle={selectedRoll?.title ?? 'Tirada de escena'} manualSubtitle="Revisa la reserva sugerida y conserva el control antes de lanzar." manualPreset={selectedPreset ?? { pool: 3, hunger: 0, description: scene.title }} chronicleId={chronicleId} sessionId={sessionId} onRollCompleted={() => setDiceHistoryReload(value => value + 1)} onReveal={result => reveal.present(bloodkeeperReveal('character', result))} /> : null}<div key={diceHistoryReload}><DiceHistoryPanel chronicleId={chronicleId} sessionId={sessionId} contextLabel="Historial de tiradas de la sesión" /></div>{reveal.overlay}</section>}
          {activeTab === 'consequences' && <section className="director-tab-content" aria-label="Consecuencias"><SceneField title="Consecuencias del éxito" value={scene.narrativeContext?.successConsequences}/><SceneField title="Consecuencias del fallo" value={scene.narrativeContext?.failureConsequences}/><SceneField title="Complicaciones" value={scene.narrativeContext?.complications}/></section>}
          {activeTab === 'resources' && <section className="director-tab-content" aria-label="Recursos"><SceneResources key={scene.id} chronicleId={chronicleId} sceneId={scene.id} url={resourceUrl} editable={editable} onBusy={setBusy} onLinksChange={onResourcesChange} category="all" addEnabled/></section>}
        </div>
        <footer className="director-scene-dialog-footer"><span>{sceneTabLabels[activeTab]}</span><button type="button" onClick={closeSceneDialog}>Volver a la escena</button></footer>
      </dialog>
    </section> : !adding && <p>Aún no hay escenas en esta sesión.</p>}</>}
  </section>
}
function SceneField({ title, value }: { title: string; value?: string | null }) {
  const text = value?.trim()
  return text ? <section className="director-scene-detail"><h3>{title}</h3><p>{text}</p></section> : <p className="director-field-empty"><strong>{title}:</strong> Sin información registrada.</p>
}
function SceneResources({ url, chronicleId, sceneId, editable, onBusy, onLinksChange, category, addEnabled }: { url: string; chronicleId:string; sceneId:string; editable: boolean; onBusy:(busy:boolean)=>void; onLinksChange:(items:readonly Resource[])=>void; category:'all'|'location'|'clue'|'npc'; addEnabled:boolean }) {
  const [links, setLinks] = useState<Resource[] | null>(null)
  const sessionId = new URL(url, window.location.origin).pathname.split('/sessions/')[1]?.split('/')[0] ?? ''
  const [opened, setOpened] = useState<Resource | null>(null)
  const [mode, setMode] = useState<'existing'|'new'|null>(null)
  const [kind, setKind] = useState<Kind>('npc')
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [query, search] = useState('')
  const [matches, setMatches] = useState<Resource[] | null>(null)
  const [listError, setListError] = useState(false)
  const [searchError, setSearchError] = useState(false)
  const [attempt, retry] = useState(0)
  const [message, inform] = useState('')
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  useEffect(() => {
    const c = new AbortController()
    setListError(false)
    request<Resource[]>(url,{signal:c.signal}).then(items=>{if (!c.signal.aborted) { setLinks(items); onLinksChange(items) }}).catch(()=>{if (!c.signal.aborted) setListError(true)})
    return ()=>c.abort()
  },[url,attempt,onLinksChange])
  useEffect(() => {
    if(mode!=='existing') return
    const c = new AbortController()
    setMatches(null); setSearchError(false)
    const timer = window.setTimeout(()=>{
      request<Resource[]>(url+'/catalog?'+new URLSearchParams({kind,q:query}),{signal:c.signal})
        .then(items=>{if(!c.signal.aborted)setMatches(items)}).catch(()=>{if(!c.signal.aborted)setSearchError(true)})
    },180)
    return ()=>{window.clearTimeout(timer);c.abort()}
  },[url,mode,kind,query,attempt])
  async function save(body: object) {
    if (!editable || lock.current || !links) return
    lock.current=true;setBusy(true);onBusy(true);fail('');inform('')
    try {
      const item=await request<Resource>(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
      const next=[...(links??[]).filter(x=>x.id!==item.id),item];setLinks(next);onLinksChange(next);setMode(null);setName('');setNote('');search('')
      inform(item.name+' se ha añadido a la escena.')
      window.dispatchEvent(new CustomEvent('bk:scene-resource-attached',{detail:{chronicleId,kind:item.kind}}))
    } catch(e){fail(e instanceof Error ? e.message : 'No se pudo guardar.')}
    finally {lock.current=false;setBusy(false);onBusy(false)}
  }
  const visibleLinks = (links ?? []).filter(resource => category === 'all' || (category === 'location' && resource.kind === 'location') || (category === 'npc' && resource.kind === 'npc') || (category === 'clue' && (resource.kind === 'artifact' || resource.kind === 'document')))
  const categoryEmpty = category === 'location' ? 'No hay localizaciones vinculadas.' : category === 'npc' ? 'No hay PNJ vinculados.' : category === 'clue' ? 'No hay pistas, documentos u objetos vinculados.' : 'Sin recursos vinculados.'
  return <div className="director-resources">
    {listError ? <p role="alert">No se pudieron leer los vínculos. <button onClick={()=>retry(n=>n+1)}>Reintentar</button></p> : links === null ? <p role="status">Cargando recursos…</p> : visibleLinks.length ? <ul className="director-reading-links">{visibleLinks.map(r=><li key={r.id}><button type="button" aria-haspopup="dialog" onClick={()=>setOpened(r)}><span><small>{types[r.kind]}</small><strong>{r.name}</strong></span><span>Ver ficha ›</span></button></li>)}</ul> : <p>{categoryEmpty}</p>}
    {opened && <DirectorResourceSheet key={opened.id} chronicleId={chronicleId} sessionId={sessionId} sceneId={sceneId} resource={opened} kindLabel={types[opened.kind]} onDismiss={()=>setOpened(null)}/>}
    <div role="status">{message}</div>
    {editable && addEnabled && links && !mode && <button type="button" className="director-primary" onClick={()=>{setMode('existing');fail('');inform('')}}>＋ Añadir a la escena</button>}
    {editable && addEnabled && mode && <fieldset disabled={busy}><legend>Añadir a la escena</legend>
      <div className="director-actions"><button type="button" aria-pressed={mode==='existing'} onClick={()=>{setMode('existing');fail('')}}>Existente</button><button type="button" aria-pressed={mode==='new'} onClick={()=>{setMode('new');setName(query);fail('')}}>Crear recurso</button></div>
      <label>Tipo<select value={kind} onChange={e=>setKind(e.target.value as Kind)}>{Object.entries(types).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select></label>
      {mode==='existing' ? <><label>Buscar en mi catálogo<input value={query} maxLength={160} onChange={e=>search(e.target.value)} placeholder="Nombre del recurso"/></label>
        {searchError ? <p role="alert">No se pudo buscar. <button onClick={()=>retry(n=>n+1)}>Reintentar</button></p> : !matches ? <p>Buscando…</p> : <><ul>{matches.map(r=><li key={r.id}><button type="button" disabled={links?.some(x=>x.id===r.id)} onClick={()=>void save({resourceId:r.id})}>{r.name} · {links?.some(x=>x.id===r.id)?'Ya añadido':'Añadir'}</button></li>)}</ul>{!matches.length && <p>No hay coincidencias. Puedes crear el recurso aquí mismo.</p>}{matches.length===25 && <p>Mostrando 25 resultados. Escribe para afinar.</p>}</>}
      </> : <form onSubmit={e=>{e.preventDefault();void save({kind,name,note})}}>
        <label>Nombre<input required maxLength={160} value={name} onChange={e=>setName(e.target.value)}/></label>
        <label>Nota privada (opcional)<textarea maxLength={2000} value={note} onChange={e=>setNote(e.target.value)}/></label>
        <p>Solo narrador. Podrás completar la ficha después en Recursos.</p><button className="director-primary" disabled={!name.trim()}>Crear y añadir</button>
      </form>}
      {error && <p role="alert">{error}</p>}<button type="button" onClick={()=>{setMode(null);fail('')}}>Cerrar</button>
    </fieldset>}
  </div>
}
