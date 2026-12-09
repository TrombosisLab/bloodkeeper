import assert from 'node:assert/strict'
import test from 'node:test'
import { TemporaryResourceController } from '../dist/chronicles/presentation/temporary-resource.controller.js'
import { ConflictException, ForbiddenException } from '@nestjs/common'

const chronicleId = '11111111-1111-4111-8111-111111111111'
const ownerId = '22222222-2222-4222-8222-222222222222'
const slotId = '33333333-3333-4333-8333-333333333333'
const instanceId = '44444444-4444-4444-8444-444444444444'
const resourceId = '55555555-5555-4555-8555-555555555555'
const sessionId = '66666666-6666-4666-8666-666666666666'
const sceneId = '77777777-7777-4777-8777-777777777777'
const request = { user: { id: ownerId } }

function fixture({ role = 'narrator', openSession = null } = {}) {
  const calls = []
  const instance = { id: instanceId, slotId, resourceId, state: 'IN_USE' }
  const slot = { id: slotId, ownerId, chronicleId, status: 'active', instances: [instance] }
  const db = {
    temporaryResourceSlot: {
      findFirst: async () => slot,
      findMany: async () => [],
    },
    temporaryResourceInstance: {
      updateMany: async ({ where, data }) => { calls.push(['update', where, data]); return { count: 1 } },
      findUnique: async () => ({ id: instanceId, state: 'RELEASED' }),
    },
    chronicleSessionResource: {
      findFirst: async () => openSession,
      createMany: async ({ data, skipDuplicates }) => { calls.push(['sessions', data, skipDuplicates]); return { count: data.length } },
    },
    chronicleSession: { findMany: async () => [{ id: sessionId }] },
    chronicleSessionScene: { findMany: async () => [{ id: sceneId }] },
    chronicleResourceBinding: { findUnique: async () => ({ id: 'binding', status: 'attached' }) },
    directorSceneResource: { createMany: async ({ data, skipDuplicates }) => { calls.push(['scenes', data, skipDuplicates]); return { count: data.length } } },
    $transaction: async (callback, options) => { calls.push(['transaction', options]); return callback(db) },
  }
  const participants = { findActiveMembership: async () => role ? { role } : null }
  const controller = new TemporaryResourceController(db, participants)
  return { controller, db, calls }
}

test('solo el narrador de la crónica puede consultar los espacios temporales', async () => {
  const { controller } = fixture({ role: 'player' })
  await assert.rejects(controller.list(request, chronicleId), ForbiddenException)
})

test('no se libera un uso mientras siga vinculado a una sesión en preparación', async () => {
  const { controller, calls } = fixture({ openSession: { sessionId: 'session-open' } })
  await assert.rejects(controller.release(request, chronicleId, slotId, instanceId), ConflictException)
  assert.equal(calls.some(([kind]) => kind === 'update'), false)
})

test('liberar conserva el uso histórico y registra estado RELEASED', async () => {
  const { controller, calls } = fixture()
  const result = await controller.release(request, chronicleId, slotId, instanceId)
  assert.equal(result.state, 'RELEASED')
  assert.equal(calls.some(([kind]) => kind === 'transaction'), true)
  assert.equal(calls.some(([kind, , data]) => kind === 'update' && data.state === 'RELEASED'), true)
})

test('añade una instancia existente a sesiones y escenas abiertas sin reemplazar vínculos', async () => {
  const { controller, calls } = fixture()
  const result = await controller.attach(request, chronicleId, slotId, instanceId, { sessionIds: [sessionId], sceneIds: [sceneId] })
  assert.deepEqual(result, { attachedSessionIds: [sessionId], attachedSceneIds: [sceneId] })
  assert.equal(calls.some(([kind]) => kind === 'sessions'), true)
  assert.equal(calls.some(([kind]) => kind === 'scenes'), true)
})
