import { detailRows } from './director-resource-reader.mjs'
import { NpcMechanicsSummary } from '../../resources/components/NpcMechanicsEditor'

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
const known = new Set(['alias', 'role', 'clan', 'generation', 'sire', 'sect', 'title', 'territory', 'domain', 'faction', 'influence', 'resources', 'traits', 'disciplines', 'disciplineDetails', 'allies', 'rivals', 'history', 'secret', 'attributes', 'skills', 'playerVisible', 'narrative', 'nature', 'vampiricState', 'skillSpecialties', 'advantages', 'disciplineEntries', 'rituals'])
const record = (value: unknown): value is Record<string, any> => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const score = (values: Record<string, any>, name: string): number | string => Number.isInteger(values?.[name]) ? Math.max(0, Math.min(10, values[name])) : 'No definido'
const dots = (value: number | string): string => typeof value === 'number' ? '●'.repeat(value) + '○'.repeat(10 - value) : '—'

export function directorNpcUnknownRows(metadata: unknown) {
  const root = record(metadata) ? metadata : {}
  const dossier = record(root.npcDossier) ? root.npcDossier : root
  const remaining = Object.fromEntries(Object.entries(dossier).filter(([key]) => !known.has(key)))
  const extras = Object.fromEntries(Object.entries(root).filter(([key]) => key !== 'npcDossier'))
  if (Object.keys(remaining).length) extras.npcDossier = remaining
  return detailRows(extras)
}

export function DirectorNpcSheetSections({ metadata }: { readonly metadata: unknown }) {
  const root = record(metadata) ? metadata : {}
  const dossier = record(root.npcDossier) ? root.npcDossier : root
  const attributes = record(dossier.attributes) ? dossier.attributes : {}
  const skills = record(dossier.skills) ? dossier.skills : {}
  const specialties: Array<Record<string, any>> = Array.isArray(dossier.skillSpecialties) ? dossier.skillSpecialties : []
  const disciplines: Array<Record<string, any>> = Array.isArray(dossier.disciplineDetails) ? dossier.disciplineDetails : []
  return <>
    <section className="director-npc-identity"><h3>Identidad y posición</h3><p><strong>{dossier.alias || dossier.role || 'PNJ'}</strong>{dossier.clan ? ` · ${dossier.clan}` : ''}{dossier.generation ? ` · ${dossier.generation} generación` : ''}</p><p>{[dossier.title, dossier.sect, dossier.domain || dossier.territory].filter(value => typeof value === 'string' && value).join(' · ') || 'Sin cargo o dominio registrado'}</p><p>Influencia {dossier.influence ?? '—'} · Recursos {dossier.resources ?? '—'}</p></section>
    <NpcMechanicsSummary dossier={dossier} />
    <section aria-label="Atributos del PNJ"><h3>Atributos</h3><div className="director-npc-score-groups">{Object.entries(attributeGroups).map(([group, names]) => <div key={group}><h4>{group}</h4>{names.map(name => <p key={name}><span>{name}</span><b aria-label={`${score(attributes, name)} de 10`}>{dots(score(attributes, name))}</b></p>)}</div>)}</div></section>
    <details className="director-npc-skills"><summary>Habilidades · 27</summary><div className="director-npc-score-groups">{Object.entries(skillGroups).map(([group, names]) => <div key={group}><h4>{group}</h4>{names.map(name => { const notes = specialties.filter(item => item.skillKey === name && typeof item.name === 'string').map(item => item.name); return <p key={name}><span>{name}{notes.length ? <small> · {notes.join(', ')}</small> : null}</span><b aria-label={`${score(skills, name)} de 10`}>{dots(score(skills, name))}</b></p> })}</div>)}</div></details>
    <details><summary>Disciplinas, poderes y capacidades</summary>{disciplines.length ? disciplines.map((item, index) => <p key={`${item.name}-${index}`}><strong>{item.name} · {item.rating}/10</strong>{Array.isArray(item.powers) && item.powers.length ? ` — ${item.powers.join(' · ')}` : ''}</p>) : <p>{Array.isArray(dossier.disciplines) && dossier.disciplines.length ? dossier.disciplines.join(' · ') : 'Sin disciplinas registradas.'}</p>}<p>Rasgos: {Array.isArray(dossier.traits) && dossier.traits.length ? dossier.traits.join(' · ') : 'Sin rasgos registrados.'}</p></details>
    <details><summary>Historia y relaciones</summary><p>{dossier.history || dossier.secret || 'Sin historia registrada.'}</p><p>Aliados: {Array.isArray(dossier.allies) && dossier.allies.length ? dossier.allies.join(' · ') : '—'}</p><p>Rivales: {Array.isArray(dossier.rivals) && dossier.rivals.length ? dossier.rivals.join(' · ') : '—'}</p></details>
  </>
}
