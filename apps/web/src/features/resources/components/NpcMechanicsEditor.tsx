import { useMemo, useState } from 'react'
import { characterAdvantageCatalog, characterDisciplineCatalog } from '@v5r/character-rules'
import { NPC_SKILLS } from '../domain/npc-skill-catalog.mjs'
import { deriveNpcTracks, readNpcDisciplineEditorEntries, readNpcDisciplineEntries } from '../domain/npc-dossier-mechanics.mjs'
import './npc-mechanics-editor.css'

type AnyRecord = Record<string, any>
const natureLabels: Record<string, string> = { human: 'Humano', ghoul: 'Ghoul', vampire: 'Vampiro', thin_blood: 'Sangre Débil', other: 'Otra naturaleza' }
const catalogAdvantages = characterAdvantageCatalog.definitions.filter(item => item.active)
const catalogDisciplines = characterDisciplineCatalog.disciplines.filter(item => item.active)
const advantageCategories = ['background', 'merit', 'flaw'] as const
const categoryLabels = { background: 'Trasfondo', merit: 'Mérito', flaw: 'Defecto' }
const list = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
const record = (value: unknown): AnyRecord => value && typeof value === 'object' && !Array.isArray(value) ? value as AnyRecord : {}
const num = (value: unknown, min = 0, max = 30) => Number.isInteger(value) ? Math.max(min, Math.min(max, Number(value))) : null
const lines = (value: string) => value.split('\n').map(item => item.trim()).filter(Boolean)

export function NpcMechanicsSummary({ dossier }: { readonly dossier: unknown }) {
  const data = record(dossier)
  const state = record(data.vampiricState)
  const tracks = deriveNpcTracks(data)
  const disciplines = readNpcDisciplineEntries(data)
  const specialties = Array.isArray(data.skillSpecialties) ? data.skillSpecialties : []
  const advantages = Array.isArray(data.advantages) ? data.advantages : []
  const rituals = Array.isArray(data.rituals) ? data.rituals : []
  return <section className="npc-mechanics-summary" aria-label="Mecánicas del PNJ">
    <h3>Ficha mecánica{data.nature ? ` · ${natureLabels[data.nature] ?? data.nature}` : ' · Naturaleza no especificada'}</h3>
    <div className="npc-mechanics-summary__grid">
      {data.nature === 'vampire' || data.nature === 'thin_blood' ? <p>Potencia de Sangre: {state.bloodPotency ?? 'No definida'} · Hambre: {state.hunger ?? 'No definido'} · Humanidad: {state.humanity ?? 'No definida'}</p> : data.nature === 'ghoul' ? <p>Humanidad: {state.humanity ?? 'No definida'} · Estado de ghoul conservado sin forzar Hambre ni Potencia de Sangre.</p> : <p>Humanidad: {state.humanity ?? 'No definida'}</p>}
      <p>Salud: {tracks.health.current ?? '—'} / {tracks.health.maximum ?? '—'} (superficial {tracks.health.superficialDamage}, agravado {tracks.health.aggravatedDamage})</p>
      <p>Fuerza de Voluntad: {tracks.willpower.current ?? '—'} / {tracks.willpower.maximum ?? '—'} (superficial {tracks.willpower.superficialDamage}, agravado {tracks.willpower.aggravatedDamage})</p>
      {list(state.clanBane).length ? <p>Prohibición de clan: {list(state.clanBane).join(' · ')}{state.clanBaneSeverity != null ? ` · Severidad ${state.clanBaneSeverity}` : ''}</p> : null}
      {list(state.feedingRestrictions).length ? <p>Restricciones de alimentación: {list(state.feedingRestrictions).join(' · ')}</p> : null}
      {list(state.compulsions).length ? <p>Compulsiones: {list(state.compulsions).join(' · ')}</p> : null}
      {specialties.length ? <p>Especialidades: {specialties.map((item: AnyRecord) => `${item.skillKey}: ${item.name}`).join(' · ')}</p> : null}
      {advantages.length ? <p>Ventajas: {advantages.map((item: AnyRecord) => `${item.name} ${item.rating ? `(${item.rating})` : ''}${item.specialization ? ` — ${item.specialization}` : ''}`).join(' · ')}</p> : null}
      {disciplines.length ? <p>Disciplinas: {disciplines.map(item => `${item.name}${item.rating !== null ? ` ${item.rating}` : ''}${item.powers.length ? `: ${item.powers.map(power => power.name).join(', ')}` : ''}`).join(' · ')}</p> : null}
      {rituals.length ? <p>Rituales y ceremonias: {rituals.map((item: AnyRecord) => `${item.name}${item.level != null ? ` · nivel ${item.level}` : ''}`).join(' · ')}</p> : null}
    </div>
  </section>
}

