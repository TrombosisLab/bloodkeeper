import assert from 'node:assert/strict'
import test from 'node:test'
import { createChronicleAiProposalAuditApi } from '../src/features/chronicles/infrastructure/chronicle-ai-proposal-audit.api.ts'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { buildRecoveryProposals } from '../src/features/chronicles/domain/chronicle-ai-proposal-recovery.mjs'

test('recovery proposals reverse known values using a fresh revision or result timestamp', () => {
  const [recovery, mechanicsRecovery, resourceRecovery] = buildRecoveryProposals([
    { status:'applied', proposal:{ clientId:'story-1', operation:'update_story_context', target:{ kind:'story', id:'story-id' }, expected:{ revision:4, fields:[{ field:'hiddenTruth', value:'ANTES' }, { field:'apparentObjective', value:'guard' }] }, changes:[{ field:'hiddenTruth', value:'DESPUÉS' }] } },
    { status:'applied', resultUpdatedAt:'2026-12-02T10:01:00.000Z', proposal:{ clientId:'npc-1', operation:'update_npc_mechanics', target:{ kind:'npc', id:'npc-id' }, expected:{ updatedAt:'2026-12-02T10:00:00.000Z', fields:[{ field:'npcDossier.attributes', value:{} }] }, changes:[{ field:'npcDossier.attributes', value:{ strength:3 } }] } },
    { status:'applied', resultUpdatedAt:'2026-12-02T10:02:00.000Z', proposal:{ clientId:'resource-1', operation:'update_resource', target:{ kind:'location', id:'resource-id' }, expected:{ updatedAt:'2026-12-02T10:01:00.000Z', fields:[{ field:'summary', value:'Antes' }] }, changes:[{ field:'summary', value:'Después' }] } },
  ])
  assert.equal(recovery.operation, 'update_story_context')
  assert.equal(recovery.expected.revision, 5)
  assert.deepEqual(recovery.expected.fields, [{ field:'hiddenTruth', value:'DESPUÉS' }, { field:'apparentObjective', value:'guard' }])
  assert.deepEqual(recovery.changes, [{ field:'hiddenTruth', value:'ANTES' }])
  assert.equal(mechanicsRecovery.expected.updatedAt, '2026-12-02T10:01:00.000Z')
  assert.deepEqual(mechanicsRecovery.changes, [{ field:'npcDossier.attributes', value:{} }])
  assert.equal(resourceRecovery.expected.updatedAt, '2026-12-02T10:02:00.000Z')
  assert.deepEqual(resourceRecovery.changes, [{ field:'summary', value:'Antes' }])
  assert.equal(buildRecoveryProposals([
    { status:'applied', proposal:{ target:{ kind:'npc', id:'npc-id' }, expected:{ revision:1, updatedAt:'2026-12-02T00:00:00Z', fields:[{ field:'npcDossier.attributes', value:{} }] }, changes:[{ field:'npcDossier.attributes', value:{ strength:3 } }] } },
  ]).length, 0)
  assert.equal(buildRecoveryProposals([
    { status:'applied', resultUpdatedAt:'2026-12-02T10:00:00.000Z', proposal:{ operation:'update_npc_mechanics', target:{ kind:'npc', id:'npc-id' }, expected:{ updatedAt:'2026-12-02T10:00:00.000Z', fields:[{ field:'npcDossier.attributes', value:{} }] }, changes:[{ field:'npcDossier.attributes', value:{ strength:3 } }] } },
  ]).length, 0)
})

test('audit records selected proposals without free-form AI reason and records generic per-item outcomes', async () => {
  const original = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init })
    return Response.json(calls.length === 1
      ? { id:'batch-id', createdAt:'2026-12-02T00:00:00.000Z', items:[{ id:'item-id', clientId:'proposal-1', status:'pending' }] }
      : { recorded:true, status:'applied' })
  }
  try {
    const api = createChronicleAiProposalAuditApi()
    await api.create('chronicle-id', { sourceExport:{ generatedAt:'2026-12-01T00:00:00Z' } }, [{ clientId:'proposal-1', operation:'update_story_context', reason:'PRIVATE_FREE_TEXT', target:{ kind:'story', id:'story-id' }, expected:{ revision:3, fields:[{ field:'hiddenTruth', value:'ANTES' }] }, changes:[{ field:'hiddenTruth', value:'DESPUÉS' }] }])
    await api.record('chronicle-id', 'batch-id', 'item-id', 'applied', 'APPLIED', '2026-12-02T10:01:00.000Z')
    assert.equal(calls[0].init.credentials, 'include')
    assert.ok(!calls[0].init.body.includes('PRIVATE_FREE_TEXT'))
    assert.match(calls[0].url, /chronicles\/chronicle-id\/ai-proposal-imports$/)
    assert.deepEqual(JSON.parse(calls[1].init.body), { status:'applied', resultCode:'APPLIED', resultUpdatedAt:'2026-12-02T10:01:00.000Z' })
    assert.match(calls[1].url, /batch-id\/items\/item-id$/)
  } finally { globalThis.fetch = original }
})

test('import review exposes durable history and explicitly reviewed recovery proposals', async () => {
  const component = await readFile(fileURLToPath(new URL('../src/features/chronicles/components/ChronicleAiProposalImport.tsx', import.meta.url)), 'utf8')
  assert.match(component, /Historial privado de importaciones/)
  assert.match(component, /Descargar propuesta de recuperación/)
  assert.match(component, /nunca se aplicará como rollback automático|nueva propuesta/)
  assert.match(component, /auditApi\.create/)
  assert.match(component, /auditApi\.record/)
  assert.match(component, /responseUpdatedAt\(updateResponse\)/)
  assert.match(component, /'APPLIED', resultUpdatedAt/)
})
