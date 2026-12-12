import assert from 'node:assert/strict'
import test from 'node:test'
import { validateLibraryResourceMetadata } from '../dist/chronicles/presentation/npc-narrative-validation.js'

const skills = [
  'Atletismo', 'Pelea', 'Artesanía', 'Conducir', 'Armas de Fuego', 'Latrocinio',
  'Armas Cuerpo a Cuerpo', 'Sigilo', 'Supervivencia', 'Trato con Animales',
  'Etiqueta', 'Perspicacia', 'Intimidación', 'Liderazgo', 'Interpretación',
  'Persuasión', 'Callejeo', 'Subterfugio', 'Academicismo', 'Consciencia',
  'Finanzas', 'Investigación', 'Medicina', 'Ocultismo', 'Política', 'Ciencia',
  'Tecnología',
]

test('el servidor acepta las 27 habilidades canónicas, incluidos ceros y alias existentes', () => {
  const dossierSkills = Object.fromEntries(skills.map((name, index) => [name, index % 6]))
  dossierSkills['Armas de fuego'] = 0
  dossierSkills['Pelea con armas'] = 4
  const result = validateLibraryResourceMetadata('npc', { npcDossier: { skills: dossierSkills } })
  assert.deepEqual(result.npcDossier.skills, dossierSkills)
  assert.throws(() => validateLibraryResourceMetadata('npc', {
    npcDossier: { skills: { 'Conocimiento inventado': 2 } },
  }))
})
