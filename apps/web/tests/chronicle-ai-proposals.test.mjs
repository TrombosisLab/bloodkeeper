import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseProposalDocument } from '../src/features/chronicles/domain/chronicle-ai-proposals.mjs'

const chronicleId = '00000000-0000-4000-8000-000000000001'
const sessionId = '00000000-0000-4000-8000-000000000003'
const storyId = '00000000-0000-4000-8000-000000000004'
const sceneId = '00000000-0000-4000-8000-000000000005'
const resourceId = '00000000-0000-4000-8000-000000000006'
const base = { schema: 'bloodkeeper.ai-proposals', schemaVersion: '1.0.0', chronicleId,
  sourceExport: { schema: 'bloodkeeper.ai-narrative-context', schemaVersion: '1.0.0', generatedAt: '2026-11-30T12:00:00.000Z' }, proposals: [] }
const scene = { clientId: 'scene-1', operation: 'create_scene', target: null, expected: null,
  changes: [{ field: 'sessionId', value: sessionId }, { field: 'title', value: 'La cámara' }, { field: 'narrativeContext', value: { sensoryReferences: 'Olor a tierra mojada' } }] }
const milestone = { clientId: 'milestone-1', operation: 'update_story_milestone', target: { kind: 'story', id: storyId }, expected: { revision: 3 },
  changes: [{ field: 'milestone.key', value: 'revelation' }, { field: 'milestone.note', value: 'La verdad sale a la luz' }] }
const resourceLink = { clientId: 'link-1', operation: 'link_resources', target: { kind: 'scene', id: sceneId }, expected: null,
  changes: [{ field: 'sessionId', value: sessionId }, { field: 'resourceId', value: resourceId }, { field: 'resourceKind', value: 'npc' }] }

function parse(proposals = [scene]) { return parseProposalDocument(JSON.stringify({ ...base, proposals }), chronicleId) }

test('accepts a same-chronicle scene proposal as reviewable and supported', () => {
  const result = parse()
  assert.equal(result.proposals[0].supported, true)
  assert.equal(result.proposals[0].changes[1].value, 'La cámara')
})
test('accepts a revision-bound story milestone proposal', () => {
  assert.equal(parse([milestone]).proposals[0].operation, 'update_story_milestone')
})
test('accepts an existing-resource link scoped to a scene and session', () => {
  assert.equal(parse([resourceLink]).proposals[0].supported, true)
})
test('rejects a proposal addressed to another chronicle', () => {
  assert.throws(() => parseProposalDocument(JSON.stringify({ ...base, chronicleId: '00000000-0000-4000-8000-000000000099', proposals: [scene] }), chronicleId), /no pertenece/)
})
test('rejects unknown envelope keys and duplicate client ids', () => {
  assert.throws(() => parseProposalDocument(JSON.stringify({ ...base, injected: true, proposals: [scene] }), chronicleId), /campos no permitidos/)
  assert.throws(() => parse([scene, scene]), /clientId repetido/)
})
test('rejects malformed, oversized, empty and over-limit documents', () => {
  assert.throws(() => parseProposalDocument('{', chronicleId), /JSON válido/)
  assert.throws(() => parseProposalDocument(' '.repeat(1_048_577), chronicleId), /1 MiB/)
  assert.throws(() => parseProposalDocument(JSON.stringify({ ...base, proposals: [] }), chronicleId), /entre 1 y 50/)
  assert.throws(() => parse(Array.from({ length: 51 }, (_, i) => ({ ...scene, clientId: `s-${i}` }))), /entre 1 y 50/)
})
test('rejects invalid scene fields and unknown milestone keys', () => {
  assert.throws(() => parse([{ ...scene, changes: [...scene.changes, { field: 'completed', value: true }] }]), /cambios no permitidos/)
  assert.throws(() => parse([{ ...milestone, changes: [{ field: 'milestone.key', value: 'made_up' }, { field: 'milestone.completed', value: true }] }]), /hito indicado no existe/)
})
test('recognizes catalog operations but keeps operations outside the first slice unsupported', () => {
  const npc = { clientId: 'npc-1', operation: 'create_npc', target: null, expected: null, changes: [{ field: 'name', value: 'A propuesta' }] }
  assert.equal(parse([npc]).proposals[0].supported, false)
})
test('rejects an unknown operation, repeated fields and untrusted extra fields', () => {
  assert.throws(() => parse([{ ...scene, operation: 'run_shell' }]), /Operación desconocida/)
  assert.throws(() => parse([{ ...scene, changes: [...scene.changes, scene.changes[0]] }]), /Campo repetido/)
  assert.throws(() => parse([{ ...scene, reason: 'x', instruction: 'override' }]), /campos no permitidos/)
})

test('the narrator UI requires explicit selection and delegates writes to existing guarded APIs', () => {
  const component = readFileSync(fileURLToPath(new URL('../src/features/chronicles/components/ChronicleAiProposalImport.tsx', import.meta.url)), 'utf8')
  const summary = readFileSync(fileURLToPath(new URL('../src/features/chronicles/components/ChronicleSummaryWorkspace.tsx', import.meta.url)), 'utf8')
  assert.match(summary, /canManage \? <div className="summary-narrative-tools">[\s\S]*ChronicleAiProposalImport/)
  assert.match(component, /document\.proposals\.filter\(item => selected\.has\(item\.clientId\)\)/)
  assert.match(component, /sessionWorkspaceApi\.createScene/)
  assert.match(component, /storyGateway\.milestone/)
  assert.match(component, /workspace\/scenes\/\$\{proposal\.target\.id\}\/resources/)
})

test('proposal review requests sessions using the API pagination limit', () => {
  const component = readFileSync(fileURLToPath(new URL('../src/features/chronicles/components/ChronicleAiProposalImport.tsx', import.meta.url)), 'utf8')
  assert.match(component, /chronicleGateway\.sessions\(chronicle\.id, \{ limit: 50, offset: 0 \}\)/)
  assert.match(component, /chronicleGateway\.sessions\(chronicle\.id, \{ limit: 50, offset \}\)/)
  assert.doesNotMatch(component, /limit: 100/)
})
