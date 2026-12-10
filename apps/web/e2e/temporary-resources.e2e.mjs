import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import pg from 'pg'
import { chromium } from 'playwright'

const baseUrl = process.env.BK_E2E_APP_URL ?? 'http://127.0.0.1:5173'
const databaseUrl = process.env.DATABASE_URL
const artifactsDir = process.env.BK_E2E_ARTIFACT_DIR
const kinds = [
  ['npc', 'PNJ'], ['location', 'Localización'], ['organization', 'Organización'],
  ['artifact', 'Artefacto'], ['document', 'Documento'],
]
const suffix = randomBytes(5).toString('hex')
const username = `qa-temporary-${suffix}`
const password = randomBytes(24).toString('base64url')
const playerUsername = `qa-temporary-player-${suffix}`
const playerPassword = randomBytes(24).toString('base64url')
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=', 'base64')

async function expectStatus(response, expected, label) {
  assert.equal(response.status(), expected, `${label}: HTTP ${response.status()} ${await response.text()}`)
  return response.json().catch(() => null)
}

async function applyAiProposal(page, tabs, chronicleId, proposal, suffix, screenshot = false) {
  await tabs.getByRole('tab', { name: 'Resumen' }).click()
  await page.getByRole('button', { name: 'Revisar propuestas IA' }).click()
  const dialog = page.getByRole('dialog', { name: 'Revisar propuesta de IA' })
  await dialog.waitFor({ state: 'visible' })
  const document = {
    schema: 'bloodkeeper.ai-proposals', schemaVersion: '1.4.0', chronicleId,
    sourceExport: { schema: 'bloodkeeper.ai-narrative-context', schemaVersion: '1.7.0', generatedAt: new Date().toISOString() },
    proposals: [proposal],
  }
  const proposalPath = path.join(artifactsDir, `ai-proposal-${proposal.clientId}.json`)
  await writeFile(proposalPath, `${JSON.stringify(document, null, 2)}\n`)
  await dialog.locator('input[type="file"]').setInputFiles(proposalPath)
  const approval = dialog.getByRole('checkbox', { name: `Aprobar ${proposal.clientId}` })
  await approval.waitFor({ state: 'visible', timeout: 20_000 })
  assert.equal(await approval.isChecked(), false, 'la propuesta nunca se aprueba automáticamente')
  if (screenshot) await page.screenshot({ path: path.join(artifactsDir, 'temporary-resource-ai-import-review.png'), fullPage: true })
  await approval.check()
  await dialog.getByRole('button', { name: /^Aplicar 1 propuesta$/ }).click()
  await dialog.getByText('Aplicada correctamente.', { exact: false }).waitFor({ state: 'visible', timeout: 20_000 })
  await dialog.getByRole('button', { name: 'Cerrar' }).click()
  await dialog.waitFor({ state: 'hidden' })
}

async function removeSynthetic(pool, chronicleId, usernames) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const userRows = await client.query('SELECT "id", "username" FROM "users" WHERE "username" = ANY($1::text[])', [usernames])
    const userIds = userRows.rows.map(row => row.id)
    if (chronicleId) {
      const resourceRows = await client.query('SELECT i."resourceId" FROM "temporary_resource_instances" i JOIN "temporary_resource_slots" s ON s."id" = i."slotId" WHERE s."chronicleId" = $1', [chronicleId])
      const resourceIds = resourceRows.rows.map(row => row.resourceId)
      await client.query('DELETE FROM "temporary_resource_instances" WHERE "slotId" IN (SELECT "id" FROM "temporary_resource_slots" WHERE "chronicleId" = $1)', [chronicleId])
      await client.query('DELETE FROM "temporary_resource_slots" WHERE "chronicleId" = $1', [chronicleId])
      if (resourceIds.length) {
        const bindings = await client.query('SELECT "id" FROM "chronicle_resource_bindings" WHERE "chronicleId" = $1 AND "resourceId" = ANY($2::uuid[])', [chronicleId, resourceIds])
        const bindingIds = bindings.rows.map(row => row.id)
        await client.query('DELETE FROM "director_scene_resources" WHERE "bindingId" = ANY($1::uuid[])', [bindingIds])
      await client.query('DELETE FROM "chronicle_session_resource_links" WHERE "resourceId" = ANY($1::uuid[])', [resourceIds])
        await client.query('DELETE FROM "chronicle_resource_audiences" WHERE "bindingId" = ANY($1::uuid[])', [bindingIds])
        await client.query('DELETE FROM "chronicle_resource_bindings" WHERE "id" = ANY($1::uuid[])', [bindingIds])
        await client.query('DELETE FROM "chronicle_asset_images" WHERE "entityId" = ANY($1::uuid[])', [resourceIds])
        await client.query('DELETE FROM "library_resources" WHERE "id" = ANY($1::uuid[])', [resourceIds])
      }
      await client.query('DELETE FROM "director_scene_resources" WHERE "sceneId" IN (SELECT "id" FROM "chronicle_session_scenes" WHERE "chronicleId" = $1)', [chronicleId])
      await client.query('DELETE FROM "chronicle_session_scenes" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_session_preparation_items" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_session_resource_links" WHERE "sessionId" IN (SELECT "id" FROM "chronicle_sessions" WHERE "chronicleId" = $1)', [chronicleId])
      await client.query('DELETE FROM "chronicle_sessions" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_resource_audiences" WHERE "bindingId" IN (SELECT "id" FROM "chronicle_resource_bindings" WHERE "chronicleId" = $1)', [chronicleId])
      await client.query('DELETE FROM "chronicle_resource_bindings" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_participants" WHERE "chronicleId" = $1', [chronicleId])
      const removed = await client.query('DELETE FROM "chronicles" WHERE "id" = $1 AND "narratorId" = ANY($2::uuid[])', [chronicleId, userIds])
      assert.equal(removed.rowCount, 1, 'limpieza limitada a la crónica QA creada por esta prueba')
    }
    for (const userId of userIds) await client.query('DELETE FROM "library_resources" WHERE "ownerId" = $1', [userId])
    await client.query('DELETE FROM "users" WHERE "id" = ANY($1::uuid[])', [userIds])
    const leftovers = await client.query('SELECT COUNT(*)::int AS n FROM "users" WHERE "username" = ANY($1::text[])', [usernames])
    assert.equal(leftovers.rows[0].n, 0, 'cuentas sintéticas eliminadas')
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally { client.release() }
}

