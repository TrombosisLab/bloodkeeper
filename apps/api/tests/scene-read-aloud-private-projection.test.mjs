import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const { ChronicleSessionWorkStatus } = require('@prisma/client')
const { LoadChronicleSessionWorkspaceUseCase } = require('../dist/chronicles/application/load-chronicle-session-workspace.use-case.js')

const privateReadAloud = 'QA_PRIVATE_READ_ALOUD_84: la grabación repite el nombre del farero.'
const privatePreparation = 'QA_PRIVATE_PREPARATION_84: no revelar el origen de la cinta.'

function makeUseCase(role, { sessionExists = true } = {}) {
  const scenes = [
    {
      id: 'scene-pending', title: 'Escena actual', purpose: 'Preparar la entrada',
      narrativePhase: 'investigation', intensity: 2,
      narrativeContext: { readAloud: privateReadAloud, activationCondition: 'Al entrar en el andén' },
      sortOrder: 0, status: ChronicleSessionWorkStatus.PENDING, revision: 3,
    },
    {
      id: 'scene-completed', title: 'Escena anterior', purpose: null,
      narrativePhase: null, intensity: null,
      narrativeContext: { readAloud: 'QA_PRIVATE_COMPLETED_SCENE_84' },
      sortOrder: 1, status: ChronicleSessionWorkStatus.COMPLETED, revision: 2,
    },
  ]
  const preparationItems = [{
    id: 'prep-private', text: privatePreparation, sortOrder: 0,
    status: ChronicleSessionWorkStatus.PENDING, revision: 1,
  }, {
    id: 'prep-completed', text: 'QA_PREPARATION_COMPLETED_84', sortOrder: 1,
    status: ChronicleSessionWorkStatus.COMPLETED, revision: 1,
  }]
  const database = {
    chronicleSession: { findFirst: async () => sessionExists ? { id: 'session-qa' } : null },
    chronicleSessionScene: { findMany: async () => scenes },
    chronicleSessionPreparationItem: { findMany: async () => preparationItems },
  }
  const participants = { findActiveMembership: async () => role ? { role } : null }
  return new LoadChronicleSessionWorkspaceUseCase(database, participants)
}

test('narrator receives exact read-aloud text and private preparation for every scene', async () => {
  const workspace = await makeUseCase('narrator').execute('narrator-qa', 'chronicle-qa', 'session-qa')
  assert.equal(workspace.scenes.length, 2)
  assert.equal(workspace.scenes[0].narrativeContext.readAloud, privateReadAloud)
  assert.equal(workspace.preparationItems[0].text, privatePreparation)
  assert.deepEqual(workspace.progress, { completed: 1, total: 2, percentage: 50 })
})

test('player receives only the current scene and no narrative context, read-aloud or preparation data', async () => {
  const workspace = await makeUseCase('player').execute('player-qa', 'chronicle-qa', 'session-qa')
  assert.equal(workspace.scenes.length, 1)
  assert.equal(workspace.scenes[0].id, 'scene-pending')
  assert.equal(Object.hasOwn(workspace.scenes[0], 'narrativeContext'), false)
  assert.deepEqual(workspace.preparationItems, [])
  assert.deepEqual(workspace.progress, { completed: 0, total: 0, percentage: 0 })
  const serialized = JSON.stringify(workspace)
  assert.equal(serialized.includes(privateReadAloud), false)
  assert.equal(serialized.includes(privatePreparation), false)
  assert.equal(serialized.includes('QA_PRIVATE_COMPLETED_SCENE_84'), false)
})

test('inactive membership is denied and a missing session returns no workspace', async () => {
  await assert.rejects(() => makeUseCase(null).execute('outsider-qa', 'chronicle-qa', 'session-qa'))
  assert.equal(await makeUseCase('narrator', { sessionExists: false }).execute('narrator-qa', 'chronicle-qa', 'missing'), null)
})
