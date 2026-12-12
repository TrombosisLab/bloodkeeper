import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import pg from 'pg'
import { chromium } from 'playwright'

const baseUrl = process.env.BK_E2E_APP_URL ?? 'http://127.0.0.1:5173'
const databaseUrl = process.env.DATABASE_URL
const artifactsDir = process.env.BK_E2E_ARTIFACT_DIR
const suffix = randomBytes(5).toString('hex')
const narrator = { username: `qa-npc-dice-n-${suffix}`, displayName: 'QA Narrador PNJ', password: randomBytes(24).toString('base64url') }
const player = { username: `qa-npc-dice-p-${suffix}`, displayName: 'QA Jugador PNJ', password: randomBytes(24).toString('base64url') }

async function expectStatus(response, status, label) {
  const text = await response.text()
  assert.equal(response.status(), status, `${label}: HTTP ${response.status()} ${text.slice(0, 1000)}`)
  return text ? JSON.parse(text) : null
}

async function register(context, account, pool) {
  const response = await context.request.post(new URL('/api/users/register', baseUrl).toString(), {
    data: { username: account.username, displayName: account.displayName, password: account.password },
  })
  await expectStatus(response, 201, `registrar ${account.displayName}`)
  const result = await pool.query('SELECT "id" FROM "users" WHERE "username" = $1', [account.username])
  assert.ok(result.rows[0]?.id, `se creó la cuenta sintética ${account.displayName}`)
  return result.rows[0].id
}

async function login(page, account) {
  await page.goto(baseUrl)
  await page.getByRole('textbox', { name: 'Usuario' }).fill(account.username)
  await page.getByRole('textbox', { name: 'Contraseña' }).fill(account.password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).waitFor({ state: 'visible' })
}

async function openChronicle(page) {
  const url = new URL(baseUrl)
  url.searchParams.set('chronicle-space', 'fresh')
  url.hash = '/chronicles'
  await page.goto(url.toString())
  await page.getByRole('button', { name: /Abrir crónica/ }).click()
  await page.getByRole('tablist', { name: 'Contenido de la crónica' }).getByRole('tab', { name: 'Sesiones' }).waitFor({ state: 'visible' })
}

async function enterScene(page, sessionTitle, sceneTitle) {
  const tabs = page.getByRole('tablist', { name: 'Contenido de la crónica' })
  await tabs.getByRole('tab', { name: 'Sesiones' }).click()
  const history = page.getByRole('button', { name: /Ver historial de sesiones/ })
  await history.waitFor({ state: 'visible' })
  await history.click()
  await page.getByRole('button', { name: sessionTitle, exact: false }).click()
  await page.getByRole('button', { name: 'Dirigir sesión' }).click()
  await page.getByRole('combobox', { name: 'Escena en tu mesa' }).selectOption({ label: sceneTitle })
  await page.getByRole('button', { name: 'Dirigir escena' }).click()
  const dialog = page.getByRole('dialog', { name: sceneTitle })
  await dialog.getByRole('tab', { name: 'PNJ' }).click()
  return dialog
}

