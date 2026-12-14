import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import pg from 'pg'
import { chromium } from 'playwright'

const baseUrl = process.env.BK_E2E_APP_URL ?? 'http://127.0.0.1:5173'
const databaseUrl = process.env.DATABASE_URL
const artifactsDir = process.env.BK_E2E_ARTIFACT_DIR
const id = () => randomUUID()

async function expectStatus(response, expected, label) {
  assert.equal(response.status(), expected, `${label}: HTTP ${response.status()} ${await response.text()}`)
  return response.json()
}

async function openChronicle(page) {
  const url = new URL(baseUrl)
  url.searchParams.set('chronicle-space', 'fresh')
  url.hash = '/chronicles'
  await page.goto(url.toString())
  await page.getByRole('button', { name: /Abrir crónica/ }).click()
  const tabs = page.getByRole('tablist', { name: 'Contenido de la crónica' })
  await tabs.getByRole('tab', { name: 'Resumen' }).waitFor({ state: 'visible' })
  return tabs
}

async function exportPrivate(page, tempDir, filename) {
  await page.getByRole('button', { name: 'Exportar contexto privado del narrador' }).click()
  const downloadButton = page.getByRole('button', { name: 'Descargar privado .json' })
  await downloadButton.waitFor({ state: 'visible' })
  const deadline = Date.now() + 15_000
  while (!(await downloadButton.isEnabled()) && Date.now() < deadline) await page.waitForTimeout(100)
  assert.equal(await downloadButton.isEnabled(), true, 'la exportación privada terminó')
  const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()])
  const file = path.join(tempDir, filename)
  await download.saveAs(file)
  const parsed = JSON.parse(await readFile(file, 'utf8'))
  if (artifactsDir) await writeFile(path.join(artifactsDir, filename), `${JSON.stringify(parsed, null, 2)}\n`, 'utf8')
  await page.getByRole('button', { name: 'Cerrar exportación privada' }).click()
  return parsed
}

function storyFromExport(document, storyId) {
  const story = document.stories?.find(item => item.id === storyId)
  assert.ok(story, `la historia ${storyId} está en la exportación privada`)
  assert.ok(story.guide, 'la guía privada completa está en la exportación')
  return story
}

async function cleanupSynthetic(pool, { chronicleId, userId, username, additionalUsernames = [] }) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    if (!userId && username) {
      const found = await client.query('SELECT "id" FROM "users" WHERE "username" = $1', [username])
      userId = found.rows[0]?.id ?? null
    }
    if (chronicleId) {
      await client.query('DELETE FROM "character_experience_movements" WHERE "storyId" IN (SELECT "id" FROM "chronicle_stories" WHERE "chronicleId" = $1)', [chronicleId])
      await client.query('DELETE FROM "chronicle_story_completion_operations" WHERE "storyId" IN (SELECT "id" FROM "chronicle_stories" WHERE "chronicleId" = $1)', [chronicleId])
      await client.query('DELETE FROM "chronicle_story_milestones" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_story_reminders" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_story_session_links" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_story_event_links" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_story_character_links" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_story_npc_links" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_story_location_links" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_story_resource_links" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_stories" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "director_scene_resources" WHERE "sceneId" IN (SELECT "id" FROM "chronicle_session_scenes" WHERE "chronicleId" = $1)', [chronicleId])
      await client.query('DELETE FROM "chronicle_session_scenes" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_session_preparation_items" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_session_participant_notes" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_sessions" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_resource_bindings" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_participants" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_ai_proposal_imports" WHERE "chronicleId" = $1', [chronicleId])
      const removed = await client.query('DELETE FROM "chronicles" WHERE "id" = $1 AND "narratorId" = $2', [chronicleId, userId])
      assert.equal(removed.rowCount, 1, 'limpieza limitada a la crónica sintética')
    }
    if (userId) {
      await client.query('DELETE FROM "library_resources" WHERE "ownerId" = $1', [userId])
      await client.query('DELETE FROM "users" WHERE "id" = $1 AND "username" = $2', [userId, username])
      const remaining = await client.query('SELECT COUNT(*)::int AS count FROM "users" WHERE "id" = $1 OR "username" = $2', [userId, username])
      assert.equal(remaining.rows[0].count, 0, 'cuenta QA eliminada')
    } else if (username) {
      const remaining = await client.query('SELECT COUNT(*)::int AS count FROM "users" WHERE "username" = $1', [username])
      assert.equal(remaining.rows[0].count, 0, 'no quedó una cuenta QA parcial')
    }
    const additionalAccountsDeleted = []
    for (const additionalUsername of additionalUsernames) {
      const found = await client.query('SELECT "id" FROM "users" WHERE "username" = $1', [additionalUsername])
      const additionalUserId = found.rows[0]?.id
      if (additionalUserId) {
        await client.query('DELETE FROM "library_resources" WHERE "ownerId" = $1', [additionalUserId])
        await client.query('DELETE FROM "users" WHERE "id" = $1 AND "username" = $2', [additionalUserId, additionalUsername])
      }
      const remaining = await client.query('SELECT COUNT(*)::int AS count FROM "users" WHERE "username" = $1', [additionalUsername])
      assert.equal(remaining.rows[0].count, 0, `cuenta QA auxiliar ${additionalUsername} eliminada`)
      additionalAccountsDeleted.push(additionalUsername)
    }
    await client.query('COMMIT')
    return { chronicleDeleted: Boolean(chronicleId), accountDeleted: true, additionalAccountsDeleted }
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}

