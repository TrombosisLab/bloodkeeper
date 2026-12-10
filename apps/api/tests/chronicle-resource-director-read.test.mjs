import assert from 'node:assert/strict'
import test from 'node:test'
import 'reflect-metadata'
import { ChronicleResourceController } from '../dist/chronicles/presentation/chronicle-resource.controller.js'

const ownerId = '10000000-0000-4000-8000-000000000001'
const chronicleId = '20000000-0000-4000-8000-000000000001'
const sceneId = '30000000-0000-4000-8000-000000000001'
const resourceId = '40000000-0000-4000-8000-000000000001'
const req = { user: { id: ownerId } }
const resource = { id: resourceId, ownerId, kind: 'NPC', name: 'Irene', summary: 'Vampira independiente', narratorNotes: 'No mostrar a jugadores', metadata: { npcDossier: { narrative: { ambition: 'Escapar' } } }, status: 'active', createdAt: new Date('2026-01-01T00:00:00.000Z'), updatedAt: new Date('2026-01-02T00:00:00.000Z') }

function fixture({ role = 'narrator', sceneExists = true, sceneLinks = [sceneId], bindingStatus = 'archived' } = {}) {
  const binding = { chronicleId, resourceId, status: bindingStatus, visibility: 'narrator_only', audiences: [], directorLinks: sceneLinks.map(id => ({ sceneId: id })) }
  const db = {
    chronicleSessionScene: { async findFirst({ where }) { return sceneExists && where.id === sceneId && where.chronicleId === chronicleId ? { id: sceneId } : null } },
    chronicleResourceBinding: { async findUnique({ where }) { return where.chronicleId_resourceId.chronicleId === chronicleId ? binding : null } },
    libraryResource: { async findFirst({ where }) { return where.id === resourceId && where.ownerId === ownerId ? resource : null } },
  }
  const participants = { async findActiveMembership() { return { role } } }
  return new ChronicleResourceController(db, participants)
}

test('scene reader returns narrator-only data for a released historical binding linked to that exact scene', async () => {
  const result = await fixture().readSceneLinked(req, chronicleId, sceneId, resourceId)
  assert.equal(result.name, 'Irene')
  assert.equal(result.narratorNotes, 'No mostrar a jugadores')
  assert.deepEqual(result.metadata, resource.metadata)
  assert.equal(result.status, 'archived')
})

test('scene reader hides resources without that scene link and denies players', async () => {
  await assert.rejects(fixture({ sceneLinks: [] }).readSceneLinked(req, chronicleId, sceneId, resourceId), error => error.getStatus() === 404)
  await assert.rejects(fixture({ sceneExists: false }).readSceneLinked(req, chronicleId, sceneId, resourceId), error => error.getStatus() === 404)
  await assert.rejects(fixture({ role: 'player' }).readSceneLinked(req, chronicleId, sceneId, resourceId), error => error.getStatus() === 403)
})
