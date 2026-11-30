import { useState } from 'react'
import { createPortal } from 'react-dom'
import './global-organization-dossier.css'

const publicFields = [
  ['publicObjective', 'Objetivo público', 'Qué afirma perseguir la organización.'],
  ['ideologyPrinciples', 'Ideología y principios', 'Ideas que declara defender.'],
  ['publicLeadership', 'Liderazgo conocido', 'Responsables que el público identifica.'],
  ['areasOfInfluence', 'Áreas de influencia', 'Territorios o ámbitos conocidos.'],
] as const

const privateFields = [
  ['trueObjective', 'Objetivo real'], ['motivations', 'Motivaciones'], ['hiddenInterests', 'Intereses ocultos'],
  ['longTermAmbitions', 'Ambiciones a largo plazo'], ['currentPriorities', 'Prioridades actuales'],
  ['internalConflicts', 'Conflictos internos'], ['resourcesAndCapabilities', 'Recursos y capacidades'],
  ['operationsInProgress', 'Operaciones en curso'], ['perceivedThreats', 'Amenazas percibidas'],
  ['vulnerabilities', 'Vulnerabilidades'], ['nextMoves', 'Próximos movimientos'],
  ['projectedConsequences', 'Consecuencias previstas'],
] as const

type PublicKey = typeof publicFields[number][0]
type PrivateKey = typeof privateFields[number][0]
type Profile = { publicProfile: Record<PublicKey, string>; narrative: Record<PrivateKey, string>; sharedFields: PublicKey[] }
type Resource = { id: string; name: string; metadata?: Record<string, unknown> | null }
type Props = { resource: Resource; onClose: () => void; onSave: (profile: Profile) => Promise<void> }

function read(resource: Resource): Profile {
  const dossier = resource.metadata?.organizationDossier
  const value = dossier && typeof dossier === 'object' && !Array.isArray(dossier) ? dossier as Record<string, unknown> : {}
  const publicProfile = value.publicProfile && typeof value.publicProfile === 'object' && !Array.isArray(value.publicProfile) ? value.publicProfile as Record<string, unknown> : {}
  const narrative = value.narrative && typeof value.narrative === 'object' && !Array.isArray(value.narrative) ? value.narrative as Record<string, unknown> : {}
  return {
    publicProfile: Object.fromEntries(publicFields.map(([key]) => [key, typeof publicProfile[key] === 'string' ? publicProfile[key] : ''])) as Profile['publicProfile'],
    narrative: Object.fromEntries(privateFields.map(([key]) => [key, typeof narrative[key] === 'string' ? narrative[key] : ''])) as Profile['narrative'],
    sharedFields: Array.isArray(value.sharedFields) ? value.sharedFields.filter((key): key is PublicKey => publicFields.some(([candidate]) => candidate === key)) : [],
  }
}

export function GlobalOrganizationDossier({ resource, onClose, onSave }: Props) {
  const [profile, setProfile] = useState(() => read(resource))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    if (busy) return
    setBusy(true)
    setError('')
    try { await onSave(profile); onClose() }
    catch { setError('No se pudo guardar el dossier de la organización.') }
    finally { setBusy(false) }
  }

  return createPortal(<div className="global-organization-dossier__backdrop">
    <section className="global-organization-dossier" role="dialog" aria-modal="true" aria-labelledby="global-organization-dossier-title">
      <header><div><small>DOSSIER NARRATIVO · ORGANIZACIÓN</small><h2 id="global-organization-dossier-title">{resource.name}</h2><p>Todos los campos son opcionales. Los detalles estratégicos son solo para el Narrador.</p></div><button type="button" aria-label="Cerrar" onClick={onClose}>×</button></header>
      <details open className="global-organization-dossier__public">
        <summary>Identidad pública <span>Selecciona qué datos se comparten si el recurso es visible en la crónica.</span></summary>
        <div className="global-organization-dossier__fields">{publicFields.map(([key, label, hint]) => <label key={key}><span>{label}</span><small>{hint}</small><textarea rows={3} maxLength={5000} value={profile.publicProfile[key]} onChange={event => setProfile(current => ({ ...current, publicProfile: { ...current.publicProfile, [key]: event.target.value } }))} /><span className="global-organization-dossier__share"><input type="checkbox" checked={profile.sharedFields.includes(key)} onChange={event => setProfile(current => ({ ...current, sharedFields: event.target.checked ? [...current.sharedFields, key] : current.sharedFields.filter(field => field !== key) }))} /> Compartir este campo con los jugadores</span></label>)}</div>
      </details>
      <details className="global-organization-dossier__private">
        <summary>Inteligencia del Narrador <span>Privada · objetivos, estrategia y riesgos</span></summary>
        <div className="global-organization-dossier__fields">{privateFields.map(([key, label]) => <label key={key}><span>{label}</span><textarea rows={3} maxLength={5000} value={profile.narrative[key]} onChange={event => setProfile(current => ({ ...current, narrative: { ...current.narrative, [key]: event.target.value } }))} /></label>)}</div>
      </details>
      {error ? <p role="alert">{error}</p> : null}
      <footer><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button type="button" disabled={busy} onClick={() => void save()}>{busy ? 'Guardando…' : 'Guardar dossier'}</button></footer>
    </section>
  </div>, document.body)
}