test('importa vínculos y conexiones sin etiqueta desde la UI, preservando recursos compartidos', { timeout: 180_000 }, async () => {
  assert.ok(databaseUrl, 'DATABASE_URL apunta a la base sintética de .84')
  assert.ok(artifactsDir, 'BK_E2E_ARTIFACT_DIR guarda las evidencias del recorrido')
  await mkdir(artifactsDir, { recursive: true })
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 2 })
  let browser
  let context
  let page
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'bk-guide-links-e2e-'))
  const username = `qa-guide-links-${randomBytes(6).toString('hex')}`
  const password = randomBytes(24).toString('base64url')
  const playerUsername = `qa-guide-outsider-${randomBytes(6).toString('hex')}`
  const playerPassword = randomBytes(24).toString('base64url')
  let userId
  let chronicleId
  let storyId
  let sessionId
  let sceneId
  let accountRegistrationAttempted = false
  let playerRegistrationAttempted = false
  let outsiderContext
  const evidence = { startedAt: new Date().toISOString(), username, status: 'running', cleanup: 'pending', checks: [] }

  try {
    assert.equal((await pool.query('SELECT 1 FROM "users" WHERE "username" = $1', [username])).rowCount, 0)
    browser = await chromium.launch({ headless: true })
    context = await browser.newContext({ acceptDownloads: true })
    page = await context.newPage()
    await page.goto(baseUrl)
    const api = context.request

    accountRegistrationAttempted = true
    const registered = await expectStatus(await api.post(new URL('/api/users/register', baseUrl).toString(), {
      data: { username, displayName: 'QA vínculos guía 84', password },
    }), 201, 'crear cuenta QA efímera')
    assert.equal(registered.username, username)
    userId = (await pool.query('SELECT "id" FROM "users" WHERE "username" = $1', [username])).rows[0]?.id
    assert.ok(userId)
    const promoted = await pool.query('UPDATE "users" SET "roles" = ARRAY[\'NARRATOR\']::"UserRole"[] WHERE "id" = $1 AND "username" = $2', [userId, username])
    assert.equal(promoted.rowCount, 1)

    await page.getByRole('textbox', { name: 'Usuario' }).fill(username)
    await page.getByRole('textbox', { name: 'Contraseña' }).fill(password)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).waitFor({ state: 'visible' })

    const suffix = randomBytes(4).toString('hex')
    const chronicle = await expectStatus(await api.post(new URL('/api/chronicles', baseUrl).toString(), {
      data: { name: `QA vínculos ${suffix}`, description: 'Crónica exclusivamente ficticia para prueba de importación.' },
    }), 201, 'crear crónica QA')
    chronicleId = chronicle.id
    const session = await expectStatus(await api.post(new URL(`/api/chronicles/${chronicleId}/sessions`, baseUrl).toString(), {
      data: { title: `Sesión sintética ${suffix}`, objective: 'Comprobar vínculos del guion.', plannedSummary: 'Contenido ficticio.' },
    }), 201, 'crear sesión QA')
    sessionId = session.id
    const scene = await expectStatus(await api.post(new URL(`/api/chronicles/${chronicleId}/sessions/${sessionId}/workspace/scenes`, baseUrl).toString(), {
      data: { title: `Escena sintética ${suffix}`, purpose: 'Mantener una asociación externa al guion.', narrativeContext: { sensoryReferences: 'Olor inventado a piedra húmeda.' }, completed: false },
    }), 201, 'crear escena QA')
    sceneId = scene.id

    const resources = []
    for (const suffixResource of ['compartido', 'adicional']) {
      resources.push(await expectStatus(await api.post(new URL(`/api/chronicles/${chronicleId}/sessions/${sessionId}/workspace/scenes/${sceneId}/resources`, baseUrl).toString(), {
        data: { kind: 'artifact', name: `QA recurso ${suffixResource} ${suffix}`, note: `Nota privada que debe conservarse: ${suffixResource} ${suffix}.` },
      }), 201, `crear recurso ${suffixResource} y vincularlo a la escena`))
    }
    const [sharedResource, cardOnlyResource] = resources
    assert.ok(sharedResource.id && cardOnlyResource.id)

    const pageId = id()
    const cardIds = Array.from({ length: 8 }, id)
    const connectionIds = Array.from({ length: 8 }, id)
    const guide = {
      pages: [{ id: pageId, title: 'Página QA privada' }],
      cards: cardIds.map((cardId, index) => ({
        id: cardId, kind: 'clue', state: 'hidden', title: `Tarjeta QA ${index + 1} ${suffix}`,
        summary: `Resumen privado ${index + 1}.`, narratorNote: `Nota privada ${index + 1}.`,
        x: 100 + index * 80, y: 120 + index * 60, pageId,
        resourceIds: index === 0 ? [sharedResource.id, cardOnlyResource.id] : index === 1 ? [sharedResource.id] : [],
      })),
      connections: [
        { id: connectionIds[0], from: cardIds[0], to: cardIds[1], label: '', color: 'rose' },
        { id: connectionIds[1], from: cardIds[0], to: cardIds[2], label: '', color: 'gold' },
        { id: connectionIds[2], from: cardIds[1], to: cardIds[2], label: '', color: 'blue' },
        { id: connectionIds[3], from: cardIds[2], to: cardIds[3], label: '', color: 'green' },
        { id: connectionIds[4], from: cardIds[3], to: cardIds[4], label: '', color: 'rose' },
        { id: connectionIds[5], from: cardIds[4], to: cardIds[5], label: '', color: 'gold' },
        { id: connectionIds[6], from: cardIds[5], to: cardIds[6], label: '', color: 'blue' },
        { id: connectionIds[7], from: cardIds[6], to: cardIds[7], label: 'hipótesis temporal', color: 'green' },
      ],
    }
    const story = await expectStatus(await api.post(new URL(`/api/chronicles/${chronicleId}/stories`, baseUrl).toString(), {
      data: { title: `Guion QA ${suffix}`, type: 'main_arc', premise: 'Premisa ficticia de QA.', narratorNotes: 'Nota privada de QA.' },
    }), 201, 'crear historia privada QA')
    storyId = story.id
    const initialized = await expectStatus(await api.patch(new URL(`/api/chronicles/${chronicleId}/stories/${storyId}`, baseUrl).toString(), {
      data: { expectedRevision: story.revision, narratorGuide: guide },
    }), 200, 'guardar guía inicial con ocho conexiones y asociaciones compartidas')
    assert.ok(initialized.revision > story.revision)

    playerRegistrationAttempted = true
    await expectStatus(await api.post(new URL('/api/users/register', baseUrl).toString(), {
      data: { username: playerUsername, displayName: 'QA jugador externo', password: playerPassword },
    }), 201, 'crear cuenta QA de jugador sin acceso a la crónica')
    outsiderContext = await browser.newContext()
    const outsiderPage = await outsiderContext.newPage()
    await outsiderPage.goto(baseUrl)
    await outsiderPage.getByRole('textbox', { name: 'Usuario' }).fill(playerUsername)
    await outsiderPage.getByRole('textbox', { name: 'Contraseña' }).fill(playerPassword)
    await outsiderPage.getByRole('button', { name: 'Entrar' }).click()
    await outsiderPage.getByRole('button', { name: 'Cerrar sesión', exact: true }).waitFor({ state: 'visible' })
    const outsiderApi = outsiderContext.request
    const storyUrl = new URL(`/api/chronicles/${chronicleId}/stories/${storyId}`, baseUrl).toString()
    const outsiderRead = await outsiderApi.get(storyUrl)
    assert.ok([403, 404].includes(outsiderRead.status()), `jugador externo no lee la guía privada (HTTP ${outsiderRead.status()})`)
    const outsiderWrite = await outsiderApi.patch(storyUrl, { data: { expectedRevision: initialized.revision, narratorGuide: guide } })
    assert.ok([403, 404].includes(outsiderWrite.status()), `jugador externo no modifica la guía privada (HTTP ${outsiderWrite.status()})`)
    const afterOutsiderAttempt = await pool.query('SELECT "revision", "narratorGuide" FROM "chronicle_stories" WHERE "id" = $1 AND "chronicleId" = $2', [storyId, chronicleId])
    assert.equal(afterOutsiderAttempt.rows[0].revision, initialized.revision)
    assert.deepEqual(afterOutsiderAttempt.rows[0].narratorGuide, guide, 'la lectura/escritura ajena no altera la guía')
    evidence.checks.push('cuenta jugador aislada no lee ni modifica la guía privada; base de datos intacta')
    await outsiderContext.close()
    outsiderContext = undefined

    const tabs = await openChronicle(page)
    await tabs.getByRole('tab', { name: 'Resumen' }).click()
    const before = await exportPrivate(page, tempDir, 'private-export-before.json')
    assert.equal(before.schemaVersion, '1.9.0', 'el contrato de exportación privada mantiene la versión vigente')
    const exportedStory = storyFromExport(before, storyId)
    assert.equal(exportedStory.guide.connections.length, 8)
    assert.equal(exportedStory.guide.connections.filter(edge => edge.label === '').length, 7)
    assert.deepEqual(exportedStory.guide.cards.find(card => card.id === cardIds[0]).resourceIds, [sharedResource.id, cardOnlyResource.id])
    assert.ok(before.resources.some(resource => resource.id === sharedResource.id))

    const actions = [
      ...connectionIds.slice(0, 6).map((connectionId, index) => ({
        type: 'remove_connection', connectionId,
        expected: { from: guide.connections[index].from, to: guide.connections[index].to, label: '', color: guide.connections[index].color },
      })),
      { type: 'unlink_resource', cardId: cardIds[0], resourceId: sharedResource.id, expected: { linked: true } },
    ]
    assert.equal(actions.length, 7, 'seis retiradas de conexiones vacías y un vínculo de recurso en una propuesta')
    const proposalDocument = {
      schema: 'bloodkeeper.ai-proposals', schemaVersion: '1.3.0', chronicleId,
      sourceExport: { schema: before.schema, schemaVersion: before.schemaVersion, generatedAt: before.generatedAt },
      proposals: [{
        clientId: 'qa-story-guide-v13', operation: 'update_story_guide',
        target: { kind: 'story', id: storyId }, expected: { revision: exportedStory.revision },
        changes: [{ field: 'guide.actions', value: actions }],
        reason: 'Prueba ficticia: retirar seis conexiones vacías y un solo vínculo de un recurso compartido en una propuesta.',
      }],
    }
    const proposalFile = path.join(tempDir, 'proposal-v1.3.json')
    await writeFile(proposalFile, `${JSON.stringify(proposalDocument, null, 2)}\n`, 'utf8')
    await writeFile(path.join(artifactsDir, 'proposal-v1.3.json'), `${JSON.stringify(proposalDocument, null, 2)}\n`, 'utf8')

    const dbBefore = await pool.query('SELECT "revision", "narratorGuide" FROM "chronicle_stories" WHERE "id" = $1 AND "chronicleId" = $2', [storyId, chronicleId])
    assert.equal(dbBefore.rowCount, 1)
    const sceneBindingBefore = await pool.query('SELECT COUNT(*)::int AS count FROM "director_scene_resources" dsr JOIN "chronicle_resource_bindings" crb ON crb."id" = dsr."bindingId" WHERE dsr."sceneId" = $1 AND crb."resourceId" = $2', [sceneId, sharedResource.id])
    assert.equal(sceneBindingBefore.rows[0].count, 1)

    await page.getByRole('button', { name: 'Revisar propuestas IA' }).click()
    const dialog = page.getByRole('dialog', { name: 'Revisar propuesta de IA' })
    await dialog.locator('input[type="file"]').setInputFiles(proposalFile)
    await dialog.getByRole('button', { name: 'Seleccionar las disponibles' }).waitFor({ state: 'visible' })
    await page.getByText('1 propuesta', { exact: false }).waitFor({ state: 'visible' })
    await dialog.getByText(/el recurso se conserva; solo se retira este vínculo/).waitFor({ state: 'visible' })
    await page.screenshot({ path: path.join(artifactsDir, 'proposal-review-before-approval.png'), fullPage: true })

    const dbBeforeApproval = await pool.query('SELECT "revision", "narratorGuide" FROM "chronicle_stories" WHERE "id" = $1 AND "chronicleId" = $2', [storyId, chronicleId])
    assert.equal(dbBeforeApproval.rows[0].revision, dbBefore.rows[0].revision, 'cargar y previsualizar no escribe antes de aprobar')
    assert.deepEqual(dbBeforeApproval.rows[0].narratorGuide, dbBefore.rows[0].narratorGuide)
    evidence.checks.push('sin mutación antes de la aprobación')

    await dialog.getByRole('button', { name: 'Seleccionar las disponibles' }).click()
    await dialog.getByRole('button', { name: 'Aplicar 1 propuesta' }).click()
    await page.getByText('Aplicada correctamente.', { exact: false }).waitFor({ state: 'visible', timeout: 20_000 })
    await page.screenshot({ path: path.join(artifactsDir, 'proposal-review-after-approval.png'), fullPage: true })
    await dialog.getByRole('button', { name: 'Cerrar', exact: true }).click()

    const staleProposalFile = path.join(tempDir, 'stale-revision-proposal.json')
    const staleProposal = {
      ...proposalDocument,
      proposals: [{
        clientId: 'qa-story-guide-stale-revision',
        operation: 'update_story_guide',
        target: { kind: 'story', id: storyId },
        expected: { revision: exportedStory.revision },
        changes: [{ field: 'guide.actions', value: [{
          type: 'update_connection', connectionId: connectionIds[0],
          expected: { color: 'rose' }, changes: { color: 'blue' },
        }] }],
        reason: 'Prueba ficticia de conflicto: esta revisión quedó obsoleta al aprobar la propuesta anterior.',
      }],
    }
    await writeFile(staleProposalFile, JSON.stringify(staleProposal, null, 2), 'utf8')
    if (artifactsDir) await writeFile(path.join(artifactsDir, 'proposal-stale-revision.json'), `${JSON.stringify(staleProposal, null, 2)}\n`, 'utf8')
    const beforeStaleProposal = await pool.query('SELECT "revision", "narratorGuide" FROM "chronicle_stories" WHERE "id" = $1 AND "chronicleId" = $2', [storyId, chronicleId])
    await page.getByRole('button', { name: 'Revisar propuestas IA' }).click()
    const staleDialog = page.getByRole('dialog', { name: 'Revisar propuesta de IA' })
    await staleDialog.locator('input[type="file"]').setInputFiles(staleProposalFile)
    await staleDialog.getByText('La historia cambió desde la exportación. Vuelve a exportar y revisar.', { exact: true }).waitFor({ state: 'visible' })
    const staleApplyButton = staleDialog.getByRole('button', { name: 'Aplicar propuestas', exact: true })
    assert.equal(await staleApplyButton.isDisabled(), true, 'una propuesta con revisión obsoleta no se puede aprobar')
    await page.screenshot({ path: path.join(artifactsDir, 'proposal-review-stale-revision.png'), fullPage: true })
    const afterStaleProposal = await pool.query('SELECT "revision", "narratorGuide" FROM "chronicle_stories" WHERE "id" = $1 AND "chronicleId" = $2', [storyId, chronicleId])
    assert.equal(afterStaleProposal.rows[0].revision, beforeStaleProposal.rows[0].revision)
    assert.deepEqual(afterStaleProposal.rows[0].narratorGuide, beforeStaleProposal.rows[0].narratorGuide, 'la revisión obsoleta no modifica la guía almacenada')
    evidence.checks.push('la propuesta con revisión obsoleta queda bloqueada y no modifica la base de datos')
    await staleDialog.getByRole('button', { name: 'Cerrar', exact: true }).click()

    const after = await exportPrivate(page, tempDir, 'private-export-after.json')
    const afterStory = storyFromExport(after, storyId)
    assert.equal(afterStory.revision, exportedStory.revision + 1)
    const finalGuide = afterStory.guide
    assert.equal(finalGuide.connections.length, 2)
    assert.deepEqual(finalGuide.connections.find(edge => edge.id === connectionIds[6]), guide.connections[6], 'se conserva la conexión vacía no seleccionada')
    assert.deepEqual(finalGuide.connections.find(edge => edge.id === connectionIds[7]), guide.connections[7], 'se conserva la conexión etiquetada')
    assert.ok(finalGuide.connections.every(edge => !connectionIds.slice(0, 6).includes(edge.id)))
    assert.deepEqual(finalGuide.cards.find(card => card.id === cardIds[0]).resourceIds, [cardOnlyResource.id])
    assert.deepEqual(finalGuide.cards.find(card => card.id === cardIds[1]).resourceIds, [sharedResource.id])
    assert.ok(after.resources.some(resource => resource.id === sharedResource.id), 'el recurso canónico sigue exportado')
    evidence.checks.push('exportación privada refleja conexiones y vínculo retirado de una sola tarjeta')

    const httpStory = await expectStatus(await api.get(new URL(`/api/chronicles/${chronicleId}/stories/${storyId}`, baseUrl).toString()), 200, 'verificar respuesta HTTP de la historia')
    assert.deepEqual(httpStory.narratorGuide, finalGuide)
    const persistedStory = await pool.query('SELECT "revision", "narratorGuide" FROM "chronicle_stories" WHERE "id" = $1 AND "chronicleId" = $2', [storyId, chronicleId])
    assert.equal(persistedStory.rows[0].revision, afterStory.revision)
    assert.deepEqual(persistedStory.rows[0].narratorGuide, finalGuide)
    const persistedResource = await pool.query('SELECT lr."narratorNotes", crb."visibility", crb."status" FROM "library_resources" lr JOIN "chronicle_resource_bindings" crb ON crb."resourceId" = lr."id" WHERE lr."id" = $1 AND lr."ownerId" = $2 AND crb."chronicleId" = $3', [sharedResource.id, userId, chronicleId])
    assert.equal(persistedResource.rowCount, 1, 'el recurso no se elimina ni desvincula de la crónica')
    assert.equal(persistedResource.rows[0].narratorNotes, `Nota privada que debe conservarse: compartido ${suffix}.`)
    assert.equal(persistedResource.rows[0].visibility, 'narrator_only')
    assert.equal(persistedResource.rows[0].status, 'attached')
    const persistedSceneLink = await pool.query('SELECT COUNT(*)::int AS count FROM "director_scene_resources" dsr JOIN "chronicle_resource_bindings" crb ON crb."id" = dsr."bindingId" WHERE dsr."sceneId" = $1 AND crb."resourceId" = $2', [sceneId, sharedResource.id])
    assert.equal(persistedSceneLink.rows[0].count, 1, 'el vínculo de escena permanece')
    evidence.checks.push('HTTP, base de datos, notas privadas, visibilidad y vínculo de escena coinciden')

    await page.reload()
    await openChronicle(page)
    const afterReload = await exportPrivate(page, tempDir, 'private-export-after-reload.json')
    assert.deepEqual(storyFromExport(afterReload, storyId).guide, finalGuide)
    evidence.checks.push('exportación y guía persisten tras recarga')

    const invalidSnapshot = storyFromExport(afterReload, storyId)
    const invalidProposal = {
      schema: 'bloodkeeper.ai-proposals', schemaVersion: '1.3.0', chronicleId,
      sourceExport: { schema: afterReload.schema, schemaVersion: afterReload.schemaVersion, generatedAt: afterReload.generatedAt },
      proposals: [{
        clientId: 'qa-story-guide-invalid-atomicity', operation: 'update_story_guide',
        target: { kind: 'story', id: storyId }, expected: { revision: invalidSnapshot.revision },
        changes: [{ field: 'guide.actions', value: [
          { type: 'remove_connection', connectionId: connectionIds[6], expected: { from: cardIds[5], to: cardIds[6], label: '', color: 'blue' } },
          { type: 'link_resource', cardId: cardIds[0], resourceId: id() },
        ] }],
        reason: 'Prueba ficticia de atomicidad: la referencia de recurso deliberadamente ajena debe bloquear todo el lote.',
      }],
    }
    const invalidProposalFile = path.join(tempDir, 'proposal-invalid-atomicity.json')
    await writeFile(invalidProposalFile, `${JSON.stringify(invalidProposal, null, 2)}\n`, 'utf8')
    await writeFile(path.join(artifactsDir, 'proposal-invalid-atomicity.json'), `${JSON.stringify(invalidProposal, null, 2)}\n`, 'utf8')
    const beforeInvalidProposal = await pool.query('SELECT "revision", "narratorGuide" FROM "chronicle_stories" WHERE "id" = $1 AND "chronicleId" = $2', [storyId, chronicleId])
    await page.getByRole('button', { name: 'Revisar propuestas IA' }).click()
    const invalidDialog = page.getByRole('dialog', { name: 'Revisar propuesta de IA' })
    await invalidDialog.locator('input[type="file"]').setInputFiles(invalidProposalFile)
    await invalidDialog.getByText('El recurso no está activo y vinculado a esta crónica.', { exact: true }).waitFor({ state: 'visible' })
    const invalidApplyButton = invalidDialog.getByRole('button', { name: 'Aplicar propuestas', exact: true })
    assert.equal(await invalidApplyButton.isDisabled(), true, 'una referencia ajena bloquea la propuesta completa')
    await page.screenshot({ path: path.join(artifactsDir, 'proposal-review-invalid-atomicity.png'), fullPage: true })
    const afterInvalidProposal = await pool.query('SELECT "revision", "narratorGuide" FROM "chronicle_stories" WHERE "id" = $1 AND "chronicleId" = $2', [storyId, chronicleId])
    assert.equal(afterInvalidProposal.rows[0].revision, beforeInvalidProposal.rows[0].revision)
    assert.deepEqual(afterInvalidProposal.rows[0].narratorGuide, beforeInvalidProposal.rows[0].narratorGuide, 'la retirada previa del lote inválido tampoco se persiste')
    evidence.checks.push('referencia ajena al catálogo bloquea el lote entero antes de guardar; atomicidad HTTP/DB confirmada')
    await invalidDialog.getByRole('button', { name: 'Cerrar', exact: true }).click()

    const concurrencyBase = await expectStatus(await api.get(storyUrl), 200, 'leer revisión antes de escrituras concurrentes')
    const concurrentGuides = [
      { ...finalGuide, pages: finalGuide.pages.map((item, index) => index ? item : { ...item, title: 'Rama concurrente A' }) },
      { ...finalGuide, pages: finalGuide.pages.map((item, index) => index ? item : { ...item, title: 'Rama concurrente B' }) },
    ]
    const concurrentResults = await Promise.all(concurrentGuides.map(narratorGuide => api.patch(storyUrl, {
      data: { expectedRevision: concurrencyBase.revision, narratorGuide },
    })))
    const concurrentStatuses = concurrentResults.map(response => response.status()).sort((a, b) => a - b)
    assert.deepEqual(concurrentStatuses, [200, 409], 'una escritura gana y la concurrente se rechaza por conflicto')
    const concurrentWinner = await expectStatus(await api.get(storyUrl), 200, 'leer resultado de la concurrencia')
    assert.equal(concurrentWinner.revision, concurrencyBase.revision + 1)
    assert.ok(['Rama concurrente A', 'Rama concurrente B'].includes(concurrentWinner.narratorGuide.pages[0]?.title))
    evidence.checks.push('dos escrituras simultáneas con la misma revisión producen exactamente un éxito y un 409')
    evidence.status = 'passed'
  } catch (error) {
    evidence.status = 'failed'
    evidence.failure = error instanceof Error ? error.message : String(error)
    if (page && artifactsDir) await page.screenshot({ path: path.join(artifactsDir, 'failure-state.png'), fullPage: true }).catch(() => {})
    throw error
  } finally {
    evidence.chronicleId = chronicleId ?? null
    evidence.storyId = storyId ?? null
    evidence.sessionId = sessionId ?? null
    evidence.sceneId = sceneId ?? null
    await browser?.close().catch(() => {})
    await outsiderContext?.close().catch(() => {})
    try {
      evidence.cleanup = accountRegistrationAttempted || playerRegistrationAttempted || userId
        ? await cleanupSynthetic(pool, { chronicleId, userId, username, additionalUsernames: playerRegistrationAttempted ? [playerUsername] : [] })
        : 'not-needed: no se creó cuenta QA'
    } catch (error) {
      evidence.status = 'failed-cleanup'
      evidence.cleanup = { status: 'failed', error: error instanceof Error ? error.message : String(error) }
    } finally {
      await pool.end()
      evidence.finishedAt = new Date().toISOString()
      await writeFile(path.join(artifactsDir, 'e2e-results.json'), `${JSON.stringify(evidence, null, 2)}\n`, 'utf8')
      await rm(tempDir, { recursive: true, force: true })
    }
    assert.ok((!accountRegistrationAttempted && !userId && !playerRegistrationAttempted) || (evidence.cleanup?.accountDeleted && (!chronicleId || evidence.cleanup?.chronicleDeleted) && (evidence.cleanup?.additionalAccountsDeleted?.length ?? 0) === (playerRegistrationAttempted ? 1 : 0)), 'cuentas y datos sintéticos eliminados')
  }
})
