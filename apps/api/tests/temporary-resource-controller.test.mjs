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

function fixture({ role = 'narrator', openSession = null, instanceState = 'IN_USE', sessionIds = [sessionId], sceneIds = [sceneId] } = {}) {
  const calls = []
  const instance = { id: instanceId, slotId, resourceId, state: instanceState }
  const slot = { id: slotId, ownerId, chronicleId, status: 'active', label: 'TEMP', instances: [instance] }
  const db = {
    temporaryResourceSlot: {
      findFirst: async () => slot,
      findMany: async () => [],
      updateMany: async ({ where, data }) => { calls.push(['rename', where, data]); if (where.label !== undefined && where.label !== slot.label) return { count: 0 }; slot.label = data.label; return { count: 1 } },
      update: async ({ data }) => { slot.label = data.label; return slot },
    },
    temporaryResourceInstance: {
      updateMany: async ({ where, data }) => { calls.push(['update', where, data]); if (where.state && where.state !== instance.state) return { count: 0 }; Object.assign(instance, data); return { count: 1 } },
      findUnique: async () => ({ ...instance }),
    },
    chronicleSessionResource: {
      findFirst: async () => openSession,
      createMany: async ({ data, skipDuplicates }) => { calls.push(['sessions', data, skipDuplicates]); return { count: data.length } },
    },
    chronicleSession: { findMany: async ({ where }) => { calls.push(['availableSessions', where]); return sessionIds.map(id => ({ id })) } },
    chronicleSessionScene: { findMany: async ({ where }) => { calls.push(['availableScenes', where]); return sceneIds.map(id => ({ id })) } },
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

test('solo una identidad en uso puede promocionarse; una identidad liberada conserva su estado histórico', async () => {
  const active = fixture()
  const promoted = await active.controller.promote(request, chronicleId, slotId, instanceId)
  assert.equal(promoted.state, 'PROMOTED')
  assert.equal(active.calls.some(([kind, where]) => kind === 'update' && where.state === 'IN_USE'), true)

  const released = fixture({ instanceState: 'RELEASED' })
  await assert.rejects(released.controller.promote(request, chronicleId, slotId, instanceId), ConflictException)
  assert.equal(released.calls.some(([kind]) => kind === 'update'), false)
})

test('renombrar un espacio compara la etiqueta anterior atómicamente cuando el importador la proporciona', async () => {
  const { controller, calls } = fixture()
  const slot = await controller.rename(request, chronicleId, slotId, { label: 'TEMP — nuevo', expectedLabel: 'TEMP' })
  assert.equal(slot.label, 'TEMP — nuevo')
  assert.equal(calls.some(([kind, where]) => kind === 'rename' && where.label === 'TEMP'), true)
})

test('una promoción concurrente solo gana una vez', async () => {
  const { controller, db, calls } = fixture()
  db.temporaryResourceInstance.updateMany = async ({ where, data }) => {
    calls.push(['update', where, data])
    return { count: 0 }
  }
  await assert.rejects(controller.promote(request, chronicleId, slotId, instanceId), ConflictException)
})

test('añade una instancia existente a sesiones y escenas abiertas sin reemplazar vínculos', async () => {
  const { controller, calls } = fixture()
  const result = await controller.attach(request, chronicleId, slotId, instanceId, { sessionIds: [sessionId], sceneIds: [sceneId] })
  assert.deepEqual(result, { attachedSessionIds: [sessionId], attachedSceneIds: [sceneId] })
  assert.equal(calls.some(([kind]) => kind === 'sessions'), true)
  assert.equal(calls.some(([kind]) => kind === 'scenes'), true)
})

test('mantiene una misma identidad vinculada a varias sesiones abiertas y a sus escenas', async () => {
  const secondSessionId = '88888888-8888-4888-8888-888888888888'
  const secondSceneId = '99999999-9999-4999-8999-999999999999'
  const { controller, calls } = fixture({ sessionIds: [sessionId, secondSessionId], sceneIds: [sceneId, secondSceneId] })
  const result = await controller.attach(request, chronicleId, slotId, instanceId, {
    sessionIds: [sessionId, secondSessionId],
    sceneIds: [sceneId, secondSceneId],
  })
  assert.deepEqual(result, {
    attachedSessionIds: [sessionId, secondSessionId],
    attachedSceneIds: [sceneId, secondSceneId],
  })
  const sessionWrite = calls.find(([kind]) => kind === 'sessions')
  const sceneWrite = calls.find(([kind]) => kind === 'scenes')
  assert.deepEqual(sessionWrite[1].map(item => item.sessionId), [sessionId, secondSessionId])
  assert.deepEqual(sceneWrite[1].map(item => item.sceneId), [sceneId, secondSceneId])
  assert.equal(sessionWrite[2], true)
  assert.equal(sceneWrite[2], true)
  assert.deepEqual(calls.find(([kind]) => kind === 'availableSessions')[1].status, 'PREPARATION')
  assert.deepEqual(calls.find(([kind]) => kind === 'availableScenes')[1].sessionId.in, [sessionId, secondSessionId])
})
