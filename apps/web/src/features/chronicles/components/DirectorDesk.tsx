import { useEffect, useRef, useState } from 'react'
import { sessionWorkspaceApi, type SessionWorkspaceScene } from '../infrastructure/chronicle-session-workspace.api.ts'
import './director-desk.css'
import { DirectorResourceSheet } from './DirectorResourceSheet'

const types = { npc: 'PNJ', location: 'Localización', artifact: 'Objeto', document: 'Documento', organization: 'Organización' }
const sceneDetails = [
  ['activationCondition', 'Condición de activación'], ['sensoryReferences', 'Referencias sensoriales'],
  ['interactiveElements', 'Elementos interactivos'], ['clueAvailability', 'Pistas disponibles'],
  ['suggestedRolls', 'Tiradas sugeridas'], ['successConsequences', 'Consecuencias del éxito'],
  ['failureConsequences', 'Consecuencias del fallo'], ['complications', 'Complicaciones'],
  ['alternativesAndTransitions', 'Alternativas y transiciones'],
] as const
type Kind = keyof typeof types
type Resource = { id: string; kind: Kind; name: string }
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
  const sceneIndex = scenes?.findIndex(item => item.id === id) ?? -1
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
    {scene && !adding ? <section className="director-scene" aria-labelledby="director-scene-title" aria-live="polite"><small>ESCENA {sceneIndex + 1} DE {scenes?.length ?? 0} · {scene.status === 'completed' ? 'REALIZADA' : 'PENDIENTE'}</small><h4 id="director-scene-title">{scene.title}</h4>{scene.purpose && <p>{scene.purpose}</p>}
      <nav className="director-scene-nav" aria-label="Navegación de escenas"><button type="button" disabled={sceneIndex <= 0} onClick={() => selectScene(scenes?.[sceneIndex - 1]?.id ?? '')}>← Anterior</button><button type="button" disabled={sceneIndex < 0 || sceneIndex >= (scenes?.length ?? 0) - 1} onClick={() => selectScene(scenes?.[sceneIndex + 1]?.id ?? '')}>Siguiente →</button></nav>
      {scene.narrativePhase && <p><strong>Fase narrativa:</strong> {scene.narrativePhase}</p>}{scene.intensity !== null && <p><strong>Intensidad:</strong> {scene.intensity}/5</p>}
      {scene.narrativeContext?.readAloud?.trim() && <section className="director-read-aloud" aria-labelledby="director-read-aloud-title"><h5 id="director-read-aloud-title">Texto para leer en voz alta</h5><blockquote>{scene.narrativeContext.readAloud}</blockquote><button type="button" onClick={() => void copyReadAloud()}>Copiar solo este texto</button></section>}
      {sceneDetails.map(([key, label]) => {
        const value = scene.narrativeContext?.[key]?.trim()
        return value ? <section className="director-scene-detail" key={key}><h5>{label}</h5><p>{value}</p></section> : null
      })}
      {editable && <button type="button" disabled={busy} onClick={() => void updateSceneStatus(scene)}>{scene.status === 'completed' ? 'Marcar como pendiente' : 'Marcar como realizada'}</button>}
      <SceneResources key={scene.id} chronicleId={chronicleId} url={'/api/chronicles/'+chronicleId+'/sessions/'+sessionId+'/workspace/scenes/'+scene.id+'/resources'} editable={editable} onBusy={setBusy}/>
    </section> : !adding && <p>Aún no hay escenas en esta sesión.</p>}</>}
  </section>
}
function SceneResources({ url, chronicleId, editable, onBusy }: { url: string; chronicleId:string; editable: boolean; onBusy:(busy:boolean)=>void }) {
  const [links, setLinks] = useState<Resource[] | null>(null)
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
    request<Resource[]>(url,{signal:c.signal}).then(items=>{if (!c.signal.aborted) setLinks(items)}).catch(()=>{if (!c.signal.aborted) setListError(true)})
    return ()=>c.abort()
  },[url,attempt])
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
      setLinks(prev=>[...(prev??[]).filter(x=>x.id!==item.id),item]);setMode(null);setName('');setNote('');search('')
      inform(item.name+' se ha añadido a la escena.')
      window.dispatchEvent(new CustomEvent('bk:scene-resource-attached',{detail:{chronicleId,kind:item.kind}}))
    } catch(e){fail(e instanceof Error ? e.message : 'No se pudo guardar.')}
    finally {lock.current=false;setBusy(false);onBusy(false)}
  }
  return <div className="director-resources">
    <h5>Recursos de esta escena</h5>
    {listError ? <p role="alert">No se pudieron leer los vínculos. <button onClick={()=>retry(n=>n+1)}>Reintentar</button></p> : links === null ? <p>Cargando recursos…</p> : links.length ? <ul className="director-reading-links">{links.map(r=><li key={r.id}><button type="button" aria-haspopup="dialog" onClick={()=>setOpened(r)}><span><small>{types[r.kind]}</small><strong>{r.name}</strong></span><span>Ver ficha ›</span></button></li>)}</ul> : <p>Sin recursos vinculados.</p>}
    {opened && <DirectorResourceSheet key={opened.id} chronicleId={chronicleId} resource={opened} kindLabel={types[opened.kind]} onDismiss={()=>setOpened(null)}/>}
    <div role="status">{message}</div>
    {editable && links && !mode && <button type="button" className="director-primary" onClick={()=>{setMode('existing');fail('');inform('')}}>＋ Añadir a la escena</button>}
    {editable && mode && <fieldset disabled={busy}><legend>Añadir a la escena</legend>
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
