import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { deriveNpcDicePool, deriveNpcTracks, readNpcDisciplineEditorEntries, readNpcDisciplineEntries, serializeNpcDisciplineEntries, synchronizeNpcBackgroundCompatibility } from '../src/features/resources/domain/npc-dossier-mechanics.mjs'
import { parseProposalDocument } from '../src/features/chronicles/domain/chronicle-ai-proposals.mjs'
import { NPC_SKILLS, readNpcSkillScores } from '../src/features/resources/domain/npc-skill-catalog.mjs'

const chronicleId = '00000000-0000-4000-8000-000000000001'
const npcId = '00000000-0000-4000-8000-000000000010'
const envelope = { schema: 'bloodkeeper.ai-proposals', schemaVersion: '1.5.0', chronicleId, sourceExport: { schema: 'bloodkeeper.ai-narrative-context', schemaVersion: '1.8.0', generatedAt: '2026-12-11T12:00:00.000Z' } }

test('cancelar edición restaura el último dossier guardado y no deja el borrador visible', async () => {
  const source = await readFile(new URL('../src/features/resources/components/GlobalNpcDossier.tsx', import.meta.url), 'utf8')
  assert.match(source, /function cancelEdit\(\)[\s\S]*setProfile\(savedProfile\)[\s\S]*setListDrafts\(listDraftsFromProfile\(savedProfile\)\)[\s\S]*setEditing\(false\)/)
  assert.match(source, /onClick=\{\(\) => editing \? cancelEdit\(\) : setEditing\(true\)\}/)
  assert.match(source, /await onSave\(normalized\); setProfile\(normalized\); setSavedProfile\(normalized\)/)
})

test('disciplines normalize legacy names/details without inventing level and synchronize compatibility views', () => {
  const entries = readNpcDisciplineEntries({ disciplines: ['Auspex', 'Ritual propio'], disciplineDetails: [{ name: 'Auspex', rating: 4, powers: ['Sentidos Agudizados'] }] })
  assert.deepEqual(entries, [
    { name: 'Auspex', rating: 4, custom: true, powers: [{ name: 'Sentidos Agudizados', custom: true }] },
    { name: 'Ritual propio', rating: null, custom: true, powers: [] },
  ])
  const serialized = serializeNpcDisciplineEntries(entries)
  assert.deepEqual(serialized.disciplines, ['Auspex', 'Ritual propio'])
  assert.deepEqual(serialized.disciplineDetails, [{ name: 'Auspex', rating: 4, powers: ['Sentidos Agudizados'] }])
})

test('legacy discipline labels with matching level do not duplicate structured disciplines', () => {
  const entries = readNpcDisciplineEntries({
    disciplineEntries: [{ key: 'celerity', name: 'Celeridad', rating: 4, custom: false, powers: [{ name: 'Reflejos Rápidos', custom: false }] }],
    disciplineDetails: [{ name: 'Celeridad 4', rating: 4, powers: ['Reflejos Rápidos'] }],
    disciplines: ['Celeridad 4', 'Ritual propio 2'],
  })
  assert.deepEqual(entries.map(({ name, rating, powers }) => ({ name, rating, powers: powers.map(power => power.name) })), [
    { name: 'Celeridad', rating: 4, powers: ['Reflejos Rápidos'] },
    { name: 'Ritual propio 2', rating: null, powers: [] },
  ])
})

test('editor preserves a blank discipline draft until it is named, while persistence omits it', () => {
  const dossier = { disciplineEntries: [
    { key: 'celerity', name: 'Celeridad', rating: 2, custom: false, powers: [] },
    { name: '', rating: null, custom: true, powers: [] },
  ] }
  const editorEntries = readNpcDisciplineEditorEntries(dossier)
  assert.equal(editorEntries.length, 2)
  assert.equal(editorEntries[1].name, '')
  assert.equal(readNpcDisciplineEntries(dossier).length, 1)
  assert.deepEqual(serializeNpcDisciplineEntries(editorEntries).disciplines, ['Celeridad'])
  assert.equal(readNpcDisciplineEditorEntries({ disciplineEntries: [{ ...editorEntries[1], name: 'Celeridad' }] })[0].name, 'Celeridad')
})

test('máximos de Salud y Fuerza de Voluntad se derivan de atributos salvo ajuste expreso y conservan daño', () => {
  const tracks = deriveNpcTracks({ attributes: { Resistencia: 4, Compostura: 3, Resolución: 4 }, vampiricState: { health: { superficialDamage: 2, aggravatedDamage: 1 }, willpower: { superficialDamage: 1 }, } })
  assert.deepEqual(tracks.health, { maximum: 7, superficialDamage: 2, aggravatedDamage: 1, current: 4 })
  assert.deepEqual(tracks.willpower, { maximum: 7, superficialDamage: 1, aggravatedDamage: 0, current: 6 })
  assert.equal(deriveNpcTracks({ attributes: {}, vampiricState: {} }).health.maximum, null)
  assert.equal(deriveNpcTracks({ attributes: { Resistencia: 4 }, vampiricState: { health: { maximumOverride: 10 } } }).health.maximum, 10)
})

