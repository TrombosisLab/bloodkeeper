import { useEffect, useId, useRef, useState } from 'react'
import { detailRows, readSceneResource, type ResourceRecord } from './director-resource-reader.mjs'

type Props = {
  chronicleId: string
  resource: { id: string; name: string; kind: string }
  kindLabel: string
  onDismiss: () => void
}
const audiences = { narrator_only: 'Solo narrador', chronicle_participants: 'Todos los jugadores', selected_players: 'Jugadores seleccionados' }

export function DirectorResourceSheet({ chronicleId, resource, kindLabel, onDismiss }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const [data, setData] = useState<ResourceRecord | null>(null)
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  const [noImage, setNoImage] = useState(false)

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
    readSceneResource(chronicleId, resource, c.signal)
      .then(r => { if (!c.signal.aborted) setData(r) })
      .catch(e => { if (!c.signal.aborted) setError(e instanceof Error ? e.message : 'No se pudo consultar el recurso.') })
    return () => c.abort()
  }, [chronicleId, resource, attempt])

  const rows = detailRows(data?.metadata)
  return <dialog ref={dialog} className="director-reading-sheet" aria-labelledby={heading}
    onCancel={e => { e.preventDefault(); onDismiss() }}
    onClick={e => {
      if (e.target !== e.currentTarget) return
      const box = e.currentTarget.getBoundingClientRect()
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) onDismiss()
    }}>
    <header><div><small>{kindLabel} · Consulta en mesa</small><h2 id={heading}>{data?.name || resource.name}</h2></div>
      <button type="button" autoFocus onClick={onDismiss}>Volver a la escena</button></header>
    <div className="director-reading-scroll">
      {error ? <div role="alert"><p>{error}</p><button type="button" onClick={()=>retry(n=>n+1)}>Reintentar</button></div> :
        !data ? <p role="status">Cargando ficha…</p> : <>
          {!noImage && <img className="director-reading-image" src={'/api/chronicles/'+encodeURIComponent(chronicleId)+'/assets/'+(data.kind === 'npc' ? 'NPC' : data.kind === 'location' ? 'LOCATION' : 'RESOURCE')+'/'+encodeURIComponent(data.id)+'/image'} alt="" onError={()=>setNoImage(true)}/>}
          <section><h3>Descripción</h3><p>{data.summary || 'Todavía no hay descripción.'}</p></section>
          <section className="director-reading-private"><small>Solo narrador</small><h3>Notas privadas</h3>
            <p>{data.narratorNotes || 'Sin notas privadas.'}</p></section>
          {rows.length > 0 && <details><summary>Más datos de la ficha ({rows.length})</summary><dl>{rows.map(([key,value],i)=><div key={i}><dt>{key}</dt><dd>{value}</dd></div>)}</dl></details>}
          <p className="director-reading-visibility">Visibilidad del recurso: {audiences[data.visibility] || 'Sin especificar'}</p>
        </>}
    </div>
  </dialog>
}
