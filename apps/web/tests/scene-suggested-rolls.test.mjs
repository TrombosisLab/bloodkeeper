import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parseSceneSuggestedRolls } from '../src/features/chronicles/domain/scene-suggested-rolls.mjs'
import { resolveSceneDynamicRoll } from '../src/features/chronicles/domain/scene-suggested-roll-resolver.mjs'

test('structured scene rolls validate, default to private, and preserve the executable preset', () => {
  const result = parseSceneSuggestedRolls(JSON.stringify([
    { title: 'Descubrir la trampa', pool: 4, hunger: 2, difficulty: 3 },
    { title: 'Negociar con el guardia', pool: 5, hunger: 1, description: 'Carisma + Persuasión', visibility: 'contextual' },
  ]))
  assert.deepEqual(result, [
    { id: '0-Descubrir la trampa', mode: 'static', title: 'Descubrir la trampa', pool: 4, hunger: 2, difficulty: 3, visibility: 'private' },
    { id: '1-Negociar con el guardia', mode: 'static', title: 'Negociar con el guardia', pool: 5, hunger: 1, description: 'Carisma + Persuasión', visibility: 'contextual' },
  ])
})

test('legacy free-form roll notes remain reference text and never break the scene', () => {
  assert.deepEqual(parseSceneSuggestedRolls('Perspicacia + Subterfugio'), [])
  assert.deepEqual(parseSceneSuggestedRolls(null), [])
  assert.deepEqual(parseSceneSuggestedRolls('not json'), [])
})

test('invalid pools, hunger, unknown keys and oversized batches are not executable', () => {
  for (const value of [
    [{ title: 'Hambre inválida', pool: 1, hunger: 2 }],
    [{ title: 'Reserva vacía', pool: 0, hunger: 0 }],
    [{ title: 'Clave no permitida', pool: 2, hunger: 0, actorId: 'secret' }],
    Array.from({ length: 9 }, (_, i) => ({ title: String(i), pool: 1, hunger: 0 })),
  ]) assert.deepEqual(parseSceneSuggestedRolls(JSON.stringify(value)), [])
})

test('dynamic scene suggestions validate links and re-read current PC/NPC statistics at execution', () => {
  const npcId = '00000000-0000-4000-8000-000000000010'
  const characterId = '00000000-0000-4000-8000-000000000020'
  const [npcRoll, pcRoll] = parseSceneSuggestedRolls(JSON.stringify([
    { title: 'Rastrear por el muelle', actorKind: 'npc', actorId: npcId, attributeKey: 'wits', skillKey: 'investigation', specialty: 'Archivos portuarios', modifier: 1, difficulty: 3, reserveHint: 4 },
    { title: 'Enfrentarse al rival', actorKind: 'character', actorId: characterId, attributeKey: 'strength', skillKey: 'brawl', modifier: -1 },
  ]))
  assert.equal(npcRoll.mode, 'dynamic')
  assert.equal(npcRoll.reserveHint, 4)
  const npc = { id: npcId, kind: 'npc', metadata: { npcDossier: { nature: 'vampire', attributes: { Astucia: 4 }, skills: { Investigación: 3 }, vampiricState: { hunger: 2 } } } }
  const pc = { characterId, nature: 'human', attributes: { strength: 4 }, skills: { brawl: 2 }, blood: null }
  assert.deepEqual(resolveSceneDynamicRoll(npcRoll, npc), { pool: 8, hunger: 2, difficulty: 3, description: 'Rastrear por el muelle · Astucia + Investigación + Especialidad Archivos portuarios (sin bonificador automático) + Ajuste +1', visibility: 'private' })
  assert.deepEqual(resolveSceneDynamicRoll(pcRoll, pc), { pool: 5, hunger: 0, description: 'Enfrentarse al rival · Fuerza + Pelea + Ajuste -1', visibility: 'private' })
  assert.throws(() => resolveSceneDynamicRoll(npcRoll, { ...npc, metadata: { npcDossier: { nature: 'vampire', attributes: { Astucia: 4 }, vampiricState: { hunger: 2 } } } }), /Falta la puntuación actual/)
  assert.deepEqual(parseSceneSuggestedRolls('Perspicacia + Subterfugio'), [])
})

test('dynamic suggestions reject stale actor ids, unknown stats and conflicting static pools', () => {
  const id = '00000000-0000-4000-8000-000000000010'
  for (const item of [
    { title: 'Sin actor', actorKind: 'npc', actorId: 'not-uuid', attributeKey: 'wits' },
    { title: 'Atributo inventado', actorKind: 'npc', actorId: id, attributeKey: 'unknown' },
    { title: 'Pool duplicado', actorKind: 'npc', actorId: id, attributeKey: 'wits', pool: 5, hunger: 0 },
    { title: 'Skill y disciplina', actorKind: 'npc', actorId: id, attributeKey: 'wits', skillKey: 'insight', disciplineKey: 'auspex' },
  ]) assert.deepEqual(parseSceneSuggestedRolls(JSON.stringify([item])), [])
})

test('director executes suggestions through the existing DiceRollPanel and keeps free-roll access', async () => {
  const source = await readFile(new URL('../src/features/chronicles/components/DirectorDesk.tsx', import.meta.url), 'utf8')
  assert.match(source, /launchSuggestedRoll\(roll\)/)
  assert.match(source, /resolveSceneDynamicRoll\(roll, actor\)/)
  assert.match(source, /readSceneResource\(chronicleId, scene\.id/)
  assert.match(source, /createChronicleCharacterReadGateways\(chronicleId\)\.character\.load/)
  assert.match(source, /manualPreset=\{selectedPreset \?\? \{ pool: 3, hunger: 0/)
  assert.match(source, /DiceRollPanel key=\{selectedRoll\?\.id/)
  assert.match(source, /Preparar tirada libre/)
})
