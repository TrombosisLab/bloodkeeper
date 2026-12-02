import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChronicleApiSnapshot } from '../types/chronicle-api.types.ts'
import { buildNarratorContext, buildNarratorJson, buildNarratorSharedContext, filterNarratorExportSources, NARRATOR_EXPORT_INSTRUCTIONS } from '../domain/chronicle-narrator-export.ts'
import type { NarratorExportSources } from '../domain/chronicle-narrator-export.ts'
import { loadNarratorExport, loadNarratorPlayerMechanics } from '../infrastructure/chronicle-narrator-export.api.ts'
import './chronicle-context-export.css'
import { ChronicleVisualPackage } from './ChronicleVisualPackage.tsx'

export function ChronicleNarratorExport({ chronicle, active = true }: { readonly chronicle: ChronicleApiSnapshot; readonly active?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const request = useRef<AbortController | null>(null)
  const playerMechanicsRequest = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [sources, setSources] = useState<NarratorExportSources | null>(null)
  const [selectedStoryIds, setSelectedStoryIds] = useState<ReadonlySet<string>>(new Set())
  const [selectedSessionIds, setSelectedSessionIds] = useState<ReadonlySet<string>>(new Set())
  const [includeRelatedResources, setIncludeRelatedResources] = useState(true)
  const [includeNpcMechanics, setIncludeNpcMechanics] = useState(true)
  const [includePlayerMechanics, setIncludePlayerMechanics] = useState(false)
  const [playerMechanicsLoading, setPlayerMechanicsLoading] = useState(false)
  const [playerMechanicsError, setPlayerMechanicsError] = useState('')
  const [error, setError] = useState('')
  const [instructions, setInstructions] = useState(true)
  const filteredSources = useMemo(() => sources ? filterNarratorExportSources(sources, { storyIds: selectedStoryIds, sessionIds: selectedSessionIds, includeRelatedResources }) : null, [sources, selectedStoryIds, selectedSessionIds, includeRelatedResources])
  const playerMechanicsReady = !includePlayerMechanics || Boolean(sources && sources.playerCharacters !== undefined && !playerMechanicsLoading)
  const document = useMemo(() => filteredSources && playerMechanicsReady ? buildNarratorContext(filteredSources, undefined, { includeNpcMechanics, includePlayerMechanics }) : '', [filteredSources, includeNpcMechanics, includePlayerMechanics, playerMechanicsReady])
  const jsonDocument = useMemo(() => filteredSources && playerMechanicsReady ? buildNarratorJson(filteredSources, new Date().toISOString(), { includeNpcMechanics, includePlayerMechanics }) : '', [filteredSources, includeNpcMechanics, includePlayerMechanics, playerMechanicsReady])
  const sharedDocument = useMemo(() => filteredSources ? buildNarratorSharedContext(filteredSources) : '', [filteredSources])
  function clear() {
    request.current?.abort()
    request.current = null
    playerMechanicsRequest.current?.abort()
    playerMechanicsRequest.current = null
    setBusy(false)
    setPlayerMechanicsLoading(false)
    setSources(null)
    setSelectedStoryIds(new Set())
    setSelectedSessionIds(new Set())
    setIncludeRelatedResources(true)
    setIncludeNpcMechanics(true)
    setIncludePlayerMechanics(false)
    setPlayerMechanicsError('')
    setError('')
  }
  useEffect(() => {
    dialog.current?.close(); clear()
    return () => { request.current?.abort(); request.current = null }
  }, [active, chronicle.id])

  async function generate() {
    request.current?.abort()
    playerMechanicsRequest.current?.abort()
    playerMechanicsRequest.current = null
    setIncludePlayerMechanics(false)
    setPlayerMechanicsLoading(false)
    setPlayerMechanicsError('')
    const controller = new AbortController()
    request.current = controller
    setBusy(true); setError(''); setSources(null)
    const timeout = window.setTimeout(() => controller.abort(), 60000)
    try {
      const sources = await loadNarratorExport(chronicle, controller.signal)
      if (request.current === controller) {
        setSources(sources)
        setSelectedStoryIds(new Set(sources.stories.map(story => story.id)))
        setSelectedSessionIds(new Set(sources.shared.sessions.map(session => session.id)))
      }
    } catch (cause) {
      if (request.current === controller) setError(controller.signal.aborted ? 'La consulta superó 60 segundos. Puedes reintentar; no se generó un archivo parcial.' : cause instanceof Error ? cause.message : 'No se pudo generar el contexto.')
    } finally {
      window.clearTimeout(timeout)
      if (request.current === controller) { request.current = null; setBusy(false) }
    }
  }
  async function enablePlayerMechanics() {
    if (!sources) return
    playerMechanicsRequest.current?.abort()
    const controller = new AbortController()
    playerMechanicsRequest.current = controller
    setIncludePlayerMechanics(true)
    setPlayerMechanicsLoading(true)
    setPlayerMechanicsError('')
    const timeout = window.setTimeout(() => controller.abort(), 60000)
    try {
      const characters = await loadNarratorPlayerMechanics(chronicle, sources.viewerUserId, controller.signal)
      if (playerMechanicsRequest.current === controller) setSources(current => current ? { ...current, playerCharacters: characters } : current)
    } catch (cause) {
      if (playerMechanicsRequest.current === controller) setPlayerMechanicsError(controller.signal.aborted ? 'La consulta de fichas superó 60 segundos o se canceló. No se generó una exportación parcial.' : cause instanceof Error ? cause.message : 'No se pudieron consultar las fichas mecánicas.')
    } finally {
      window.clearTimeout(timeout)
      if (playerMechanicsRequest.current === controller) { playerMechanicsRequest.current = null; setPlayerMechanicsLoading(false) }
    }
  }
  function disablePlayerMechanics() {
    playerMechanicsRequest.current?.abort()
    playerMechanicsRequest.current = null
    setPlayerMechanicsLoading(false)
    setPlayerMechanicsError('')
    setIncludePlayerMechanics(false)
    setSources(current => {
      if (!current) return current
      const { playerCharacters: _discarded, ...withoutPlayerMechanics } = current
      return withoutPlayerMechanics
    })
  }
  function open() {
    clear(); setInstructions(true)
    dialog.current?.showModal()
    void generate()
  }
  function download(format: 'md' | 'json' | 'shared') {
    const content = format === 'shared' ? sharedDocument : format === 'md' ? document + (instructions ? '\n\n' + NARRATOR_EXPORT_INSTRUCTIONS : '') : jsonDocument
    const extension = format === 'json' ? 'json' : 'md'
    const url = URL.createObjectURL(new Blob([content], { type: extension === 'md' ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8' }))
    const link = window.document.createElement('a')
    const name = chronicle.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 80) || 'cronica'
    link.href = url
    link.download = `${format === 'shared' ? 'COMPARTIBLE' : 'PRIVADO-narrador'}-${name}-${new Date().toISOString().slice(0, 10)}.${extension}`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const bytes = new TextEncoder().encode(document + (instructions ? '\n\n' + NARRATOR_EXPORT_INSTRUCTIONS : '')).byteLength
  return <>
    <button className="summary-inline-button" type="button" onClick={open}>Exportar contexto privado del narrador</button>
    <dialog ref={dialog} className="chronicle-context-export" aria-labelledby="chronicle-narrator-export-title" onClose={clear}>
      <header><div><small>PRIVADO · SOLO NARRADOR</small><h2 id="chronicle-narrator-export-title">Exportar contexto privado</h2></div><button type="button" onClick={() => dialog.current?.close()} aria-label="Cerrar exportación privada">Cerrar</button></header>
      <div className="chronicle-context-export__content">
        <p>Contexto compartido más historias y recursos privados, guiones, preparación de sesiones y escenas, movimientos del mundo, relojes y notas propias. Puedes descargar Markdown legible o JSON versionado. Sin imágenes ni mapas, y sin enviarlo a una IA.</p>
        <p className="chronicle-context-export__notice">CONTIENE SECRETOS. No compartir con jugadores. El guion es planificación, no acontecimientos realizados. Las capacidades mecánicas de PJ solo se consultan si las marcas expresamente y nunca entran en el archivo compartible. No se incluyen mapas privados, notas ajenas, detalles narrativos de ventajas ni adjuntos. No se envía a ninguna IA.</p>
        {busy ? <p role="status">Consultando fuentes autorizadas…</p> : null}
        {error ? <div role="alert"><p>{error}</p><button type="button" onClick={() => void generate()}>Reintentar</button></div> : null}
        {sources ? <details className="chronicle-context-export__filters" open>
          <summary>Elegir qué incluir</summary>
          <div className="chronicle-context-export__selection-actions">
            <button type="button" onClick={() => setSelectedStoryIds(new Set(sources.stories.map(story => story.id)))}>Todas las historias</button>
            <button type="button" onClick={() => setSelectedStoryIds(new Set())}>Ninguna historia</button>
            <button type="button" onClick={() => setSelectedSessionIds(new Set(sources.shared.sessions.map(session => session.id)))}>Todas las sesiones</button>
            <button type="button" onClick={() => setSelectedSessionIds(new Set())}>Ninguna sesión</button>
          </div>
          <fieldset><legend>Historias ({selectedStoryIds.size}/{sources.stories.length})</legend>
            {sources.stories.map(story => <label key={story.id}><input type="checkbox" checked={selectedStoryIds.has(story.id)} onChange={event => setSelectedStoryIds(current => { const next = new Set(current); if (event.target.checked) next.add(story.id); else next.delete(story.id); return next })} /> {story.title}</label>)}
            {sources.stories.length === 0 ? <p>No hay historias.</p> : null}
          </fieldset>
          <fieldset><legend>Sesiones ({selectedSessionIds.size}/{sources.shared.sessions.length})</legend>
            {sources.shared.sessions.map(session => <label key={session.id}><input type="checkbox" checked={selectedSessionIds.has(session.id)} onChange={event => setSelectedSessionIds(current => { const next = new Set(current); if (event.target.checked) next.add(session.id); else next.delete(session.id); return next })} /> {session.title || (session.sessionNumber === null ? 'Sesión sin título' : `Sesión ${session.sessionNumber}`)}</label>)}
            {sources.shared.sessions.length === 0 ? <p>No hay sesiones.</p> : null}
          </fieldset>
          <label className="chronicle-context-export__option"><input type="checkbox" checked={includeRelatedResources} onChange={event => setIncludeRelatedResources(event.target.checked)} /> Incluir fichas de recursos vinculados (no adjuntos)</label>
          <label className="chronicle-context-export__option"><input type="checkbox" checked={includeNpcMechanics} onChange={event => setIncludeNpcMechanics(event.target.checked)} /> Incluir capacidades mecánicas de PNJ</label>
          <label className="chronicle-context-export__option"><input type="checkbox" checked={includePlayerMechanics} onChange={event => { if (event.target.checked) void enablePlayerMechanics(); else disablePlayerMechanics() }} /> Incluir capacidades mecánicas de PJ activos (consulta privada opcional)</label>
          {playerMechanicsLoading ? <p role="status">Consultando fichas activas de esta crónica…</p> : null}
          {playerMechanicsError ? <div role="alert"><p>{playerMechanicsError}</p><button type="button" onClick={() => void enablePlayerMechanics()}>Reintentar consulta de PJ</button></div> : null}
          {includePlayerMechanics && sources.playerCharacters !== undefined && !playerMechanicsLoading ? <p role="status">Se incluirán {sources.playerCharacters.length} fichas mecánicas de PJ en los archivos privados. Nunca se añaden al Markdown compartible.</p> : null}
          <p>Los filtros de historias, sesiones y recursos afectan a los tres archivos de texto. Las fichas mecánicas de PJ son una inclusión independiente y solo aparecen en Markdown/JSON privados. Las relaciones a historias excluidas se omiten; al excluir fichas también se quitan sus UUID de las tarjetas del guion. El paquete visual es independiente.</p>
        </details> : null}
        {document ? <>
          <p>Vista previa · {(bytes / 1024).toFixed(1)} KiB · Markdown de texto</p>
          <pre tabIndex={0} aria-label="Vista previa del contexto">{document}</pre>
          <label className="chronicle-context-export__option"><input type="checkbox" checked={instructions} onChange={event => setInstructions(event.target.checked)} /> Incluir instrucciones para IA al final del archivo</label>
          <details><summary>Ver instrucciones para IA</summary><pre>{NARRATOR_EXPORT_INSTRUCTIONS}</pre></details>
          <details><summary>Vista previa del JSON versionado · {(new TextEncoder().encode(jsonDocument).byteLength / 1024).toFixed(1)} KiB</summary><pre>{jsonDocument}</pre></details>
          <details><summary>Vista previa del contexto compartible · no contiene el bloque privado</summary><p>Esta versión se construye solo con el DTO de contexto compartido, historias compartidas y notas de crónica. Aun así, revísala antes de entregarla a jugadores.</p><pre>{sharedDocument}</pre></details>
          <details><summary>Paquete visual privado (sin estos filtros)</summary><ChronicleVisualPackage chronicle={chronicle} scope="narrator" includeInstructions={instructions} /></details>
        </> : null}
      </div>
      <footer><span>Se genera en memoria, sin guardar archivos en el servidor.</span><button type="button" disabled={busy || !document} onClick={() => download('md')}>Descargar privado .md</button><button type="button" disabled={busy || !jsonDocument} onClick={() => download('json')}>Descargar privado .json</button><button type="button" disabled={busy || !sharedDocument} onClick={() => download('shared')}>Descargar compartible .md</button></footer>
    </dialog>
  </>
}
