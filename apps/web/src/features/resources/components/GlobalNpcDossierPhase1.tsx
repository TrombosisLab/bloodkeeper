import { useState } from 'react'
import { GlobalNpcDossier as ExistingDossier, type NpcResource, type Profile } from './GlobalNpcDossier'
import './global-npc-narrative.css'

const fields = [
  ['ambition', 'Ambición'], ['currentDesire', 'Deseo inmediato'], ['deeperMotivation', 'Motivación de fondo'], ['internalConflict', 'Conflicto interno'],
  ['interests', 'Intereses'], ['hiddenInterests', 'Intereses ocultos'], ['fears', 'Miedos'], ['loyalties', 'Lealtades'],
  ['personalLimits', 'Límites personales'], ['vulnerabilities', 'Vulnerabilidades'], ['currentPlan', 'Plan actual'], ['nextMove', 'Próximo movimiento'],
  ['actionConditions', 'Qué puede hacerle actuar'], ['threatResponse', 'Cómo responde a una amenaza'], ['speakingStyle', 'Forma de hablar'], ['mannerisms', 'Gestos y manías'],
  ['attitudeToPlayers', 'Actitud hacia los personajes'], ['canOffer', 'Qué puede ofrecer'], ['asksInReturn', 'Qué pide a cambio'],
] as const
const groups = [
  ['Motivación', fields.slice(0, 4)], ['Intereses y vínculos', fields.slice(4, 8)],
  ['Decisiones y reacción', fields.slice(8, 14)], ['En mesa', fields.slice(14)],
] as const
type Narrative = Record<(typeof fields)[number][0], string>
const blank: Narrative = Object.fromEntries(fields.map(([key]) => [key, ''])) as Narrative

export function GlobalNpcDossierPhase1({ resource, onClose, onSave }: { resource: NpcResource; onClose: () => void; onSave: (profile: Profile) => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [values, setValues] = useState<Narrative>(() => read(resource))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dossier = (resource.metadata?.npcDossier ?? resource.metadata ?? {}) as Record<string, unknown>

  async function save() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      // Preserve all existing dossier fields. These fields are intentionally not part of playerVisible.
      await onSave({ ...dossier, narrative: values } as Profile)
      setEditing(false)
    } catch {
      setError('No se pudieron guardar las motivaciones del PNJ.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <ExistingDossier resource={resource} onClose={onClose} onSave={onSave} />
    <button className="global-npc-narrative__open" type="button" onClick={() => setEditing(true)}>Motivaciones e intereses</button>
    {editing ? <div className="global-npc-narrative__backdrop">
      <section className="global-npc-narrative" role="dialog" aria-modal="true" aria-labelledby="global-npc-narrative-title">
        <header><div><small>SOLO NARRADOR · DOSSIER DEL PNJ</small><h2 id="global-npc-narrative-title">Motivaciones e intereses</h2><p>{resource.name}</p></div><button type="button" onClick={() => setEditing(false)} aria-label="Cerrar">×</button></header>
        <p className="global-npc-narrative__privacy">Información privada de dirección. Nunca se incluye en la ficha reducida para jugadores.</p>
        <div className="global-npc-narrative__fields">{groups.map(([group, groupFields]) => <section key={group}><h3>{group}</h3><div>{groupFields.map(([key, label]) => <label key={key}><span>{label}</span><textarea rows={3} maxLength={5000} value={values[key]} onChange={event => setValues(current => ({ ...current, [key]: event.target.value }))} /></label>)}</div></section>)}</div>
        {error && <p role="alert">{error}</p>}
        <footer><button type="button" disabled={busy} onClick={() => { setValues(read(resource)); setEditing(false) }}>Cancelar</button><button type="button" disabled={busy} onClick={() => void save()}>{busy ? 'Guardando…' : 'Guardar motivaciones'}</button></footer>
      </section>
    </div> : null}
  </>
}

export { GlobalNpcDossierPhase1 as GlobalNpcDossier }

function read(resource: NpcResource): Narrative {
  const data = (resource.metadata?.npcDossier ?? resource.metadata ?? {}) as Record<string, unknown>
  const current = data.narrative && typeof data.narrative === 'object' && !Array.isArray(data.narrative) ? data.narrative as Record<string, unknown> : {}
  return { ...blank, ...Object.fromEntries(fields.map(([key]) => [key, typeof current[key] === 'string' ? current[key] as string : ''])) }
}
