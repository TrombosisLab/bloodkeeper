import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const { DatabaseService } = require('../dist/database/database.service.js')
const { PrismaAuthUserRepository } = require('../dist/auth/infrastructure/prisma-auth-user.repository.js')
const { ScryptPasswordHasher } = require('../dist/auth/infrastructure/scrypt-password-hasher.js')
const api = process.env.BK_TEST_API_URL ?? 'http://127.0.0.1:3000'

async function login(username, password) {
  const response = await fetch(`${api}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  assert.equal(response.status, 200, await response.text())
  const cookie = response.headers.get('set-cookie')
  assert.ok(cookie)
  return cookie.split(';')[0]
}

async function request(cookie, path, method, body) {
  const response = await fetch(`${api}${path}`, {
    method,
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null, text }
}

test('HTTP session workspace persists read-aloud for narrator and excludes it from player login', async () => {
  const database = new DatabaseService()
  const users = new PrismaAuthUserRepository(database)
  const passwords = new ScryptPasswordHasher()
  const suffix = randomUUID()
  const narratorUsername = `read-aloud-narrator-${suffix}`
  const playerUsername = `read-aloud-player-${suffix}`
  const narratorPassword = `QA-${randomUUID()}`
  const playerPassword = `QA-${randomUUID()}`
  let narratorId = null
  let playerId = null
  let chronicleId = null

  await database.$connect()
  try {
    const narrator = await users.create({
      username: narratorUsername,
      displayName: `Narrador QA lectura ${suffix}`,
      passwordHash: await passwords.hash(narratorPassword),
      status: 'active',
      roles: ['narrator', 'player'],
    })
    narratorId = narrator.id
    const player = await users.create({
      username: playerUsername,
      displayName: `Jugador QA lectura ${suffix}`,
      passwordHash: await passwords.hash(playerPassword),
      status: 'active',
      roles: ['player'],
    })
    playerId = player.id

    const narratorCookie = await login(narratorUsername, narratorPassword)
    const playerCookie = await login(playerUsername, playerPassword)
    const chronicle = await request(narratorCookie, '/chronicles', 'POST', {
      name: `QA Lectura privacidad ${suffix}`,
      description: 'Crónica temporal sintética para prueba automatizada.',
    })
    assert.equal(chronicle.status, 201, chronicle.text)
    chronicleId = chronicle.body.id

    await database.chronicleParticipant.create({
      data: { chronicleId, userId: playerId, role: 'PLAYER' },
    })
    const createdSession = await request(narratorCookie, `/chronicles/${chronicleId}/sessions`, 'POST', {
      title: 'Sesión QA lectura privada',
      summary: 'Sesión sintética para validar la proyección por rol.',
      narratorNotes: 'QA_PRIVATE_SESSION_NOTE: solo dirección.',
    })
    assert.equal(createdSession.status, 201, createdSession.text)
    const sessionId = createdSession.body.id
    const privateText = 'Lectura QA: la lluvia cae sobre el andén.\n\n—¿Has oído mi nombre? —pregunta Inés.\n\nLiteral: </textarea><script>window.__QA=1</script>'
    const createdScene = await request(narratorCookie, `/chronicles/${chronicleId}/sessions/${sessionId}/workspace/scenes`, 'POST', {
      title: 'Escena QA de lectura',
      purpose: 'Comprobar persistencia y privacidad.',
      narrativePhase: 'investigation',
      intensity: 2,
      narrativeContext: { readAloud: privateText, activationCondition: 'Al entrar al andén.' },
      completed: false,
    })
    assert.equal(createdScene.status, 201, createdScene.text)
    assert.equal(createdScene.body.narrativeContext.readAloud, privateText)

    const privatePreparation = await request(narratorCookie, `/chronicles/${chronicleId}/sessions/${sessionId}/workspace/preparation-items`, 'POST', {
      text: 'QA_PRIVATE_PREPARATION: no revelar el origen de la cinta.',
      completed: false,
    })
    assert.equal(privatePreparation.status, 201, privatePreparation.text)

    const workspacePath = `/chronicles/${chronicleId}/sessions/${sessionId}/workspace`
    const narratorWorkspace = await request(narratorCookie, workspacePath, 'GET')
    assert.equal(narratorWorkspace.status, 200, narratorWorkspace.text)
    assert.equal(narratorWorkspace.body.scenes[0].narrativeContext.readAloud, privateText)
    assert.equal(narratorWorkspace.body.preparationItems[0].text, 'QA_PRIVATE_PREPARATION: no revelar el origen de la cinta.')

    const playerWorkspace = await request(playerCookie, workspacePath, 'GET')
    assert.equal(playerWorkspace.status, 200, playerWorkspace.text)
    assert.equal(playerWorkspace.body.scenes.length, 1)
    assert.equal(playerWorkspace.body.scenes[0].id, createdScene.body.id)
    assert.equal(Object.hasOwn(playerWorkspace.body.scenes[0], 'narrativeContext'), false)
    assert.deepEqual(playerWorkspace.body.preparationItems, [])
    assert.deepEqual(playerWorkspace.body.progress, { completed: 0, total: 0, percentage: 0 })
    const playerPayload = JSON.stringify(playerWorkspace.body)
    assert.equal(playerPayload.includes(privateText), false)
    assert.equal(playerPayload.includes('QA_PRIVATE_SESSION_NOTE'), false)
    assert.equal(playerPayload.includes('QA_PRIVATE_PREPARATION'), false)
  } finally {
    if (chronicleId !== null) {
      await database.chronicleSessionPreparationItem.deleteMany({ where: { chronicleId } })
      await database.chronicleSessionScene.deleteMany({ where: { chronicleId } })
      await database.chronicleSession.deleteMany({ where: { chronicleId } })
      await database.chronicleParticipant.deleteMany({ where: { chronicleId } })
      await database.chronicle.deleteMany({ where: { id: chronicleId } })
    }
    if (narratorId !== null) await database.user.deleteMany({ where: { id: narratorId } })
    if (playerId !== null) await database.user.deleteMany({ where: { id: playerId } })
    await database.$disconnect()
  }
})
