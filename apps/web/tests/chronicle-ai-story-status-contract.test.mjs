import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseProposalDocument } from '../src/features/chronicles/domain/chronicle-ai-proposals.mjs'

const chronicleId = '00000000-0000-4000-8000-000000000001'
const storyId = '00000000-0000-4000-8000-000000000002'
const root = { schema: 'bloodkeeper.ai-proposals', schemaVersion: '1.0.0', chronicleId,
  sourceExport: { schema: 'bloodkeeper.ai-narrative-context', schemaVersion: '1.5.0', generatedAt: '2026-12-05T12:00:00.000Z' } }
const component = readFileSync(fileURLToPath(new URL('../src/features/chronicles/components/ChronicleAiProposalImport.tsx', import.meta.url)), 'utf8')

function statusProposal(from, to, completion = true) {
  const changes = [{ field: 'status', value: to }]
  if (to === 'completed' && completion) changes.push({ field: 'resolution', value: 'Cierre sintético confirmado para QA.' }, { field: 'confirmed', value: true })
  return { clientId: `status-${from}-${to}`, operation: 'update_story_status', target: { kind: 'story', id: storyId },
    expected: { revision: 4, fields: [{ field: 'status', value: from }] }, changes }
}

function parse(proposal) {
  return parseProposalDocument(JSON.stringify({ ...root, proposals: [proposal] }), chronicleId).proposals[0]
}

test('update_story_status acepta únicamente las transiciones canónicas', () => {
  const allowed = new Set(['planned:active', 'planned:archived', 'active:completed', 'active:archived', 'completed:archived'])
  for (const from of ['planned', 'active', 'completed', 'archived']) {
    for (const to of ['planned', 'active', 'completed', 'archived']) {
      const key = `${from}:${to}`
      if (allowed.has(key)) assert.equal(parse(statusProposal(from, to)).supported, true, key)
      else assert.throws(() => parse(statusProposal(from, to)), /transición/, key)
    }
  }
})

test('completar requiere resolución no vacía y confirmación explícita', () => {
  const valid = statusProposal('active', 'completed')
  assert.equal(parse(valid).supported, true)
  assert.throws(() => parse(statusProposal('active', 'completed', false)), /resolution/)
  assert.throws(() => parse({ ...valid, changes: valid.changes.map(change => change.field === 'confirmed' ? { ...change, value: false } : change) }), /confirmación explícita/)
  assert.throws(
    () => parse({ ...valid, changes: valid.changes.map(change => change.field === 'resolution' ? { ...change, value: '   ' } : change) }),
    /resolution/,
  )
  assert.throws(() => parse(statusProposal('planned', 'completed')), /transición/)
})

test('el importador rechaza revisiones o estados esperados obsoletos antes de llamar al gateway', () => {
  assert.match(component, /story\.revision !== proposal\.expected\?\.revision \|\| story\.status !== expectedStatus/)
  assert.match(component, /La historia cambió; vuelve a exportar y revisar la transición/)
  assert.match(component, /storyGateway\.complete\(chronicle\.id, story\.id, \{ expectedRevision: story\.revision, operationId: createProposalUuid\(\), resolution: String\(fields\.resolution\), confirmed: true \}\)/)
})
