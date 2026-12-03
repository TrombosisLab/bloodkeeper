import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const dossier = readFileSync(new URL('../src/features/resources/components/GlobalNpcDossier.tsx', import.meta.url), 'utf8')

test('una lista explícitamente vacía no recupera campos visibles por defecto', () => {
  assert.match(dossier, /playerVisible:Array\.isArray\(value\.playerVisible\)\?list\('playerVisible'\):blank\.playerVisible/)
  assert.doesNotMatch(dossier, /playerVisible:list\('playerVisible'\)\.length\?/)
})

test('el dossier conserva y muestra el detalle de disciplinas', () => {
  assert.match(dossier, /disciplineDetails:readDisciplineDetails\(value\.disciplineDetails\)/)
  assert.match(dossier, /const normalized=\{\.\.\.profile,/)
  assert.match(dossier, /profile\.disciplineDetails\.map/)
  assert.match(dossier, /discipline\.powers/)
})