test('recorre en navegador recursos temporales, privacidad, exportación y reutilización', { timeout: 240_000 }, async () => {
  assert.ok(databaseUrl, 'DATABASE_URL configurada para la base QA de .84')
  assert.ok(artifactsDir, 'BK_E2E_ARTIFACT_DIR configurado para conservar evidencias')
  await mkdir(artifactsDir, { recursive: true })
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 2 })
  let browser
  let narratorId
  let chronicleId
  let registrationStarted = false
  let playerRegistrationStarted = false
  const report = { environment: '84-test-only', startedAt: new Date().toISOString(), synthetic: true, checks: [], cleanup: 'pending' }
  try {
    browser = await chromium.launch({ headless: true })
    const context = await browser.newContext({ acceptDownloads: true })
    const page = await context.newPage()
    const api = context.request
    registrationStarted = true
    await expectStatus(await api.post(new URL('/api/users/register', baseUrl).toString(), { data: { username, displayName: `QA recursos ${suffix}`, password } }), 201, 'registro narrador sintético')
    narratorId = (await pool.query('SELECT "id" FROM "users" WHERE "username"=$1', [username])).rows[0]?.id
    assert.ok(narratorId)
    await pool.query('UPDATE "users" SET "roles"=ARRAY[\'NARRATOR\']::"UserRole"[] WHERE "id"=$1', [narratorId])
    playerRegistrationStarted = true
    await expectStatus(await api.post(new URL('/api/users/register', baseUrl).toString(), { data: { username: playerUsername, displayName: `QA jugador ${suffix}`, password: playerPassword } }), 201, 'registro jugador sintético')
    const playerId = (await pool.query('SELECT "id" FROM "users" WHERE "username"=$1', [playerUsername])).rows[0]?.id
    assert.ok(playerId)

    await page.goto(baseUrl)
    await page.getByRole('textbox', { name: 'Usuario' }).fill(username)
    await page.getByRole('textbox', { name: 'Contraseña' }).fill(password)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).waitFor({ state: 'visible' })
    const chronicle = await expectStatus(await api.post(new URL('/api/chronicles', baseUrl).toString(), { data: { name: `QA temporales ${suffix}`, description: 'Crónica enteramente ficticia para prueba automatizada.' } }), 201, 'crear crónica sintética')
    chronicleId = chronicle.id
    await pool.query('INSERT INTO "chronicle_participants" ("id","chronicleId","userId","role","status","updatedAt") VALUES (gen_random_uuid(),$1,$2,\'PLAYER\',\'ACTIVE\',NOW())', [chronicleId, playerId])

    const sessions = []
    for (let index = 1; index <= 2; index++) {
      const session = await expectStatus(await api.post(new URL(`/api/chronicles/${chronicleId}/sessions`, baseUrl).toString(), { data: { title: `Sesión sintética ${index} ${suffix}`, objective: 'Prueba de identidad efímera.', plannedSummary: 'Datos QA sin información real.' } }), 201, `crear sesión QA ${index}`)
      const scene = await expectStatus(await api.post(new URL(`/api/chronicles/${chronicleId}/sessions/${session.id}/workspace/scenes`, baseUrl).toString(), { data: { title: `Escena sintética ${index} ${suffix}`, purpose: 'Verificar vínculos persistentes.', narrativeContext: { sensoryReferences: 'Lluvia y piedra ficticias.' }, completed: false } }), 201, `crear escena QA ${index}`)
      sessions.push({ session, scene })
    }
    await pool.query('INSERT INTO "chronicle_participants" ("id","chronicleId","userId","role","status","updatedAt") VALUES (gen_random_uuid(),$1,$2,\'NARRATOR\',\'ACTIVE\',NOW()) ON CONFLICT ("chronicleId","userId") DO NOTHING', [chronicleId, narratorId])

    const url = new URL(baseUrl); url.searchParams.set('chronicle-space', 'fresh'); url.hash = '/chronicles'; await page.goto(url.toString())
    await page.getByRole('button', { name: /Abrir crónica/ }).click()
    const tabs = page.getByRole('tablist', { name: 'Contenido de la crónica' })
    await tabs.getByRole('tab', { name: 'Recursos' }).click()
    await page.getByRole('button', { name: 'Temporales' }).click()
    const panel = page.getByRole('region', { name: 'Recursos temporales reutilizables' })
    await panel.waitFor({ state: 'visible' })
    const created = []
    for (let index = 0; index < kinds.length; index++) {
      const [kind, label] = kinds[index]
      const slotLabel = `QA ${label} ${suffix}`
      await panel.getByLabel('Tipo').selectOption(kind)
      await panel.getByLabel('Nombre del espacio').fill(slotLabel)
      await panel.getByRole('button', { name: 'Crear espacio' }).click()
      await panel.getByRole('button', { name: new RegExp(slotLabel) }).waitFor({ state: 'visible' })
      await panel.getByRole('button', { name: new RegExp(slotLabel) }).click()
      const selectedHeading = panel.getByRole('heading', { name: slotLabel })
      if (!(await selectedHeading.isVisible())) {
        const debug = await selectedHeading.evaluate(element => {
          const chain = []
          let current = element
          while (current && chain.length < 8) {
            const style = getComputedStyle(current)
            chain.push({ tag: current.tagName, className: current.className, hidden: current.hasAttribute('hidden'), display: style.display, visibility: style.visibility, opacity: style.opacity, rect: current.getBoundingClientRect().toJSON() })
            current = current.parentElement
          }
          return chain
        })
        await page.screenshot({ path: path.join(artifactsDir, `debug-temporary-${index}.png`), fullPage: true })
        await writeFile(path.join(artifactsDir, `debug-temporary-${index}.json`), JSON.stringify({ debug, text: await page.locator('body').innerText() }, null, 2))
        throw new Error(`El detalle del espacio nuevo está oculto: ${JSON.stringify(debug)}`)
      }
      const resourceName = `Identidad ${label} ${suffix}`
      await panel.getByLabel('Nombre de la identidad').fill(resourceName)
      await panel.getByLabel('Descripción').fill(`Descripción sintética ${kind}.`)
      await panel.getByLabel('Notas privadas del Narrador').fill(`Nota privada de QA ${kind} ${suffix}.`)
      const dossierKey = kind === 'npc' ? 'npcDossier' : kind === 'location' ? 'locationDossier' : kind === 'organization' ? 'organizationDossier' : kind === 'artifact' ? 'artifactDossier' : 'documentDossier'
      const dossier = kind === 'npc' ? { alias: 'Sombra QA', attributes: { Fuerza: 2 }, playerVisible: [] } : {}
      await panel.getByLabel('Dosier, atributos y mecánicas (JSON)').fill(JSON.stringify({ [dossierKey]: dossier }))
      const visibility = index === 0 ? 'selected_players' : index === 1 ? 'chronicle_participants' : 'narrator_only'
      await panel.getByLabel('Visibilidad').selectOption(visibility)
      if (visibility === 'selected_players') await panel.getByLabel('Jugadores autorizados').selectOption(playerId)
      const target = index === 0 ? sessions[0] : sessions[1]
      const targetSessions = index === 1 ? sessions : [target]
      await panel.getByLabel('Sesiones abiertas').selectOption(targetSessions.map(item => item.session.id))
      await panel.getByLabel('Escenas').selectOption(targetSessions.map(item => item.scene.id))
      if (index === 0) await panel.locator('input[type="file"]').setInputFiles({ name: 'qa-synthetic.png', mimeType: 'image/png', buffer: png })
      await panel.getByRole('button', { name: 'Crear identidad temporal' }).click()
      const saveStatus = panel.getByRole('status')
      await saveStatus.waitFor({ state: 'visible', timeout: 20_000 })
      assert.equal(await saveStatus.innerText(), 'Identidad temporal guardada.', `guardar ${kind} en la UI`)
      created.push({ kind, label: slotLabel, resourceName, visibility, sessionIds: targetSessions.map(item => item.session.id), sceneIds: targetSessions.map(item => item.scene.id) })
    }

    const aiSession = await expectStatus(await api.post(new URL(`/api/chronicles/${chronicleId}/sessions`, baseUrl).toString(), { data: { title: `Sesión IA sintética ${suffix}`, objective: 'Probar propuestas temporales.', plannedSummary: 'Contenido ficticio.' } }), 201, 'crear sesión para propuestas IA')
    const aiScene = await expectStatus(await api.post(new URL(`/api/chronicles/${chronicleId}/sessions/${aiSession.id}/workspace/scenes`, baseUrl).toString(), { data: { title: `Escena IA sintética ${suffix}`, purpose: 'Verificar vínculos importados.', completed: false } }), 201, 'crear escena para propuestas IA')
    const aiSlotLabel = `QA IA ${suffix}`
    const aiClientId = operation => `ai-${operation}-${suffix}`
    const aiProposal = (clientId, operation, target, expected, changes) => ({ clientId, operation, target, expected, changes })
    await applyAiProposal(page, tabs, chronicleId, aiProposal(aiClientId('slot'), 'create_temporary_resource_slot', null, null, [{ field: 'kind', value: 'location' }, { field: 'label', value: aiSlotLabel }]), suffix, true)
    let aiSnapshot = await expectStatus(await api.get(new URL(`/api/chronicles/${chronicleId}/temporary-resource-slots`, baseUrl).toString()), 200, 'leer espacio creado por IA')
    const aiSlot = aiSnapshot.items.find(slot => slot.label === aiSlotLabel)
    assert.ok(aiSlot, 'la propuesta aprobada crea un espacio temporal')
    await applyAiProposal(page, tabs, chronicleId, aiProposal(aiClientId('rename'), 'update_temporary_resource_slot', { kind: 'temporary_resource_slot', id: aiSlot.id }, { fields: [{ field: 'slot.label', value: aiSlotLabel }] }, [{ field: 'label', value: `${aiSlotLabel} renombrado` }]), suffix)
    await applyAiProposal(page, tabs, chronicleId, aiProposal(aiClientId('instantiate'), 'instantiate_temporary_resource', { kind: 'temporary_resource_slot', id: aiSlot.id }, { fields: [{ field: 'slot.kind', value: 'location' }, { field: 'slot.activeInstanceId', value: null }] }, [{ field: 'name', value: `Identidad IA ${suffix}` }, { field: 'summary', value: 'Ubicación ficticia importada.' }, { field: 'narratorNotes', value: `Nota privada IA ${suffix}` }, { field: 'visibility', value: 'narrator_only' }]), suffix)
    aiSnapshot = await expectStatus(await api.get(new URL(`/api/chronicles/${chronicleId}/temporary-resource-slots`, baseUrl).toString()), 200, 'leer identidad creada por IA')
    const aiInstance = aiSnapshot.items.find(slot => slot.id === aiSlot.id)?.instances.find(instance => instance.state === 'IN_USE')
    assert.ok(aiInstance, 'la propuesta crea la identidad en el espacio')
    await applyAiProposal(page, tabs, chronicleId, aiProposal(aiClientId('attach'), 'attach_temporary_resource', { kind: 'temporary_resource_instance', id: aiInstance.id }, { fields: [{ field: 'instance.state', value: 'IN_USE' }] }, [{ field: 'sessionIds', value: [aiSession.id] }, { field: 'sceneIds', value: [aiScene.id] }]), suffix)
    const aiLinks = await pool.query('SELECT (SELECT COUNT(*)::int FROM "chronicle_session_resource_links" WHERE "sessionId"=$1 AND "resourceId"=$2) AS sessions, (SELECT COUNT(*)::int FROM "director_scene_resources" d JOIN "chronicle_resource_bindings" b ON b."id"=d."bindingId" WHERE d."sceneId"=$3 AND b."resourceId"=$2) AS scenes', [aiSession.id, aiInstance.resource.id, aiScene.id])
    assert.deepEqual(aiLinks.rows[0], { sessions: 1, scenes: 1 }, 'la propuesta de vinculación conserva los dos vínculos solicitados')
    await expectStatus(await api.patch(new URL(`/api/chronicles/${chronicleId}/sessions/${aiSession.id}/complete`, baseUrl).toString(), { data: {} }), 200, 'cerrar sesión IA para liberar identidad')
    await applyAiProposal(page, tabs, chronicleId, aiProposal(aiClientId('release'), 'release_temporary_resource', { kind: 'temporary_resource_instance', id: aiInstance.id }, { fields: [{ field: 'instance.state', value: 'IN_USE' }] }, [{ field: 'state', value: 'RELEASED' }]), suffix)
    await applyAiProposal(page, tabs, chronicleId, aiProposal(aiClientId('reinstantiate'), 'instantiate_temporary_resource', { kind: 'temporary_resource_slot', id: aiSlot.id }, { fields: [{ field: 'slot.kind', value: 'location' }, { field: 'slot.activeInstanceId', value: null }] }, [{ field: 'name', value: `Identidad IA permanente ${suffix}` }, { field: 'summary', value: 'Segunda identidad ficticia.' }]), suffix)
    aiSnapshot = await expectStatus(await api.get(new URL(`/api/chronicles/${chronicleId}/temporary-resource-slots`, baseUrl).toString()), 200, 'leer segunda identidad IA')
    const aiPromotedCandidate = aiSnapshot.items.find(slot => slot.id === aiSlot.id)?.instances.find(instance => instance.state === 'IN_USE')
    assert.ok(aiPromotedCandidate && aiPromotedCandidate.id !== aiInstance.id, 'reutilizar crea una identidad nueva tras release')
    await applyAiProposal(page, tabs, chronicleId, aiProposal(aiClientId('promote'), 'promote_temporary_resource', { kind: 'temporary_resource_instance', id: aiPromotedCandidate.id }, { fields: [{ field: 'instance.state', value: 'IN_USE' }] }, [{ field: 'state', value: 'PROMOTED' }]), suffix)
    aiSnapshot = await expectStatus(await api.get(new URL(`/api/chronicles/${chronicleId}/temporary-resource-slots`, baseUrl).toString()), 200, 'verificar estados de ciclo IA')
    const aiHistory = aiSnapshot.items.find(slot => slot.id === aiSlot.id)?.instances ?? []
    assert.deepEqual(aiHistory.map(instance => instance.state).sort(), ['PROMOTED', 'RELEASED'])
    assert.equal(aiHistory.find(instance => instance.id === aiInstance.id)?.resource.narratorNotes, `Nota privada IA ${suffix}`)
    report.checks.push('importación IA aprobada en la interfaz: crear/renombrar espacio, crear/vincular/liberar identidad, reutilizar y promover nueva identidad; estado y notas históricas verificados')
    await tabs.getByRole('tab', { name: 'Recursos' }).click()
    await page.getByRole('button', { name: 'Temporales' }).click()
    await panel.waitFor({ state: 'visible' })

    // Duplicate the NPC through the UI. The new identity must copy its dossier
    // and image, but never inherit the original's audience or session/scene links.
    await panel.getByRole('button', { name: new RegExp(`QA PNJ ${suffix}`) }).click()
    await panel.getByRole('button', { name: 'Duplicar a otro espacio' }).click()
    const duplicateStatus = panel.getByRole('status')
    await duplicateStatus.waitFor({ state: 'visible', timeout: 20_000 })
    assert.equal(await duplicateStatus.innerText(), 'Duplicado en un espacio nuevo; no comparte identidad con el original.')
    const afterDuplicate = await expectStatus(await api.get(new URL(`/api/chronicles/${chronicleId}/temporary-resource-slots`, baseUrl).toString()), 200, 'verificar duplicado')
    const duplicateSlot = afterDuplicate.items.find(slot => slot.label === `QA PNJ ${suffix} — copia`)
    const originalNpcSlot = afterDuplicate.items.find(slot => slot.label === `QA PNJ ${suffix}`)
    assert.ok(duplicateSlot && originalNpcSlot, 'duplicación crea un espacio nuevo sin sustituir el original')
    const duplicateInstance = duplicateSlot.instances.find(item => item.state === 'IN_USE')
    const originalNpc = originalNpcSlot.instances.find(item => item.state === 'IN_USE')
    assert.ok(duplicateInstance && originalNpc)
    assert.notEqual(duplicateInstance.resource.id, originalNpc.resource.id, 'la copia tiene identidad/UUID independiente')
    assert.equal(duplicateInstance.resource.summary, originalNpc.resource.summary)
    assert.equal(duplicateInstance.resource.narratorNotes, originalNpc.resource.narratorNotes)
    assert.deepEqual(duplicateInstance.resource.metadata, originalNpc.resource.metadata)
    assert.equal(duplicateInstance.resource.bindings?.[0]?.visibility, 'narrator_only', 'no hereda visibilidad seleccionada')
    assert.deepEqual(duplicateInstance.resource.bindings?.[0]?.audiences, [], 'no hereda audiencia')
    const duplicateLinks = await pool.query('SELECT (SELECT COUNT(*)::int FROM "chronicle_session_resource_links" WHERE "resourceId"=$1) AS sessions, (SELECT COUNT(*)::int FROM "director_scene_resources" d JOIN "chronicle_resource_bindings" b ON b."id"=d."bindingId" WHERE b."resourceId"=$1) AS scenes', [duplicateInstance.resource.id])
    assert.deepEqual(duplicateLinks.rows[0], { sessions: 0, scenes: 0 }, 'el duplicado no hereda enlaces operativos')
    const [originalImage, duplicateImage] = await Promise.all([
      api.get(new URL(`/api/library/resources/${originalNpc.resource.id}/image`, baseUrl).toString()),
      api.get(new URL(`/api/library/resources/${duplicateInstance.resource.id}/image`, baseUrl).toString()),
    ])
    assert.equal(originalImage.status(), 200, 'la imagen sintética original está disponible')
    assert.equal(duplicateImage.status(), 200, 'la imagen se copia al nuevo recurso')
    assert.deepEqual(await duplicateImage.body(), await originalImage.body(), 'el duplicado conserva los bytes de imagen, sin compartir UUID')
    report.checks.push('duplicación UI: UUID independiente, dossier/notas e imagen copiados; privacidad, audiencia y vínculos no heredados')

    // Promotion retains the same canonical resource and its existing links,
    // while making it visible in the narrator's permanent library catalog.
    await panel.getByRole('button', { name: new RegExp(`QA Documento ${suffix}`) }).click()
    await panel.getByRole('button', { name: 'Promover a permanente' }).click()
    const promoteStatus = panel.getByRole('status')
    await promoteStatus.waitFor({ state: 'visible', timeout: 20_000 })
    assert.equal(await promoteStatus.innerText(), 'Recurso promovido a la biblioteca permanente.')
    const promotedSnapshot = await expectStatus(await api.get(new URL(`/api/chronicles/${chronicleId}/temporary-resource-slots`, baseUrl).toString()), 200, 'verificar promoción')
    const promotedSlot = promotedSnapshot.items.find(slot => slot.label === `QA Documento ${suffix}`)
    const promoted = promotedSlot?.instances.find(item => item.state === 'PROMOTED')
    assert.ok(promoted, 'la instancia queda en historial como PROMOTED')
    assert.equal(promoted.resource.name, `Identidad Documento ${suffix}`)
    const permanentCatalog = await expectStatus(await api.get(new URL(`/api/library/resources?kind=document`, baseUrl).toString()), 200, 'consultar catálogo permanente')
    assert.ok(permanentCatalog.items.some(item => item.id === promoted.resource.id), 'el mismo UUID aparece en la biblioteca permanente')
    const promotedLinks = await pool.query('SELECT i."state", (SELECT COUNT(*)::int FROM "chronicle_session_resource_links" WHERE "resourceId"=i."resourceId") AS sessions, (SELECT COUNT(*)::int FROM "director_scene_resources" d JOIN "chronicle_resource_bindings" b ON b."id"=d."bindingId" WHERE b."resourceId"=i."resourceId") AS scenes FROM "temporary_resource_instances" i WHERE i."id"=$1', [promoted.id])
    assert.deepEqual(promotedLinks.rows[0], { state: 'PROMOTED', sessions: 1, scenes: 1 }, 'promover conserva identidad y vínculos históricos')
    report.checks.push('promoción UI: mismo UUID accesible en biblioteca permanente y enlaces de sesión/escena conservados')

    // Promote a Location linked to two still-open sessions. Its permanent
    // catalog entry must keep the original UUID and both operational links.
    const locationSlotLabel = created.find(item => item.kind === 'location').label
    await panel.getByRole('button', { name: new RegExp(locationSlotLabel) }).click()
    await panel.getByRole('button', { name: 'Promover a permanente' }).click()
    const locationPromoteStatus = panel.getByRole('status')
    await locationPromoteStatus.waitFor({ state: 'visible', timeout: 20_000 })
    assert.equal(await locationPromoteStatus.innerText(), 'Recurso promovido a la biblioteca permanente.')
    const afterLocationPromotion = await expectStatus(await api.get(new URL(`/api/chronicles/${chronicleId}/temporary-resource-slots`, baseUrl).toString()), 200, 'verificar promoción de localización')
    const locationSlot = afterLocationPromotion.items.find(slot => slot.label === locationSlotLabel)
    const promotedLocation = locationSlot?.instances.find(item => item.state === 'PROMOTED')
    assert.ok(promotedLocation, 'la instancia Location queda en historial como PROMOTED')
    const locationCatalog = await expectStatus(await api.get(new URL('/api/library/resources?kind=location', baseUrl).toString()), 200, 'consultar catálogo permanente de localizaciones')
    assert.ok(locationCatalog.items.some(item => item.id === promotedLocation.resource.id), 'el mismo UUID aparece en el catálogo permanente de localizaciones')
    const locationLinks = await pool.query('SELECT i."state", (SELECT COUNT(*)::int FROM "chronicle_session_resource_links" WHERE "resourceId"=i."resourceId") AS sessions, (SELECT COUNT(*)::int FROM "director_scene_resources" d JOIN "chronicle_resource_bindings" b ON b."id"=d."bindingId" WHERE b."resourceId"=i."resourceId") AS scenes FROM "temporary_resource_instances" i WHERE i."id"=$1', [promotedLocation.id])
    assert.deepEqual(locationLinks.rows[0], { state: 'PROMOTED', sessions: 2, scenes: 2 }, 'promover la localización conserva sus dos sesiones y escenas')
    report.checks.push('promoción UI de localización: UUID permanente y vínculos a dos sesiones abiertas conservados')

    await page.screenshot({ path: path.join(artifactsDir, 'temporary-resources-panel.png'), fullPage: true })

    const slotsResponse = await expectStatus(await api.get(new URL(`/api/chronicles/${chronicleId}/temporary-resource-slots`, baseUrl).toString()), 200, 'leer espacios temporales con sesión narrador')
    assert.equal(slotsResponse.items.length, 7)
    const instances = slotsResponse.items.flatMap(slot => slot.instances.map(instance => ({ slot, ...instance })))
    assert.equal(instances.length, 8)
    assert.equal(new Set(instances.map(item => item.resource.id)).size, instances.length, 'cada identidad creada tiene UUID canónico distinto')
    for (const item of instances) {
      if (item.slot.id === duplicateSlot.id || item.slot.id === aiSlot.id) continue
      assert.ok(item.resource.narratorNotes?.includes(suffix))
      const expected = created.find(row => row.kind === item.slot.kind)
      assert.ok(expected)
      assert.equal(item.resource.name, expected.resourceName)
      assert.equal(item.resource.bindings?.[0]?.visibility, expected.visibility)
      if (expected.visibility === 'selected_players') assert.deepEqual(item.resource.bindings[0].audiences.map(row => row.userId), [playerId])
    }
    const relationships = await pool.query('SELECT (SELECT COUNT(*)::int FROM "chronicle_session_resource_links" WHERE "sessionId"=ANY($1::uuid[])) AS sessions, (SELECT COUNT(*)::int FROM "director_scene_resources" d JOIN "chronicle_resource_bindings" b ON b."id"=d."bindingId" WHERE d."sceneId"=ANY($2::uuid[])) AS scenes', [sessions.map(x => x.session.id), sessions.map(x => x.scene.id)])
    assert.equal(relationships.rows[0].sessions, 6, 'cinco tipos enlazados a seis sesiones por la reutilización multi-sesión de la localización')
    assert.equal(relationships.rows[0].scenes, 6, 'cinco tipos enlazados a seis escenas por la reutilización multi-sesión de la localización')
    report.checks.push('cinco tipos creados desde la UI con UUID, notas, metadatos, visibilidad y vínculos propios')
    report.checks.push('audiencia elegida y vistas de participantes persistidas; todas las instancias enlazadas a sesión y escena')

    await tabs.getByRole('tab', { name: 'Resumen' }).click()
    const privateExportButton = page.getByRole('button', { name: 'Exportar contexto privado del narrador' })
    if (await privateExportButton.count()) {
      await privateExportButton.click()
      const downloadButton = page.getByRole('button', { name: 'Descargar privado .json' })
      await downloadButton.waitFor({ state: 'visible' })
      const deadline = Date.now() + 20_000
      while (!(await downloadButton.isEnabled()) && Date.now() < deadline) await page.waitForTimeout(100)
      const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()])
      const exportPath = path.join(artifactsDir, 'temporary-resources-private-export.json')
      await download.saveAs(exportPath)
      const exportDoc = JSON.parse(await readFile(exportPath, 'utf8'))
      assert.equal(exportDoc.schemaVersion, '1.7.0')
      assert.equal(exportDoc.temporaryResources?.length, 7)
      for (const item of instances) assert.ok(JSON.stringify(exportDoc.temporaryResources).includes(item.resource.id))
      assert.equal(JSON.stringify(exportDoc.temporaryResources).includes('data:image/'), false, 'export no incorpora binarios de imagen')
      assert.ok(exportDoc.temporaryResources.flatMap(slot => slot.instances).some(instance => instance.id === promoted.id && instance.state === 'PROMOTED'))
      await page.getByRole('button', { name: 'Cerrar exportación privada' }).click()
      report.checks.push('exportación privada 1.7.0 incluye seis espacios/identidades y el estado PROMOTED, excluyendo binarios')
    } else {
      throw new Error('No apareció la acción de exportación privada en la pantalla de la crónica QA')
    }

    const npc = instances.find(item => item.slot.kind === 'npc')
    const releaseUrl = new URL(`/api/chronicles/${chronicleId}/temporary-resource-slots/${npc.slot.id}/instances/${npc.id}/release`, baseUrl).toString()
    await expectStatus(await api.post(releaseUrl, { data: {} }), 409, 'bloquear liberación con sesión aún abierta')
    await expectStatus(await api.patch(new URL(`/api/chronicles/${chronicleId}/sessions/${sessions[0].session.id}/complete`, baseUrl).toString(), { data: {} }), 200, 'cerrar sesión sintética para permitir liberar identidad')
    await tabs.getByRole('tab', { name: 'Recursos' }).click()
    await page.getByRole('button', { name: 'Temporales' }).click()
    const panelForRelease = page.getByRole('region', { name: 'Recursos temporales reutilizables' })
    await panelForRelease.getByRole('button', { name: new RegExp(`^QA PNJ ${suffix}PNJ`) }).click()
    await panelForRelease.getByRole('button', { name: 'Liberar espacio' }).click()
    const releaseStatus = panelForRelease.getByRole('status')
    await releaseStatus.waitFor({ state: 'visible', timeout: 20_000 })
    assert.equal(await releaseStatus.innerText(), 'Espacio liberado; el historial queda conservado.')
    const releasedPatch = await api.patch(new URL(`/api/chronicles/${chronicleId}/resources/${npc.resource.id}`, baseUrl).toString(), { data: { narratorNotes: 'cambio prohibido' } })
    assert.ok([403, 409].includes(releasedPatch.status()), `instancia liberada debe ser inmutable (HTTP ${releasedPatch.status()})`)
    const refreshed = await expectStatus(await api.get(new URL(`/api/chronicles/${chronicleId}/temporary-resource-slots`, baseUrl).toString()), 200, 'releer estado histórico')
    const released = refreshed.items.flatMap(slot => slot.instances).find(item => item.id === npc.id)
    assert.equal(released.state, 'RELEASED')
    assert.equal(released.resource.narratorNotes, `Nota privada de QA npc ${suffix}.`)
    const panelAgain = panelForRelease
    const releasedBinding = await pool.query('SELECT "id" FROM "chronicle_resource_bindings" WHERE "chronicleId"=$1 AND "resourceId"=$2', [chronicleId, npc.resource.id])
    assert.equal(releasedBinding.rowCount, 1)
    const historicalWrites = [
      ['DELETE FROM "chronicle_resource_audiences" WHERE "bindingId"=$1', [releasedBinding.rows[0].id], 'audiencia histórica'],
      ['DELETE FROM "director_scene_resources" WHERE "bindingId"=$1', [releasedBinding.rows[0].id], 'escena histórica'],
      ['DELETE FROM "chronicle_session_resource_links" WHERE "resourceId"=$1', [npc.resource.id], 'sesión histórica'],
      ['INSERT INTO "chronicle_session_resource_links" ("sessionId","resourceId") VALUES ($1,$2)', [sessions[1].session.id, npc.resource.id], 'nuevo enlace a identidad liberada'],
    ]
    for (const [sql, params, label] of historicalWrites) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await assert.rejects(client.query(sql, params), error => error.code === '23514' && error.message.includes('TEMPORARY_RESOURCE_HISTORY_LINK_IMMUTABLE'), label)
      } finally {
        await client.query('ROLLBACK').catch(() => {})
        client.release()
      }
    }
    report.checks.push('PostgreSQL bloquea cambios de audiencia y vínculos históricos de escena/sesión tras liberar')
    await panelAgain.getByLabel('Nombre de la identidad').fill(`Identidad PNJ nueva ${suffix}`)
    await panelAgain.getByLabel('Descripción').fill('Segunda identidad ficticia para el mismo espacio.')
    await panelAgain.getByLabel('Notas privadas del Narrador').fill(`Nota privada de QA segunda identidad ${suffix}.`)
    await panelAgain.getByLabel('Dosier, atributos y mecánicas (JSON)').fill(JSON.stringify({ npcDossier: { alias: 'Sombra renovada QA', attributes: { Fuerza: 3 }, playerVisible: [] } }))
    await panelAgain.getByLabel('Sesiones abiertas').selectOption(sessions[1].session.id)
    await panelAgain.getByLabel('Escenas').selectOption(sessions[1].scene.id)
    await panelAgain.getByRole('button', { name: 'Crear identidad temporal' }).click()
    const reuseStatus = panelAgain.getByRole('status')
    await reuseStatus.waitFor({ state: 'visible', timeout: 20_000 })
    assert.equal(await reuseStatus.innerText(), 'Identidad temporal guardada.', 'crear nueva identidad en el espacio liberado')
    const reused = await expectStatus(await api.get(new URL(`/api/chronicles/${chronicleId}/temporary-resource-slots`, baseUrl).toString()), 200, 'comprobar reutilización del espacio')
    const npcHistory = reused.items.find(slot => slot.id === npc.slot.id).instances
    assert.equal(npcHistory.length, 2)
    assert.equal(new Set(npcHistory.map(item => item.resource.id)).size, 2, 'reutilizar crea otro UUID, nunca recicla la identidad anterior')
    const oldIdentity = npcHistory.find(item => item.id === npc.id)
    const newIdentity = npcHistory.find(item => item.id !== npc.id)
    assert.equal(oldIdentity.state, 'RELEASED')
    assert.equal(oldIdentity.resource.name, npc.resource.name)
    assert.equal(oldIdentity.resource.narratorNotes, npc.resource.narratorNotes)
    assert.equal(newIdentity.resource.name, `Identidad PNJ nueva ${suffix}`)
    report.checks.push('liberación bloqueada con sesión abierta; tras completarla, reutilizar el espacio crea identidad/UUID nuevos sin alterar el dossier ni las notas históricas')

    // Promote an NPC from its reused slot, verify links and permanent catalog,
    // then instantiate that slot once more to prove it is reusable after promotion.
    await panelAgain.getByRole('button', { name: `${npc.slot.label}PNJ ·`, exact: false }).click()
    await panelAgain.getByRole('button', { name: 'Promover a permanente' }).click()
    const npcPromoteStatus = panelAgain.getByRole('status')
    await npcPromoteStatus.waitFor({ state: 'visible', timeout: 20_000 })
    assert.equal(await npcPromoteStatus.innerText(), 'Recurso promovido a la biblioteca permanente.')
    const afterNpcPromotion = await expectStatus(await api.get(new URL(`/api/chronicles/${chronicleId}/temporary-resource-slots`, baseUrl).toString()), 200, 'verificar promoción de PNJ')
    const promotedNpc = afterNpcPromotion.items.find(slot => slot.id === npc.slot.id)?.instances.find(item => item.id === newIdentity.id)
    assert.equal(promotedNpc?.state, 'PROMOTED')
    assert.equal(promotedNpc.resource.name, `Identidad PNJ nueva ${suffix}`)
    const npcCatalog = await expectStatus(await api.get(new URL('/api/library/resources?kind=npc', baseUrl).toString()), 200, 'consultar catálogo permanente de PNJ')
    assert.ok(npcCatalog.items.some(item => item.id === promotedNpc.resource.id), 'el mismo UUID aparece en el catálogo permanente de PNJ')
    const npcPromotionLinks = await pool.query('SELECT i."state", (SELECT COUNT(*)::int FROM "chronicle_session_resource_links" WHERE "resourceId"=i."resourceId") AS sessions, (SELECT COUNT(*)::int FROM "director_scene_resources" d JOIN "chronicle_resource_bindings" b ON b."id"=d."bindingId" WHERE b."resourceId"=i."resourceId") AS scenes FROM "temporary_resource_instances" i WHERE i."id"=$1', [newIdentity.id])
    assert.deepEqual(npcPromotionLinks.rows[0], { state: 'PROMOTED', sessions: 1, scenes: 1 }, 'promover el PNJ conserva sus vínculos históricos')
    report.checks.push('promoción UI de PNJ: UUID y vínculos históricos conservados en el catálogo permanente')

    const playerContext = await browser.newContext()
    const playerPage = await playerContext.newPage()
    await playerPage.goto(baseUrl)
    await playerPage.getByRole('textbox', { name: 'Usuario' }).fill(playerUsername)
    await playerPage.getByRole('textbox', { name: 'Contraseña' }).fill(playerPassword)
    await playerPage.getByRole('button', { name: 'Entrar' }).click()
    await playerPage.getByRole('button', { name: 'Cerrar sesión', exact: true }).waitFor({ state: 'visible' })
    const denied = await playerContext.request.get(new URL(`/api/chronicles/${chronicleId}/temporary-resource-slots`, baseUrl).toString())
    assert.equal(denied.status(), 403, 'un jugador no accede al panel privado de espacios')
    await playerContext.close()
    report.checks.push('jugador participante no puede consultar slots ni notas privadas')
    report.status = 'passed'
  } catch (error) {
    report.status = 'failed'
    report.error = error instanceof Error ? error.stack : String(error)
    throw error
  } finally {
    report.finishedAt = new Date().toISOString()
    if (browser) await browser.close()
    try {
      if (registrationStarted || playerRegistrationStarted) {
        await removeSynthetic(pool, chronicleId, [username, playerUsername])
        report.cleanup = 'passed: solo crónica, recursos y cuentas sintéticas de esta ejecución eliminados'
      } else report.cleanup = 'not-needed'
    } catch (error) {
      report.cleanup = `failed: ${error instanceof Error ? error.message : String(error)}`
      report.status = 'cleanup-failed'
    }
    await writeFile(path.join(artifactsDir, 'temporary-resources-e2e-report.json'), `${JSON.stringify(report, null, 2)}\n`)
    await pool.end()
  }
})
