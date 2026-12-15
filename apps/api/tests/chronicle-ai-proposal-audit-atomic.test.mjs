import assert from 'node:assert/strict'
import test from 'node:test'
import { ChronicleAiProposalAuditController } from '../dist/chronicles/presentation/chronicle-ai-proposal-audit.controller.js'

const chronicleId = 'c0ffee00-0000-4000-8000-000000000001'
const actorId = 'c0ffee00-0000-4000-8000-000000000002'
const batchId = 'c0ffee00-0000-4000-8000-000000000003'
const itemId = 'c0ffee00-0000-4000-8000-000000000004'

function fixture({ failCloseOnce = false } = {}) {
  const state = {
    batch: { id: batchId, chronicleId, actorUserId: actorId, completedAt: null },
    item: { id: itemId, batchId, operation: 'update_event', status: 'pending', resultCode: null, resultUpdatedAt: null },
    closeAttempts: 0,
    eventWrites: 0,
  }
  let shouldFailClose = failCloseOnce
  const db = {
    $queryRaw: async (strings, ...values) => {
      assert.match(strings.join('?'), /FOR UPDATE/)
      assert.deepEqual(values, [batchId, chronicleId, actorId])
      return [{ id: batchId }]
    },
    chronicle: { findFirst: async ({ where }) => where.id === chronicleId && where.narratorId === actorId ? { id: chronicleId } : null },
    chronicleAiProposalImport: {
      findFirst: async ({ where }) => where.id === batchId && where.chronicleId === chronicleId && where.actorUserId === actorId ? { id: batchId } : null,
      updateMany: async ({ where, data }) => {
        state.closeAttempts += 1
        if (shouldFailClose) { shouldFailClose = false; throw new Error('simulated batch close failure') }
        if (where.id !== batchId || state.batch.completedAt !== null) return { count: 0 }
        state.batch.completedAt = data.completedAt
        return { count: 1 }
      },
    },
    chronicleAiProposalImportItem: {
      findFirst: async ({ where }) => where.id === itemId && where.batchId === batchId ? { ...state.item } : null,
      updateMany: async ({ where, data }) => {
        if (where.id !== itemId || where.batchId !== batchId || where.status !== state.item.status) return { count: 0 }
        Object.assign(state.item, data)
        return { count: 1 }
      },
      count: async ({ where }) => where.status === 'pending' && state.item.status === 'pending' ? 1 : 0,
    },
    $transaction: async (callback, options) => {
      assert.equal(options?.isolationLevel, 'ReadCommitted')
      const before = structuredClone(state)
      try { return await callback(db) }
      catch (error) { Object.assign(state, before); throw error }
    },
  }
  return { controller: new ChronicleAiProposalAuditController(db), state, actorId }
}

test('audit result and batch close roll back together, then retry closes the record without reapplying the event', async () => {
  const { controller, state, actorId } = fixture({ failCloseOnce: true })
  const request = { user: { id: actorId } }
  const body = { status: 'applied', resultCode: 'APPLIED' }

  await assert.rejects(controller.recordResult(request, chronicleId, batchId, itemId, body), /simulated batch close failure/)
  assert.equal(state.item.status, 'pending')
  assert.equal(state.batch.completedAt, null)
  assert.equal(state.eventWrites, 0)

  assert.deepEqual(await controller.recordResult(request, chronicleId, batchId, itemId, body), { recorded: true, status: 'applied' })
  assert.equal(state.item.status, 'applied')
  assert.equal(state.item.resultCode, 'APPLIED')
  assert.ok(state.batch.completedAt instanceof Date)
  assert.equal(state.eventWrites, 0)
})

test('repeating the same audit result is idempotent and a conflicting result cannot overwrite history', async () => {
  const { controller, state, actorId } = fixture()
  const request = { user: { id: actorId } }
  const body = { status: 'applied', resultCode: 'APPLIED' }

  await controller.recordResult(request, chronicleId, batchId, itemId, body)
  const completedAt = state.batch.completedAt
  await controller.recordResult(request, chronicleId, batchId, itemId, body)
  assert.equal(state.item.status, 'applied')
  assert.equal(state.batch.completedAt, completedAt)
  await assert.rejects(controller.recordResult(request, chronicleId, batchId, itemId, { status: 'failed', resultCode: 'APPLY_FAILED' }))
  assert.equal(state.item.status, 'applied')
  assert.equal(state.item.resultCode, 'APPLIED')
})

test('revision-guarded event audit rejects an unrelated result timestamp without changing state', async () => {
  const { controller, state, actorId } = fixture()
  await assert.rejects(
    controller.recordResult({ user: { id: actorId } }, chronicleId, batchId, itemId, {
      status: 'applied', resultCode: 'APPLIED', resultUpdatedAt: '2026-12-14T17:00:00.000Z',
    }),
    error => error.getResponse().code === 'INVALID_AI_PROPOSAL_AUDIT',
  )
  assert.equal(state.item.status, 'pending')
  assert.equal(state.batch.completedAt, null)
})
