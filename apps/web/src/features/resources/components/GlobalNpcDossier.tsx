import { useEffect, useMemo, useState } from 'react'
import { clanVisuals, resolveClanVisual } from '../../v5-visuals/v5-visual-catalog'
import { symbolicResourceFallback } from './resource-symbolic-fallback'
import { readNpcSkillScores } from '../domain/npc-skill-catalog.mjs'
import { readNpcDisciplineEntries, serializeNpcDisciplineEntries, synchronizeNpcBackgroundCompatibility } from '../domain/npc-dossier-mechanics.mjs'
import { NpcMechanicsEditor, NpcMechanicsSummary } from './NpcMechanicsEditor'
import './global-npc-dossier.css'

export type NpcResource = { readonly id: string; readonly name: string; readonly summary: string | null; readonly metadata: any }
type Scores = Partial<Record<string, number>>
const narrativeFields = [
  ['personality', 'Personalidad'], ['valuesPrinciples', 'Valores y principios'], ['knownInformation', 'Información que conoce'], ['falseBeliefs', 'Creencias equivocadas'], ['unknownInformation', 'Información que desconoce'],
  ['ambition', 'Ambición'], ['currentDesire', 'Deseo inmediato'], ['deeperMotivation', 'Motivación de fondo'], ['internalConflict', 'Conflicto interno'], ['interests', 'Intereses'], ['hiddenInterests', 'Intereses ocultos'], ['fears', 'Miedos'], ['loyalties', 'Lealtades'], ['personalLimits', 'Límites personales'], ['vulnerabilities', 'Vulnerabilidades'], ['currentPlan', 'Plan actual'], ['nextMove', 'Próximo movimiento'], ['actionConditions', 'Qué puede hacerle actuar'], ['threatResponse', 'Cómo responde a una amenaza'], ['speakingStyle', 'Forma de hablar'], ['mannerisms', 'Gestos y manías'], ['attitudeToPlayers', 'Actitud hacia los personajes'], ['canOffer', 'Qué puede ofrecer'], ['asksInReturn', 'Qué pide a cambio'],
] as const
type Narrative = Record<typeof narrativeFields[number][0], string>
type ListKey = 'traits' | 'allies' | 'rivals'
type ListDrafts = Record<ListKey, string>
export type Profile = {
  alias: string; clan: string; generation: string; sire: string; sect: string; title: string; territory: string; domain: string; faction: string
  influence: number; resources: number; traits: string[]; disciplines: string[]; disciplineDetails: { name: string; rating: number; powers: string[] }[]
  disciplineEntries: ReturnType<typeof readNpcDisciplineEntries>; nature: string | null; vampiricState: Record<string, unknown>
  skillSpecialties: Record<string, unknown>[]; advantages: Record<string, unknown>[]; rituals: Record<string, unknown>[]
  allies: string[]; rivals: string[]; history: string; attributes: Scores; skills: Scores; playerVisible: string[]; narrative: Narrative
}
const attributeGroups = {
  Físicos: ['Fuerza', 'Destreza', 'Resistencia'],
  Sociales: ['Carisma', 'Manipulación', 'Compostura'],
  Mentales: ['Inteligencia', 'Astucia', 'Resolución'],
}
const skillGroups = {
  Físicas: ['Atletismo', 'Pelea', 'Artesanía', 'Conducir', 'Armas de Fuego', 'Latrocinio', 'Armas Cuerpo a Cuerpo', 'Sigilo', 'Supervivencia'],
  Sociales: ['Trato con Animales', 'Etiqueta', 'Perspicacia', 'Intimidación', 'Liderazgo', 'Interpretación', 'Persuasión', 'Callejeo', 'Subterfugio'],
  Mentales: ['Academicismo', 'Consciencia', 'Finanzas', 'Investigación', 'Medicina', 'Ocultismo', 'Política', 'Ciencia', 'Tecnología'],
}
const attributes = Object.values(attributeGroups).flat()
const blankNarrative: Narrative = Object.fromEntries(narrativeFields.map(([key]) => [key, ''])) as Narrative
const blank: Profile = {
  alias: '', clan: '', generation: '', sire: '', sect: '', title: '', territory: '', domain: '', faction: '', influence: 0, resources: 0,
  traits: [], disciplines: [], disciplineDetails: [], disciplineEntries: [], nature: null, vampiricState: {}, skillSpecialties: [], advantages: [], rituals: [],
  allies: [], rivals: [], history: '', attributes: {}, skills: {},
  playerVisible: ['alias', 'clan', 'sect', 'title', 'territory', 'traits', 'attributes', 'skills', 'disciplines'], narrative: blankNarrative,
}
const simple: Array<[keyof Profile, string]> = [['alias', 'Alias'], ['clan', 'Clan'], ['generation', 'Generación'], ['sire', 'Sire'], ['sect', 'Secta o corte'], ['title', 'Título o posición'], ['territory', 'Territorio'], ['domain', 'Dominio'], ['faction', 'Facción']]
const lists: Array<[ListKey, string]> = [['traits', 'Rasgos'], ['allies', 'Aliados'], ['rivals', 'Rivales']]
const normalizeList = (items: string[]) => items.map(item => item.trim()).filter(Boolean)
const listDraftsFromProfile = (profile: Pick<Profile, ListKey>): ListDrafts => ({ traits: profile.traits.join(', '), allies: profile.allies.join(', '), rivals: profile.rivals.join(', ') })
function readScores(value: unknown, names: string[]): Scores {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
  return Object.fromEntries(names.flatMap(name => Number.isInteger(source[name]) ? [[name, Math.max(0, Math.min(10, Math.round(source[name] as number)))]] : []))
}
function read(resource: NpcResource): Profile {
  const value = synchronizeNpcBackgroundCompatibility((resource.metadata?.npcDossier ?? resource.metadata ?? {}) as Record<string, unknown>)
  const string = (key: string) => typeof value[key] === 'string' ? value[key] as string : ''
  const list = (key: string) => Array.isArray(value[key]) ? (value[key] as unknown[]).filter((item): item is string => typeof item === 'string') : []
  const rating = (key: string) => typeof value[key] === 'number' ? Math.min(10, Math.max(0, value[key] as number)) : 0
  const rawNarrative = value.narrative && typeof value.narrative === 'object' && !Array.isArray(value.narrative) ? value.narrative as Record<string, unknown> : {}
  const narrative = { ...blankNarrative, ...Object.fromEntries(narrativeFields.map(([key]) => [key, typeof rawNarrative[key] === 'string' ? rawNarrative[key] : ''])) }
  const disciplineEntries = readNpcDisciplineEntries(value)
  const vampiricState = value.vampiricState && typeof value.vampiricState === 'object' && !Array.isArray(value.vampiricState) ? value.vampiricState as Record<string, unknown> : {}
  const objectList = (key: string) => Array.isArray(value[key]) ? (value[key] as unknown[]).filter(item => item && typeof item === 'object' && !Array.isArray(item)) as Record<string, unknown>[] : []
  const advantages = objectList('advantages')
  const legacyDetails = Array.isArray(value.disciplineDetails) ? value.disciplineDetails.filter((item): item is { name: string; rating: number; powers: string[] } => Boolean(item && typeof item === 'object' && typeof (item as any).name === 'string' && Number.isInteger((item as any).rating) && Array.isArray((item as any).powers))) : []
  return {
    ...blank, alias: string('alias') || string('role'), clan: string('clan'), generation: string('generation'), sire: string('sire'), sect: string('sect'), title: string('title'), territory: string('territory'), domain: string('domain'), faction: string('faction'),
    influence: rating('influence'), resources: rating('resources'), traits: list('traits'), disciplines: disciplineEntries.map(item => item.name), disciplineDetails: legacyDetails, disciplineEntries,
    nature: typeof value.nature === 'string' ? value.nature : null, vampiricState, skillSpecialties: objectList('skillSpecialties'), advantages, rituals: objectList('rituals'),
    allies: list('allies'), rivals: list('rivals'), history: string('history') || string('secret'), attributes: readScores(value.attributes, attributes), skills: readNpcSkillScores(value.skills),
    playerVisible: Array.isArray(value.playerVisible) ? list('playerVisible') : blank.playerVisible, narrative,
  }
}
function Dots({ value }: { readonly value: number }) { return <span className="global-npc-dossier__dots" aria-label={`${value} de 10`}>{Array.from({ length: 10 }, (_, index) => index + 1).map(dot => <i key={dot} className={dot <= value ? 'is-on' : ''} />)}<span>{value}</span></span> }
function ScoreEditor({ title, groups, value, onChange }: { readonly title: string; readonly groups: Record<string, string[]>; readonly value: Scores; readonly onChange: (next: Scores) => void }) {
  function update(name: string, raw: string) {
    const next = { ...value }
    if (raw === '') delete next[name]
    else next[name] = Math.max(0, Math.min(10, Number(raw)))
    onChange(next)
  }
  return <section className="global-npc-dossier__score-editor"><h3>{title}</h3>{Object.entries(groups).map(([group, names]) => <div className="global-npc-dossier__score-group" key={group}><h4>{group}</h4>{names.map(name => <label key={name}><span>{name}</span><input type="number" min="0" max="10" value={value[name] ?? ''} onChange={event => update(name, event.target.value)} /></label>)}</div>)}</section>
}
function ScoreView({ title, groups, value, specialties = [] }: { readonly title: string; readonly groups: Record<string, string[]>; readonly value: Scores; readonly specialties?: Record<string, unknown>[] }) {
  return <article className="global-npc-dossier__scores"><h3>{title}</h3>{Object.entries(groups).map(([group, names]) => <div className="global-npc-dossier__score-group" key={group}><h4>{group}</h4>{names.map(name => {
    const notes = specialties.filter(item => item.skillKey === name && typeof item.name === 'string').map(item => item.name as string)
    const rating = value[name]
    return <p key={name}><span>{name}{notes.length ? <small> · Especialidad: {notes.join(', ')}</small> : null}</span>{typeof rating === 'number' && Number.isInteger(rating) ? <Dots value={rating} /> : <span>No definido</span>}</p>
  })}</div>)}</article>
}

