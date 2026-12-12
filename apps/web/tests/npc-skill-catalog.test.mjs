import assert from 'node:assert/strict'
import test from 'node:test'
import { NPC_SKILLS, readNpcSkillScores } from '../src/features/resources/domain/npc-skill-catalog.mjs'

test('el catálogo mecánico del PNJ cubre las 27 habilidades canónicas de V5', () => {
  assert.equal(NPC_SKILLS.length, 27)
  assert.equal(new Set(NPC_SKILLS).size, 27)
  for (const name of ['Latrocinio', 'Armas Cuerpo a Cuerpo', 'Callejeo', 'Persuasión', 'Academicismo', 'Consciencia', 'Finanzas']) {
    assert.ok(NPC_SKILLS.includes(name), `Falta ${name}`)
  }
})

test('la proyección conserva ceros explícitos y no inventa puntuaciones ausentes', () => {
  const scores = readNpcSkillScores({
    'Armas de fuego': 0,
    'Pelea con armas': 4,
    'Consciencia': 3,
  })
  assert.equal(scores['Armas de Fuego'], 0)
  assert.equal(scores['Armas Cuerpo a Cuerpo'], 4)
  assert.equal(scores['Consciencia'], 3)
  assert.equal(Object.hasOwn(scores, 'Latrocinio'), false)
  assert.equal(scores['Armas de fuego'], 0)
  assert.equal(readNpcSkillScores({})['Investigación'], undefined)
})
