import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const oldDossier = await readFile(new URL('../src/features/chronicles/components/ChronicleNpcDeepDossier.tsx', import.meta.url), 'utf8')
const globalDossier = await readFile(new URL('../src/features/resources/components/GlobalNpcDossierPhase1.tsx', import.meta.url), 'utf8')
const notebook = await readFile(new URL('../../api/src/chronicles/presentation/chronicle-notebook.controller.ts', import.meta.url), 'utf8')

test('motivations are editable for both existing NPC representations', () => {
  assert.match(oldDossier, /Motivaciones e intereses/)
  assert.match(oldDossier, /setNarrative\(key/)
  assert.match(globalDossier, /SOLO NARRADOR/)
  assert.match(globalDossier, /Guardar motivaciones/)
  assert.match(globalDossier, /playerVisible/)
  assert.doesNotMatch(globalDossier, /toggle\(['"]narrative/)
})

test('narrator-only NPC data is gated in notebook reference responses', () => {
  assert.match(notebook, /deepProfile:\s*narrator\s*&&\s*targetType\s*===\s*'NPC'\s*\?\s*row\.deepProfile\s*:\s*null/)
  assert.match(notebook, /metadata:\s*narrator\s*\?\s*row\.metadata\s*:\s*null/)
})

test('phase one uses structured, bounded narrative fields without adding a schema migration', async () => {
  const validator = await readFile(new URL('../../api/src/chronicles/presentation/npc-narrative-validation.ts', import.meta.url), 'utf8')
  assert.match(validator, /length\s*>\s*5000/)
  assert.match(validator, /npcDossier/)
})
