import { useEffect, useState } from 'react'
import { DiceRollPanel } from '../../dice/components/DiceRollPanel'
import { useDiceReveal } from '../../dice/reveal/DiceReveal'
import { bloodkeeperReveal } from '../../dice/reveal/presentation.mjs'
import { deriveNpcDicePool, readNpcDisciplineEntries } from '../../resources/domain/npc-dossier-mechanics.mjs'
import { NPC_SKILLS, readNpcSkillScores } from '../../resources/domain/npc-skill-catalog.mjs'

const attributeNames = ['Fuerza', 'Destreza', 'Resistencia', 'Carisma', 'Manipulación', 'Compostura', 'Inteligencia', 'Astucia', 'Resolución']
type ScoreOption = { name: string; value: number }
function options(value: unknown, names: readonly string[]): ScoreOption[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return []
  const scores = value as Record<string, unknown>
  return names.flatMap(name => Number.isInteger(scores[name]) && Number(scores[name]) >= 0 && Number(scores[name]) <= 10 ? [{ name, value: Number(scores[name]) }] : [])
}
function dossierOf(metadata: unknown): Record<string, any> {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return {}
  const root = metadata as Record<string, any>
  return root.npcDossier && typeof root.npcDossier === 'object' && !Array.isArray(root.npcDossier) ? root.npcDossier : root
}