async function performNpcRoll(page, npcName, visibility, imageName) {
  const sheet = page.getByRole('dialog', { name: npcName })
  const quick = sheet.getByRole('region', { name: 'Tirada rápida del PNJ' })
  const closeLauncher = quick.getByRole('button', { name: 'Cerrar lanzador' })
  if (await closeLauncher.count()) await closeLauncher.click()
  const attributeSelect = quick.getByLabel('Atributo')
  const skillSelect = quick.getByLabel('Habilidad (opcional)')
  await attributeSelect.selectOption('Astucia')
  await skillSelect.selectOption('Investigación')
  assert.match(await attributeSelect.locator('option:checked').textContent(), /Astucia\s*·\s*3/)
  assert.match(await skillSelect.locator('option:checked').textContent(), /Investigación\s*·\s*2/)
  await quick.getByLabel('Visibilidad').selectOption(visibility)
  await quick.getByRole('button', { name: 'Preparar tirada' }).click()
  const panel = quick.getByRole('region', { name: `Tirada de ${npcName}` })
  await panel.getByRole('button', { name: 'Preparar reserva' }).click()
  const preview = panel.getByRole('region', { name: 'Reserva preparada' })
  await preview.getByText('Reserva final: 5', { exact: true }).waitFor({ state: 'visible' })
  const previewText = await preview.innerText()
  assert.match(await preview.innerText(), /HAMBRE\s+2/i, 'la reserva conserva dos dados de Hambre del dossier')
  await preview.getByRole('button', { name: 'Lanzar dados' }).click()
  const reveal = page.getByRole('dialog', { name: 'Resultado de la tirada' })
  await reveal.waitFor({ state: 'visible', timeout: 20_000 })
  const canvas = reveal.locator('canvas')
  await canvas.waitFor({ state: 'visible' })
  const dimensions = await canvas.evaluate(el => ({ width: el.width, height: el.height }))
  assert.ok(dimensions.width > 0 && dimensions.height > 0, 'la tirada real renderiza el lienzo 3D')
  if (artifactsDir) await reveal.screenshot({ path: path.join(artifactsDir, imageName) })
  await reveal.getByRole('button', { name: /^(Ver resultado|Volver al historial)$/ }).click()
  await reveal.getByRole('button', { name: 'Volver al historial' }).waitFor({ state: 'visible', timeout: 15_000 })
  const rendered = await reveal.innerText()
  await reveal.getByRole('button', { name: 'Volver al historial' }).click()
  await reveal.waitFor({ state: 'hidden' })
  assert.ok(rendered.length > 0, 'el resultado de servidor se presenta en la interfaz')
  return { preview: previewText, rendered }
}

async function history(request, chronicleId) {
  const response = await request.get(new URL(`/api/dice/history?chronicleId=${chronicleId}&limit=50`, baseUrl).toString())
  const body = await expectStatus(response, 200, 'leer historial de tiradas')
  const items = Array.isArray(body) ? body : body.items
  assert.ok(Array.isArray(items), 'la API devuelve el historial estructurado')
  return items
}

