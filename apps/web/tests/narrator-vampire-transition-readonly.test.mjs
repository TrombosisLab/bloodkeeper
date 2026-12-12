import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const characterSheet = readFileSync(
  new URL('../src/features/character-sheet/components/CharacterSheet.tsx', import.meta.url),
  'utf8',
)
const persistedSheet = readFileSync(
  new URL('../src/features/character-sheet/components/PersistedCharacterSheet.tsx', import.meta.url),
  'utf8',
)
const participants = readFileSync(
  new URL('../src/features/chronicles/components/ChronicleParticipantsWorkspace.tsx', import.meta.url),
  'utf8',
)

test('la ficha de participante permite al narrador resolver la transición vampírica sin habilitar la gestión de ficha', () => {
  assert.match(participants, /canEmbrace=\{canManage\}/)
  assert.match(participants, /canResolveInitialVampireTransition=\{canManage\}/)
  assert.match(participants, /profilePhaseGateway=\{characterReadGateways\.profilePhase\}[\s\S]*?readOnly/)
  assert.match(persistedSheet, /canResolveInitialVampireTransition\?: boolean/)
  assert.match(persistedSheet, /canResolveInitialVampireTransition=\{canResolveInitialVampireTransition\}/)
  assert.match(characterSheet, /!readOnly \|\| canResolveInitialVampireTransition/)
  assert.match(characterSheet, /PersistedInitialVampireTransition/)
  assert.match(characterSheet, /characterId && !readOnly \? \([\s\S]*?<PersistedCharacterLifecycle/)
})
