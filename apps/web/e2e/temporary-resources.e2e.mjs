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

async function applyAiProposal(page, tabs, chronicleId, proposal, suffix, screenshot = false, versions = {}) {
  await tabs.getByRole('tab', { name: 'Resumen' }).click()
  await page.getByRole('button', { name: 'Revisar propuestas IA' }).click()
  const dialog = page.getByRole('dialog', { name: 'Revisar propuesta de IA' })
  await dialog.waitFor({ state: 'visible' })
  const document = {
    schema: 'bloodkeeper.ai-proposals', schemaVersion: versions.proposals ?? '1.4.0', chronicleId,
    sourceExport: { schema: 'bloodkeeper.ai-narrative-context', schemaVersion: versions.export ?? '1.7.0', generatedAt: new Date().toISOString() },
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

async function verifyHumanNpcInDirector(page, tabs, sessionTitle, sceneTitle, npcName, artifactsDir, suffix) {
  await tabs.getByRole('tab', { name: 'Sesiones' }).click()
  const history = page.getByRole('button', { name: /Ver historial de sesiones/ })
  await history.waitFor({ state: 'visible' })
  await history.click()
  await page.getByRole('button', { name: sessionTitle, exact: false }).click()
  await page.getByRole('button', { name: 'Dirigir sesión' }).click()
  await page.getByRole('combobox', { name: 'Escena en tu mesa' }).selectOption({ label: sceneTitle })
  await page.getByRole('button', { name: 'Dirigir escena' }).click()
  const director = page.getByRole('dialog', { name: sceneTitle })
  await director.getByRole('tab', { name: 'PNJ' }).click()
  await director.getByRole('button', { name: new RegExp(npcName) }).click()
  const sheet = page.getByRole('dialog', { name: npcName })
  const quick = sheet.getByRole('region', { name: 'Tirada rápida del PNJ' })
  await quick.getByText('Humano: reserva normal, sin dados de Hambre.', { exact: true }).waitFor({ state: 'visible' })
  await quick.getByLabel('Atributo').selectOption('Astucia')
  await quick.getByLabel('Habilidad (opcional)').selectOption('Atletismo')
  assert.match(await quick.getByLabel('Atributo').locator('option:checked').textContent(), /Astucia\s*·\s*3/)
  assert.match(await quick.getByLabel('Habilidad (opcional)').locator('option:checked').textContent(), /Atletismo\s*·\s*2/)
  await quick.getByRole('button', { name: 'Preparar tirada' }).click()
  const roll = quick.getByRole('region', { name: 'Tirada de ' + npcName })
  await roll.getByRole('button', { name: 'Preparar reserva' }).click()
  const preview = roll.getByRole('region', { name: 'Reserva preparada' })
  await preview.getByText('Reserva final: 5', { exact: true }).waitFor({ state: 'visible' })
  const previewText = await preview.innerText()
  assert.match(previewText, /HAMBRE\s+0/i, 'la interfaz muestra cero dados de Hambre para el humano')
  assert.doesNotMatch(previewText, /HAMBRE\s+[1-5]/i, 'el humano no debe generar dados de Hambre')
  await preview.getByRole('button', { name: 'Lanzar dados' }).click()
  const reveal = page.getByRole('dialog', { name: 'Resultado de la tirada' })
  await reveal.waitFor({ state: 'visible', timeout: 20_000 })
  const canvas = reveal.locator('canvas')
  await canvas.waitFor({ state: 'visible' })
  const size = await canvas.evaluate(el => ({ width: el.width, height: el.height }))
  assert.ok(size.width > 0 && size.height > 0, 'la reserva humana se representa en dados 3D')
  await reveal.screenshot({ path: path.join(artifactsDir, 'npc-pua-temporary-no-hunger-3d-' + suffix + '.png') })
  await reveal.getByRole('button', { name: /^(Ver resultado|Volver al historial)$/ }).click()
  await reveal.getByRole('button', { name: 'Volver al historial' }).waitFor({ state: 'visible' })
  await reveal.getByRole('button', { name: 'Volver al historial' }).click()
  await reveal.waitFor({ state: 'hidden' })
  await sheet.getByRole('button', { name: 'Volver a la escena' }).click()
  await director.getByRole('button', { name: 'Cerrar dirección de escena' }).click()
  await page.getByRole('button', { name: 'Volver a preparación' }).click()
  await tabs.getByRole('tab', { name: 'Recursos' }).click()
  await page.getByRole('button', { name: 'Temporales' }).click()
  await page.getByRole('region', { name: 'Recursos temporales reutilizables' }).waitFor({ state: 'visible' })
}

async function removeSynthetic(pool, chronicleId, usernames) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    if (chronicleId) {
      const diceRows = await client.query('SELECT COUNT(*)::int AS count FROM "dice_roll_records" WHERE "chronicleId" = $1', [chronicleId])
      if (diceRows.rows[0].count > 0) {
        await client.query('ROLLBACK')
        return 'preserved-dice-history'
      }
    }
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
      const dossier = kind === 'npc' ? {
        alias: 'Púa', nature: 'human',
        attributes: { Fuerza: 2, Destreza: 2, Resistencia: 2, Carisma: 2, Manipulación: 2, Compostura: 2, Inteligencia: 2, Astucia: 3, Resolución: 2 },
        skills: { Atletismo: 2, Investigación: 2 },
        vampiricState: { humanity: 6, health: { superficialDamage: 1, aggravatedDamage: 0 }, willpower: { superficialDamage: 0, aggravatedDamage: 0 } },
        disciplineEntries: [], skillSpecialties: [{ skillKey: 'Atletismo', name: 'Escalada urbana QA' }],
        advantages: [{ definitionKey: 'contacts', category: 'background', name: 'Contactos', rating: 1, details: 'Contacto sintético de prueba.', specialization: 'Biblioteca vecinal QA' }],
        rituals: [], playerVisible: [],
      } : {}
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
      assert.equal(exportDoc.schemaVersion, '1.8.0')
      assert.equal(exportDoc.temporaryResources?.length, 7)
      for (const item of instances) assert.ok(JSON.stringify(exportDoc.temporaryResources).includes(item.resource.id))
      assert.equal(JSON.stringify(exportDoc.temporaryResources).includes('data:image/'), false, 'export no incorpora binarios de imagen')
      assert.ok(exportDoc.temporaryResources.flatMap(slot => slot.instances).some(instance => instance.id === promoted.id && instance.state === 'PROMOTED'))
      const firstNpc = instances.find(item => item.slot.kind === 'npc')
      const exportedHuman = exportDoc.temporaryResources.flatMap(slot => slot.instances).find(item => item.resource.id === firstNpc.resource.id)
      assert.ok(exportedHuman, 'la exportación privada contiene el dossier temporal de Púa')
      assert.equal(exportedHuman.resource.metadata.npcDossier.nature, 'human')
      assert.equal(exportedHuman.resource.metadata.npcDossier.vampiricState.hunger, undefined, 'la ficha humana no inventa Hambre')
      assert.deepEqual(exportedHuman.resource.metadata.npcDossier.skillSpecialties, [{ skillKey: 'Atletismo', name: 'Escalada urbana QA' }])
      await page.getByRole('button', { name: 'Cerrar exportación privada' }).click()
      report.checks.push('exportación privada 1.8.0 incluye seis espacios/identidades y el estado PROMOTED, excluyendo binarios')
    } else {
      throw new Error('No apareció la acción de exportación privada en la pantalla de la crónica QA')
    }

    const npc = instances.find(item => item.slot.kind === 'npc')
    await verifyHumanNpcInDirector(page, tabs, sessions[0].session.title, sessions[0].scene.title, npc.resource.name, artifactsDir, suffix)
    report.checks.push('Púa humano: dossier exportado, consultado en Dirigir escena y tirada 3D real sin dados de Hambre')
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
    await panelAgain.getByLabel('Nombre de la identidad').fill(`Damián Montenegro QA ${suffix}`)
    await panelAgain.getByLabel('Descripción').fill('Segunda identidad ficticia para el mismo espacio.')
    await panelAgain.getByLabel('Notas privadas del Narrador').fill(`Nota privada de QA segunda identidad ${suffix}.`)
    await panelAgain.getByLabel('Dosier, atributos y mecánicas (JSON)').fill(JSON.stringify({ npcDossier: { alias: 'Sombra renovada QA', nature: 'human', attributes: { Fuerza: 3 }, skills: {}, vampiricState: {}, disciplineEntries: [], skillSpecialties: [], advantages: [], rituals: [], playerVisible: [] } }))
    const damianDossier = {
      alias: 'Sombra renovada QA', clan: 'Banu Haqim', generation: '8', sire: 'Sire sintético', sect: 'Camarilla QA', title: 'Custodio de archivos QA', territory: 'Puerto ficticio', domain: 'Archivo de prueba', faction: 'Círculo QA',
      nature: 'vampire',
      attributes: { Fuerza: 3, Destreza: 3, Resistencia: 4, Carisma: 2, Manipulación: 3, Compostura: 4, Inteligencia: 3, Astucia: 3, Resolución: 5 },
      skills: { Atletismo: 2, Pelea: 3, Artesanía: 1, Conducir: 2, 'Armas de Fuego': 2, Latrocinio: 1, 'Armas Cuerpo a Cuerpo': 2, Sigilo: 3, Supervivencia: 1, 'Trato con Animales': 0, Etiqueta: 2, Perspicacia: 3, Intimidación: 2, Liderazgo: 2, Interpretación: 1, Persuasión: 3, Callejeo: 2, Subterfugio: 3, Academicismo: 2, Consciencia: 3, Finanzas: 1, Investigación: 4, Medicina: 1, Ocultismo: 2, Política: 3, Ciencia: 1, Tecnología: 2 },
      vampiricState: { bloodPotency: 3, hunger: 1, humanity: 6, health: { superficialDamage: 1, aggravatedDamage: 1 }, willpower: { superficialDamage: 2, aggravatedDamage: 0 }, clanBane: ['No puede destruir evidencias archivísticas QA'], clanBaneSeverity: 2, feedingRestrictions: ['Solo objetivos consentidos en el protocolo QA'], compulsions: ['Proteger la evidencia sintética'] },
      skillSpecialties: [{ skillKey: 'Investigación', name: 'Archivos municipales QA' }, { skillKey: 'Sigilo', name: 'Pasillos del archivo QA' }],
      advantages: [
        { definitionKey: 'contacts', category: 'background', name: 'Contactos', rating: 2, specialization: 'Policía QA', details: 'Primer contacto sintético.' },
        { definitionKey: 'contacts', category: 'background', name: 'Contactos', rating: 3, specialization: 'Hospital QA', details: 'Segundo contacto sintético.' },
        { definitionKey: 'custom', category: 'merit', name: 'Memoria de archivo QA', rating: 2, details: 'Mérito ficticio.' },
        { definitionKey: 'custom', category: 'flaw', name: 'Deuda documental QA', rating: 1, details: 'Defecto ficticio.' },
      ],
      disciplineEntries: [
        { key: 'celerity', name: 'Celeridad', rating: 4, custom: false, powers: [{ key: 'celerity-rapid-reflexes', name: 'Reflejos Rápidos', custom: false }, { name: 'Paso sin huella QA', custom: true }] },
        { key: 'auspex', name: 'Auspex', rating: 2, custom: false, powers: [{ name: 'Lectura de tinta QA', custom: true }] },
      ],
      rituals: [{ kind: 'custom', name: 'Rito de la Aguja QA', custom: true, notes: 'Capacidad ficticia.' }],
      history: 'Dossier privado enteramente sintético para validar exportación e importación IA.',
      playerVisible: [],
    }
    await panelAgain.getByLabel('Dosier, atributos y mecánicas (JSON)').fill(JSON.stringify({ npcDossier: damianDossier }))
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
    assert.equal(newIdentity.resource.name, `Damián Montenegro QA ${suffix}`)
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
    assert.equal(promotedNpc.resource.name, `Damián Montenegro QA ${suffix}`)
    const npcCatalog = await expectStatus(await api.get(new URL('/api/library/resources?kind=npc', baseUrl).toString()), 200, 'consultar catálogo permanente de PNJ')
    assert.ok(npcCatalog.items.some(item => item.id === promotedNpc.resource.id), 'el mismo UUID aparece en el catálogo permanente de PNJ')
    const npcPromotionLinks = await pool.query('SELECT i."state", (SELECT COUNT(*)::int FROM "chronicle_session_resource_links" WHERE "resourceId"=i."resourceId") AS sessions, (SELECT COUNT(*)::int FROM "director_scene_resources" d JOIN "chronicle_resource_bindings" b ON b."id"=d."bindingId" WHERE b."resourceId"=i."resourceId") AS scenes FROM "temporary_resource_instances" i WHERE i."id"=$1', [newIdentity.id])
    assert.deepEqual(npcPromotionLinks.rows[0], { state: 'PROMOTED', sessions: 1, scenes: 1 }, 'promover el PNJ conserva sus vínculos históricos')
    report.checks.push('promoción UI de PNJ: UUID y vínculos históricos conservados en el catálogo permanente')
    const libraryPage = await context.newPage()
    const libraryUrl = new URL(baseUrl)
    libraryUrl.hash = '/resources'
    await libraryPage.goto(libraryUrl.toString())
    const resourceTree = libraryPage.locator('#resource-library-tree')
    const damianResourceName = 'Damián Montenegro QA ' + suffix
    const damianResourceButton = resourceTree.locator('button').filter({ hasText: damianResourceName }).first()
    await damianResourceButton.waitFor({ state: 'visible', timeout: 20_000 })
    await damianResourceButton.click()
    await libraryPage.getByRole('button', { name: 'Abrir ficha' }).click()
    const dossierDialog = libraryPage.getByRole('dialog', { name: 'Dossier de ' + damianResourceName })
    await dossierDialog.getByRole('button', { name: 'Editar dossier' }).click()
    await dossierDialog.getByRole('textbox', { name: 'Alias', exact: true }).fill('Damián editado desde ficha QA')
    await dossierDialog.locator('.global-npc-dossier__fields select').first().selectOption({ label: 'Tremere' })
    const identityFields = dossierDialog.locator('.global-npc-dossier__fields')
    await identityFields.getByLabel('Generación').fill('7')
    await identityFields.getByLabel('Sire').fill('Sire editado en ficha QA')
    await identityFields.getByLabel('Secta o corte').fill('Círculo de prueba')
    await identityFields.getByLabel('Título o posición').fill('Custodio de QA')
    await identityFields.getByLabel('Territorio').fill('Puerto sintético')
    await identityFields.getByLabel('Dominio').fill('Archivo QA')
    await identityFields.getByRole('textbox', { name: 'Facción', exact: true }).fill('Célula de prueba')
    const mechanicsEditor = dossierDialog.locator('.npc-mechanics-editor')
    await mechanicsEditor.getByLabel('Naturaleza').selectOption('vampire')
    const uiAttributes = { ...damianDossier.attributes, Fuerza: 5, Astucia: 5 }
    const uiSkills = { ...damianDossier.skills, Pelea: 4, Investigación: 5 }
    for (const [name, value] of Object.entries(uiAttributes)) await dossierDialog.getByLabel(name, { exact: true }).fill(String(value))
    for (const [name, value] of Object.entries(uiSkills)) await dossierDialog.getByLabel(name, { exact: true }).fill(String(value))
    await mechanicsEditor.getByRole('spinbutton', { name: 'Potencia de Sangre', exact: true }).fill('3')
    await mechanicsEditor.getByRole('spinbutton', { name: 'Hambre', exact: true }).fill('1')
    await mechanicsEditor.getByRole('spinbutton', { name: 'Humanidad', exact: true }).fill('6')
    const trackEditors = mechanicsEditor.locator('.npc-mechanics-editor__tracks fieldset')
    assert.match(await trackEditors.nth(0).innerText(), /Máximo actual: 7/, 'Salud deriva de Resistencia 4 + 3')
    assert.match(await trackEditors.nth(1).innerText(), /Máximo actual: 9/, 'Fuerza de Voluntad deriva de Compostura 4 + Resolución 5')
    await trackEditors.nth(0).getByLabel('Daño superficial').fill('1')
    await trackEditors.nth(0).getByLabel('Daño agravado').fill('1')
    await trackEditors.nth(1).getByLabel('Daño superficial').fill('2')
    await trackEditors.nth(1).getByLabel('Daño agravado').fill('0')
    await mechanicsEditor.getByLabel('Prohibición de clan').fill('No puede destruir evidencias archivísticas QA')
    await mechanicsEditor.getByLabel('Severidad').fill('2')
    await mechanicsEditor.getByLabel('Restricciones de alimentación').fill('Solo objetivos consentidos en el protocolo QA')
    await mechanicsEditor.getByLabel('Compulsiones').fill('Proteger la evidencia sintética')
    await mechanicsEditor.getByRole('textbox', { name: 'Especialidad 1', exact: true }).fill('Archivos municipales — edición UI')
    await mechanicsEditor.getByRole('textbox', { name: 'Especialidad 2', exact: true }).fill('Pasillos del archivo — edición UI')
    const specialtyAdder = mechanicsEditor.locator('.npc-mechanics-editor__add-row').first()
    await specialtyAdder.getByLabel('Habilidad de especialidad').selectOption({ label: 'Persuasión' })
    await specialtyAdder.getByLabel('Nombre de especialidad').fill('Negociación archivística QA')
    await specialtyAdder.getByRole('button', { name: 'Añadir', exact: true }).click()
    const mechanicEntries = mechanicsEditor.locator('.npc-mechanics-editor__entry')
    assert.equal(await mechanicEntries.count(), 7, 'cuatro ventajas, dos disciplinas y un ritual están editables')
    const uiContactPolice = mechanicEntries.nth(0)
    await uiContactPolice.getByLabel('Especialización').fill('Policía QA — editado en UI')
    await uiContactPolice.getByLabel('Detalles').fill('Contacto policial ficticio actualizado desde el dossier.')
    const uiContactHospital = mechanicEntries.nth(1)
    await uiContactHospital.getByLabel('Especialización').fill('Hospital QA — editado en UI')
    await uiContactHospital.getByLabel('Detalles').fill('Contacto hospitalario ficticio actualizado desde el dossier.')
    await mechanicEntries.nth(2).getByLabel('Detalles').fill('Mérito ficticio editado desde el dossier global.')
    await mechanicEntries.nth(3).getByLabel('Detalles').fill('Defecto ficticio editado desde el dossier global.')
    const uiCelerity = mechanicEntries.nth(4)
    const catalogPowerSelect = uiCelerity.getByLabel('Poder de catálogo de Celeridad')
    const catalogPowerOptions = await catalogPowerSelect.locator('option').evaluateAll(options => options.map(option => ({ value: option.value, disabled: option.disabled })))
    const existingCatalogPowers = damianDossier.disciplineEntries[0].powers.map(power => power.key)
    const additionalCatalogPower = catalogPowerOptions.find(option => option.value && !option.disabled && !existingCatalogPowers.includes(option.value))
    assert.ok(additionalCatalogPower, 'la ficha ofrece otro poder canónico de Celeridad')
    await catalogPowerSelect.selectOption(additionalCatalogPower.value)
    await uiCelerity.getByRole('button', { name: 'Añadir poder catalogado' }).click()
    await uiCelerity.getByLabel('Poder personalizado de Celeridad').fill('Paso entre legajos QA')
    await uiCelerity.getByRole('button', { name: 'Añadir personalizado' }).click()
    await mechanicEntries.nth(6).getByLabel('Notas').fill('Ritual personalizado editado en el dossier.')
    assert.equal(await dossierDialog.locator('.global-npc-dossier__visibility input:checked').count(), 0, 'los campos privados continúan ocultos a jugadores')
    await dossierDialog.screenshot({ path: path.join(artifactsDir, 'npc-damian-dossier-editor-' + suffix + '.png') })
    await dossierDialog.getByRole('button', { name: 'Guardar dossier' }).click()
    await dossierDialog.waitFor({ state: 'hidden' })
    const afterUiList = await expectStatus(await api.get(new URL('/api/library/resources/for-chronicle/' + chronicleId + '?kind=npc', baseUrl).toString()), 200, 'releer PNJ después de editarlo en biblioteca')
    const damianAfterUi = afterUiList.items.find(item => item.id === promotedNpc.resource.id)
    assert.equal(damianAfterUi.metadata.npcDossier.alias, 'Damián editado desde ficha QA')
    assert.equal(damianAfterUi.metadata.npcDossier.attributes.Astucia, 5)
    assert.equal(damianAfterUi.metadata.npcDossier.attributes.Resistencia, 4)
    assert.equal(damianAfterUi.metadata.npcDossier.vampiricState.bloodPotency, 3)
    report.checks.push('Damián vampiro: ficha completa creada en interfaz temporal, promovida y editada en biblioteca; campos y mecánicas vuelven a leerse sin pérdida')
    await libraryPage.reload()
    const reloadedResourceButton = libraryPage.locator('#resource-library-tree button').filter({ hasText: damianResourceName }).first()
    await reloadedResourceButton.waitFor({ state: 'visible', timeout: 20_000 })
    await reloadedResourceButton.click()
    await libraryPage.getByRole('button', { name: 'Abrir ficha' }).click()
    const reloadedDossier = libraryPage.getByRole('dialog', { name: 'Dossier de ' + damianResourceName })
    await reloadedDossier.getByText(/Potencia de Sangre: 3 · Hambre: 1 · Humanidad: 6/).waitFor({ state: 'visible' })
    await reloadedDossier.getByText('Paso entre legajos QA', { exact: false }).waitFor({ state: 'visible' })
    await reloadedDossier.screenshot({ path: path.join(artifactsDir, 'npc-damian-dossier-reloaded-' + suffix + '.png') })
    await reloadedDossier.getByRole('button', { name: 'Cerrar' }).click()
    report.checks.push('dossier mecánico del PNJ conserva estado, poderes y parámetros privados tras recargar')
    // Silvestre covers repeated Contacts and custom capacities on a separate synthetic dossier.
    const silvestreResourceName = 'Silvestre Rivas QA ' + suffix
    await libraryPage.getByRole('button', { name: /Nuevo recurso/ }).click()
    const createResourceDialog = libraryPage.getByRole('dialog').last()
    await createResourceDialog.getByLabel('Tipo').selectOption('npc')
    await createResourceDialog.getByLabel('Nombre').fill(silvestreResourceName)
    await createResourceDialog.getByLabel('Descripción').fill('Ficha sintética para probar Contactos múltiples y capacidades personalizadas.')
    await createResourceDialog.getByRole('button', { name: 'Crear recurso' }).click()
    const silvestreDossier = libraryPage.getByRole('dialog', { name: 'Dossier de ' + silvestreResourceName })
    await silvestreDossier.waitFor({ state: 'visible' })
    await silvestreDossier.getByRole('button', { name: 'Editar dossier' }).click()
    const silvestreMechanics = silvestreDossier.locator('.npc-mechanics-editor')
    await silvestreMechanics.getByLabel('Naturaleza').selectOption('vampire')
    const silvestreCategory = silvestreMechanics.getByLabel('Categoría de ventaja')
    await silvestreCategory.selectOption('background')
    const addSilvestreCatalogAdvantage = silvestreMechanics.getByRole('button', { name: 'Añadir desde catálogo' })
    await addSilvestreCatalogAdvantage.click()
    await addSilvestreCatalogAdvantage.click()
    const silvestreEntries = silvestreMechanics.locator('.npc-mechanics-editor__entry')
    assert.equal(await silvestreEntries.count(), 2)
    for (const index of [0, 1]) {
      await silvestreEntries.nth(index).getByLabel('Catálogo').selectOption({ label: 'Contactos' })
    }
    await silvestreEntries.nth(0).getByLabel('Especialización').fill('Policía marítima QA')
    await silvestreEntries.nth(0).getByLabel('Detalles').fill('Contacto sintético de seguridad portuaria.')
    await silvestreEntries.nth(1).getByLabel('Especialización').fill('Entorno criminal QA')
    await silvestreEntries.nth(1).getByLabel('Detalles').fill('Contacto sintético del mercado negro.')
    await silvestreCategory.selectOption('merit')
    await silvestreMechanics.getByRole('button', { name: 'Añadir personalizada' }).click()
    await silvestreEntries.nth(2).getByLabel('Nombre').fill('Memoria de archivo QA')
    await silvestreEntries.nth(2).getByLabel('Puntuación (flexible para PNJ)').fill('2')
    await silvestreEntries.nth(2).getByLabel('Detalles').fill('Mérito ficticio de Silvestre.')
    await silvestreCategory.selectOption('flaw')
    await silvestreMechanics.getByRole('button', { name: 'Añadir personalizada' }).click()
    await silvestreEntries.nth(3).getByLabel('Nombre').fill('Deuda de favores QA')
    await silvestreEntries.nth(3).getByLabel('Puntuación (flexible para PNJ)').fill('1')
    await silvestreEntries.nth(3).getByLabel('Detalles').fill('Defecto ficticio; no referencia personas reales.')
    await silvestreMechanics.getByRole('button', { name: 'Añadir disciplina' }).click()
    const silvestreDisciplineSelect = silvestreMechanics.getByLabel('Disciplina de catálogo')
    await silvestreDisciplineSelect.selectOption('celerity')
    const silvestreDiscipline = silvestreDisciplineSelect.locator('xpath=ancestor::fieldset').first()
    await silvestreDiscipline.getByLabel('Nivel (vacío si desconocido)').fill('2')
    const silvestrePowerSelect = silvestreDiscipline.getByLabel('Poder de catálogo de Celeridad')
    const silvestrePowerOption = (await silvestrePowerSelect.locator('option').evaluateAll(options => options.map(option => ({ value: option.value, disabled: option.disabled })))).find(option => option.value && !option.disabled)
    assert.ok(silvestrePowerOption, 'Silvestre ofrece poderes canónicos de Celeridad')
    await silvestrePowerSelect.selectOption(silvestrePowerOption.value)
    await silvestreDiscipline.getByRole('button', { name: 'Añadir poder catalogado' }).click()
    const amalgamPower = silvestrePowerSelect.locator('option[value="celerity-unerring-aim"]')
    assert.equal(await amalgamPower.count(), 1)
    await silvestrePowerSelect.selectOption('celerity-unerring-aim')
    await silvestreDiscipline.getByRole('button', { name: 'Añadir poder catalogado' }).click()
    await silvestreDiscipline.getByText(/Requisito de amalgama: auspex 2/i).waitFor({ state: 'visible' })
    await silvestreDiscipline.getByLabel('Poder personalizado de Celeridad').fill('Lectura del ritmo del puerto QA')
    await silvestreDiscipline.getByRole('button', { name: 'Añadir personalizado' }).click()
    const ritualKindSelect = silvestreMechanics.getByLabel('Tipo de capacidad ritual')
    const ritualAddRow = ritualKindSelect.locator('xpath=..')
    const ritualCatalogSelect = silvestreMechanics.getByLabel('Capacidad ritual catalogada')
    for (const kind of ['oblivion_ceremony', 'thin_blood_formula']) {
      await ritualKindSelect.selectOption(kind)
      const availableRitual = (await ritualCatalogSelect.locator('option').evaluateAll(options => options.map(option => ({ value: option.value, disabled: option.disabled })))).find(option => option.value && !option.disabled)
      assert.ok(availableRitual, 'catalog entry exists for ' + kind)
      await ritualCatalogSelect.selectOption(availableRitual.value)
      await ritualAddRow.getByRole('button', { name: 'Añadir', exact: true }).click()
    }
    await silvestreDossier.screenshot({ path: path.join(artifactsDir, 'npc-silvestre-dossier-editor-' + suffix + '.png') })
    await silvestreDossier.getByRole('button', { name: 'Guardar dossier' }).click()
    await silvestreDossier.waitFor({ state: 'hidden' })
    const globalNpcCatalog = await expectStatus(await api.get(new URL('/api/library/resources?kind=npc', baseUrl).toString()), 200, 'leer catálogo global tras crear Silvestre')
    const silvestreResource = globalNpcCatalog.items.find(item => item.name === silvestreResourceName)
    assert.ok(silvestreResource?.id, 'Silvestre se creó desde la interfaz de la biblioteca')
    await expectStatus(await api.post(new URL('/api/library/resources/' + silvestreResource.id + '/attach', baseUrl).toString(), { data: { chronicleId, visibility: 'narrator_only' } }), 201, 'vincular ficha sintética a la crónica QA')
    const silvestreLinked = await expectStatus(await api.get(new URL('/api/library/resources/for-chronicle/' + chronicleId + '?kind=npc', baseUrl).toString()), 200, 'leer Silvestre vinculado')
    const silvestreAfterUi = silvestreLinked.items.find(item => item.id === silvestreResource.id)
    assert.deepEqual(silvestreAfterUi.metadata.npcDossier.advantages.slice(0, 2).map(item => item.specialization), ['Policía marítima QA', 'Entorno criminal QA'])
    assert.equal(silvestreAfterUi.metadata.npcDossier.advantages[2].category, 'merit')
    assert.equal(silvestreAfterUi.metadata.npcDossier.advantages[3].category, 'flaw')
    assert.ok(silvestreAfterUi.metadata.npcDossier.disciplineEntries[0].powers.some(power => power.custom && power.name === 'Lectura del ritmo del puerto QA'))
    assert.ok(silvestreAfterUi.metadata.npcDossier.disciplineEntries[0].powers.some(power => power.key === 'celerity-unerring-aim' && power.amalgam === 'auspex 2'))
    assert.ok(silvestreAfterUi.metadata.npcDossier.rituals.some(item => item.kind === 'oblivion_ceremony'))
    assert.ok(silvestreAfterUi.metadata.npcDossier.rituals.some(item => item.kind === 'thin_blood_formula'))
    await libraryPage.reload()
    const silvestreResourceButton = libraryPage.locator('#resource-library-tree button').filter({ hasText: silvestreResourceName }).first()
    await silvestreResourceButton.waitFor({ state: 'visible', timeout: 20_000 })
    await silvestreResourceButton.click()
    await libraryPage.getByRole('button', { name: 'Abrir ficha' }).click()
    const silvestreReloadedDossier = libraryPage.getByRole('dialog', { name: 'Dossier de ' + silvestreResourceName })
    await silvestreReloadedDossier.getByRole('button', { name: 'Editar dossier' }).click()
    const reloadedSilvestreMechanics = silvestreReloadedDossier.locator('.npc-mechanics-editor')
    assert.equal(await reloadedSilvestreMechanics.getByLabel('Naturaleza').inputValue(), 'vampire')
    const reloadedSilvestreEntries = reloadedSilvestreMechanics.locator('.npc-mechanics-editor__entry')
    assert.equal(await reloadedSilvestreEntries.count(), 7)
    assert.equal(await reloadedSilvestreEntries.nth(0).getByLabel('Especialización').inputValue(), 'Policía marítima QA')
    assert.equal(await reloadedSilvestreEntries.nth(1).getByLabel('Especialización').inputValue(), 'Entorno criminal QA')
    await silvestreReloadedDossier.getByText('Lectura del ritmo del puerto QA', { exact: false }).waitFor({ state: 'visible' })
    await silvestreReloadedDossier.screenshot({ path: path.join(artifactsDir, 'npc-silvestre-dossier-reloaded-' + suffix + '.png') })
    await silvestreReloadedDossier.getByRole('button', { name: 'Guardar dossier' }).click()
    await silvestreReloadedDossier.waitFor({ state: 'hidden' })
    report.checks.push('Silvestre: dos Contactos canónicos con especializaciones, mérito, defecto, poder catalogado y capacidad personalizada editados en UI y persistidos tras recarga')
    const silvestreExportButton = page.getByRole('button', { name: 'Exportar contexto privado del narrador' })
    await tabs.getByRole('tab', { name: 'Resumen' }).click()
    await silvestreExportButton.click()
    const silvestreDownloadButton = page.getByRole('button', { name: 'Descargar privado .json' })
    await silvestreDownloadButton.waitFor({ state: 'visible' })
    const [silvestreDownload] = await Promise.all([page.waitForEvent('download'), silvestreDownloadButton.click()])
    const silvestreExportPath = path.join(artifactsDir, 'silvestre-private-export-' + suffix + '.json')
    await silvestreDownload.saveAs(silvestreExportPath)
    const silvestreExport = JSON.parse(await readFile(silvestreExportPath, 'utf8'))
    const exportedSilvestre = silvestreExport.narratorNpcs.find(item => item.id === silvestreResource.id)
    assert.ok(exportedSilvestre, 'la exportación privada incluye al PNJ vinculado')
    assert.deepEqual(exportedSilvestre.capabilities.advantages.slice(0, 2).map(item => item.specialization), ['Policía marítima QA', 'Entorno criminal QA'])
    assert.ok(JSON.stringify(exportedSilvestre).includes('Lectura del ritmo del puerto QA'))
    await page.getByRole('button', { name: 'Cerrar exportación privada' }).click()
    assert.ok(JSON.stringify(exportedSilvestre).includes('celerity-unerring-aim'))
    assert.ok(JSON.stringify(exportedSilvestre).includes('oblivion_ceremony'))
    assert.ok(JSON.stringify(exportedSilvestre).includes('auspex 2'))
    assert.ok(JSON.stringify(exportedSilvestre).includes('thin_blood_formula'))
    report.checks.push('exportación privada serializa mecánicas estructuradas de Silvestre')
    await libraryPage.close()
    const linkedNpcList = await expectStatus(await api.get(new URL(`/api/library/resources/for-chronicle/${chronicleId}?kind=npc`, baseUrl).toString()), 200, 'leer PNJ de QA vinculado')
    const targetNpc = linkedNpcList.items.find(item => item.id === promotedNpc.resource.id)
    assert.ok(targetNpc?.updatedAt, 'PNJ sintético exporta UUID y updatedAt')
    const originalDossier = structuredClone(targetNpc.metadata?.npcDossier ?? {})
    const jointChanges = [
      { field: 'name', value: `Damián Montenegro QA actualizado ${suffix}` },
      { field: 'summary', value: `Ficha mecánica sintética ${suffix}` },
      { field: 'npcDossier.nature', value: 'vampire' },
      { field: 'npcDossier.attributes', value: { ...originalDossier.attributes, Fuerza: 5, Resistencia: 3 } },
      { field: 'npcDossier.skills', value: { ...originalDossier.skills, Pelea: 3, Investigación: 4 } },
      { field: 'npcDossier.vampiricState', value: { bloodPotency: 3, hunger: 1, humanity: 6, health: { maximumOverride: 7, superficialDamage: 1, aggravatedDamage: 0 }, willpower: { maximumOverride: 9, superficialDamage: 0, aggravatedDamage: 1 }, clanBane: ['Elección ficticia de QA'], clanBaneSeverity: 2, feedingRestrictions: ['Objetivo consentido de prueba'], compulsions: ['Proteger la evidencia sintética'] } },
      { field: 'npcDossier.skillSpecialties', value: [{ skillKey: 'Investigación', name: 'Archivos municipales QA' }] },
      { field: 'npcDossier.advantages', value: [{ definitionKey: 'contacts', category: 'background', name: 'Contactos', rating: 2, details: 'Red sintética de QA', specialization: 'Policía' }] },
      { field: 'npcDossier.disciplineEntries', value: [{ key: 'celerity', name: 'Celeridad', rating: 4, custom: false, powers: [{ name: 'Reflejos Rápidos', custom: true }] }] },
      { field: 'npcDossier.rituals', value: [{ kind: 'custom', name: 'Rito ficticio de la Aguja', custom: true, notes: 'Solo QA' }] },
    ]
    const changeNpcField = (field, value) => { jointChanges.find(change => change.field === field).value = value }
    changeNpcField('npcDossier.attributes', { ...originalDossier.attributes, Fuerza: 5, Astucia: 6, Resistencia: 4, Compostura: 4, Resolución: 5 })
    changeNpcField('npcDossier.skills', { ...originalDossier.skills, Pelea: 4, Investigación: 5 })
    changeNpcField('npcDossier.vampiricState', { bloodPotency: 3, hunger: 1, humanity: 6, health: { superficialDamage: 1, aggravatedDamage: 1 }, willpower: { superficialDamage: 2, aggravatedDamage: 0 }, clanBane: ['No puede destruir evidencias archivísticas QA'], clanBaneSeverity: 2, feedingRestrictions: ['Solo objetivos consentidos en el protocolo QA'], compulsions: ['Proteger la evidencia sintética'] })
    changeNpcField('npcDossier.skillSpecialties', [{ skillKey: 'Investigación', name: 'Archivos municipales QA' }, { skillKey: 'Sigilo', name: 'Pasillos del archivo QA' }])
    changeNpcField('npcDossier.advantages', [{ definitionKey: 'contacts', category: 'background', name: 'Contactos', rating: 2, details: 'Primer contacto sintético.', specialization: 'Policía QA' }, { definitionKey: 'contacts', category: 'background', name: 'Contactos', rating: 3, details: 'Segundo contacto sintético.', specialization: 'Hospital QA' }, { definitionKey: 'custom', category: 'merit', name: 'Memoria de archivo QA', rating: 2, details: 'Mérito ficticio.' }, { definitionKey: 'custom', category: 'flaw', name: 'Deuda documental QA', rating: 1, details: 'Defecto ficticio.' }])
    changeNpcField('npcDossier.disciplineEntries', [{ key: 'celerity', name: 'Celeridad', rating: 4, custom: false, powers: [{ key: 'celerity-rapid-reflexes', name: 'Reflejos Rápidos', custom: false }, { name: 'Paso sin huella QA', custom: true }] }, { key: 'auspex', name: 'Auspex', rating: 2, custom: false, powers: [{ name: 'Lectura de tinta QA', custom: true }] }])
    changeNpcField('npcDossier.rituals', [{ kind: 'custom', name: 'Rito de la Aguja QA', custom: true, notes: 'Capacidad ficticia.' }])
    const beforeValue = field => field === 'name' ? targetNpc.name : field === 'summary' ? targetNpc.summary : originalDossier[field.slice('npcDossier.'.length)] ?? null
    changeNpcField('npcDossier.disciplineEntries', [{ key: 'celerity', name: 'Celeridad', rating: 4, custom: false, powers: [{ key: 'celerity-unerring-aim', name: 'Puntería Certera', custom: false, amalgam: 'auspex 2' }, { key: 'celerity-rapid-reflexes', name: 'Reflejos Rápidos', custom: false }, { name: 'Paso sin huella QA', custom: true }] }, { key: 'auspex', name: 'Auspex', rating: 2, custom: false, powers: [{ name: 'Lectura de tinta QA', custom: true }] }])
    changeNpcField('npcDossier.rituals', [{ kind: 'blood_sorcery_ritual', key: 'blood-of-potency', name: 'Sangre de Potencia', level: 3, custom: false, notes: 'QA' }, { kind: 'oblivion_ceremony', name: 'Ceremonia de Olvido QA', level: 2, custom: true, notes: 'QA' }, { kind: 'thin_blood_formula', name: 'Fórmula de Sangre Débil QA', level: 1, custom: true, notes: 'QA' }, { kind: 'custom', name: 'Rito de la Aguja QA', custom: true, notes: 'QA' }])
    const jointProposal = { clientId: `npc-joint-update-${suffix}`, operation: 'update_npc', target: { kind: 'npc', id: targetNpc.id }, expected: { updatedAt: targetNpc.updatedAt, fields: jointChanges.map(change => ({ field: change.field, value: beforeValue(change.field) })) }, changes: jointChanges }
    await applyAiProposal(page, tabs, chronicleId, jointProposal, suffix, true, { proposals: '1.5.0', export: '1.8.0' })
    const updatedList = await expectStatus(await api.get(new URL(`/api/library/resources/for-chronicle/${chronicleId}?kind=npc`, baseUrl).toString()), 200, 'releer PNJ tras propuesta conjunta')
    const updatedNpc = updatedList.items.find(item => item.id === targetNpc.id)
    assert.ok(updatedNpc && updatedNpc.updatedAt !== targetNpc.updatedAt)
    assert.equal(updatedNpc.name, jointChanges[0].value)
    assert.equal(updatedNpc.summary, jointChanges[1].value)
    for (const change of jointChanges.filter(item => item.field.startsWith('npcDossier.'))) assert.deepEqual(updatedNpc.metadata.npcDossier[change.field.slice('npcDossier.'.length)], change.value, `${change.field} se aplicó`)
    const updatedDossier = updatedNpc.metadata.npcDossier
    assert.equal(updatedDossier.attributes.Resistencia + 3, 7, 'Salud 7 derivada de Resistencia 4')
    assert.equal(updatedDossier.attributes.Compostura + updatedDossier.attributes.Resolución, 9, 'Fuerza de Voluntad 9 derivada')
    assert.deepEqual(updatedDossier.vampiricState, jointChanges.find(item => item.field === 'npcDossier.vampiricState').value)
    const contacts = updatedDossier.advantages.filter(item => item.definitionKey === 'contacts')
    assert.equal(contacts.length, 2)
    assert.deepEqual(contacts.map(item => item.specialization), ['Policía QA', 'Hospital QA'])
    assert.equal(updatedDossier.advantages.filter(item => item.category === 'merit').length, 1)
    assert.equal(updatedDossier.advantages.filter(item => item.category === 'flaw').length, 1)
    assert.ok(updatedDossier.disciplineEntries[0].powers.some(power => power.key === 'celerity-rapid-reflexes' && power.custom === false))
    assert.ok(updatedDossier.disciplineEntries[0].powers.some(power => power.name === 'Paso sin huella QA' && power.custom === true))
    assert.equal(updatedDossier.playerVisible.length, 0, 'ningún campo privado se publica a jugadores');
    await page.screenshot({ path: path.join(artifactsDir, 'npc-damian-ai-updated-private-' + suffix + '.png'), fullPage: true })
    assert.equal(updatedNpc.metadata.npcDossier.alias, originalDossier.alias)
    assert.deepEqual(updatedNpc.metadata.npcDossier.playerVisible, originalDossier.playerVisible)
    report.checks.push('update_npc: identidad y mecánicas estructuradas aprobadas juntas; visibilidad preservada')
    assert.equal(damianAfterUi.metadata.npcDossier.clan, 'Tremere')
    assert.equal(damianAfterUi.metadata.npcDossier.generation, '7')
    assert.equal(damianAfterUi.metadata.npcDossier.nature, 'vampire')
    assert.equal(damianAfterUi.metadata.npcDossier.attributes.Fuerza, 5)
    assert.equal(damianAfterUi.metadata.npcDossier.attributes.Astucia, 5)
    assert.equal(damianAfterUi.metadata.npcDossier.attributes.Resistencia, 4)
    assert.equal(damianAfterUi.metadata.npcDossier.skills.Pelea, 4)
    assert.equal(damianAfterUi.metadata.npcDossier.skills.Investigación, 5)
    assert.equal(damianAfterUi.metadata.npcDossier.sire, 'Sire editado en ficha QA')
    assert.equal(damianAfterUi.metadata.npcDossier.sect, 'Círculo de prueba')
    assert.equal(damianAfterUi.metadata.npcDossier.title, 'Custodio de QA')
    assert.equal(damianAfterUi.metadata.npcDossier.territory, 'Puerto sintético')
    assert.equal(damianAfterUi.metadata.npcDossier.domain, 'Archivo QA')
    assert.equal(damianAfterUi.metadata.npcDossier.faction, 'Célula de prueba')
    const uiVampiric = damianAfterUi.metadata.npcDossier.vampiricState
    assert.equal(uiVampiric.bloodPotency, 3)
    assert.equal(uiVampiric.hunger, 1)
    assert.equal(uiVampiric.humanity, 6)
    assert.equal(uiVampiric.health.superficialDamage, 1)
    assert.equal(uiVampiric.health.aggravatedDamage, 1)
    assert.equal(uiVampiric.willpower.superficialDamage, 2)
    assert.equal(uiVampiric.willpower.aggravatedDamage, 0)
    assert.deepEqual(uiVampiric.clanBane, ['No puede destruir evidencias archivísticas QA'])
    assert.equal(uiVampiric.clanBaneSeverity, 2)
    assert.deepEqual(uiVampiric.feedingRestrictions, ['Solo objetivos consentidos en el protocolo QA'])
    assert.deepEqual(uiVampiric.compulsions, ['Proteger la evidencia sintética'])
    assert.deepEqual(damianAfterUi.metadata.npcDossier.skillSpecialties.slice(0, 2).map(item => item.name), ['Archivos municipales — edición UI', 'Pasillos del archivo — edición UI'])
    assert.equal(damianAfterUi.metadata.npcDossier.skillSpecialties[2].name, 'Negociación archivística QA')
    assert.deepEqual(damianAfterUi.metadata.npcDossier.advantages.slice(0, 2).map(item => item.specialization), ['Policía QA — editado en UI', 'Hospital QA — editado en UI'])
    assert.equal(damianAfterUi.metadata.npcDossier.advantages[2].details, 'Mérito ficticio editado desde el dossier global.')
    assert.equal(damianAfterUi.metadata.npcDossier.advantages[3].details, 'Defecto ficticio editado desde el dossier global.')
    assert.ok(damianAfterUi.metadata.npcDossier.disciplineEntries[0].powers.some(power => power.key === additionalCatalogPower.value && power.custom === false))
    assert.ok(damianAfterUi.metadata.npcDossier.disciplineEntries[0].powers.some(power => power.name === 'Paso entre legajos QA' && power.custom === true))
    assert.equal(damianAfterUi.metadata.npcDossier.rituals[0].notes, 'Ritual personalizado editado en el dossier.')
    assert.deepEqual(damianAfterUi.metadata.npcDossier.playerVisible, [], 'la visibilidad privada no se modifica al editar mecánicas')

    const staleProposal = { clientId: `npc-stale-update-${suffix}`, operation: 'update_npc', target: { kind: 'npc', id: targetNpc.id }, expected: { updatedAt: targetNpc.updatedAt, fields: [{ field: 'name', value: targetNpc.name }] }, changes: [{ field: 'name', value: `NO APLICAR ${suffix}` }] }
    await tabs.getByRole('tab', { name: 'Resumen' }).click()
    await page.getByRole('button', { name: 'Revisar propuestas IA' }).click()
    const staleDialog = page.getByRole('dialog', { name: 'Revisar propuesta de IA' })
    await staleDialog.waitFor({ state: 'visible' })
    const staleDocument = { schema: 'bloodkeeper.ai-proposals', schemaVersion: '1.5.0', chronicleId, sourceExport: { schema: 'bloodkeeper.ai-narrative-context', schemaVersion: '1.8.0', generatedAt: new Date().toISOString() }, proposals: [staleProposal] }
    const stalePath = path.join(artifactsDir, `npc-stale-update-${suffix}.json`)
    await writeFile(stalePath, `${JSON.stringify(staleDocument, null, 2)}\n`)
    await staleDialog.locator('input[type="file"]').setInputFiles(stalePath)
    await staleDialog.getByText(/La ficha del PNJ cambió desde la exportación/).waitFor({ state: 'visible' })
    assert.equal(await staleDialog.getByRole('checkbox', { name: `Aprobar ${staleProposal.clientId}` }).count(), 0)
    assert.equal(await staleDialog.getByRole('button', { name: /^Aplicar/ }).isDisabled(), true)
    if (artifactsDir) await page.screenshot({ path: path.join(artifactsDir, 'npc-stale-revision-blocked.png'), fullPage: true })
    await staleDialog.getByRole('button', { name: 'Cerrar' }).click()
    await staleDialog.waitFor({ state: 'hidden' })
    const unchangedList = await expectStatus(await api.get(new URL(`/api/library/resources/for-chronicle/${chronicleId}?kind=npc`, baseUrl).toString()), 200, 'confirmar que conflicto no altera PNJ')
    const unchangedNpc = unchangedList.items.find(item => item.id === targetNpc.id)
    assert.equal(unchangedNpc.name, jointChanges[0].value)
    assert.deepEqual(unchangedNpc.metadata.npcDossier, updatedNpc.metadata.npcDossier)
    report.checks.push('precondición negativa de update_npc: revisión obsoleta bloqueada sin cambios parciales')
    const restoreChanges = jointChanges.map(change => ({ ...change, value: change.field === 'name' ? targetNpc.name : change.field === 'summary' ? targetNpc.summary : originalDossier[change.field.slice('npcDossier.'.length)] }))
    const restoreProposal = { clientId: `npc-restore-${suffix}`, operation: 'update_npc', target: { kind: 'npc', id: targetNpc.id }, expected: { updatedAt: unchangedNpc.updatedAt, fields: restoreChanges.map(change => ({ field: change.field, value: change.field === 'name' ? unchangedNpc.name : change.field === 'summary' ? unchangedNpc.summary : unchangedNpc.metadata.npcDossier[change.field.slice('npcDossier.'.length)] })) }, changes: restoreChanges }
    await applyAiProposal(page, tabs, chronicleId, restoreProposal, suffix, false, { proposals: '1.5.0', export: '1.8.0' })
    const restoredList = await expectStatus(await api.get(new URL(`/api/library/resources/for-chronicle/${chronicleId}?kind=npc`, baseUrl).toString()), 200, 'releer PNJ restaurado')
    const restoredNpc = restoredList.items.find(item => item.id === targetNpc.id)
    assert.equal(restoredNpc.name, targetNpc.name)
    assert.equal(restoredNpc.summary, targetNpc.summary)
    for (const change of restoreChanges.filter(item => item.field.startsWith('npcDossier.'))) assert.deepEqual(restoredNpc.metadata.npcDossier[change.field.slice('npcDossier.'.length)], originalDossier[change.field.slice('npcDossier.'.length)], `${change.field} se restauró`)
    assert.notEqual(restoredNpc.updatedAt, targetNpc.updatedAt)
    report.checks.push('restauración IA reexportable: valores de QA recuperados y revisión monotónica')
    const playerContext = await browser.newContext()
    await tabs.getByRole('tab', { name: 'Resumen' }).click()
    await page.getByRole('button', { name: 'Exportar contexto privado del narrador' }).click()
    const finalExportButton = page.getByRole('button', { name: 'Descargar privado .json' })
    await finalExportButton.waitFor({ state: 'visible' })
    const exportDeadline = Date.now() + 20_000
    while (!(await finalExportButton.isEnabled()) && Date.now() < exportDeadline) await page.waitForTimeout(100)
    const [finalDownload] = await Promise.all([page.waitForEvent('download'), finalExportButton.click()])
    const finalExportPath = path.join(artifactsDir, 'temporary-resources-private-export-after-npc-update.json')
    await finalDownload.saveAs(finalExportPath)
    const finalExport = JSON.parse(await readFile(finalExportPath, 'utf8'))
    const exportedNpc = finalExport.narratorNpcs.find(item => item.id === targetNpc.id)
    assert.ok(exportedNpc, 'la exportación privada conserva el PNJ actualizado/restaurado')
    assert.equal(exportedNpc.updatedAt, restoredNpc.updatedAt)
    for (const change of restoreChanges) {
      const actual = change.field.startsWith('npcDossier.') ? exportedNpc.dossier[change.field.slice('npcDossier.'.length)] : exportedNpc[change.field]
      assert.deepEqual(actual, change.value, `${change.field} aparece restaurado en la exportación`)
    }
    await page.getByRole('button', { name: 'Cerrar exportación privada' }).click()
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
        if (process.env.BK_E2E_PRESERVE_QA === '1') {
          report.cleanup = `preserved: datos sintéticos ${suffix} conservados para revisión manual`
        } else {
          const cleanup = await removeSynthetic(pool, chronicleId, [username, playerUsername])
          report.cleanup = cleanup === 'preserved-dice-history'
            ? `preserved: datos sintéticos ${suffix} y registro inmutable de tiradas conservados para revisión manual`
            : 'passed: solo crónica, recursos y cuentas sintéticas sin tiradas de esta ejecución eliminados'
        }
      } else report.cleanup = 'not-needed'
    } catch (error) {
      report.cleanup = `failed: ${error instanceof Error ? error.message : String(error)}`
      report.status = 'cleanup-failed'
    }
    await writeFile(path.join(artifactsDir, 'temporary-resources-e2e-report.json'), `${JSON.stringify(report, null, 2)}\n`)
    await pool.end()
  }
})
