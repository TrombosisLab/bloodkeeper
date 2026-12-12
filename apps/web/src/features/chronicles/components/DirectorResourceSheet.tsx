import { useEffect, useId, useRef, useState } from 'react'
import { detailRows, readSceneResource, type ResourceRecord } from './director-resource-reader.mjs'
import { DirectorNpcSheetSections, directorNpcUnknownRows } from './DirectorNpcSheetSections'
import { DirectorNpcQuickRoll } from './DirectorNpcQuickRoll'

type Props = {
  chronicleId: string
  sceneId: string
  sessionId: string
  resource: { id: string; name: string; kind: string }
  kindLabel: string
  onDismiss: () => void
}
const audiences = { narrator_only: 'Solo narrador', chronicle_participants: 'Todos los jugadores', selected_players: 'Jugadores seleccionados' }
const narrativeKeys: Record<string, { dossier: string; fields: readonly string[] }> = {
  npc: { dossier: 'npcDossier', fields: ['personality','valuesPrinciples','knownInformation','falseBeliefs','unknownInformation','ambition','currentDesire','deeperMotivation','internalConflict','interests','hiddenInterests','fears','loyalties','personalLimits','vulnerabilities','currentPlan','nextMove','actionConditions','threatResponse','speakingStyle','mannerisms','attitudeToPlayers','canOffer','asksInReturn'] },
  organization: { dossier: 'organizationDossier', fields: ['trueObjective','motivations','hiddenInterests','longTermAmbitions','currentPriorities','internalConflicts','resourcesAndCapabilities','operationsInProgress','perceivedThreats','vulnerabilities','nextMoves','projectedConsequences'] },
  location: { dossier: 'locationDossier', fields: ['trueHistory','atmosphere','sensoryDetails','currentSituation','inhabitants','hiddenAreas','threats','clues','security','nextMoves'] },
  artifact: { dossier: 'artifactDossier', fields: ['trueOrigin','history','powers','activationConditions','costsAndRisks','limitations','hiddenProperties','nextMoves'] },
  document: { dossier: 'documentDossier', fields: ['trueAuthor','authenticity','alterations','hiddenMeaning','revealedInformation','whoKnows','risks','nextMoves'] },
}
function narrativeRows(kind: string, metadata: unknown): ReturnType<typeof detailRows> {
  const config = narrativeKeys[kind]
  const source = metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata as Record<string, unknown> : {}
  const dossier = source[config?.dossier]
  const narrative = dossier && typeof dossier === 'object' && !Array.isArray(dossier) ? (dossier as Record<string, unknown>).narrative : null
  if (!config || !narrative || typeof narrative !== 'object' || Array.isArray(narrative)) return []
  const onlyNarrative = Object.fromEntries(config.fields.filter(field => Object.hasOwn(narrative, field)).map(field => [field, (narrative as Record<string, unknown>)[field]]))
  return detailRows(onlyNarrative)
}

export function DirectorResourceSheet({ chronicleId, sceneId, sessionId, resource, kindLabel, onDismiss }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const [data, setData] = useState<ResourceRecord | null>(null)
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  const [noImage, setNoImage] = useState(false)
  const [view, setView] = useState<'sheet' | 'interpretation'>('sheet')

  useEffect(() => {
    const node = dialog.current
    const trigger = document.activeElement
    node?.showModal()
    return () => {
      node?.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({preventScroll:true})
    }
  }, [])
  useEffect(() => {
    const c = new AbortController()
    setData(null); setError(''); setNoImage(false)
    readSceneResource(chronicleId, sceneId, resource, c.signal)
      .then(r => { if (!c.signal.aborted) setData(r) })
      .catch(e => { if (!c.signal.aborted) setError(e instanceof Error ? e.message : 'No se pudo consultar el recurso.') })
    return () => c.abort()
  }, [chronicleId, sceneId, resource, attempt])

  const rows = resource.kind === 'npc' ? directorNpcUnknownRows(data?.metadata) : detailRows(data?.metadata)
  const interpretation = narrativeRows(resource.kind, data?.metadata)
  return <dialog ref={dialog} className="director-reading-sheet" aria-labelledby={heading}
    onCancel={e => { e.preventDefault(); onDismiss() }}
    onClick={e => {
      if (e.target !== e.currentTarget) return
      const box = e.currentTarget.getBoundingClientRect()
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) onDismiss()
    }}>
    <header><div><small>{kindLabel} · Consulta en mesa</small><h2 id={heading}>{data?.name || resource.name}</h2></div>
      <button type="button" autoFocus onClick={onDismiss}>Volver a la escena</button></header>
    <nav className="director-reading-tabs" aria-label="Vista del recurso">
      <button type="button" aria-pressed={view === 'sheet'} onClick={() => setView('sheet')}>Ver ficha</button>
      <button type="button" aria-pressed={view === 'interpretation'} onClick={() => setView('interpretation')}>Interpretación</button>
    </nav>
    <div className="director-reading-scroll">
      {error ? <div role="alert"><p>{error}</p><button type="button" onClick={()=>retry(n=>n+1)}>Reintentar</button></div> :
        !data ? <p role="status">Cargando ficha…</p> : view === 'interpretation' ? <>
          {resource.kind === 'npc' ? <>
            <section><h3>Descripción</h3><p>{data.summary || 'Todavía no hay descripción.'}</p></section>
            <section className="director-reading-private"><small>Solo narrador</small><h3>Notas privadas</h3>
              <p>{data.narratorNotes || 'Sin notas privadas.'}</p></section>
          </> : null}
          <section aria-label="Interpretación narrativa">
            <h3>Interpretación narrativa</h3>
            {interpretation.length ? <dl>{interpretation.map(([key,value],i)=><div key={i}><dt>{key}</dt><dd>{value}</dd></div>)}</dl> : <p>Sin información narrativa registrada para este recurso.</p>}
          </section>
        </> : <>
          {!noImage && <img className="director-reading-image" src={'/api/chronicles/'+encodeURIComponent(chronicleId)+'/assets/'+(data.kind === 'npc' ? 'NPC' : data.kind === 'location' ? 'LOCATION' : 'RESOURCE')+'/'+encodeURIComponent(data.id)+'/image'} alt="" onError={()=>setNoImage(true)}/>}
          {resource.kind === 'npc' ? <DirectorNpcSheetSections metadata={data?.metadata} /> : null}
          {resource.kind !== 'npc' ? <>
            <section><h3>Descripción</h3><p>{data.summary || 'Todavía no hay descripción.'}</p></section>
            <section className="director-reading-private"><small>Solo narrador</small><h3>Notas privadas</h3><p>{data.narratorNotes || 'Sin notas privadas.'}</p></section>
          </> : null}
          {rows.length > 0 && <details><summary>Más datos de la ficha ({rows.length})</summary><dl>{rows.map(([key,value],i)=><div key={i}><dt>{key}</dt><dd>{value}</dd></div>)}</dl></details>}
            {resource.kind === 'npc' && data ? <DirectorNpcQuickRoll chronicleId={chronicleId} sessionId={sessionId} sceneId={sceneId} npcId={resource.id} npcName={data.name} metadata={data.metadata}/> : null}
          <p className="director-reading-visibility">Visibilidad del recurso: {audiences[data.visibility] || 'Sin especificar'}</p>
        </>}
    </div>
  </dialog>
}
