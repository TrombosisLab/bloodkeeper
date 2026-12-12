import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const dossier = readFileSync(new URL('../src/features/resources/components/GlobalNpcDossier.tsx', import.meta.url), 'utf8')
const mechanics = readFileSync(new URL('../src/features/resources/domain/npc-dossier-mechanics.mjs', import.meta.url), 'utf8')

test('una lista explícitamente vacía no recupera campos visibles por defecto', () => {
  assert.match(dossier, /playerVisible:\s*Array\.isArray\(value\.playerVisible\)\s*\?\s*list\('playerVisible'\)\s*:\s*blank\.playerVisible/)
  assert.doesNotMatch(dossier, /playerVisible:\s*list\('playerVisible'\)\.length\s*\?/)
})

test('el dossier normaliza y presenta disciplinas nuevas y heredadas', () => {
  assert.match(dossier, /readNpcDisciplineEntries\(value\)/)
  assert.match(dossier, /<NpcMechanicsEditor value=\{profile\}/)
  assert.match(mechanics, /if \(Array\.isArray\(dossier\?\.disciplineEntries\)\)/)
  assert.match(mechanics, /if \(Array\.isArray\(dossier\?\.disciplineDetails\)\)/)
  assert.match(mechanics, /disciplineEntries\.map/)
})
