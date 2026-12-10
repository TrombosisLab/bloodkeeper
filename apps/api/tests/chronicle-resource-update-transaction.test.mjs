import assert from 'node:assert/strict'
import test from 'node:test'
import 'reflect-metadata'
import { ChronicleResourceController } from '../dist/chronicles/presentation/chronicle-resource.controller.js'

const ownerId = '10000000-0000-4000-8000-000000000001'
const chronicleId = '20000000-0000-4000-8000-000000000001'
const resourceId = '30000000-0000-4000-8000-000000000001'
const timestamp = new Date('2026-09-19T10:00:00.000Z')

const request = { user: { id: ownerId } }
const binding = {
  chronicleId,
  resourceId,
  status: 'attached',
  visibility: 'narrator_only',
}
const resource = {
  id: resourceId,
  kind: 'DOCUMENT',
  name: 'Documento inicial',
  summary: null,
  narratorNotes: null,
  metadata: null,
  status: 'active',
  createdAt: timestamp,
  updatedAt: timestamp,
}

test('chronicle resource update changes global data and binding in one transaction', async () => {
  const calls = []
  let currentResource = resource
  let currentBinding = binding
  const current = () => ({ ...currentResource, bindings: [currentBinding] })
  const transaction = {
    libraryResource: {
      async update(input) {
        calls.push(['resource', input])
        currentResource = { ...currentResource, name: input.data.name }
        return currentResource
      },
    },
    chronicleResourceBinding: {
      async update(input) {
        calls.push(['binding', input])
        currentBinding = { ...currentBinding, visibility: input.data.visibility }
        return currentBinding
      },
    },
    chronicleResourceAudience: {
      async deleteMany(input) {
        calls.push(['audience', input])
      },
    },
  }
  const database = {
    libraryResource: {
      async findFirst() {
        return current()
      },
    },
    temporaryResourceInstance: { async findFirst() { return null } },
    async $transaction(callback) {
      calls.push(['transaction'])
      return callback(transaction)
    },
  }
  const participants = {
    async findActiveMembership() {
      return { role: 'narrator' }
    },
  }
  const controller = new ChronicleResourceController(database, participants)

  const result = await controller.update(
    request,
    chronicleId,
    resourceId,
    { name: 'Documento actualizado', visibility: 'chronicle_participants' },
  )

  assert.equal(result.name, 'Documento actualizado')
  assert.equal(result.visibility, 'chronicle_participants')
  assert.deepEqual(calls.map(([name]) => name), [
    'transaction',
    'resource',
    'binding',
    'audience',
  ])
})

test('chronicle resource update rejects a concurrent edit using the expected updatedAt guard', async () => {
  const calls = []
  const current = { ...resource, bindings: [binding] }
  const database = {
    libraryResource: { async findFirst() { return current } },
    temporaryResourceInstance: { async findFirst() { return null } },
    async $transaction(callback) {
      return callback({ libraryResource: { async updateMany(input) { calls.push(input); return { count: 0 } } } })
    },
  }
  const participants = { async findActiveMembership() { return { role: 'narrator' } } }
  const controller = new ChronicleResourceController(database, participants)

  await assert.rejects(
    controller.update(request, chronicleId, resourceId, { name: 'Cambiar', expectedUpdatedAt: timestamp.toISOString() }),
    (error) => error.getStatus() === 409,
  )
  assert.deepEqual(calls[0].where, {
    id: resourceId,
    ownerId,
    status: 'active',
    updatedAt: timestamp,
    bindings: { some: { chronicleId, status: { in: ['attached', 'archived'] } } },
  })
})

test('chronicle resource update returns the guarded row without changing its binding visibility', async () => {
  const calls = []
  const updated = { ...resource, name: 'Guardado', updatedAt: new Date('2026-09-19T10:01:00.000Z') }
  let lookupCount = 0
  const database = {
    libraryResource: { async findFirst() { lookupCount += 1; return { ...(lookupCount === 1 ? resource : updated), bindings: [binding] } } },
    temporaryResourceInstance: { async findFirst() { return null } },
    async $transaction(callback) {
      return callback({ libraryResource: {
        async updateMany(input) { calls.push(input); return { count: 1 } },
        async findUnique(input) { calls.push(['findUnique', input]); return updated },
      } })
    },
  }
  const participants = { async findActiveMembership() { return { role: 'narrator' } } }
  const controller = new ChronicleResourceController(database, participants)
  const result = await controller.update(request, chronicleId, resourceId, { name: 'Guardado', expectedUpdatedAt: timestamp.toISOString() })
  assert.equal(result.name, 'Guardado')
  assert.equal(result.visibility, 'narrator_only')
  assert.deepEqual(calls[0].data, { name: 'Guardado' })
})

test('chronicle resource update rejects a location parent that is not active and attached to the chronicle', async () => {
  const location = { ...resource, kind: 'LOCATION', bindings: [binding] }
  const database = {
    libraryResource: { async findFirst(input) { return input.select ? null : location } },
    temporaryResourceInstance: { async findFirst() { return null } },
    async $transaction() { throw new Error('The update transaction must not run for an invalid parent.') },
  }
  const participants = { async findActiveMembership() { return { role: 'narrator' } } }
  const controller = new ChronicleResourceController(database, participants)
  await assert.rejects(
    controller.update(request, chronicleId, resourceId, { metadata: { parentLocationId: '40000000-0000-4000-8000-000000000001' } }),
    (error) => error.getStatus() === 400,
  )
})
