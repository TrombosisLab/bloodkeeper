import assert from 'node:assert/strict'
import test from 'node:test'
import { organizationPublicProfile, validateNpcNarrativeMetadata } from '../dist/chronicles/presentation/npc-narrative-validation.js'

test('organization dossier validates bounded optional public and narrator-only fields', () => {
  const metadata = {
    unrelatedLegacyKey: 'preserved',
    organizationDossier: {
      publicProfile: { publicObjective: 'Proteger el puerto', areasOfInfluence: null },
      narrative: { trueObjective: 'Controlar las rutas', nextMoves: null },
      sharedFields: ['publicObjective'],
    },
  }
  assert.equal(validateNpcNarrativeMetadata(metadata), metadata)
  assert.equal(metadata.unrelatedLegacyKey, 'preserved')
  assert.equal(metadata.organizationDossier.narrative.trueObjective, 'Controlar las rutas')
})

test('organization narrative rejects unknown fields, invalid values, oversized text and unsafe sharing keys', () => {
  assert.throws(() => validateNpcNarrativeMetadata({ organizationDossier: { narrative: { invented: 'x' } } }))
  assert.throws(() => validateNpcNarrativeMetadata({ organizationDossier: { publicProfile: { publicObjective: 4 } } }))
  assert.throws(() => validateNpcNarrativeMetadata({ organizationDossier: { narrative: { trueObjective: 'x'.repeat(5001) } } }))
  assert.throws(() => validateNpcNarrativeMetadata({ organizationDossier: { narrative: { trueObjective: 'secreto' }, sharedFields: ['trueObjective'] } }))
  assert.throws(() => validateNpcNarrativeMetadata({ organizationDossier: { sharedFields: ['publicObjective', 'publicObjective'] } }))
})

test('only explicitly selected non-empty public organization fields enter shared context', () => {
  const projected = organizationPublicProfile({
    organizationDossier: {
      publicProfile: { publicObjective: 'Ayudar a los vecinos', ideologyPrinciples: 'Deber y discreción', areasOfInfluence: 'Distrito portuario' },
      narrative: { trueObjective: 'Comprar el silencio de la policía' },
      sharedFields: ['publicObjective', 'areasOfInfluence'],
    },
  })
  assert.deepEqual(projected, { publicObjective: 'Ayudar a los vecinos', areasOfInfluence: 'Distrito portuario' })
  assert.equal(JSON.stringify(projected).includes('Comprar el silencio'), false)
  assert.deepEqual(organizationPublicProfile({ organizationDossier: { publicProfile: { publicObjective: 'Oculto por defecto' }, narrative: {}, sharedFields: [] } }), {})
  assert.deepEqual(organizationPublicProfile({ unrelated: 'metadata' }), {})
})
