import assert from 'node:assert/strict'
import test from 'node:test'
import 'reflect-metadata'
import { LibraryResourceController } from '../dist/chronicles/presentation/library-resource.controller.js'

const ownerId = '10000000-0000-4000-8000-000000000001'
const request = userId => ({ user: { id: userId } })
const createdAt = new Date('2026-12-01T10:00:00.000Z')
const updatedAt = new Date('2026-12-02T10:00:00.000Z')

test('resource catalog is paginated, owner-scoped, and omits private dossier fields', async () => {
  const calls = []
  const rows = [1, 2, 3].map(index => ({
    id: `resource-${index}`, kind: 'npc', name: `PNJ ${index}`, summary: 'Resumen', status: 'archived', createdAt, updatedAt,
    narratorNotes: 'NO_INCLUIR_NOTAS', metadata: { npcDossier: { narrative: { fears: 'NO_INCLUIR_DOSSIER' } } },
  }))
  const controller = new LibraryResourceController({ libraryResource: { async findMany(query) { calls.push(query); return rows } } }, {})

  const result = await controller.catalog(request(ownerId), { status: 'archived', limit: '2', offset: '4' })
  assert.deepEqual(calls, [{
    where: { ownerId, status: 'archived', OR: [{ temporaryInstance: { is: null } }, { temporaryInstance: { is: { state: 'PROMOTED' } } }] },
    orderBy: [{ name: 'asc' }, { id: 'asc' }], skip: 4, take: 3,
    select: { id: true, kind: true, name: true, summary: true, status: true, createdAt: true, updatedAt: true },
  }])
  assert.equal(result.nextOffset, 6)
  assert.deepEqual(result.items, [1, 2].map(index => ({
    id: `resource-${index}`, kind: 'npc', name: `PNJ ${index}`, summary: 'Resumen', status: 'archived',
    createdAt: createdAt.toISOString(), updatedAt: updatedAt.toISOString(),
  })))
  assert.ok(!JSON.stringify(result).includes('NO_INCLUIR'))
})

test('resource catalog rejects invalid pagination instead of returning a partial list', async () => {
  const controller = new LibraryResourceController({ libraryResource: { async findMany() { throw new Error('must not query') } } }, {})
  await assert.rejects(controller.catalog(request(ownerId), { limit: '101', offset: '0' }), error => error.getStatus() === 400)
  await assert.rejects(controller.catalog(request(ownerId), { limit: '10', offset: '-1' }), error => error.getStatus() === 400)
})
