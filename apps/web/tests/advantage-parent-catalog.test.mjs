import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import {
  characterAdvantageDefinitions,
  getCharacterAdvantageDefinition,
} from '../src/features/character-creation/data/character-advantage-definitions.ts'

import {
  getAdvantageRatingsForParent,
  getOptionalAdvantageParentSelections,
  getRequiredChildAdvantageDefinitions,
  getStandaloneCharacterAdvantageDefinitions,
  isAdvantageParentSelectionEligible,
} from '../src/features/character-creation/domain/advantage-parent-catalog.ts'

const read = (path) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')

test('el catálogo independiente conserva Enemigo y los vínculos opcionales', () => {
  const standalone = getStandaloneCharacterAdvantageDefinitions(characterAdvantageDefinitions)
  const keys = new Set(standalone.map((definition) => definition.key))

  assert.ok(keys.has('enemy'))
  assert.ok(keys.has('haven-compromised'))
  assert.ok(keys.has('haven-creepy'))
  assert.ok(keys.has('haven-haunted'))
  assert.ok(!keys.has('adversary-mawla'))
  assert.ok(!keys.has('haven-armored'))
})

test('todas las definiciones con padre obligatorio tienen una vía de configuración por padre', () => {
  const active = characterAdvantageDefinitions.filter((definition) => definition.active !== false)
  const activeKeys = new Set(active.map((definition) => definition.key))
  const required = active.filter((definition) =>
    definition.requiresParentSelection === true &&
    definition.allowedParentDefinitionKeys?.some((key) => activeKeys.has(key)),
  )
  const configured = new Set(
    active.flatMap((parent) =>
      getRequiredChildAdvantageDefinitions(active, parent.key).map((definition) => definition.key),
    ),
  )

  assert.deepEqual(
    [...configured].sort(),
    required.map((definition) => definition.key).sort(),
  )
  assert.ok(getRequiredChildAdvantageDefinitions(active, 'fame').some((definition) => definition.key === 'fame-influencer'))
  assert.ok(getRequiredChildAdvantageDefinitions(active, 'mask').some((definition) => definition.key === 'erased-identity'))
  assert.ok(getRequiredChildAdvantageDefinitions(active, 'mawla').some((definition) => definition.key === 'adversary-mawla'))
  assert.ok(getRequiredChildAdvantageDefinitions(active, 'haven-mobile').some((definition) => definition.key === 'haven-armored'))
})

test('los vínculos opcionales solo ofrecen padres compatibles y respetan puntuaciones mínimas', () => {
  const enemy = getCharacterAdvantageDefinition('enemy')
  const havenCell = getCharacterAdvantageDefinition('haven-cell')
  assert.ok(enemy)
  assert.ok(havenCell)

  const allies = {
    selectionId: 'allies-one',
    definitionKey: 'allies',
    category: 'background',
    rating: 3,
    origin: 'creation',
    details: { kind: 'allies', effectiveness: 3, reliability: 2 },
  }
  const smallHaven = {
    selectionId: 'haven-one',
    definitionKey: 'haven',
    category: 'background',
    rating: 1,
    origin: 'creation',
  }
  const largeHaven = { ...smallHaven, selectionId: 'haven-two', rating: 2 }

  assert.deepEqual(
    getOptionalAdvantageParentSelections(enemy, [allies], characterAdvantageDefinitions)
      .map((selection) => selection.selectionId),
    ['allies-one'],
  )
  assert.equal(isAdvantageParentSelectionEligible(havenCell, smallHaven), false)
  assert.equal(isAdvantageParentSelectionEligible(havenCell, largeHaven), true)
  assert.deepEqual(getAdvantageRatingsForParent(havenCell, largeHaven), [1, 2, 3, 4, 5])
})

test('la interfaz usa el mismo catálogo de padres tanto en selección como en configuración', () => {
  const source = read('../src/features/character-creation/components/AdvantagesStep.tsx')

  assert.match(source, /getStandaloneCharacterAdvantageDefinitions/)
  assert.match(source, /getRequiredChildAdvantageDefinitions/)
  assert.match(source, /getOptionalAdvantageParentSelections/)
  assert.match(source, /updateSelectionParent/)
  assert.match(source, /advantages-linked-configuration/)
})
