import { useEffect, useMemo, useState } from 'react'

type ResourceKind = 'npc' | 'location' | 'organization' | 'artifact' | 'document'
type Resource = { id: string; kind: ResourceKind; name: string; summary: string | null; narratorNotes: string | null; metadata: unknown; status: string; bindings?: { visibility: Visibility; audiences: { userId: string }[] }[] }
type Instance = { id: string; state: 'IN_USE' | 'RELEASED' | 'PROMOTED'; resource: Resource }
type Slot = { id: string; kind: ResourceKind; label: string; instances: Instance[] }
type Session = { id: string; sessionNumber: number | null; title: string | null; scenes: { id: string; title: string; sortOrder: number }[] }
type Visibility = 'narrator_only' | 'chronicle_participants' | 'selected_players'
type Player = { userId: string; user: { displayName: string; username: string } }

const kinds: { id: ResourceKind; label: string }[] = [
  { id: 'npc', label: 'PNJ' }, { id: 'location', label: 'Localización' }, { id: 'organization', label: 'Organización' }, { id: 'artifact', label: 'Artefacto' }, { id: 'document', label: 'Documento' },
]
async function request<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(url, { method, credentials: 'include', headers: body === undefined ? undefined : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const value = await response.json().catch(() => null)
  if (!response.ok) throw new Error(value?.message || value?.code || 'No se pudo completar la operación.')
  return value as T
}

export function TemporaryResourcesPanel({ chronicleId }: { chronicleId: string }) {
  const base = '/api/chronicles/' + chronicleId + '/temporary-resource-slots'
  const [slots, setSlots] = useState<Slot[]>([])
  const [sessions, setSessions] = useState<Session[]>([])
  const [players, setPlayers] = useState<Player[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [slotKind, setSlotKind] = useState<ResourceKind>('npc')
  const [slotLabel, setSlotLabel] = useState('')
  const [name, setName] = useState('')
  const [summary, setSummary] = useState('')
  const [notes, setNotes] = useState('')
  const [metadata, setMetadata] = useState('{}')
  const [sessionIds, setSessionIds] = useState<string[]>([])
  const [sceneIds, setSceneIds] = useState<string[]>([])
  const [visibility, setVisibility] = useState<Visibility>('narrator_only')
  const [audienceUserIds, setAudienceUserIds] = useState<string[]>([])
  const [image, setImage] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const selected = slots.find(slot => slot.id === selectedId) ?? null
  const current = selected?.instances.find(instance => instance.state === 'IN_USE') ?? null
  const scenes = useMemo(() => sessions.filter(session => sessionIds.includes(session.id)).flatMap(session => session.scenes.map(scene => ({ ...scene, sessionTitle: session.title || ('Sesión ' + (session.sessionNumber ?? '')) }))), [sessions, sessionIds])

  async function load() {
    const [slotResponse, options] = await Promise.all([
      request<{ items: Slot[] }>(base), request<{ sessions: Session[]; players: Player[] }>(base + '/options'),
    ])
    setSlots(slotResponse.items); setSessions(options.sessions); setPlayers(options.players)
    setSelectedId(id => slotResponse.items.some(slot => slot.id === id) ? id : slotResponse.items[0]?.id ?? '')
  }
  useEffect(() => { void load().catch(error => setMessage(String(error.message))) }, [chronicleId])
  useEffect(() => {
    const instance = current?.resource
    setName(instance?.name ?? '')
    setSummary(instance?.summary ?? '')
    setNotes(instance?.narratorNotes ?? '')
    setMetadata(JSON.stringify(instance?.metadata ?? {}, null, 2))
    setVisibility(instance?.bindings?.[0]?.visibility ?? 'narrator_only')
    setAudienceUserIds(instance?.bindings?.[0]?.audiences.map(item => item.userId) ?? [])
    setImage(null); setSessionIds([]); setSceneIds([])
  }, [selectedId, current?.id])

  async function upload(resourceId: string) {
    if (!image) return
    const response = await fetch('/api/library/resources/' + resourceId + '/image', { method: 'PUT', credentials: 'include', headers: { 'content-type': image.type }, body: image })
    if (!response.ok) throw new Error('No se pudo guardar la imagen.')
  }
  async function saveInstance(event: React.FormEvent) {
    event.preventDefault(); if (!selected) return
    setBusy(true); setMessage('')
    try {
      const parsed = JSON.parse(metadata)
      if (current) {
        await request('/api/chronicles/' + chronicleId + '/resources/' + current.resource.id, 'PATCH', { name, summary, narratorNotes: notes, metadata: parsed, visibility, audienceUserIds })
        if (sessionIds.length || sceneIds.length) await request(base + '/' + selected.id + '/instances/' + current.id + '/attach', 'POST', { sessionIds, sceneIds })
        await upload(current.resource.id)
      } else {
        const result = await request<{ instance: { resource: Resource } }>(base + '/' + selected.id + '/instances', 'POST', { kind: selected.kind, name, summary, narratorNotes: notes, metadata: parsed, sessionIds, sceneIds, visibility, audienceUserIds })
        await upload(result.instance.resource.id)
      }
      await load(); setMessage('Identidad temporal guardada.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'No se pudo guardar.') }
    finally { setBusy(false) }
  }
  async function createSlot(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage('')
    try { const slot = await request<Slot>(base, 'POST', { kind: slotKind, label: slotLabel }); await load(); setSelectedId(slot.id); setSlotLabel('') }
    catch (error) { setMessage(error instanceof Error ? error.message : 'No se pudo crear el espacio.') }
    finally { setBusy(false) }
  }
  async function transition(action: 'release' | 'promote') {
    if (!selected || !current) return
    setBusy(true); setMessage('')
    try { await request(base + '/' + selected.id + '/instances/' + current.id + '/' + action, 'POST', {}); await load(); setMessage(action === 'release' ? 'Espacio liberado; el historial queda conservado.' : 'Recurso promovido a la biblioteca permanente.') }
    catch (error) { setMessage(error instanceof Error ? error.message : 'No se pudo completar la operación.') }
    finally { setBusy(false) }
  }
  async function duplicate() {
    if (!selected || !current) return
    setBusy(true); setMessage('')
    try {
      const copySlot = await request<Slot>(base, 'POST', { kind: selected.kind, label: selected.label + ' — copia' })
      const copy = await request<{ instance: { resource: Resource } }>(base + '/' + copySlot.id + '/instances', 'POST', { kind: selected.kind, name: current.resource.name + ' — copia', summary: current.resource.summary, narratorNotes: current.resource.narratorNotes, metadata: current.resource.metadata })
      const oldImage = await fetch('/api/library/resources/' + current.resource.id + '/image', { credentials: 'include' })
      if (oldImage.ok) {
        const blob = await oldImage.blob()
        const imageResponse = await fetch('/api/library/resources/' + copy.instance.resource.id + '/image', { method: 'PUT', credentials: 'include', headers: { 'content-type': blob.type }, body: blob })
        if (!imageResponse.ok) throw new Error('El duplicado se creó, pero no se pudo copiar su imagen.')
      }
      await load(); setSelectedId(copySlot.id); setMessage('Duplicado en un espacio nuevo; no comparte identidad con el original.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'No se pudo duplicar.') }
    finally { setBusy(false) }
  }

  return <section className="temporary-resources" aria-label="Recursos temporales reutilizables">
    <header><div><small>ESPACIOS REUTILIZABLES</small><h2>Recursos temporales</h2><p>Cada uso conserva su propia identidad, imagen y dosier en las sesiones históricas.</p></div></header>
    <form className="temporary-resources__new-slot" onSubmit={createSlot}>
      <label>Tipo<select value={slotKind} onChange={event => setSlotKind(event.target.value as ResourceKind)}>{kinds.map(kind => <option key={kind.id} value={kind.id}>{kind.label}</option>)}</select></label>
      <label>Nombre del espacio<input required maxLength={120} value={slotLabel} onChange={event => setSlotLabel(event.target.value)} placeholder="TEMP — PNJ humano 01" /></label>
      <button disabled={busy}>Crear espacio</button>
    </form>
    <div className="temporary-resources__layout">
      <nav aria-label="Espacios temporales">{slots.map(slot => <button key={slot.id} type="button" aria-pressed={selectedId === slot.id} onClick={() => setSelectedId(slot.id)}><strong>{slot.label}</strong><small>{kinds.find(kind => kind.id === slot.kind)?.label} · {slot.instances.find(item => item.state === 'IN_USE')?.resource.name ?? 'Disponible'}</small></button>)}{slots.length === 0 ? <p>Aún no hay espacios. Crea uno para empezar.</p> : null}</nav>
      <div className="temporary-resources__detail">{selected ? <>
        <h3>{selected.label}</h3>
        {current ? <p>En uso: <strong>{current.resource.name}</strong>. Los usos liberados permanecen en el historial.</p> : <p>Espacio disponible. Crear una identidad nueva no modifica usos anteriores.</p>}
        <form onSubmit={saveInstance}>
          <label>Nombre de la identidad<input required maxLength={160} value={name} onChange={event => setName(event.target.value)} /></label>
          <label>Descripción<textarea maxLength={5000} value={summary} onChange={event => setSummary(event.target.value)} /></label>
          <label>Notas privadas del Narrador<textarea maxLength={12000} value={notes} onChange={event => setNotes(event.target.value)} /></label>
          <label>Dosier, atributos y mecánicas (JSON)<textarea className="temporary-resources__metadata" spellCheck={false} value={metadata} onChange={event => setMetadata(event.target.value)} /></label>
          <label>Visibilidad<select value={visibility} onChange={event => setVisibility(event.target.value as Visibility)}><option value="narrator_only">Solo Narrador</option><option value="chronicle_participants">Participantes de la crónica</option><option value="selected_players">Jugadores elegidos</option></select></label>
          {visibility === 'selected_players' ? <label>Jugadores autorizados<select multiple value={audienceUserIds} onChange={event => setAudienceUserIds(Array.from(event.target.selectedOptions, option => option.value))}>{players.map(player => <option key={player.userId} value={player.userId}>{player.user.displayName} · @{player.user.username}</option>)}</select></label> : null}
          <label>{current ? 'Añadir a sesiones abiertas' : 'Sesiones abiertas'}<select multiple value={sessionIds} onChange={event => setSessionIds(Array.from(event.target.selectedOptions, option => option.value))}>{sessions.map(session => <option key={session.id} value={session.id}>{session.title || 'Sesión ' + (session.sessionNumber ?? '')}</option>)}</select></label>
          <label>{current ? 'Añadir a escenas' : 'Escenas'}<select multiple value={sceneIds} onChange={event => setSceneIds(Array.from(event.target.selectedOptions, option => option.value))}>{scenes.map(scene => <option key={scene.id} value={scene.id}>{scene.sessionTitle} · {scene.title}</option>)}</select></label>
          <label>Imagen<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setImage(event.target.files?.[0] ?? null)} /></label>
          <button disabled={busy}>{current ? 'Guardar cambios' : 'Crear identidad temporal'}</button>
        </form>
        {current ? <div className="temporary-resources__actions"><button type="button" disabled={busy} onClick={() => void transition('release')}>Liberar espacio</button><button type="button" disabled={busy} onClick={() => void transition('promote')}>Promover a permanente</button><button type="button" disabled={busy} onClick={() => void duplicate()}>Duplicar a otro espacio</button></div> : null}
        <h4>Usos anteriores</h4><ol>{selected.instances.filter(item => item.state !== 'IN_USE').map(item => <li key={item.id}>{item.resource.name} · {item.state === 'RELEASED' ? 'Liberado' : 'Permanente'}</li>)}</ol>
      </> : null}</div>
    </div>
    {message ? <p role="status">{message}</p> : null}
  </section>
}
