import assert from 'node:assert/strict'
import test from 'node:test'
import { parseProposalDocument } from '../src/features/chronicles/domain/chronicle-ai-proposals.mjs'

const chronicleId = '00000000-0000-4000-8000-000000000001'
const storyId = '00000000-0000-4000-8000-000000000002'
const cardA = '00000000-0000-4000-8000-000000000003'
const cardB = '00000000-0000-4000-8000-000000000004'
const cardC = '00000000-0000-4000-8000-000000000009'
const edgeId = '00000000-0000-4000-8000-000000000005'
const resourceId = '00000000-0000-4000-8000-000000000006'
const connection = (id, from, to, label, color = 'rose') => ({ id, from, to, label, color })
const unlink = { type: 'unlink_resource', cardId: cardA, resourceId, expected: { linked: true } }
const envelope = (schemaVersion, actions) => ({
  schema: 'bloodkeeper.ai-proposals', schemaVersion, chronicleId,
  sourceExport: { schema: 'bloodkeeper.ai-narrative-context', schemaVersion: '1.6.0', generatedAt: '2026-12-06T12:00:00.000Z' },
  proposals: [{ clientId: 'guide-v13', operation: 'update_story_guide', target: { kind: 'story', id: storyId }, expected: { revision: 7 }, changes: [{ field: 'guide.actions', value: actions }] }],
})
const parse = (version, actions) => parseProposalDocument(JSON.stringify(envelope(version, actions)), chronicleId)

test('propuesta 1.3 acepta etiquetas vacías y conserva exactamente sus precondiciones', () => {
  const actions = [
    { type: 'add_connection', connection: connection(edgeId, cardA, cardC, '') },
    { type: 'update_connection', connectionId: '00000000-0000-4000-8000-000000000008', expected: { label: '' }, changes: { label: 'Pista' } },
    { type: 'remove_connection', connectionId: '00000000-0000-4000-8000-000000000007', expected: { from: cardB, to: cardA, label: '', color: 'gold' } },
    { type: 'update_card', cardId: cardA, expected: { title: 'Antes', state: 'hidden', narratorNote: 'Nota previa' }, changes: { title: 'Después', state: 'resolved', narratorNote: 'Rama superada por la alternativa.' } },
  ]
  const parsed = parse('1.3.0', actions)
  assert.equal(parsed.proposals[0].supported, true)
  assert.equal(parsed.proposals[0].changes[0].value[0].connection.label, '')
  assert.equal(parsed.proposals[0].changes[0].value[1].expected.label, '')
})

test('unlink_resource es exclusivo de 1.3 y exige la forma exacta { linked: true }', () => {
  assert.equal(parse('1.3.0', [unlink]).proposals[0].supported, true)
  assert.throws(() => parse('1.2.0', [unlink]), /unlink_resource requiere.*1\.3\.0/)
  assert.throws(() => parse('1.3.0', [{ ...unlink, expected: { linked: false } }]), /exactamente/)
  assert.throws(() => parse('1.3.0', [{ ...unlink, expected: { linked: true, revision: 4 } }]), /campos no permitidos/)
  assert.throws(() => parse('1.3.0', [{ ...unlink, resourceId: 'no-es-uuid' }]), /resourceId debe ser UUID/)
})

test('rechaza acciones duplicadas o contradictorias sobre el mismo vínculo', () => {
  assert.throws(() => parse('1.3.0', [unlink, unlink]), /no puede repetir ni invertir/)
  assert.throws(() => parse('1.3.0', [unlink, { type: 'link_resource', cardId: cardA, resourceId }]), /no puede repetir ni invertir/)
})

test('mantiene propuestas de guía anteriores y no altera el contrato de exportación', () => {
  const legacyAction = { type: 'move_card', cardId: cardA, expected: { x: 10, y: 20 }, x: 30, y: 40 }
  for (const version of ['1.1.0', '1.2.0']) {
    assert.equal(parse(version, [legacyAction]).proposals[0].supported, true)
  }
  assert.equal(envelope('1.3.0', [unlink]).sourceExport.schemaVersion, '1.6.0')
  assert.throws(() => parse('1.4.0', [unlink]), /versión de propuestas no compatible/)
})