export function GlobalNpcDossier({ resource, onClose, onSave }: { readonly resource: NpcResource; readonly onClose: () => void; readonly onSave: (profile: Profile) => Promise<void> }) {
  const [profile, setProfile] = useState(() => read(resource))
  const [savedProfile, setSavedProfile] = useState(() => read(resource))
  const [listDrafts, setListDrafts] = useState<ListDrafts>(() => listDraftsFromProfile(read(resource)))
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [portraitVersion, setPortraitVersion] = useState(Date.now())
  const [uploading, setUploading] = useState(false)
  useEffect(() => { const next = read(resource); setProfile(next); setSavedProfile(next); setListDrafts(listDraftsFromProfile(next)); setEditing(false); setError('') }, [resource.id])
  const visible = useMemo(() => new Set(profile.playerVisible), [profile.playerVisible])
  const field = (key: keyof Profile, value: Profile[keyof Profile]) => setProfile(current => ({ ...current, [key]: value }))
  const clanVisual = resolveClanVisual(profile.clan)
  const portraitUrl = `/api/library/resources/${resource.id}/image?v=${portraitVersion}`
  async function uploadPortrait(file: File) {
    setUploading(true); setError('')
    try { const response = await fetch(`/api/library/resources/${resource.id}/image`, { method: 'PUT', credentials: 'include', headers: { 'content-type': file.type }, body: file }); if (!response.ok) throw new Error(); setPortraitVersion(Date.now()) }
    catch { setError('No se pudo subir el retrato.') } finally { setUploading(false) }
  }
  async function save() {
    setSaving(true); setError('')
    try {
      const synchronized = serializeNpcDisciplineEntries(profile.disciplineEntries)
      const maxLegacyRating = (key: string) => profile.advantages.filter(item => item.definitionKey === key).reduce((max, item) => Math.max(max, Number.isInteger(item.rating) ? Number(item.rating) : 0), 0)
      const compatible = synchronizeNpcBackgroundCompatibility({ ...profile, ...synchronized }, 'advantages') as Profile
      const normalized = { ...compatible, influence: maxLegacyRating('influence'), resources: maxLegacyRating('resources'), traits: normalizeList(listDrafts.traits.split(',')), allies: normalizeList(listDrafts.allies.split(',')), rivals: normalizeList(listDrafts.rivals.split(',')) }
      await onSave(normalized); setProfile(normalized); setSavedProfile(normalized); setListDrafts(listDraftsFromProfile(normalized)); setEditing(false)
    } catch { setError('No se pudo guardar el dossier.') } finally { setSaving(false) }
  }
  function cancelEdit() {
    setProfile(savedProfile)
    setListDrafts(listDraftsFromProfile(savedProfile))
    setEditing(false)
    setError('')
  }
  const toggle = (key: string) => field('playerVisible', visible.has(key) ? profile.playerVisible.filter(item => item !== key) : [...profile.playerVisible, key])
  const narrativeEntries = narrativeFields.filter(([key]) => profile.narrative[key].trim())

  return <div className="global-npc-dossier__backdrop"><section className="global-npc-dossier" role="dialog" aria-modal="true" aria-label={`Dossier de ${resource.name}`}>
    <header><div className="global-npc-dossier__identity">{clanVisual?.symbol ? <img className="global-npc-dossier__clan-mark" src={clanVisual.symbol} alt="" /> : null}<img className="global-npc-dossier__portrait" src={portraitUrl} alt={`Retrato de ${resource.name}`} onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = symbolicResourceFallback('npc') }} /><div><small>DOSSIER DEL PNJ · RECURSO GLOBAL</small><h2>{resource.name}</h2><p>{profile.alias || 'Sin alias'} · {profile.clan || 'Naturaleza no especificada'}</p></div></div><div className="global-npc-dossier__actions"><button type="button" onClick={() => editing ? cancelEdit() : setEditing(true)}>{editing ? 'Cancelar edición' : 'Editar dossier'}</button><button type="button" onClick={onClose} aria-label="Cerrar">×</button></div></header>
    {error ? <p className="global-npc-dossier__error" role="alert">{error}</p> : null}
    {editing ? <>
      <div className="global-npc-dossier__editor"><h3>Información privada del Narrador</h3><p>Los campos sin datos se dejan sin definir. No se asignan mecánicas automáticamente.</p>
        <div className="global-npc-dossier__fields">{simple.map(([key, label]) => key === 'clan' ? <label key={key}><span>{label}</span><select value={profile.clan} onChange={event => field('clan', event.target.value)}><option value="">Sin clan / no indicado</option>{clanVisuals.map(clan => <option key={clan.key} value={clan.label}>{clan.label}</option>)}</select></label> : <label key={key}><span>{label}</span><input value={profile[key] as string} onChange={event => field(key, event.target.value)} /></label>)}
          <p className="is-wide">Influencia y Recursos se mantienen sincronizados con sus instancias en la lista de ventajas; se muestra como compatibilidad el mayor nivel.</p>
          {lists.map(([key, label]) => <label key={key}><span>{label} (separados por coma)</span><input value={listDrafts[key]} onChange={event => setListDrafts(current => ({ ...current, [key]: event.target.value }))} />{key === 'traits' ? null : null}</label>)}
          <label className="is-wide"><span>Historia privada</span><textarea rows={5} value={profile.history} onChange={event => field('history', event.target.value)} /></label>
        </div>
        <NpcMechanicsEditor value={profile} onChange={next => setProfile(current => {
          const merged = { ...current, ...next }
          return Object.hasOwn(next, 'advantages') ? synchronizeNpcBackgroundCompatibility(merged, 'advantages') as Profile : merged
        })} />
        <details className="global-npc-dossier__narrative-editor"><summary>Interpretación y secretos narrativos</summary>{narrativeFields.map(([key, label]) => <label key={key}>{label}<textarea rows={2} value={profile.narrative[key]} onChange={event => field('narrative', { ...profile.narrative, [key]: event.target.value })} /></label>)}</details>
        <label className="global-npc-dossier__portrait-upload"><span>Retrato del PNJ</span><input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={event => { const file = event.currentTarget.files?.[0]; if (file) void uploadPortrait(file) }} /><small>{uploading ? 'Subiendo…' : 'PNG, JPG o WEBP'}</small></label>
        <div className="global-npc-dossier__score-editors"><ScoreEditor title="Atributos" groups={attributeGroups} value={profile.attributes} onChange={next => field('attributes', next)} /><ScoreEditor title="Habilidades" groups={skillGroups} value={profile.skills} onChange={next => field('skills', next)} /></div>
      </div>
      <fieldset className="global-npc-dossier__visibility"><legend>Ficha reducida para jugadores</legend>{[...simple, ...lists, ['disciplines', 'Disciplinas'] as [keyof Profile, string], ['attributes', 'Atributos'] as [keyof Profile, string], ['skills', 'Habilidades'] as [keyof Profile, string]].map(([key, label]) => <label key={key}><input type="checkbox" checked={visible.has(key)} onChange={() => toggle(String(key))} />{label}</label>)}</fieldset>
      <button className="global-npc-dossier__save" type="button" disabled={saving} onClick={() => void save()}>{saving ? 'Guardando…' : 'Guardar dossier'}</button>
    </> : <div className="global-npc-dossier__content">
      <article><h3>Identidad</h3><dl><dt>Alias</dt><dd>{profile.alias || 'Sin registrar'}</dd><dt>Naturaleza</dt><dd>{profile.nature || 'No especificada'}</dd><dt>Clan</dt><dd className="global-npc-dossier__clan-value">{clanVisual?.symbol ? <img src={clanVisual.symbol} alt="" /> : null}{profile.clan || 'Sin registrar'}</dd><dt>Generación</dt><dd>{profile.generation || 'Sin registrar'}</dd><dt>Sire</dt><dd>{profile.sire || 'Sin registrar'}</dd></dl></article>
      <article><h3>Posición</h3><dl><dt>Secta o corte</dt><dd>{profile.sect || 'Sin registrar'}</dd><dt>Título</dt><dd>{profile.title || 'Sin registrar'}</dd><dt>Territorio</dt><dd>{profile.territory || 'Sin registrar'}</dd><dt>Dominio</dt><dd>{profile.domain || 'Sin registrar'}</dd><dt>Facción</dt><dd>{profile.faction || 'Sin registrar'}</dd></dl></article>
      <article><h3>Capacidad</h3><p>Influencia: <Dots value={profile.influence} /></p><p>Recursos: <Dots value={profile.resources} /></p></article><article className="is-wide"><h3>Historia privada</h3><p>{profile.history || resource.summary || 'Sin registrar'}</p></article>
      {visible.has('attributes') ? <ScoreView title="Atributos" groups={attributeGroups} value={profile.attributes} /> : null}{visible.has('skills') ? <ScoreView title="Habilidades" groups={skillGroups} value={profile.skills} specialties={profile.skillSpecialties} /> : null}
      <NpcMechanicsSummary dossier={profile} />
      <article className="global-npc-dossier__traits"><h3>Rasgos y disciplinas</h3><p>{profile.traits.join(' · ') || 'Sin registrar'}</p><p>{profile.disciplines.join(' · ') || 'Sin disciplinas registradas'}</p></article>
      <article className="global-npc-dossier__relations"><h3>Relaciones</h3><p><strong>Aliados:</strong> {profile.allies.join(' · ') || 'Sin registrar'}</p><p><strong>Rivales:</strong> {profile.rivals.join(' · ') || 'Sin registrar'}</p></article>
      <article className="is-wide"><h3>Interpretación privada</h3>{narrativeEntries.length ? narrativeEntries.map(([key, label]) => <p key={key}><strong>{label}:</strong> {profile.narrative[key]}</p>) : <p>Sin información narrativa registrada.</p>}</article>
    </div>}
  </section></div>
}