export function DirectorNpcQuickRoll({ chronicleId, sessionId, sceneId, npcId, npcName, metadata }: {
  readonly chronicleId: string; readonly sessionId: string; readonly sceneId: string; readonly npcId: string; readonly npcName: string; readonly metadata: unknown
}) {
  const dossier = dossierOf(metadata)
  const attributes = options(dossier.attributes, attributeNames)
  const skillScores = readNpcSkillScores(dossier.skills)
  const skills = options(skillScores, NPC_SKILLS)
  const specialties: Array<{ skillKey: string; name: string }> = Array.isArray(dossier.skillSpecialties) ? dossier.skillSpecialties.filter((item: any) => item && typeof item.skillKey === 'string' && typeof item.name === 'string') : []
  const disciplines = readNpcDisciplineEntries(dossier)
  const state = dossier.vampiricState && typeof dossier.vampiricState === 'object' ? dossier.vampiricState : {}
  const usesHunger = dossier.nature === 'vampire' || dossier.nature === 'thin_blood'
  const [attribute, setAttribute] = useState('')
  const [skill, setSkill] = useState('')
  const [specialty, setSpecialty] = useState('')
  const [discipline, setDiscipline] = useState('')
  const [poolKind, setPoolKind] = useState<'skill' | 'discipline'>('skill')
  const [manualPool, setManualPool] = useState('')
  const [hunger, setHunger] = useState(state.hunger == null ? '' : String(state.hunger))
  const [modifier, setModifier] = useState('0')
  const [difficulty, setDifficulty] = useState('')
  const [visibility, setVisibility] = useState<'private' | 'contextual'>('private')
  const [open, setOpen] = useState(false)
  useEffect(() => { setHunger(state.hunger == null ? '' : String(state.hunger)); setAttribute(''); setSkill(''); setSpecialty(''); setDiscipline(''); setPoolKind('skill'); setManualPool(''); setOpen(false) }, [npcId, sessionId, sceneId, state.hunger, dossier.nature])
  const selectedAttribute = attributes.find(item => item.name === attribute) ?? attributes[0]
  const selectedSkill = skills.find(item => item.name === skill)
  const selectedDiscipline = disciplines.find(item => item.name === discipline)
  const applicableSpecialties = specialties.filter(item => item.skillKey === skill)
  const selectedModifier = Number.isInteger(Number(modifier)) ? Number(modifier) : 0
  const secondaryKey = poolKind === 'discipline' ? selectedDiscipline?.name ?? '' : skill
  const secondaryScores = poolKind === 'discipline'
    ? selectedDiscipline && Number.isInteger(selectedDiscipline.rating) ? { [selectedDiscipline.name]: selectedDiscipline.rating as number } : {}
    : skillScores
  const derivedPool = deriveNpcDicePool(dossier.attributes, secondaryScores, selectedAttribute?.name ?? '', secondaryKey, selectedModifier)
  const manualBasePool = manualPool.trim() === '' ? null : Number(manualPool)
  const manualPoolValid = manualBasePool !== null && Number.isInteger(manualBasePool) && manualBasePool >= 1 && manualBasePool <= 30
  const manualCalculatedPool = manualPoolValid ? Math.max(1, Math.min(30, (manualBasePool ?? 0) + selectedModifier)) : null
  const pool = derivedPool ?? manualCalculatedPool
  const diceHunger = usesHunger && hunger !== '' ? Number(hunger) : 0
  const selectedSpecialty = applicableSpecialties.find(item => item.name === specialty)
  const description = [npcName, selectedAttribute?.name, poolKind === 'discipline' ? selectedDiscipline?.name : selectedSkill?.name, selectedSpecialty ? `Especialidad ${selectedSpecialty.name} (sin bonificador automático)` : '', poolKind === 'discipline' ? 'Reserva con disciplina' : '', manualPoolValid && derivedPool === null ? `Reserva base manual ${manualBasePool}` : '', selectedModifier ? `Ajuste ${selectedModifier > 0 ? '+' : ''}${selectedModifier}` : ''].filter(Boolean).join(' · ')
  const reveal = useDiceReveal(JSON.stringify([chronicleId, sessionId, sceneId, npcId]), 'director-npc-manual', open, () => setOpen(false))
  const canPrepare = pool !== null && (!usesHunger || (hunger !== '' && Number.isInteger(Number(hunger)) && Number(hunger) >= 0 && Number(hunger) <= 5))

  return <section className="director-npc-quick-roll" aria-label="Tirada rápida del PNJ">
    <h3>Tirada del PNJ</h3>
    {!attributes.length ? <p role="status">No hay atributos puntuados; indica la reserva manual para preparar una tirada.</p> : <label>Atributo<select value={selectedAttribute?.name ?? ''} onChange={event => setAttribute(event.target.value)}>{attributes.map(item => <option key={item.name} value={item.name}>{item.name} · {item.value}</option>)}</select></label>}
    {disciplines.length ? <label>Componente secundario<select value={poolKind} onChange={event => { setPoolKind(event.target.value as 'skill' | 'discipline'); setSpecialty('') }}><option value="skill">Habilidad</option><option value="discipline">Disciplina</option></select></label> : null}
    {poolKind === 'skill' ? <>
      <label>Habilidad (opcional)<select value={skill} onChange={event => { setSkill(event.target.value); setSpecialty('') }}><option value="">Sin habilidad</option>{skills.map(item => <option key={item.name} value={item.name}>{item.name} · {item.value}</option>)}</select></label>
      {applicableSpecialties.length ? <label>Especialidad aplicable (no añade dados automáticamente)<select value={specialty} onChange={event => setSpecialty(event.target.value)}><option value="">Sin especialidad</option>{applicableSpecialties.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label> : null}
    </> : disciplines.length ? <label>Disciplina<select value={discipline} onChange={event => setDiscipline(event.target.value)}><option value="">Selecciona disciplina</option>{disciplines.map(item => <option key={item.name} value={item.name}>{item.name}{item.rating !== null ? ` · ${item.rating}` : ' · nivel sin definir'}</option>)}</select></label> : null}
    {pool === null ? <label>Reserva base manual<input type="number" min="1" max="30" value={manualPool} onChange={event => setManualPool(event.target.value)} /></label> : null}
    {pool !== null ? <>
      {usesHunger ? <label>Hambre del PNJ<select required value={hunger} onChange={event => setHunger(event.target.value)}><option value="">Selecciona el Hambre</option>{[0, 1, 2, 3, 4, 5].map(value => <option key={value} value={value}>{value}</option>)}</select></label> : <p className="director-npc-quick-roll__nature">{dossier.nature === 'human' ? 'Humano: reserva normal, sin dados de Hambre.' : dossier.nature === 'ghoul' ? 'Ghoul: no se añaden dados de Hambre automáticamente.' : 'Naturaleza sin Hambre vampírica configurada; se usan dados normales.'}</p>}
      <label>Ajuste circunstancial de reserva<input type="number" min="-20" max="20" value={modifier} onChange={event => setModifier(event.target.value)} /></label>
      <label>Dificultad (opcional)<input type="number" min="1" max="10" value={difficulty} onChange={event => setDifficulty(event.target.value)} /></label>
      <label>Visibilidad<select value={visibility} onChange={event => setVisibility(event.target.value as 'private' | 'contextual')}><option value="private">Solo narrador</option><option value="contextual">Compartida con participantes</option></select></label>
    </> : <label>Ajuste circunstancial de reserva<input type="number" min="-20" max="20" value={modifier} onChange={event => setModifier(event.target.value)} /></label>}
    {pool !== null ? <><p>{pool} dados{usesHunger && hunger !== '' ? ` · ${diceHunger} de Hambre` : ''}. {poolKind === 'skill' ? 'La especialidad se identifica, sin bonificación automática.' : 'Se usa la puntuación de disciplina en lugar de una habilidad.'}</p>
      <button type="button" disabled={!canPrepare} onClick={() => setOpen(value => !value)}>{open ? 'Cerrar lanzador' : 'Preparar tirada'}</button>
      {open && canPrepare ? <DiceRollPanel mode="manual" manualTitle={`Tirada de ${npcName}`} manualSubtitle="La reserva usa los valores disponibles o la base manual que indiques; puedes revisarla antes de tirar." manualPreset={{ pool, hunger: diceHunger, ...(difficulty ? { difficulty: Number(difficulty) } : {}), description, visibility }} chronicleId={chronicleId} sessionId={sessionId} onReveal={result => reveal.present(bloodkeeperReveal('character', result))} /> : null}</> : <p role="status">Falta una puntuación seleccionada. No se convierte en cero: introduce una reserva manual para continuar.</p>}
    {reveal.overlay}
  </section>
}
