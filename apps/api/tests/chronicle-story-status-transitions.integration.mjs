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
  let participantResourceId = null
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

    participantResourceId = randomUUID()
    await database.libraryResource.create({ data: {
      id: participantResourceId,
      ownerId: narrator.id,
      kind: 'organization',
      name: 'Organización participante QA',
      summary: 'Recurso sintético para comprobar que una perspectiva se puede vincular sin perder notas.',
    } })
    await database.chronicleResourceBinding.create({ data: {
      chronicleId,
      resourceId: participantResourceId,
      visibility: 'narrator_only',
      status: 'attached',
    } })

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

    const readAloud = 'Texto leído en voz alta, sintético y privado para QA V4.'
    const firstSceneResponse = await request(cookie, `/chronicles/${chronicleId}/sessions/${sessionId}/workspace/scenes`, 'POST', {
      title: 'Escena sintética vinculada', purpose: 'Comprobar referencias de escena.', narrativePhase: null, intensity: 1, narrativeContext: { readAloud }, completed: false,
    })
    assert.equal(firstSceneResponse.status, 201, firstSceneResponse.text)
    const firstSceneId = firstSceneResponse.body.id
    assert.equal(firstSceneResponse.body.narrativeContext.readAloud, readAloud)
    const loadedWorkspace = await request(cookie, `/chronicles/${chronicleId}/sessions/${sessionId}/workspace`, 'GET')
    assert.equal(loadedWorkspace.status, 200, loadedWorkspace.text)
    assert.equal(loadedWorkspace.body.scenes.find((scene) => scene.id === firstSceneId)?.narrativeContext?.readAloud, readAloud)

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

    const secondSessionResponse = await request(cookie, `/chronicles/${chronicleId}/sessions`, 'POST', {
      title: 'Sesión adicional sintética de ciclo QA',
      summary: 'Sesión de prueba para añadir a la historia sin perder notas existentes.',
      narratorNotes: 'Datos ficticios y desechables.',
    })
    assert.equal(secondSessionResponse.status, 201, secondSessionResponse.text)
    const secondSessionId = secondSessionResponse.body.id
    const secondSceneResponse = await request(cookie, `/chronicles/${chronicleId}/sessions/${secondSessionId}/workspace/scenes`, 'POST', {
      title: 'Escena sintética de sesión vinculada', purpose: 'Pertenece a una sesión que se incorpora a esta historia.', narrativePhase: null, intensity: null, narrativeContext: null, completed: false,
    })
    assert.equal(secondSceneResponse.status, 201, secondSceneResponse.text)
    const secondSceneId = secondSceneResponse.body.id
    const secondCompleted = await request(cookie, `/chronicles/${chronicleId}/sessions/${secondSessionId}/complete`, 'PATCH')
    assert.equal(secondCompleted.status, 200, secondCompleted.text)

    const expandedContext = await request(cookie, `${base}/${storyId}/context`, 'PUT', {
      expectedRevision: 5,
      sessionIds: [sessionId, secondSessionId],
      eventIds: [],
      characterIds: [],
      npcIds: [],
      locationIds: [],
      organizationIds: [],
    })
    assert.equal(expandedContext.status, 200, expandedContext.text)
    assert.equal(expandedContext.body.revision, 6)
    assert.equal(expandedContext.body.sessions.length, 2)
    assert.equal(expandedContext.body.sessions.find((session) => session.id === sessionId).progressNotes, progressNote)

    const linkedParticipant = await request(cookie, `${base}/${storyId}/context`, 'PUT', {
      expectedRevision: 6,
      sessionIds: [sessionId, secondSessionId],
      eventIds: [],
      characterIds: [],
      npcIds: [],
      locationIds: [],
      organizationIds: [participantResourceId],
    })
    assert.equal(linkedParticipant.status, 200, linkedParticipant.text)
    assert.equal(linkedParticipant.body.revision, 7)
    assert.deepEqual(linkedParticipant.body.organizations.map((item) => item.id), [participantResourceId])
    assert.equal(linkedParticipant.body.sessions.find((session) => session.id === sessionId).progressNotes, progressNote)
    const unlinkedSessionResponse = await request(cookie, `/chronicles/${chronicleId}/sessions`, 'POST', { title: 'Sesión sin vínculo para la prueba', summary: 'No se incorpora al contexto de esta historia.', narratorNotes: 'Datos ficticios y desechables.' })
    assert.equal(unlinkedSessionResponse.status, 201, unlinkedSessionResponse.text)
    const unlinkedSessionId = unlinkedSessionResponse.body.id
    const unlinkedSceneResponse = await request(cookie, `/chronicles/${chronicleId}/sessions/${unlinkedSessionId}/workspace/scenes`, 'POST', { title: 'Escena en sesión no vinculada', purpose: 'No debe aceptarse como referencia en esta historia.', narrativePhase: null, intensity: null, narrativeContext: null, completed: false })
    assert.equal(unlinkedSceneResponse.status, 201, unlinkedSceneResponse.text)

    const guideCardId = randomUUID()
    const guideForScene = (sceneId) => ({ cards: [{ id: guideCardId, kind: 'clue', state: 'hidden', title: 'Pista sintética de escena', summary: '', narratorNote: '', x: 80, y: 80, knowledge: { references: [{ kind: 'scene', id: sceneId }] } }], connections: [] })
    const acceptedSceneReference = await request(cookie, `${base}/${storyId}`, 'PATCH', { expectedRevision: 7, narratorGuide: guideForScene(firstSceneId) })
    assert.equal(acceptedSceneReference.status, 200, acceptedSceneReference.text)
    assert.equal(acceptedSceneReference.body.revision, 8)
    const rejectedUnlinkedScene = await request(cookie, `${base}/${storyId}`, 'PATCH', { expectedRevision: 8, narratorGuide: guideForScene(unlinkedSceneResponse.body.id) })
    assert.equal(rejectedUnlinkedScene.status, 400, rejectedUnlinkedScene.text)
    const unchangedGuide = await request(cookie, `${base}/${storyId}`, 'GET')
    assert.equal(unchangedGuide.status, 200)
    assert.equal(unchangedGuide.body.revision, 8)
    assert.equal(unchangedGuide.body.narratorGuide.cards[0].knowledge.references[0].id, firstSceneId)

    const staleArchive = await request(cookie, `${base}/${storyId}/archive`, 'POST', { expectedRevision: 4 })
    assert.equal(staleArchive.status, 409)
    const afterConflict = await request(cookie, `${base}/${storyId}`, 'GET')
    assert.equal(afterConflict.status, 200)
    assert.equal(afterConflict.body.status, 'active')
    assert.equal(afterConflict.body.revision, 8)
    assert.deepEqual(afterConflict.body.sessions.map((session) => session.id), [sessionId, secondSessionId])
    assert.equal(afterConflict.body.sessions[0].progressNotes, progressNote)
    assert.equal(afterConflict.body.milestones.find((item) => item.key === 'hook').status, 'achieved')

    const completed = await request(cookie, `${base}/${storyId}/complete`, 'POST', {
      expectedRevision: 8,
      operationId: randomUUID(),
      resolution: 'Resolución sintética confirmada manualmente en la prueba.',
      confirmed: true,
    })
    assert.equal(completed.status, 201, completed.text)
    assert.equal(completed.body.status, 'completed')
    assert.equal(completed.body.revision, 9)
    assert.deepEqual(completed.body.sessions.map((session) => session.id), [sessionId, secondSessionId])
    assert.equal(completed.body.sessions[0].progressNotes, progressNote)
    assert.equal(completed.body.milestones.find((item) => item.key === 'hook').status, 'achieved')

    const invalidReactivation = await request(cookie, `${base}/${storyId}/activate`, 'POST', { expectedRevision: 9 })
    assert.equal(invalidReactivation.status, 409)
    const archived = await request(cookie, `${base}/${storyId}/archive`, 'POST', { expectedRevision: 9 })
    assert.equal(archived.status, 201, archived.text)
    assert.equal(archived.body.status, 'archived')
    assert.equal(archived.body.revision, 10)
    assert.deepEqual(archived.body.sessions.map((session) => session.id), [sessionId, secondSessionId])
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
      await database.chronicleStoryResource.deleteMany({ where: { chronicleId } })
      await database.chronicleStoryReminder.deleteMany({ where: { chronicleId } })
      await database.chronicleStoryMilestone.deleteMany({ where: { chronicleId } })
      await database.chronicleStory.deleteMany({ where: { chronicleId } })
      await database.chronicleResourceBinding.deleteMany({ where: { chronicleId } })
      await database.chronicleSessionScene.deleteMany({ where: { chronicleId } })
      await database.chronicleSession.deleteMany({ where: { chronicleId } })
      await database.chronicleParticipant.deleteMany({ where: { chronicleId } })
      await database.chronicle.deleteMany({ where: { id: chronicleId } })
    }
    if (participantResourceId !== null) await database.libraryResource.deleteMany({ where: { id: participantResourceId } })
    await database.user.deleteMany({ where: { id: narrator.id } })
    await database.$disconnect()
  }
})
