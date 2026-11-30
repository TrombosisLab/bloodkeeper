import assert from 'node:assert/strict'
import test from 'node:test'
import { validateNpcNarrativeMetadata } from '../dist/chronicles/presentation/npc-narrative-validation.js'
import { toChronicleNpcResponse } from '../dist/chronicles/presentation/chronicle-npc.dto.js'

test('accepts narrative motivations while preserving existing resource metadata', () => {
  const metadata = {
    parentLocationId: 'loc-1',
    npcDossier: { alias: 'La Vigía', narrative: { ambition: 'Controlar el puerto', fears: null } },
  }
  assert.equal(validateNpcNarrativeMetadata(metadata), metadata)
  assert.equal(metadata.parentLocationId, 'loc-1')
  assert.equal(metadata.npcDossier.narrative.ambition, 'Controlar el puerto')
})

test('rejects invalid narrative fields and oversized text', () => {
  assert.throws(() => validateNpcNarrativeMetadata({ npcDossier: { narrative: { surpriseField: 'x' } } }))
  assert.throws(() => validateNpcNarrativeMetadata({ npcDossier: { narrative: { ambition: 42 } } }))
  assert.throws(() => validateNpcNarrativeMetadata({ npcDossier: { narrative: { ambition: 'x'.repeat(5001) } } }))
})

test('does not alter metadata without a narrator narrative dossier', () => {
  for (const metadata of [null, { parentLocationId: 'loc-2' }, { npcDossier: { alias: 'Alba' } }]) {
    assert.equal(validateNpcNarrativeMetadata(metadata), metadata)
  }
})

test('returns empty motivations for old deep dossiers without changing their stored rows', () => {
  const legacy = {
    id: 'npc-1', chronicleId: 'chronicle-1', name: 'PNJ antiguo', category: null, description: null,
    narrativeRole: null, notes: null, status: 'active', detailLevel: 'deep', createdAt: new Date(0), updatedAt: new Date(0),
    deepProfile: { alias: null, clan: null, generation: null, sire: null, sect: null, title: null, territory: null, domain: null, faction: null, influence: 0, resources: 0, traits: [], disciplines: [], attributes: {}, disciplineDetails: [], allies: [], rivals: [], history: null },
  }
  const result = toChronicleNpcResponse(legacy)
  assert.equal(result.deepProfile.narrative.ambition, null)
  assert.equal(result.deepProfile.narrative.currentDesire, null)
  assert.equal(legacy.deepProfile.narrative, undefined)
})
