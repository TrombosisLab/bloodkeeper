import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const read = path => readFile(new URL(path, import.meta.url), 'utf8')

const [sheet, persistedSheet, workspace, chronicleDetail] = await Promise.all([
  read('../src/features/character-sheet/components/CharacterSheet.tsx'),
  read('../src/features/character-sheet/components/PersistedCharacterSheet.tsx'),
  read('../src/features/chronicles/components/ChronicleParticipantsWorkspace.tsx'),
  read('../src/features/chronicles/components/ChronicleDetail.tsx'),
])

test('el narrador puede iniciar el Abrazo desde la ficha de consulta de un humano de la crónica', () => {
  assert.match(workspace, /canEmbrace=\{canManage\}/)
  assert.match(chronicleDetail, /currentMembership\?\.role ===\s*'narrator'/)
  assert.match(sheet, /canEmbrace &&[\s\S]*model\?\.profilePhase === 'HUMAN'/)
  assert.match(sheet, /<PersistedCharacterEmbrace/)
})

test('la ficha personal oculta el Abrazo al jugador de una crónica', () => {
  assert.match(persistedSheet, /canEmbrace \?\?[\s\S]*!readOnly && loadState\.model\.chronicleId === null/)
})

test('la acción de Abrazo no habilita otros controles de escritura de la ficha', () => {
  assert.match(sheet, /characterId && !readOnly/)
  assert.match(sheet, /model\?\.profilePhase === 'TRANSITIONAL_VAMPIRE'/)
})
