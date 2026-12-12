import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mergeNpcDossier, readNpcNarrative } from '../src/features/chronicles/domain/npc-narrative.mjs'

test('narrative dossier reads safely when canonical resource metadata is null or malformed', () => {
  assert.deepEqual(readNpcNarrative(null), {})
  assert.deepEqual(readNpcNarrative({ npcDossier: null }), {})
  assert.deepEqual(readNpcNarrative({ npcDossier: { narrative: null } }), {})
  assert.deepEqual(readNpcNarrative({ npcDossier: { narrative: ['not', 'a', 'record'] } }), {})
})

test('narrative updates preserve other metadata and dossier fields from a missing dossier', () => {
  assert.deepEqual(mergeNpcDossier(null, { currentPlan: 'Propuesta QA' }), {
    npcDossier: { narrative: { currentPlan: 'Propuesta QA' } },
  })
  assert.deepEqual(mergeNpcDossier({ source: 'legacy', npcDossier: { alias: 'Mara' } }, { currentPlan: 'Propuesta QA' }), {
    source: 'legacy',
    npcDossier: { alias: 'Mara', narrative: { currentPlan: 'Propuesta QA' } },
  })
})

test('proposal preview and apply normalize NPC metadata instead of dereferencing nullable dossiers', () => {
  const component = readFileSync(new URL('../src/features/chronicles/components/ChronicleAiProposalImport.tsx', import.meta.url), 'utf8')
  assert.match(component, /readNpcNarrative\(npc\.metadata\)/)
  assert.match(component, /readNpcNarrative\(fresh\.metadata\)/)
  assert.match(component, /readNpcMechanicsDossier\(npc\.metadata\)/)
  assert.match(component, /readNpcMechanicsDossier\(fresh\.metadata\)/)
  assert.match(component, /const nextDossier = \{ \.\.\.applyNpcDossierChanges\(dossier, proposal\.changes\), narrative: nextNarrative \}/)
  assert.match(component, /metadata: \{ \s*\.\.\.\(fresh\.metadata \?\? \{\}\), npcDossier: nextDossier \}/)
  assert.doesNotMatch(component, /(?:npc|fresh)\.metadata\.npcDossier/)
})