test('las tiradas reales de PNJ usan su dossier, persisten y respetan la visibilidad', { timeout: 180_000 }, async () => {
  assert.ok(databaseUrl, 'DATABASE_URL debe apuntar a la base QA de .84')
  if (artifactsDir) await mkdir(artifactsDir, { recursive: true })
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 2 })
  const browser = await chromium.launch({ headless: true })
  const narratorContext = await browser.newContext()
  const playerContext = await browser.newContext()
  const narratorPage = await narratorContext.newPage()
  const playerPage = await playerContext.newPage()
  const registered = []
  const ids = new Map()
  let chronicleId = null
  const report = { status: 'running', synthetic: true, checks: [], screenshotFiles: [], cleanup: 'pending' }
  try {
    ids.set(narrator.username, await register(narratorContext, narrator, pool))
    registered.push(narrator.username)
    ids.set(player.username, await register(narratorContext, player, pool))
    registered.push(player.username)
    const narratorId = ids.get(narrator.username)
    const playerId = ids.get(player.username)
    await pool.query('UPDATE "users" SET "roles" = ARRAY[\'NARRATOR\']::"UserRole"[] WHERE "id" = $1 AND "username" = $2', [narratorId, narrator.username])
    await login(narratorPage, narrator)
    const api = narratorContext.request
    const chronicle = await expectStatus(await api.post(new URL('/api/chronicles', baseUrl).toString(), {
      data: { name: `QA dados PNJ ${suffix}`, description: 'Prueba ficticia de dados de PNJ y privacidad.' },
    }), 201, 'crear crónica QA')
    chronicleId = chronicle.id
    await pool.query('INSERT INTO "chronicle_participants" ("id","chronicleId","userId","role","status","createdAt","updatedAt") VALUES ($1,$2,$3,\'PLAYER\',\'ACTIVE\',NOW(),NOW())', [randomUUID(), chronicleId, playerId])
    const session = await expectStatus(await api.post(new URL(`/api/chronicles/${chronicleId}/sessions`, baseUrl).toString(), {
      data: { title: `Sesión QA dados PNJ ${suffix}`, objective: 'Probar reserva mecánica y privacidad.', plannedSummary: 'Contenido enteramente ficticio.' },
    }), 201, 'crear sesión QA')
    const scene = await expectStatus(await api.post(new URL(`/api/chronicles/${chronicleId}/sessions/${session.id}/workspace/scenes`, baseUrl).toString(), {
      data: { title: `Escena QA dados PNJ ${suffix}`, purpose: 'Comprobar tirada desde consulta de PNJ.', narrativeContext: { sensoryReferences: 'Lluvia sintética.' }, completed: false },
    }), 201, 'crear escena QA')
    const npcName = `PNJ QA dados ${suffix}`
    const dossier = {
      nature: 'vampire',
      attributes: { Astucia: 3 },
      skills: { Investigación: 2 },
      skillSpecialties: [{ skillKey: 'Investigación', name: 'Archivos de prueba' }],
      vampiricState: { hunger: 2, bloodPotency: 2, humanity: 6 },
      advantages: [],
      playerVisible: [],
    }
    const npc = await expectStatus(await api.post(new URL(`/api/library/resources/for-chronicle/${chronicleId}`, baseUrl).toString(), {
      data: { kind: 'npc', name: npcName, summary: 'Ficha mecánica sintética.', narratorNotes: 'Nota privada de QA.', metadata: { npcDossier: dossier } },
    }), 201, 'crear PNJ canónico y privado')
    await expectStatus(await api.post(new URL(`/api/chronicles/${chronicleId}/sessions/${session.id}/workspace/scenes/${scene.id}/resources`, baseUrl).toString(), {
      data: { resourceId: npc.id },
    }), 201, 'vincular PNJ a la escena')
    await openChronicle(narratorPage)
    let sceneDialog = await enterScene(narratorPage, session.title, scene.title)
    const npcButton = sceneDialog.getByRole('button', { name: new RegExp(npcName) })
    await npcButton.waitFor({ state: 'visible' })
    await npcButton.click()
    await narratorPage.getByRole('dialog', { name: npcName }).waitFor({ state: 'visible' })

    const shared = await performNpcRoll(narratorPage, npcName, 'contextual', `narrator-npc-roll-shared-${suffix}.png`)
    report.screenshotFiles.push(`narrator-npc-roll-shared-${suffix}.png`)
    assert.match(shared.preview, /Reserva final: 5/)
    report.checks.push('tirada contextual desde ficha PNJ: reserva 3+2, Hambre 2 y animación 3D real')

    const privateRoll = await performNpcRoll(narratorPage, npcName, 'private', `narrator-npc-roll-private-${suffix}.png`)
    report.screenshotFiles.push(`narrator-npc-roll-private-${suffix}.png`)
    assert.match(privateRoll.preview, /Reserva final: 5/)
    report.checks.push('tirada privada desde la misma ficha PNJ con respuesta real del backend')

    const narratorItems = await history(api, chronicleId)
    const npcItems = narratorItems.filter(item => item.actorId === narratorId && item.source === 'manual' && item.description?.includes(npcName))
    assert.equal(npcItems.length, 2, 'se guardan las dos tiradas de PNJ, sin duplicados')
    assert.deepEqual(new Set(npcItems.map(item => item.visibility)), new Set(['contextual', 'private']))
    assert.ok(npcItems.every(item => item.sessionId === session.id && item.chronicleId === chronicleId))
    report.checks.push('persistencia: historial real contiene ambas tiradas con sesión, crónica, actor y visibilidad correctos')

    await narratorPage.reload()
    await narratorPage.getByRole('button', { name: 'Cerrar sesión', exact: true }).waitFor({ state: 'visible' })
    await openChronicle(narratorPage)
    sceneDialog = await enterScene(narratorPage, session.title, scene.title)
    await sceneDialog.getByRole('button', { name: new RegExp(npcName) }).click()
    const sheetAfterReload = narratorPage.getByRole('dialog', { name: npcName })
    const quickAfterReload = sheetAfterReload.getByRole('region', { name: 'Tirada rápida del PNJ' })
    assert.equal(await quickAfterReload.getByLabel('Atributo').inputValue(), 'Astucia')
    const persistedSkillOption = quickAfterReload.getByLabel('Habilidad (opcional)').locator('option').filter({ hasText: 'Investigación · 2' })
    assert.equal(await persistedSkillOption.count(), 1, 'la habilidad y su puntuación siguen disponibles tras recargar')
    assert.equal(await quickAfterReload.getByLabel('Hambre del PNJ').inputValue(), '2')
    const afterReload = await history(narratorContext.request, chronicleId)
    assert.equal(afterReload.filter(item => item.actorId === narratorId && item.source === 'manual' && item.description?.includes(npcName)).length, 2)
    report.checks.push('recarga: dossier visible en la Mesa de Dirección e historial íntegro')

    await login(playerPage, player)
      const playerSceneResponse = await playerContext.request.get(new URL(`/api/chronicles/${chronicleId}/sessions/${session.id}/workspace/scenes/${scene.id}/resources`, baseUrl).toString())
      assert.equal(playerSceneResponse.status(), 403, "el workspace narrativo no se expone al jugador")
    const playerItems = await history(playerContext.request, chronicleId)
    const visibleNpcRoll = playerItems.filter(item => item.actorId === narratorId && item.source === 'manual' && item.description?.includes(npcName))
    assert.equal(visibleNpcRoll.length, 1, 'el jugador solo recibe la tirada contextual')
    assert.equal(visibleNpcRoll[0].visibility, 'contextual')
    report.checks.push('privacidad jugador: no recibe ficha o notas narrador-only ni la tirada privada; sí la contextual')
    report.status = 'passed'
  } catch (error) {
    report.status = 'failed'
    report.failure = error instanceof Error ? error.message : String(error)
    if (artifactsDir) await narratorPage.screenshot({ path: path.join(artifactsDir, `narrator-npc-roll-failure-${suffix}.png`), fullPage: true }).catch(() => {})
    throw error
  } finally {
    await browser.close().catch(() => {})
    try {
      const result = await pool.query('SELECT "id","username" FROM "users" WHERE "username" = ANY($1::text[])', [registered])
      const userIds = result.rows.map(row => row.id)
      if (userIds.length) {
        await pool.query('DELETE FROM "auth_sessions" WHERE "userId" = ANY($1::uuid[])', [userIds])
        await pool.query('UPDATE "users" SET "status" = \'DISABLED\' WHERE "id" = ANY($1::uuid[]) AND "username" = ANY($2::text[])', [userIds, registered])
      }
      const disabled = await pool.query('SELECT COUNT(*)::int AS n FROM "users" WHERE "username" = ANY($1::text[]) AND "status" = \'DISABLED\'', [registered])
      assert.equal(disabled.rows[0].n, registered.length, 'las cuentas sintéticas se inhabilitan')
      report.cleanup = `passed: ${registered.length} cuentas QA deshabilitadas; crónica QA ${chronicleId ?? 'no creada'} y auditoría inmutable de dados conservadas`
    } catch (error) {
      report.status = 'failed-cleanup'
      report.cleanup = `failed: ${error instanceof Error ? error.message : String(error)}`
    } finally {
      await pool.end()
      if (artifactsDir) await writeFile(path.join(artifactsDir, `narrator-npc-dice-results-${suffix}.json`), `${JSON.stringify(report, null, 2)}\n`, 'utf8')
    }
    assert.match(report.cleanup, /^passed:/)
  }
})
