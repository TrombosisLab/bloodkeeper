import assert from 'node:assert/strict'
import { lookup } from 'node:dns/promises'
import { randomBytes, randomUUID } from 'node:crypto'
import test from 'node:test'

import { DatabaseService } from '../dist/database/database.service.js'

const api = 'http://127.0.0.1:3000'

async function request(path, method = 'GET', data = undefined, cookie = undefined) {
  const response = await fetch(`${api}${path}`, {
    method,
    headers: {
      ...(data === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  })
  const raw = await response.text()
  let body = null
  try { body = raw ? JSON.parse(raw) : null } catch {}
  return { response, body, raw }
}

function expect(result, status, label) {
  assert.equal(result.response.status, status, `${label}: HTTP ${result.response.status} ${result.raw}`)
  return result.body
}

async function login(username, password) {
  const result = await request('/auth/login', 'POST', { username, password })
  assert.equal(result.response.status, 200, `login ${username}: ${result.raw}`)
  const cookie = result.response.headers.get('set-cookie')?.split(';')[0]
  assert.ok(cookie, 'login returns a session cookie')
  return cookie
}

async function cleanupSyntheticData(db, { narrator, player, chronicleName, resourceName, chronicleId, narratorId, playerId, libraryResourceId }) {
  const users = await db.user.findMany({
    where: { username: { in: [narrator, player] } },
    select: { id: true, username: true },
  })
  const actualNarratorId = narratorId ?? users.find((row) => row.username === narrator)?.id ?? null
  const actualPlayerId = playerId ?? users.find((row) => row.username === player)?.id ?? null
  const userIds = users.map((row) => row.id)
  const chronicles = actualNarratorId
    ? await db.chronicle.findMany({ where: { narratorId: actualNarratorId, name: chronicleName }, select: { id: true } })
    : []
  const chronicleIds = [...new Set([...(chronicleId ? [chronicleId] : []), ...chronicles.map((row) => row.id)])]
  const resources = actualNarratorId
    ? await db.libraryResource.findMany({ where: { ownerId: actualNarratorId, name: resourceName }, select: { id: true } })
    : []
  const libraryResourceIds = [...new Set([...(libraryResourceId ? [libraryResourceId] : []), ...resources.map((row) => row.id)])]

  await db.$transaction(async (tx) => {
    for (const id of chronicleIds) {
      const where = { chronicleId: id }
      await tx.directorSceneResource.deleteMany({ where: { binding: { chronicleId: id } } })
      await tx.chronicleResourceAudience.deleteMany({ where: { binding: { chronicleId: id } } })
      await tx.chronicleAiProposalImport.deleteMany({ where })
      await tx.chronicleEventCharacter.deleteMany({ where })
      await tx.chronicleEventNpc.deleteMany({ where })
      await tx.chronicleEventLocation.deleteMany({ where })
      await tx.chronicleEventResource.deleteMany({ where })
      await tx.chronicleEventScene.deleteMany({ where })
      await tx.chronicleStoryEvent.deleteMany({ where })
      await tx.chronicleEvent.deleteMany({ where })
      await tx.chronicleStoryCompletionOperation.deleteMany({ where: { story: { chronicleId: id } } })
      await tx.chronicleStoryReminder.deleteMany({ where })
      await tx.chronicleStorySession.deleteMany({ where })
      await tx.chronicleStoryCharacter.deleteMany({ where })
      await tx.chronicleStoryNpc.deleteMany({ where })
      await tx.chronicleStoryLocation.deleteMany({ where })
      await tx.chronicleStoryResource.deleteMany({ where })
      await tx.chronicleStoryMilestone.deleteMany({ where })
      await tx.chronicleStory.deleteMany({ where })
      await tx.chronicleSessionResource.deleteMany({ where: { resourceId: { in: libraryResourceIds } } })
      await tx.chronicleSession.deleteMany({ where })
      await tx.chronicleResourceBinding.deleteMany({ where })
      await tx.chronicleResource.deleteMany({ where })
      await tx.chronicleMapMarker.deleteMany({ where: { resourceId: { in: libraryResourceIds } } })
      await tx.chronicleMapRequest.deleteMany({ where: { resourceId: { in: libraryResourceIds } } })
      await tx.temporaryResourceInstance.deleteMany({ where: { resourceId: { in: libraryResourceIds } } })
      await tx.chronicleParticipant.deleteMany({ where })
      await tx.chronicle.deleteMany({ where: { id, narratorId: actualNarratorId, name: chronicleName } })
    }
    if (actualNarratorId && libraryResourceIds.length) {
      await tx.libraryResource.deleteMany({
        where: { id: { in: libraryResourceIds }, ownerId: actualNarratorId, name: resourceName },
      })
    }
    if (userIds.length) await tx.authSession.deleteMany({ where: { userId: { in: userIds } } })
    if (actualNarratorId) await tx.user.deleteMany({ where: { id: actualNarratorId, username: narrator } })
    if (actualPlayerId) await tx.user.deleteMany({ where: { id: actualPlayerId, username: player } })
  })

  const resourceScope = { id: { in: libraryResourceIds } }
  const counts = {
    users: await db.user.count({ where: { username: { in: [narrator, player] } } }),
    chronicles: chronicleIds.length ? await db.chronicle.count({ where: { id: { in: chronicleIds }, narratorId: actualNarratorId, name: chronicleName } }) : 0,
    libraryResources: libraryResourceIds.length ? await db.libraryResource.count({ where: { ...resourceScope, ownerId: actualNarratorId, name: resourceName } }) : 0,
    authSessions: userIds.length ? await db.authSession.count({ where: { userId: { in: userIds } } }) : 0,
    participants: chronicleIds.length ? await db.chronicleParticipant.count({ where: { chronicleId: { in: chronicleIds } } }) : 0,
    events: chronicleIds.length ? await db.chronicleEvent.count({ where: { chronicleId: { in: chronicleIds } } }) : 0,
    eventCharacters: chronicleIds.length ? await db.chronicleEventCharacter.count({ where: { chronicleId: { in: chronicleIds } } }) : 0,
    eventNpcs: chronicleIds.length ? await db.chronicleEventNpc.count({ where: { chronicleId: { in: chronicleIds } } }) : 0,
    eventLocations: chronicleIds.length ? await db.chronicleEventLocation.count({ where: { chronicleId: { in: chronicleIds } } }) : 0,
    eventResources: chronicleIds.length ? await db.chronicleEventResource.count({ where: { chronicleId: { in: chronicleIds } } }) : 0,
    eventScenes: chronicleIds.length ? await db.chronicleEventScene.count({ where: { chronicleId: { in: chronicleIds } } }) : 0,
    stories: chronicleIds.length ? await db.chronicleStory.count({ where: { chronicleId: { in: chronicleIds } } }) : 0,
    chronicleSessions: chronicleIds.length ? await db.chronicleSession.count({ where: { chronicleId: { in: chronicleIds } } }) : 0,
    storySessions: chronicleIds.length ? await db.chronicleStorySession.count({ where: { chronicleId: { in: chronicleIds } } }) : 0,
    milestones: chronicleIds.length ? await db.chronicleStoryMilestone.count({ where: { chronicleId: { in: chronicleIds } } }) : 0,
    reminders: chronicleIds.length ? await db.chronicleStoryReminder.count({ where: { chronicleId: { in: chronicleIds } } }) : 0,
    storyEvents: chronicleIds.length ? await db.chronicleStoryEvent.count({ where: { chronicleId: { in: chronicleIds } } }) : 0,
    bindings: chronicleIds.length ? await db.chronicleResourceBinding.count({ where: { chronicleId: { in: chronicleIds } } }) : 0,
    chronicleResources: chronicleIds.length ? await db.chronicleResource.count({ where: { chronicleId: { in: chronicleIds } } }) : 0,
    auditBatches: chronicleIds.length ? await db.chronicleAiProposalImport.count({ where: { chronicleId: { in: chronicleIds } } }) : 0,
    auditItems: chronicleIds.length ? await db.chronicleAiProposalImportItem.count({ where: { batch: { chronicleId: { in: chronicleIds } } } }) : 0,
    resourceEventLinks: libraryResourceIds.length ? await db.chronicleEventResource.count({ where: { binding: { resourceId: { in: libraryResourceIds } } } }) : 0,
    resourceStoryLinks: libraryResourceIds.length ? await db.chronicleStoryResource.count({ where: { resourceId: { in: libraryResourceIds } } }) : 0,
    resourceSessionLinks: libraryResourceIds.length ? await db.chronicleSessionResource.count({ where: { resourceId: { in: libraryResourceIds } } }) : 0,
    resourceMapMarkers: libraryResourceIds.length ? await db.chronicleMapMarker.count({ where: { resourceId: { in: libraryResourceIds } } }) : 0,
    resourceMapRequests: libraryResourceIds.length ? await db.chronicleMapRequest.count({ where: { resourceId: { in: libraryResourceIds } } }) : 0,
    temporaryResourceInstances: libraryResourceIds.length ? await db.temporaryResourceInstance.count({ where: { resourceId: { in: libraryResourceIds } } }) : 0,
  }
  assert.ok(Object.values(counts).every((count) => count === 0), `cleanup left synthetic records: ${JSON.stringify(counts)}`)
  return { counts, chronicleIds, userIds }
}

test('HTTP regresión sintética de cronología, relaciones, hitos, auditoría y privacidad', { timeout: 180_000 }, async () => {
  const runToken = process.env.BK_QA_RUN_TOKEN
  assert.ok(
    typeof runToken === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(runToken),
    'Se requiere un token de ejecucion QA sintetica valido',
  )
  const databaseUrl = new URL(process.env.DATABASE_URL ?? '')
  assert.ok(['postgresql:', 'postgres:'].includes(databaseUrl.protocol))
  assert.ok(!databaseUrl.search && !databaseUrl.hash)
  assert.ok(!databaseUrl.port || databaseUrl.port === '5432')
  assert.equal(databaseUrl.hostname, 'bkqa-pg-synthetic', 'DB URL must point to the isolated QA PostgreSQL container')
  assert.equal(databaseUrl.pathname, '/bloodkeeper_test', 'DB URL must point to the synthetic database')
  assert.equal(databaseUrl.username, 'qa_test', 'DB URL must use the temporary test role')

  const db = new DatabaseService()
  const suffix = randomBytes(5).toString('hex')
  const narrator = `bkqa-narrator-${suffix}`
  const player = `bkqa-player-${suffix}`
  const chronicleName = `Crónica sintética ${suffix}`
  const narratorPass = randomBytes(24).toString('base64url')
  const playerPass = randomBytes(24).toString('base64url')
  const resourceName = `Localización sintética ${suffix}`
  const ids = { narratorId: null, playerId: null, chronicleId: null, libraryResourceId: null }
  const checks = []
  let databaseIdentity
  let safeToWrite = false
  let testFailure = null
  let cleanupFailure = null

  try {
    await db.$connect()
    const [identity] = await db.$queryRaw`SELECT current_database() AS database_name, current_user AS role_name, inet_server_port() AS port, inet_server_addr()::text AS address, current_setting('bkqa.run_token', true) AS run_token`
    const resolved = await lookup(databaseUrl.hostname, { all: true })
    assert.ok(
      identity.run_token === runToken,
      'PostgreSQL no pertenece a esta ejecucion sintetica QA',
    )
    const databaseAddress = identity.address.split('/')[0]
    assert.equal(identity.database_name, 'bloodkeeper_test', 'Prisma must be connected to the synthetic database before writes')
    assert.equal(identity.role_name, 'qa_test', 'Prisma must use the temporary synthetic PostgreSQL role')
    assert.equal(Number(identity.port), 5432)
    assert.ok(resolved.some((entry) => entry.address === databaseAddress), 'database server address must resolve from the isolated synthetic hostname')
    databaseIdentity = { database: identity.database_name, address: databaseAddress, port: Number(identity.port), role: identity.role_name }
    assert.equal(await db.user.count({ where: { username: { in: [narrator, player] } } }), 0, 'random test accounts must not exist before this run')
    assert.equal(await db.chronicle.count({ where: { name: chronicleName } }), 0, 'random synthetic chronicle name must not exist before this run')
    assert.equal(await db.libraryResource.count({ where: { name: resourceName } }), 0, 'random synthetic resource name must not exist before this run')
    safeToWrite = true

    expect(await request('/users/register', 'POST', { username: narrator, displayName: 'Narrador sintético QA', password: narratorPass }), 201, 'register narrator')
    ids.narratorId = (await db.user.findUniqueOrThrow({ where: { username: narrator }, select: { id: true } })).id
    await db.user.update({ where: { id: ids.narratorId }, data: { roles: ['NARRATOR'] } })
    expect(await request('/users/register', 'POST', { username: player, displayName: 'Jugador sintético QA', password: playerPass }), 201, 'register player')
    ids.playerId = (await db.user.findUniqueOrThrow({ where: { username: player }, select: { id: true } })).id
    const narratorCookie = await login(narrator, narratorPass)
    const playerCookie = await login(player, playerPass)
    checks.push('alta sintética Narrador/Jugador y autenticación por cookie')

    const chronicle = expect(await request('/chronicles', 'POST', { name: chronicleName, description: 'Solo datos sintéticos.' }, narratorCookie), 201, 'create chronicle')
    ids.chronicleId = chronicle.id
    expect(await request(`/chronicles/${chronicle.id}/lifecycle`, 'PATCH', { nextStatus: 'active' }, narratorCookie), 200, 'activate synthetic chronicle')
    await db.chronicleParticipant.create({ data: { chronicleId: chronicle.id, userId: ids.playerId, role: 'PLAYER' } })

    const privateMarker = `QA_PRIVATE_${suffix}`
    const event = expect(await request(`/chronicles/${chronicle.id}/events`, 'POST', { title: `Evento privado ${suffix}`, description: 'Descripción previa.', narratorNotes: privateMarker, narrativeTimeLabel: 'Noche sintética', visibility: 'narrator_only', audienceUserIds: [] }, narratorCookie), 201, 'create private event')
    const relationEvent = expect(await request(`/chronicles/${chronicle.id}/events`, 'POST', { title: `Evento relaciones ${suffix}`, description: 'Evento separado de prueba.' }, narratorCookie), 201, 'create relation event')
    const location = expect(await request(`/library/resources/for-chronicle/${chronicle.id}`, 'POST', { kind: 'location', name: resourceName, summary: 'Recurso QA.' }, narratorCookie), 201, 'create synthetic library location')
    ids.libraryResourceId = location.id

    if (process.env.BKQA_HTTP_TEST_FORCE_FAILURE_AFTER_SETUP === '1') {
      assert.fail('failure-injection: cleanup must remove registered users, the synthetic chronicle, events, and its library resource')
    }

    const emptyRelations = (expectedRevision) => ({ expectedRevision, characterIds: [], npcIds: [], locationIds: [], resourceIds: [], organizationIds: [], artifactIds: [], documentIds: [], otherResourceIds: [], storyIds: [], sessionIds: [], sceneIds: [] })
    const invalid = await request(`/chronicles/${chronicle.id}/events/${relationEvent.id}/relations/complete`, 'PATCH', { ...emptyRelations(relationEvent.revision), locationIds: [location.id] }, narratorCookie)
    assert.equal(invalid.response.status, 400, `BK-QA-02 synthetic reproduction: ${invalid.raw}`)
    assert.equal(invalid.body?.code, 'INVALID_CHRONICLE_EVENT_RELATION_TARGET')
    const afterInvalid = expect(await request(`/chronicles/${chronicle.id}/events/${relationEvent.id}/relations/complete`, 'GET', undefined, narratorCookie), 200, 'verify rejected relation rollback')
    assert.equal(afterInvalid.revision, relationEvent.revision)
    assert.deepEqual(afterInvalid.locationIds, [])
    assert.deepEqual(afterInvalid.otherResourceIds, [])
    checks.push('BK-QA-02: HTTP 400 genérico y rollback de relaciones/revisión')

    const fixed = expect(await request(`/chronicles/${chronicle.id}/events/${relationEvent.id}/relations/complete`, 'PATCH', { ...emptyRelations(relationEvent.revision), resourceIds: [location.id], otherResourceIds: [location.id] }, narratorCookie), 200, 'save LibraryResource location as a resource relation')
    assert.deepEqual(fixed.locationIds, [])
    assert.deepEqual(fixed.otherResourceIds, [location.id])
    assert.deepEqual(fixed.resourceIds, [location.id])
    const forbiddenRelation = await request(`/chronicles/${chronicle.id}/events/${relationEvent.id}/relations/complete`, 'PATCH', { ...emptyRelations(fixed.revision), resourceIds: [], otherResourceIds: [] }, playerCookie)
    assert.equal(forbiddenRelation.response.status, 403, `player cannot change relations: ${forbiddenRelation.raw}`)
    checks.push('LibraryResource(location) se conserva como recurso; permiso Jugador denegado (403)')

    const story = expect(await request(`/chronicles/${chronicle.id}/stories`, 'POST', { title: `Historia hito ${suffix}`, type: 'main_arc' }, narratorCookie), 201, 'create milestone story')
    const activeStory = expect(await request(`/chronicles/${chronicle.id}/stories/${story.id}/activate`, 'POST', { expectedRevision: story.revision }, narratorCookie), 201, 'activate milestone story')
    assert.equal(activeStory.milestones.find((item) => item.key === 'hook')?.status, 'planned')
    const achieved = expect(await request(`/chronicles/${chronicle.id}/stories/${story.id}/milestones/hook`, 'PATCH', { expectedRevision: activeStory.revision, status: 'achieved', note: 'Hito sintético.' }, narratorCookie), 200, 'update milestone')
    assert.equal(achieved.milestones.find((item) => item.key === 'hook')?.status, 'achieved')
    const stale = await request(`/chronicles/${chronicle.id}/stories/${story.id}/milestones/first_turn`, 'PATCH', { expectedRevision: activeStory.revision, status: 'achieved' }, narratorCookie)
    assert.equal(stale.response.status, 409, `stale revision must conflict: ${stale.raw}`)
    const storyAfterStale = expect(await request(`/chronicles/${chronicle.id}/stories/${story.id}`, 'GET', undefined, narratorCookie), 200, 'verify milestone rollback')
    assert.equal(storyAfterStale.milestones.find((item) => item.key === 'first_turn')?.status, 'planned')
    checks.push('precondición de hito: revisión actual aceptada y revisión antigua rechazada sin escritura')

    const closed = expect(await request(`/chronicles/${chronicle.id}/stories`, 'POST', { title: `Historia cerrada ${suffix}`, type: 'secondary_arc' }, narratorCookie), 201, 'create closed story')
    const activeClosed = expect(await request(`/chronicles/${chronicle.id}/stories/${closed.id}/activate`, 'POST', { expectedRevision: closed.revision }, narratorCookie), 201, 'activate closed story')
    const completionSession = expect(await request(`/chronicles/${chronicle.id}/sessions`, 'POST', { title: `Sesión completada ${suffix}`, summary: 'Sesión sintética para completar historia.' }, narratorCookie), 201, 'create completion session')
    expect(await request(`/chronicles/${chronicle.id}/sessions/${completionSession.id}/complete`, 'PATCH', undefined, narratorCookie), 200, 'complete synthetic session')
    const linkedClosed = expect(await request(`/chronicles/${chronicle.id}/stories/${closed.id}/context`, 'PUT', { expectedRevision: activeClosed.revision, sessionIds: [completionSession.id], eventIds: [], characterIds: [], npcIds: [], locationIds: [], organizationIds: [] }, narratorCookie), 200, 'link completed session to closed story')
    const completed = expect(await request(`/chronicles/${chronicle.id}/stories/${closed.id}/complete`, 'POST', { expectedRevision: linkedClosed.revision, operationId: randomUUID(), resolution: 'Resolución sintética.', confirmed: true }, narratorCookie), 201, 'complete synthetic story')
    const closedWrite = await request(`/chronicles/${chronicle.id}/stories/${closed.id}`, 'PATCH', { expectedRevision: completed.revision, narratorNotes: 'No debe escribirse.' }, narratorCookie)
    assert.equal(closedWrite.response.status, 409)
    assert.equal(closedWrite.body?.code, 'CHRONICLE_STORY_READ_ONLY')
    checks.push('historia completada bloqueada en el servidor')

    const beforeEvent = await db.chronicleEvent.findUniqueOrThrow({ where: { id: event.id }, select: { revision: true, description: true } })
    const clientId = `audit-${suffix}`
    const batch = expect(await request(`/chronicles/${chronicle.id}/ai-proposal-imports`, 'POST', { sourceExportGeneratedAt: new Date().toISOString(), items: [{ clientId, operation: 'update_event', target: { kind: 'event', id: event.id }, expected: { revision: beforeEvent.revision, fields: [{ field: 'description', value: beforeEvent.description }] }, changes: [{ field: 'description', value: `Audit aplicado ${suffix}` }] }] }, narratorCookie), 201, 'create audit batch')
    const item = batch.items.find((candidate) => candidate.clientId === clientId)
    assert.ok(item)
    expect(await request(`/chronicles/${chronicle.id}/events/${event.id}`, 'PATCH', { expectedRevision: beforeEvent.revision, description: `Audit aplicado ${suffix}` }, narratorCookie), 200, 'apply synthetic event update')
    const auditPath = `/chronicles/${chronicle.id}/ai-proposal-imports/${batch.id}/items/${item.id}`
    assert.equal(expect(await request(auditPath, 'PATCH', { status: 'applied', resultCode: 'APPLIED' }, narratorCookie), 200, 'record audit result').recorded, true)
    const finished = expect(await request(`/chronicles/${chronicle.id}/ai-proposal-imports/${batch.id}`, 'GET', undefined, narratorCookie), 200, 'read closed audit batch')
    assert.ok(finished.completedAt)
    const completionTime = finished.completedAt
    expect(await request(auditPath, 'PATCH', { status: 'applied', resultCode: 'APPLIED' }, narratorCookie), 200, 'repeat identical audit result')
    const replay = expect(await request(`/chronicles/${chronicle.id}/ai-proposal-imports/${batch.id}`, 'GET', undefined, narratorCookie), 200, 'read idempotent audit')
    assert.equal(replay.completedAt, completionTime)
    assert.equal(replay.items[0].resultCode, 'APPLIED')
    const conflictingResult = await request(auditPath, 'PATCH', { status: 'failed', resultCode: 'APPLY_FAILED' }, narratorCookie)
    assert.equal(conflictingResult.response.status, 404)
    const playerAudit = await request(`/chronicles/${chronicle.id}/ai-proposal-imports`, 'GET', undefined, playerCookie)
    assert.equal(playerAudit.response.status, 403)
    checks.push('auditoría PostgreSQL: cierre, idempotencia, conflicto rechazado y alcance Narrador')


    // BK-QA-06: concurrent results must serialize on the same batch.
    const concurrentBatch = expect(await request(
      `/chronicles/${chronicle.id}/ai-proposal-imports`,
      'POST',
      {
        items: ['a', 'b'].map(key => ({
          clientId: `concurrent-${key}-${suffix}`,
          operation: 'update_event',
          target: { kind: 'event', id: event.id },
          changes: [],
        })),
      },
      narratorCookie,
    ), 201, 'create concurrent audit batch')

    assert.equal(concurrentBatch.items.length, 2)

    let requests
    let outcomes

    try {
      await db.$transaction(async tx => {
        const locked = await tx.$queryRaw`
          SELECT id
          FROM "chronicle_ai_proposal_imports"
          WHERE id = ${concurrentBatch.id}::uuid
          FOR UPDATE
        `
        assert.equal(locked.length, 1)

        requests = Promise.allSettled(
          concurrentBatch.items.map(item => request(
            `/chronicles/${chronicle.id}/ai-proposal-imports/${concurrentBatch.id}/items/${item.id}`,
            'PATCH',
            { status: 'applied', resultCode: 'APPLIED' },
            narratorCookie,
          ))
        )

        const deadline = Date.now() + 2500
        let waiting = 0

        do {
          const [activity] = await db.$queryRaw`
            SELECT count(*)::int AS waiting
            FROM pg_stat_activity
            WHERE datname = current_database()
              AND pid <> pg_backend_pid()
              AND wait_event_type = 'Lock'
              AND query ILIKE '%chronicle_ai_proposal_imports%'
              AND query ILIKE '%FOR UPDATE%'
          `

          waiting = Number(activity.waiting)

          if (waiting >= 2) break
          await new Promise(resolve => setTimeout(resolve, 50))
        } while (Date.now() < deadline)

        assert.equal(waiting, 2, 'Both audit requests must wait for the batch lock')
      }, { timeout: 15000 })
    } finally {
      if (requests) outcomes = await requests
    }

    assert.equal(outcomes.length, 2)

    for (const outcome of outcomes) {
      assert.equal(outcome.status, 'fulfilled')
      const result = expect(outcome.value, 200, 'concurrent audit result')
      assert.equal(result.recorded, true)
    }

    const concurrentFinished = expect(await request(
      `/chronicles/${chronicle.id}/ai-proposal-imports/${concurrentBatch.id}`,
      'GET',
      undefined,
      narratorCookie,
    ), 200, 'read concurrent audit batch')

    assert.ok(concurrentFinished.completedAt)
    assert.equal(concurrentFinished.items.length, 2)
    assert.ok(concurrentFinished.items.every(item => item.status === 'applied'))

    checks.push('BK-QA-06: concurrent audit requests serialized and batch closed')
    console.log('BK-QA-06 CONCURRENCY: PASS')

    const playerEvents = expect(await request(`/chronicles/${chronicle.id}/events`, 'GET', undefined, playerCookie), 200, 'player event projection')
    assert.ok(!JSON.stringify(playerEvents).includes(privateMarker))
    assert.ok(!playerEvents.items?.some((item) => item.id === event.id))
    const narratorEvents = expect(await request(`/chronicles/${chronicle.id}/events`, 'GET', undefined, narratorCookie), 200, 'narrator event projection')
    assert.ok(narratorEvents.items?.some((item) => item.id === event.id && item.narratorNotes === privateMarker))
    checks.push('privacidad HTTP: Narrador ve el contenido privado; Jugador no recibe evento ni nota')
  } catch (error) {
    testFailure = error
  } finally {
    if (safeToWrite) {
      try {
        const cleaned = await cleanupSyntheticData(db, { narrator, player, chronicleName, resourceName, ...ids })
        console.log(`synthetic-cleanup ${JSON.stringify({ counts: cleaned.counts, deletedChronicles: cleaned.chronicleIds.length, deletedUsers: cleaned.userIds.length, deletedLibraryResources: ids.libraryResourceId ? 1 : 0 })}`)
      } catch (error) {
        cleanupFailure = error
      }
    }
    await db.$disconnect()
  }

  if (testFailure && cleanupFailure) throw new AggregateError([testFailure, cleanupFailure], 'functional regression and cleanup failed')
  if (testFailure) throw testFailure
  if (cleanupFailure) throw cleanupFailure
  console.log(`synthetic-http-checks ${JSON.stringify({ database: databaseIdentity, checks })}`)
})
