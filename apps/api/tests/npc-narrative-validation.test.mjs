import assert from 'node:assert/strict'
import test from 'node:test'
import { validateLibraryResourceMetadata, validateNpcNarrativeMetadata } from '../dist/chronicles/presentation/npc-narrative-validation.js'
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

test('accepts the complete requested knowledge and personality profile in narrator metadata', () => {
  const metadata = { npcDossier: { narrative: {
    personality: 'Reservada', valuesPrinciples: 'La deuda se paga', knownInformation: 'El guardia cambió de turno',
    falseBeliefs: 'Cree que Juan huyó', unknownInformation: 'No sabe que la siguen',
  } } }
  assert.equal(validateNpcNarrativeMetadata(metadata), metadata)
})

test('rejects invalid narrative fields and oversized text', () => {
  assert.throws(() => validateNpcNarrativeMetadata({ npcDossier: { narrative: { surpriseField: 'x' } } }))
  assert.throws(() => validateNpcNarrativeMetadata({ npcDossier: { narrative: { knowledgeForPlayers: 'secreto' } } }))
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

test('validates full metadata for every canonical resource type and defaults privacy allowlists closed', () => {
  const npc = validateLibraryResourceMetadata('npc', { npcDossier: { alias: 'La Vigía', attributes: { Inteligencia: 4 } } })
  assert.deepEqual(npc.npcDossier.playerVisible, [])
  const organization = validateLibraryResourceMetadata('organization', { organizationDossier: { narrative: { trueObjective: 'Ocultar el cáliz' } } })
  assert.deepEqual(organization.organizationDossier.sharedFields, [])
  assert.deepEqual(validateLibraryResourceMetadata('location', { parentLocationId: null }), { parentLocationId: null })
  assert.deepEqual(validateLibraryResourceMetadata('artifact', undefined), {})
  assert.deepEqual(validateLibraryResourceMetadata('document', {}), {})
})

test('rejects metadata fields that do not belong to the resource kind', () => {
  assert.throws(() => validateLibraryResourceMetadata('location', { organizationDossier: {} }))
  assert.throws(() => validateLibraryResourceMetadata('artifact', { extra: 'x' }))
  assert.throws(() => validateLibraryResourceMetadata('npc', { npcDossier: { unexpected: 'x' } }))
  assert.throws(() => validateLibraryResourceMetadata('organization', { organizationDossier: { sharedFields: ['trueObjective'] } }))
})