export function NpcMechanicsEditor({ value, onChange }: { readonly value: unknown; readonly onChange: (next: AnyRecord) => void }) {
  const dossier = record(value)
  const state = record(dossier.vampiricState)
  const tracks = deriveNpcTracks(dossier)
  const entries = readNpcDisciplineEditorEntries(dossier)
  const [newSpecialtySkill, setNewSpecialtySkill] = useState(NPC_SKILLS[0])
  const [newSpecialtyName, setNewSpecialtyName] = useState('')
  const [advantageCategory, setAdvantageCategory] = useState<(typeof advantageCategories)[number]>('background')
  const [ritualKind, setRitualKind] = useState('blood_sorcery_ritual')
  const [ritualKey, setRitualKey] = useState('')
  const [customRitual, setCustomRitual] = useState('')
  const advantageOptions = useMemo(() => catalogAdvantages.filter(item => item.category === advantageCategory), [advantageCategory])
  const ritualOptions = ritualKind === 'blood_sorcery_ritual' ? characterDisciplineCatalog.bloodSorceryRituals : ritualKind === 'oblivion_ceremony' ? characterDisciplineCatalog.oblivionCeremonies : ritualKind === 'thin_blood_formula' ? characterDisciplineCatalog.thinBloodAlchemyFormulas : []
  const set = (key: string, next: unknown) => onChange({ ...dossier, [key]: next })
  const setState = (key: string, next: unknown) => onChange({ ...dossier, vampiricState: { ...state, [key]: next } })
  const setTrack = (track: 'health' | 'willpower', key: string, next: unknown) => setState(track, { ...record(state[track]), [key]: next })
  const specialties: AnyRecord[] = Array.isArray(dossier.skillSpecialties) ? dossier.skillSpecialties : []
  const advantages: AnyRecord[] = Array.isArray(dossier.advantages) ? dossier.advantages : []
  const rituals: AnyRecord[] = Array.isArray(dossier.rituals) ? dossier.rituals : []
  const nature = typeof dossier.nature === 'string' ? dossier.nature : ''
  const vampireFields = nature === 'vampire' || nature === 'thin_blood'

  function updateDiscipline(index: number, patch: AnyRecord) { set('disciplineEntries', entries.map((item, i) => i === index ? { ...item, ...patch } : item)) }
  function updateAdvantage(index: number, patch: AnyRecord) { set('advantages', advantages.map((item, i) => i === index ? { ...item, ...patch } : item)) }
  function addAdvantage() {
    const definition = advantageOptions[0]
    set('advantages', [...advantages, { definitionKey: definition?.key ?? 'custom', category: advantageCategory, name: definition?.name ?? 'Nueva ventaja', rating: 1, details: '', specialization: '' }])
  }
  function addRitual() {
    const definition = ritualOptions.find(item => item.key === ritualKey)
    const name = definition?.name ?? customRitual.trim()
    if (!name) return
    set('rituals', [...rituals, { kind: ritualKind, ...(definition ? { key: definition.key } : {}), name, level: definition?.level ?? null, custom: !definition, notes: '' }])
    setRitualKey(''); setCustomRitual('')
  }
  function addPower(index: number, name: string) {
    const discipline = entries[index]
    const candidate = characterDisciplineCatalog.powers.find(power => power.disciplineKey === discipline.key && power.name.toLocaleLowerCase('es') === name.trim().toLocaleLowerCase('es'))
    if (!name.trim()) return
    const existing = discipline.powers ?? []
    if (existing.some(power => power.name.toLocaleLowerCase('es') === name.trim().toLocaleLowerCase('es'))) return
    updateDiscipline(index, { powers: [...existing, { ...(candidate ? { key: candidate.key } : {}), name: name.trim(), custom: !candidate, ...(candidate?.requirements?.amalgam ? { amalgam: `${candidate.requirements.amalgam.disciplineKey} ${candidate.requirements.amalgam.minimumLevel}` } : {}) }] })
  }

  return <section className="npc-mechanics-editor" aria-label="Mecánicas del PNJ">
    <h3>Naturaleza y estado</h3>
    <label>Naturaleza<select value={nature} onChange={event => set('nature', event.target.value || null)}><option value="">No especificada</option>{Object.entries(natureLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    <p className="npc-mechanics-editor__hint">Los campos ausentes permanecen sin definir; elegir naturaleza no rellena ni transforma valores existentes.</p>
    {vampireFields ? <div className="npc-mechanics-editor__grid">
      <NumberField label="Potencia de Sangre" value={state.bloodPotency} max={10} onChange={next => setState('bloodPotency', next)} />
      <NumberField label="Hambre" value={state.hunger} max={5} onChange={next => setState('hunger', next)} />
      <NumberField label="Humanidad" value={state.humanity} max={10} onChange={next => setState('humanity', next)} />
      <NumberField label="Manchas" value={state.stains} max={10} onChange={next => setState('stains', next)} />
    </div> : nature === 'ghoul' || nature === 'other' ? <div className="npc-mechanics-editor__grid"><NumberField label="Humanidad" value={state.humanity} max={10} onChange={next => setState('humanity', next)} /></div> : <div className="npc-mechanics-editor__grid"><NumberField label="Humanidad" value={state.humanity} max={10} onChange={next => setState('humanity', next)} /></div>}
    <div className="npc-mechanics-editor__tracks">
      <fieldset><legend>Salud · calculada con Resistencia + 3 salvo ajuste</legend><p>Máximo actual: {tracks.health.maximum ?? 'sin datos suficientes'}</p><NumberField label="Ajuste de máximo" value={record(state.health).maximumOverride} max={30} onChange={next => setTrack('health', 'maximumOverride', next)} /><NumberField label="Daño superficial" value={record(state.health).superficialDamage} max={30} onChange={next => setTrack('health', 'superficialDamage', next)} /><NumberField label="Daño agravado" value={record(state.health).aggravatedDamage} max={30} onChange={next => setTrack('health', 'aggravatedDamage', next)} /></fieldset>
      <fieldset><legend>Fuerza de Voluntad · calculada con Compostura + Resolución salvo ajuste</legend><p>Máximo actual: {tracks.willpower.maximum ?? 'sin datos suficientes'}</p><NumberField label="Ajuste de máximo" value={record(state.willpower).maximumOverride} max={30} onChange={next => setTrack('willpower', 'maximumOverride', next)} /><NumberField label="Daño superficial" value={record(state.willpower).superficialDamage} max={30} onChange={next => setTrack('willpower', 'superficialDamage', next)} /><NumberField label="Daño agravado" value={record(state.willpower).aggravatedDamage} max={30} onChange={next => setTrack('willpower', 'aggravatedDamage', next)} /></fieldset>
    </div>
    {vampireFields ? <div className="npc-mechanics-editor__grid">
      <label className="npc-mechanics-editor__wide">Prohibición de clan<textarea rows={2} value={list(state.clanBane).join('\n')} onChange={event => setState('clanBane', lines(event.target.value))} placeholder="Describe el efecto, una línea por aspecto" /></label>
      <NumberField label="Severidad" value={state.clanBaneSeverity} max={10} onChange={next => setState('clanBaneSeverity', next)} />
      <ListField label="Restricciones de alimentación" value={state.feedingRestrictions} onChange={next => setState('feedingRestrictions', next)} />
      <ListField label="Compulsiones" value={state.compulsions} onChange={next => setState('compulsions', next)} />
    </div> : null}

    <h3>Especialidades</h3>
    <div className="npc-mechanics-editor__add-row"><select aria-label="Habilidad de especialidad" value={newSpecialtySkill} onChange={event => setNewSpecialtySkill(event.target.value)}>{NPC_SKILLS.map(skill => <option key={skill}>{skill}</option>)}</select><input aria-label="Nombre de especialidad" value={newSpecialtyName} onChange={event => setNewSpecialtyName(event.target.value)} placeholder="p. ej., Interrogatorios"/><button type="button" onClick={() => { if (!newSpecialtyName.trim()) return; set('skillSpecialties', [...specialties, { skillKey: newSpecialtySkill, name: newSpecialtyName.trim() }]); setNewSpecialtyName('') }}>Añadir</button></div>
    {specialties.map((item, index) => <div className="npc-mechanics-editor__row" key={`${item.skillKey}-${index}`}><select aria-label={`Habilidad especialidad ${index + 1}`} value={item.skillKey} onChange={event => set('skillSpecialties', specialties.map((current, i) => i === index ? { ...current, skillKey: event.target.value } : current))}>{NPC_SKILLS.map(skill => <option key={skill}>{skill}</option>)}</select><input aria-label={`Especialidad ${index + 1}`} value={item.name} onChange={event => set('skillSpecialties', specialties.map((current, i) => i === index ? { ...current, name: event.target.value } : current))}/><button type="button" onClick={() => set('skillSpecialties', specialties.filter((_, i) => i !== index))}>Eliminar</button></div>)}

    <h3>Trasfondos, méritos y defectos</h3>
    <div className="npc-mechanics-editor__add-row"><select aria-label="Categoría de ventaja" value={advantageCategory} onChange={event => setAdvantageCategory(event.target.value as typeof advantageCategory)}>{advantageCategories.map(category => <option key={category} value={category}>{categoryLabels[category]}</option>)}</select><button type="button" onClick={addAdvantage}>Añadir desde catálogo</button><button type="button" onClick={() => set('advantages', [...advantages, { definitionKey: 'custom', category: advantageCategory, name: 'Nueva capacidad personalizada', rating: 1, details: '', specialization: '' }])}>Añadir personalizada</button></div>
    {advantages.map((item, index) => <fieldset className="npc-mechanics-editor__entry" key={`${item.definitionKey}-${index}`}><legend>{categoryLabels[item.category as keyof typeof categoryLabels] ?? 'Ventaja'} · {item.name}</legend><div className="npc-mechanics-editor__grid"><label>Categoría<select value={item.category} onChange={event => updateAdvantage(index, { category: event.target.value })}>{advantageCategories.map(category => <option key={category} value={category}>{categoryLabels[category]}</option>)}</select></label><label>Catálogo<select value={item.definitionKey === 'custom' ? '' : item.definitionKey} onChange={event => { const definition = catalogAdvantages.find(option => option.key === event.target.value); updateAdvantage(index, definition ? { definitionKey: definition.key, category: definition.category, name: definition.name } : { definitionKey: 'custom' }) }}><option value="">Personalizada</option>{catalogAdvantages.filter(option => option.category === item.category).map(option => <option key={option.key} value={option.key}>{option.name}</option>)}</select></label><label className="npc-mechanics-editor__wide">Nombre<input value={item.name} onChange={event => updateAdvantage(index, { name: event.target.value, ...(item.definitionKey === 'custom' ? {} : { definitionKey: 'custom' }) })}/></label><NumberField label="Puntuación (flexible para PNJ)" value={item.rating} max={10} onChange={next => updateAdvantage(index, { rating: next ?? 0 })}/><label>Especialización<input value={item.specialization ?? ''} onChange={event => updateAdvantage(index, { specialization: event.target.value })}/></label><label className="npc-mechanics-editor__wide">Detalles<textarea rows={2} value={item.details ?? ''} onChange={event => updateAdvantage(index, { details: event.target.value })}/></label></div><button type="button" onClick={() => set('advantages', advantages.filter((_, i) => i !== index))}>Eliminar instancia</button></fieldset>)}

    <h3>Disciplinas y poderes</h3>
    <p className="npc-mechanics-editor__hint">Esta es la lista canónica. La exportación conserva también los campos antiguos por compatibilidad; niveles desconocidos no se inventan.</p>
    <button type="button" onClick={() => set('disciplineEntries', [...entries, { name: '', rating: null, custom: true, powers: [] }])}>Añadir disciplina</button>
    {entries.map((entry, index) => <DisciplineEditor key={`${entry.name}-${index}`} entry={entry} index={index} onChange={patch => updateDiscipline(index, patch)} onRemove={() => set('disciplineEntries', entries.filter((_, i) => i !== index))} onAddPower={name => addPower(index, name)}/>)}

    <h3>Rituales, ceremonias y fórmulas</h3>
    <div className="npc-mechanics-editor__add-row"><select aria-label="Tipo de capacidad ritual" value={ritualKind} onChange={event => {setRitualKind(event.target.value);setRitualKey('')}}><option value="blood_sorcery_ritual">Ritual de Hechicería de Sangre</option><option value="oblivion_ceremony">Ceremonia de Olvido</option><option value="thin_blood_formula">Fórmula de Sangre Débil</option><option value="custom">Personalizada</option></select>{ritualKind === 'custom' ? <input aria-label="Nombre del ritual personalizado" value={customRitual} onChange={event => setCustomRitual(event.target.value)} placeholder="Nombre"/> : <select aria-label="Capacidad ritual catalogada" value={ritualKey} onChange={event => setRitualKey(event.target.value)}><option value="">Selecciona…</option>{ritualOptions.map(item => <option key={item.key} value={item.key}>{item.name} · nivel {item.level}</option>)}</select>}<button type="button" onClick={addRitual}>Añadir</button></div>
    {rituals.map((item, index) => <fieldset className="npc-mechanics-editor__entry" key={`${item.key ?? item.name}-${index}`}><legend>{item.name}</legend><div className="npc-mechanics-editor__grid"><label>Tipo<select value={item.kind} onChange={event => set('rituals', rituals.map((current, i) => i === index ? { ...current, kind: event.target.value, key: undefined, custom: true } : current))}><option value="blood_sorcery_ritual">Ritual de Hechicería de Sangre</option><option value="oblivion_ceremony">Ceremonia de Olvido</option><option value="thin_blood_formula">Fórmula de Sangre Débil</option><option value="custom">Personalizada</option></select></label><label className="npc-mechanics-editor__wide">Nombre<input value={item.name} onChange={event => set('rituals', rituals.map((current, i) => i === index ? { ...current, name: event.target.value, key: undefined, custom: true } : current))}/></label><NumberField label="Nivel" value={item.level} max={10} onChange={next => set('rituals', rituals.map((current, i) => i === index ? { ...current, level: next } : current))}/><label className="npc-mechanics-editor__wide">Notas<textarea rows={2} value={item.notes ?? ''} onChange={event => set('rituals', rituals.map((current, i) => i === index ? { ...current, notes: event.target.value } : current))}/></label></div><button type="button" onClick={() => set('rituals', rituals.filter((_, i) => i !== index))}>Eliminar</button></fieldset>)}
  </section>
}

function NumberField({ label, value, max, onChange }: { readonly label: string; readonly value: unknown; readonly max: number; readonly onChange: (next: number | null) => void }) {
  return <label>{label}<input type="number" min="0" max={max} value={num(value, 0, max) ?? ''} onChange={event => onChange(event.target.value === '' ? null : num(Number(event.target.value), 0, max))}/></label>
}
function ListField({ label, value, onChange }: { readonly label: string; readonly value: unknown; readonly onChange: (next: string[]) => void }) {
  return <label className="npc-mechanics-editor__wide">{label}<textarea rows={2} value={list(value).join('\n')} onChange={event => onChange(lines(event.target.value))}/></label>
}
function DisciplineEditor({ entry, index, onChange, onRemove, onAddPower }: { readonly entry: AnyRecord; readonly index: number; readonly onChange: (patch: AnyRecord) => void; readonly onRemove: () => void; readonly onAddPower: (name: string) => void }) {
  const [pendingPowerKey, setPendingPowerKey] = useState('')
  const [pendingCustomPower, setPendingCustomPower] = useState('')
  const selected = catalogDisciplines.find(item => item.key === entry.key)
  const powers = selected ? characterDisciplineCatalog.powers.filter(item => item.disciplineKey === selected.key) : []
  return <fieldset className="npc-mechanics-editor__entry"><legend>{entry.name || `Disciplina ${index + 1}`}</legend>
    <div className="npc-mechanics-editor__grid"><label>Disciplina de catálogo<select value={selected?.key ?? ''} onChange={event => { const next = catalogDisciplines.find(item => item.key === event.target.value); onChange(next ? { key: next.key, name: next.name, custom: false } : { key: undefined, custom: true }) }}><option value="">Personalizada / no vinculada</option>{catalogDisciplines.map(item => <option key={item.key} value={item.key}>{item.name}</option>)}</select></label><label>Nombre<input value={entry.name} list={`npc-discipline-names-${index}`} onChange={event => { const next = catalogDisciplines.find(item => item.name.toLocaleLowerCase('es') === event.target.value.trim().toLocaleLowerCase('es')); onChange({ name: event.target.value, ...(next ? { key: next.key, custom: false } : { key: undefined, custom: true }) }) }}/><datalist id={`npc-discipline-names-${index}`}>{catalogDisciplines.map(item => <option key={item.key} value={item.name}/>)}</datalist></label><NumberField label="Nivel (vacío si desconocido)" value={entry.rating} max={10} onChange={next => onChange({ rating: next === null ? null : Math.max(1, next) })}/></div>
    <div className="npc-mechanics-editor__add-row"><label>Poder del catálogo<select aria-label={`Poder de catálogo de ${entry.name || 'disciplina'}`} value={pendingPowerKey} onChange={event => setPendingPowerKey(event.target.value)} disabled={!selected}><option value="">Selecciona poder</option>{powers.map(item => <option key={item.key} value={item.key}>{item.name} · nivel {item.level}</option>)}</select></label><button type="button" disabled={!pendingPowerKey} onClick={() => { const power = powers.find(item => item.key === pendingPowerKey); if (power) onAddPower(power.name); setPendingPowerKey('') }}>Añadir poder catalogado</button><label>Poder personalizado<input aria-label={`Poder personalizado de ${entry.name || 'disciplina'}`} value={pendingCustomPower} onChange={event => setPendingCustomPower(event.target.value)} placeholder="Nombre del poder propio" /></label><button type="button" disabled={!pendingCustomPower.trim()} onClick={() => { onAddPower(pendingCustomPower); setPendingCustomPower('') }}>Añadir personalizado</button></div>
    {entry.powers.map((power: AnyRecord, powerIndex: number) => {
      const definition = !power.custom ? characterDisciplineCatalog.powers.find(item => item.key === power.key || (!power.key && item.disciplineKey === entry.key && item.name.toLocaleLowerCase('es') === String(power.name).toLocaleLowerCase('es'))) : undefined
      const amalgam = definition?.requirements?.amalgam
      return <div className="npc-mechanics-editor__power" key={`${power.key ?? power.name}-${powerIndex}`}><span><strong>{power.name}{power.custom ? ' · personalizado' : definition ? ` · nivel ${definition.level}` : ''}</strong>{definition?.summary ? <small>{definition.summary}</small> : null}{amalgam ? <small>Requisito de amalgama: {amalgam.disciplineKey} {amalgam.minimumLevel}.</small> : power.amalgam ? <small>Amalgama: {power.amalgam}</small> : null}</span><button type="button" onClick={() => onChange({ powers: entry.powers.filter((_: unknown, i: number) => i !== powerIndex) })}>Quitar</button></div>
    })}<button type="button" onClick={onRemove}>Eliminar disciplina</button></fieldset>
}