test('reserve calculation reads current attribute, skill and explicit adjustment without applying specialty bonuses', () => {
  const attributes = { Destreza: 4 }
  const skills = { Sigilo: 3 }
  assert.equal(deriveNpcDicePool(attributes, skills, 'Destreza', 'Sigilo'), 7)
  assert.equal(deriveNpcDicePool(attributes, skills, 'Destreza', 'Sigilo', -2), 5)
  assert.equal(deriveNpcDicePool(attributes, skills, 'Destreza', '', 1), 5)
  assert.equal(deriveNpcDicePool({}, skills, 'Fuerza', 'Sigilo'), null)
  assert.equal(deriveNpcDicePool({ Destreza: 4 }, {}, 'Destreza', 'Sigilo'), null)
  assert.equal(deriveNpcDicePool({ Destreza: 0 }, { Sigilo: 0 }, 'Destreza', 'Sigilo'), 1)
  assert.equal(attributes.Destreza, 4)
  assert.equal(skills.Sigilo, 3)
})

test('PNJ admite puntuaciones flexibles superiores a cinco en edición, proyección y propuesta IA', async () => {
  assert.equal(readNpcSkillScores({ 'Armas de Fuego': 8 })['Armas de Fuego'], 8)
  assert.equal(readNpcSkillScores({ 'Armas de Fuego': 11 })['Armas de Fuego'], 10)
  assert.equal(NPC_SKILLS.length, 27)
  const changes = [
    { field: 'npcDossier.attributes', value: { Fuerza: 8 } },
    { field: 'npcDossier.skills', value: { 'Armas de Fuego': 9, Academicismo: 7 } },
  ]
  const proposal = { clientId: 'flexible-npc-scores', operation: 'update_npc', target: { kind: 'npc', id: npcId }, expected: { updatedAt: '2026-12-10T12:00:00.000Z', fields: changes.map(item => ({ field: item.field, value: null })) }, changes }
  assert.equal(parseProposalDocument(JSON.stringify({ ...envelope, proposals: [proposal] }), chronicleId).proposals[0].supported, true)
  const editor = await readFile(new URL('../src/features/resources/components/GlobalNpcDossier.tsx', import.meta.url), 'utf8')
  const roll = await readFile(new URL('../src/features/chronicles/components/DirectorNpcQuickRoll.tsx', import.meta.url), 'utf8')
  assert.match(editor, /max="10"/)
  assert.match(editor, /value=\{value\[name\] \?\? ''\}/)
  assert.match(editor, /delete next\[name\]/)
  assert.match(roll, /Number\(scores\[name\]\) <= 10/)
  assert.match(roll, /Reserva base manual/)
  assert.match(roll, /readNpcDisciplineEntries/)
  assert.throws(() => parseProposalDocument(JSON.stringify({ ...envelope, proposals: [{ ...proposal, changes: [{ field: 'npcDossier.skills', value: { 'Armas de Fuego': 11 } }] }] }), chronicleId), /puntuaciones de 0 a 10/)
})

test('una propuesta update_npc combina identidad y mecánicas con precondición de recurso', () => {
  const changes = [
    { field: 'name', value: 'Damián QA restaurado' },
    { field: 'npcDossier.nature', value: 'vampire' },
    { field: 'npcDossier.vampiricState', value: { bloodPotency: 3, hunger: 1, humanity: 6 } },
    { field: 'npcDossier.skillSpecialties', value: [{ skillKey: 'Investigación', name: 'Archivos municipales' }] },
    { field: 'npcDossier.advantages', value: [{ definitionKey: 'contacts', category: 'background', name: 'Contactos', rating: 2, specialization: 'Policía' }] },
    { field: 'npcDossier.disciplineEntries', value: [{ key: 'auspex', name: 'Auspex', rating: 4, custom: false, powers: [{ key: 'heightened-senses', name: 'Sentidos Agudizados', custom: false }] }] },
    { field: 'npcDossier.rituals', value: [{ kind: 'custom', name: 'Rito de la Aguja', custom: true }] },
  ]
  const proposal = { clientId: 'npc-joint-update', operation: 'update_npc', target: { kind: 'npc', id: npcId }, expected: { updatedAt: '2026-12-10T12:00:00.000Z', fields: changes.map(item => ({ field: item.field, value: null })) }, changes }
  const parsed = parseProposalDocument(JSON.stringify({ ...envelope, proposals: [proposal] }), chronicleId)
  assert.equal(parsed.proposals[0].supported, true)
  assert.throws(() => parseProposalDocument(JSON.stringify({ ...envelope, proposals: [{ ...proposal, expected: { ...proposal.expected, updatedAt: 'not-a-date' } }] }), chronicleId), /updatedAt/)
})

