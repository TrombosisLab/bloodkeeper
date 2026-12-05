import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'

import { DatabaseService } from '../dist/database/database.service.js'
import { PrismaAuthUserRepository } from '../dist/auth/infrastructure/prisma-auth-user.repository.js'
import { ScryptPasswordHasher } from '../dist/auth/infrastructure/scrypt-password-hasher.js'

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
    headers: {
      Cookie: cookie,
      'Content-Type': 'application/json',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null, text }
}

test('HTTP story lifecycle validates transitions, revision conflicts and preserves narrative links', async () => {
  const database = new DatabaseService()
  const users = new PrismaAuthUserRepository(database)
  const passwords = new ScryptPasswordHasher()
  const suffix = randomUUID()
  const username = `story-lifecycle-${suffix}`
  const password = `story-lifecycle-${randomUUID()}`
  await database.$connect()
  const narrator = await users.create({
    username,
    displayName: 'Narrador ciclo historia QA',
    passwordHash: await passwords.hash(password),
    status: 'active',
    roles: ['narrator', 'player'],
  })

  let chronicleId = null
  try {
    const cookie = await login(username, password)
    const chronicleResponse = await request(cookie, '/chronicles', 'POST', {
      name: `Cronica ciclo historia ${suffix}`,
      description: 'Prueba de integración autocontenida del ciclo V4.',
    })
    assert.equal(chronicleResponse.status, 201, chronicleResponse.text)
    chronicleId = chronicleResponse.body.id
    const activeChronicle = await request(cookie, `/chronicles/${chronicleId}/lifecycle`, 'PATCH', { nextStatus: 'active' })
    assert.equal(activeChronicle.status, 200, activeChronicle.text)
    assert.equal(activeChronicle.body.status, 'active')

    const base = `/chronicles/${chronicleId}/stories`
    const created = await request(cookie, base, 'POST', {
      title: 'Historia de ciclo de vida QA',
      type: 'main_arc',
      premise: null,
      stakes: null,
      narratorNotes: 'Nota privada de ciclo QA.',
      sharedSummary: null,
      visibility: 'narrator_only',
    })
    assert.equal(created.status, 201, created.text)
    const storyId = created.body.id
    assert.equal(created.body.status, 'planned')
    assert.equal(created.body.revision, 1)

    const invalidNoResolution = await request(cookie, `${base}/${storyId}/complete`, 'POST', {
      expectedRevision: 1,
      operationId: randomUUID(),
      resolution: '',
      confirmed: true,
    })
    assert.equal(invalidNoResolution.status, 400)

    const invalidNoConfirmation = await request(cookie, `${base}/${storyId}/complete`, 'POST', {
      expectedRevision: 1,
      operationId: randomUUID(),
      resolution: 'Resolución sintética de la prueba.',
      confirmed: false,
    })
    assert.equal(invalidNoConfirmation.status, 400)

    const completeBeforeActivation = await request(cookie, `${base}/${storyId}/complete`, 'POST', {
      expectedRevision: 1,
      operationId: randomUUID(),
      resolution: 'Resolución sintética de la prueba.',
      confirmed: true,
    })
    assert.equal(completeBeforeActivation.status, 409)

    const activated = await request(cookie, `${base}/${storyId}/activate`, 'POST', { expectedRevision: 1 })
    assert.equal(activated.status, 201, activated.text)
    assert.equal(activated.body.status, 'active')
    assert.equal(activated.body.revision, 2)

    const duplicateActivation = await request(cookie, `${base}/${storyId}/activate`, 'POST', { expectedRevision: 2 })
    assert.equal(duplicateActivation.status, 409)

    const sessionResponse = await request(cookie, `/chronicles/${chronicleId}/sessions`, 'POST', {
      title: 'Sesión archivada de ciclo QA',
      summary: 'Sesión sintética terminada para habilitar el cierre de historia.',
      narratorNotes: 'Solo datos desechables de integración.',
    })
    assert.equal(sessionResponse.status, 201, sessionResponse.text)
    const sessionId = sessionResponse.body.id
    assert.equal(sessionResponse.body.status, 'preparation')

    const completedSession = await request(cookie, `/chronicles/${chronicleId}/sessions/${sessionId}/complete`, 'PATCH')
    assert.equal(completedSession.status, 200, completedSession.text)
    assert.equal(completedSession.body.status, 'completed')

    const context = await request(cookie, `${base}/${storyId}/context`, 'PUT', {
      expectedRevision: 2,
      sessionIds: [sessionId],
      eventIds: [],
      characterIds: [],
      npcIds: [],
      locationIds: [],
      organizationIds: [],
    })
    assert.equal(context.status, 200, context.text)
    assert.equal(context.body.revision, 3)
    assert.deepEqual(context.body.sessions.map((session) => session.id), [sessionId])

    const milestone = await request(cookie, `${base}/${storyId}/milestones/hook`, 'PATCH', {
      expectedRevision: 3,
      status: 'achieved',
      note: 'Gancho sintético conservado al cambiar estados.',
    })
    assert.equal(milestone.status, 200, milestone.text)
    assert.equal(milestone.body.revision, 4)
    assert.equal(milestone.body.milestones.find((item) => item.key === 'hook').status, 'achieved')

    const progressNote = 'La sesión QA quedó vinculada y su avance permanece.'
    const progress = await request(cookie, `${base}/${storyId}/sessions/${sessionId}`, 'PATCH', {
      expectedRevision: 4,
      progressNotes: progressNote,
    })
    assert.equal(progress.status, 200, progress.text)
    assert.equal(progress.body.revision, 5)
    assert.equal(progress.body.sessions[0].progressNotes, progressNote)

    const staleArchive = await request(cookie, `${base}/${storyId}/archive`, 'POST', { expectedRevision: 4 })
    assert.equal(staleArchive.status, 409)
    const afterConflict = await request(cookie, `${base}/${storyId}`, 'GET')
    assert.equal(afterConflict.status, 200)
    assert.equal(afterConflict.body.status, 'active')
    assert.equal(afterConflict.body.revision, 5)
    assert.deepEqual(afterConflict.body.sessions.map((session) => session.id), [sessionId])
    assert.equal(afterConflict.body.sessions[0].progressNotes, progressNote)
    assert.equal(afterConflict.body.milestones.find((item) => item.key === 'hook').status, 'achieved')

    const completed = await request(cookie, `${base}/${storyId}/complete`, 'POST', {
      expectedRevision: 5,
      operationId: randomUUID(),
      resolution: 'Resolución sintética confirmada manualmente en la prueba.',
      confirmed: true,
    })
    assert.equal(completed.status, 201, completed.text)
    assert.equal(completed.body.status, 'completed')
    assert.equal(completed.body.revision, 6)
    assert.deepEqual(completed.body.sessions.map((session) => session.id), [sessionId])
    assert.equal(completed.body.sessions[0].progressNotes, progressNote)
    assert.equal(completed.body.milestones.find((item) => item.key === 'hook').status, 'achieved')

    const invalidReactivation = await request(cookie, `${base}/${storyId}/activate`, 'POST', { expectedRevision: 6 })
    assert.equal(invalidReactivation.status, 409)
    const archived = await request(cookie, `${base}/${storyId}/archive`, 'POST', { expectedRevision: 6 })
    assert.equal(archived.status, 201, archived.text)
    assert.equal(archived.body.status, 'archived')
    assert.equal(archived.body.revision, 7)
    assert.deepEqual(archived.body.sessions.map((session) => session.id), [sessionId])
    assert.equal(archived.body.sessions[0].progressNotes, progressNote)
    assert.equal(archived.body.milestones.find((item) => item.key === 'hook').status, 'achieved')
  } finally {
    if (chronicleId !== null) {
      await database.chronicleStoryCompletionOperation.deleteMany({ where: { story: { chronicleId } } })
      await database.chronicleStorySession.deleteMany({ where: { chronicleId } })
      await database.chronicleStoryEvent.deleteMany({ where: { chronicleId } })
      await database.chronicleStoryCharacter.deleteMany({ where: { chronicleId } })
      await database.chronicleStoryNpc.deleteMany({ where: { chronicleId } })
      await database.chronicleStoryLocation.deleteMany({ where: { chronicleId } })
      await database.chronicleStoryReminder.deleteMany({ where: { chronicleId } })
      await database.chronicleStoryMilestone.deleteMany({ where: { chronicleId } })
      await database.chronicleStory.deleteMany({ where: { chronicleId } })
      await database.chronicleSession.deleteMany({ where: { chronicleId } })
      await database.chronicleParticipant.deleteMany({ where: { chronicleId } })
      await database.chronicle.deleteMany({ where: { id: chronicleId } })
    }
    await database.user.deleteMany({ where: { id: narrator.id } })
    await database.$disconnect()
  }
})
