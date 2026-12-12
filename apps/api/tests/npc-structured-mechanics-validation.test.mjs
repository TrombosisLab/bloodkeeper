import assert from 'node:assert/strict'
import test from 'node:test'
import { validateLibraryResourceMetadata } from '../dist/chronicles/presentation/npc-narrative-validation.js'

const dossier = {
  nature: 'vampire',
  vampiricState: {
    bloodPotency: 3, hunger: 1, humanity: 6, stains: 0,
    health: { maximumOverride: null, superficialDamage: 2, aggravatedDamage: 1 },
    willpower: { superficialDamage: 1, aggravatedDamage: 0 },
    clanBane: ['La luz del sol revela su sombra'], clanBaneSeverity: 2,
    feedingRestrictions: ['Solo sangre de quienes mienten'], compulsions: ['Controlar la conversación'],
  },
  skillSpecialties: [{ skillKey: 'Investigación', name: 'Archivos municipales' }, { skillKey: 'Investigación', name: 'Registros eclesiásticos' }],
  advantages: [
    { definitionKey: 'contacts', category: 'background', name: 'Contactos', rating: 2, specialization: 'Policía', details: 'Inspectora retirada' },
    { definitionKey: 'contacts', category: 'background', name: 'Contactos', rating: 3, specialization: 'Puerto', details: 'Estibadores nocturnos' },
    { definitionKey: 'custom-hardened', category: 'merit', name: 'Voluntad férrea', rating: 7, details: 'Mérito personalizado para PNJ' },
  ],
  disciplineEntries: [{ key: 'auspex', name: 'Auspex', rating: 4, custom: false, powers: [{ key: 'heightened-senses', name: 'Sentidos Agudizados', custom: false }, { name: 'Memoria de Ceniza', custom: true }] }, { name: 'Disciplina casera', rating: null, custom: true, powers: [] }],
  rituals: [{ kind: 'blood_sorcery_ritual', key: 'blood-of-potency', name: 'Sangre de Potencia', level: 3, custom: false, notes: '' }, { kind: 'custom', name: 'Rito de la Aguja', custom: true, notes: 'Creación de crónica' }],
}

test('el contrato conserva mecánicas estructuradas, datos personalizados e instancias repetidas', () => {
  const saved = validateLibraryResourceMetadata('npc', { npcDossier: dossier })
  assert.deepEqual(saved.npcDossier, { ...dossier, playerVisible: [] })
})

test('naturaleza humana y ficha parcial no obligan a Potencia de Sangre, Hambre ni clan', () => {
  const saved = validateLibraryResourceMetadata('npc', { npcDossier: { nature: 'human', attributes: { Resistencia: 2 } } })
  assert.equal(saved.npcDossier.nature, 'human')
  assert.equal(Object.hasOwn(saved.npcDossier, 'vampiricState'), false)
test('el contrato conserva las cinco naturalezas en dossiers parciales', () => {
  for (const nature of ['human', 'ghoul', 'vampire', 'thin_blood', 'other']) {
    const saved = validateLibraryResourceMetadata('npc', { npcDossier: { nature, attributes: { Resistencia: 2 } } })
    assert.equal(saved.npcDossier.nature, nature)
    if (['human', 'ghoul', 'other'].includes(nature)) {
      assert.equal(Object.hasOwn(saved.npcDossier, 'vampiricState'), false)
    }
  }
})

})

test('las capacidades de PNJ no heredan el límite de puntuación de creación PJ', () => {
  const saved = validateLibraryResourceMetadata('npc', { npcDossier: { influence: 8, resources: 9, attributes: { Fuerza: 8 }, skills: { 'Armas de Fuego': 9 }, disciplineDetails: [{ name: 'Auspex', rating: 8, powers: ['Poder propio'] }], advantages: [{ definitionKey: 'custom', category: 'merit', name: 'Antiguo', rating: 10 }] } })
  assert.equal(saved.npcDossier.influence, 8)
  assert.equal(saved.npcDossier.attributes.Fuerza, 8)
  assert.equal(saved.npcDossier.skills['Armas de Fuego'], 9)
  assert.equal(saved.npcDossier.disciplineDetails[0].rating, 8)
})

test('rechaza dominios o valores fuera de contrato sin descartar registros previos', () => {
  assert.throws(() => validateLibraryResourceMetadata('npc', { npcDossier: { ...dossier, nature: 'guess-vampire' } }))
  assert.throws(() => validateLibraryResourceMetadata('npc', { npcDossier: { vampiricState: { hunger: 6 } } }))
  assert.throws(() => validateLibraryResourceMetadata('npc', { npcDossier: { vampiricState: { health: { superficialDamage: 31 } } } }))
  assert.throws(() => validateLibraryResourceMetadata('npc', { npcDossier: { skillSpecialties: [{ skillKey: 'Skill inventada', name: 'Algo' }] } }))
  assert.throws(() => validateLibraryResourceMetadata('npc', { npcDossier: { attributes: { Fuerza: 11 } } }))
})