test('la UI conserva flujo canónico y evita hambre forzada a personas sin estado vampírico', async () => {
  const [editor, quickRoll, narratorExport, proposalDomain] = await Promise.all([
    readFile(new URL('../src/features/resources/components/NpcMechanicsEditor.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/features/chronicles/components/DirectorNpcQuickRoll.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/features/chronicles/domain/chronicle-narrator-export.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/features/chronicles/domain/chronicle-ai-proposals.mjs', import.meta.url), 'utf8'),
  ])
  assert.match(editor, /characterAdvantageCatalog/)
  assert.match(editor, /characterDisciplineCatalog/)
  assert.match(editor, /Poder del catálogo/)
  assert.match(editor, /definition\?\.summary/)
  assert.match(editor, /Requisito de amalgama/)
  assert.match(editor, /skillSpecialties/)
  assert.match(editor, /feedingRestrictions/)
  assert.match(quickRoll, /usesHunger = dossier\.nature === 'vampire' \|\| dossier\.nature === 'thin_blood'/)
  assert.match(quickRoll, /Especialidad aplicable \(no añade dados automáticamente\)/)
  assert.match(quickRoll, /<option value="contextual">Compartida con participantes<\/option>/)
  assert.match(narratorExport, /'skillSpecialties', 'advantages', 'disciplineEntries', 'rituals'/)
  assert.match(proposalDomain, /'npcDossier\.vampiricState'.*'npcDossier\.skillSpecialties'/)
})

test('la proyección de Influencia y Recursos conserva dossiers heredados y sincroniza ventajas canónicas', () => {
  const legacy = synchronizeNpcBackgroundCompatibility({ influence: 4, resources: 2, advantages: [] })
  assert.equal(legacy.influence, 4)
  assert.equal(legacy.resources, 2)
  assert.deepEqual(legacy.advantages.map(item => [item.definitionKey, item.rating]), [['influence', 4], ['resources', 2]])

  const conflicting = synchronizeNpcBackgroundCompatibility({ influence: 4, resources: 0, advantages: [
    { definitionKey: 'influence', category: 'background', name: 'Influencia local', rating: 2, specialization: 'Ayuntamiento' },
    { definitionKey: 'contacts', category: 'background', name: 'Contactos', rating: 3, specialization: 'Policía' },
  ] })
  assert.equal(conflicting.influence, 4)
  assert.deepEqual(conflicting.advantages.map(item => item.definitionKey), ['influence', 'contacts', 'influence'])
  assert.equal(conflicting.advantages[0].specialization, 'Ayuntamiento')
  assert.equal(conflicting.advantages[1].specialization, 'Policía')

  const edited = synchronizeNpcBackgroundCompatibility({ ...conflicting, advantages: conflicting.advantages.filter(item => item.definitionKey !== 'influence') }, 'advantages')
  assert.equal(edited.influence, 0)
  assert.equal(edited.resources, 0)
  assert.deepEqual(edited.advantages.map(item => item.definitionKey), ['contacts'])
})

test('una actualización IA escalar modifica una instancia única y bloquea la ambigüedad sin perder detalles', () => {
  const updated = synchronizeNpcBackgroundCompatibility({ influence: 4, resources: 0, advantages: [
    { definitionKey: 'influence', category: 'background', name: 'Influencia', rating: 2, specialization: 'Puerto', details: 'Control portuario' },
    { definitionKey: 'contacts', category: 'background', name: 'Contactos', rating: 3, specialization: 'Policía' },
  ] }, 'legacy', ['influence'])
  assert.equal(updated.influence, 4)
  assert.equal(updated.advantages[0].rating, 4)
  assert.equal(updated.advantages[0].specialization, 'Puerto')
  assert.equal(updated.advantages[0].details, 'Control portuario')
  assert.throws(() => synchronizeNpcBackgroundCompatibility({ influence: 1, advantages: [
    { definitionKey: 'influence', category: 'background', name: 'Influencia A', rating: 2 },
    { definitionKey: 'influence', category: 'background', name: 'Influencia B', rating: 3 },
  ] }, 'legacy', ['influence']), /varias instancias/)
})

test('la propuesta IA mantiene la compatibilidad de escrituras antiguas de Influencia', () => {
  const changes = [{ field: 'npcDossier.influence', value: 4 }]
  const proposal = { clientId: 'legacy-influence', operation: 'update_npc_mechanics', target: { kind: 'npc', id: npcId }, expected: { updatedAt: '2026-12-11T12:00:00.000Z', fields: [{ field: 'npcDossier.influence', value: 2 }] }, changes }
  assert.equal(parseProposalDocument(JSON.stringify({ ...envelope, proposals: [proposal] }), chronicleId).proposals[0].supported, true)
})
