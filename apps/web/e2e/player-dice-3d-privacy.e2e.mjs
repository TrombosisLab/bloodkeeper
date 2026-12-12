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
const accounts = [
  { username: `qa-dice-narrator-${suffix}`, displayName: 'QA Narrador Dados' },
  { username: `qa-dice-player-a-${suffix}`, displayName: 'QA Jugador Dados A' },
  { username: `qa-dice-player-b-${suffix}`, displayName: 'QA Jugador Dados B' },
].map(item => ({ ...item, password: randomBytes(24).toString('base64url') }))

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
  const tabs = page.getByRole('tablist', { name: 'Contenido de la crónica' })
  await tabs.getByRole('tab', { name: 'Jugar' }).waitFor({ state: 'visible' })
  await tabs.getByRole('tab', { name: 'Jugar' }).click()
}

async function roll(page, visibility, artifactsName) {
  const disclosure = page.locator('details[aria-label="Dados e historial de tiradas"]')
  if (!(await disclosure.evaluate(el => el.open))) await disclosure.locator('summary').click()
  const launcher = page.getByRole('region', { name: 'Lanzador e historial de dados' })
  await launcher.getByRole('button', { name: 'Abrir lanzador' }).click()
  const dialog = page.getByRole('dialog', { name: 'Lanzador de dados' })
  await dialog.getByLabel('Dados d10').selectOption('2')
  await dialog.getByLabel('Visibilidad').selectOption(visibility)
  await dialog.getByRole('button', { name: 'Preparar reserva' }).click()
  await dialog.getByRole('button', { name: 'Lanzar dados' }).click()
  const reveal = page.getByRole('dialog', { name: 'Resultado de la tirada' })
  await reveal.waitFor({ state: 'visible', timeout: 15_000 })
  const canvas = reveal.locator('canvas')
  await canvas.waitFor({ state: 'visible' })
  const dimensions = await canvas.evaluate(el => ({ width: el.width, height: el.height }))
  assert.ok(dimensions.width > 0 && dimensions.height > 0, 'la interfaz de jugador monta el lienzo 3D')
  if (artifactsDir && artifactsName) await reveal.screenshot({ path: path.join(artifactsDir, artifactsName) })
  await reveal.getByRole('button', { name: /^(Ver resultado|Volver al historial)$/ }).click()
  await reveal.getByRole('button', { name: 'Volver al historial' }).waitFor({ state: 'visible', timeout: 15_000 })
  await reveal.getByRole('button', { name: 'Volver al historial' }).click()
  await reveal.waitFor({ state: 'hidden' })
}

test('el jugador conserva dados 3D y sus tiradas privadas no aparecen a otro jugador', { timeout: 180_000 }, async () => {
  assert.ok(databaseUrl, 'DATABASE_URL debe apuntar a la base QA de .84')
  if (artifactsDir) await mkdir(artifactsDir, { recursive: true })
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 2 })
  const browser = await chromium.launch({ headless: true })
  const contextA = await browser.newContext()
  const contextB = await browser.newContext()
  const narratorContext = await browser.newContext()
  const pageA = await contextA.newPage()
  const pageB = await contextB.newPage()
  const ids = new Map()
  let chronicleId
  let narratorId
  let registered = []
  const report = { status: 'running', synthetic: true, checks: [], cleanup: 'pending', screenshots: [] }
  try {
    for (const account of accounts) {
      const response = await contextA.request.post(new URL('/api/users/register', baseUrl).toString(), {
        data: { username: account.username, displayName: account.displayName, password: account.password },
      })
      assert.equal(response.status(), 201, `registrar cuenta sintética ${account.displayName}`)
      registered.push(account.username)
      const row = await pool.query('SELECT "id" FROM "users" WHERE "username" = $1', [account.username])
      ids.set(account.username, row.rows[0].id)
    }
    narratorId = ids.get(accounts[0].username)
    await pool.query('UPDATE "users" SET "roles" = ARRAY[\'NARRATOR\']::"UserRole"[] WHERE "id" = $1', [narratorId])
    await login(pageA, accounts[0])
    const created = await contextA.request.post(new URL('/api/chronicles', baseUrl).toString(), {
      data: { name: `QA dados jugador ${suffix}`, description: 'Prueba ficticia de dados 3D y privacidad.' },
    })
    assert.equal(created.status(), 201, `crear crónica QA: ${await created.text()}`)
    chronicleId = (await created.json()).id
    const participantValues = [ids.get(accounts[1].username), ids.get(accounts[2].username)]
    for (const userId of participantValues) {
      await pool.query('INSERT INTO "chronicle_participants" ("id", "chronicleId", "userId", "role", "createdAt", "updatedAt") VALUES ($1, $2, $3, \'PLAYER\', NOW(), NOW())', [randomUUID(), chronicleId, userId])
    }
    await pageA.getByRole('button', { name: 'Cerrar sesión', exact: true }).click()
    await login(pageA, accounts[1])
    await login(pageB, accounts[2])
    await openChronicle(pageA)
    await openChronicle(pageB)
    await roll(pageA, 'contextual', 'player-dice-3d-in-flight.png')
    report.screenshots.push('player-dice-3d-in-flight.png')
    report.checks.push('jugador ejecuta una tirada compartida y se renderiza el lienzo 3D')
    await roll(pageA, 'private', 'player-private-dice-3d-in-flight.png')
    report.screenshots.push('player-private-dice-3d-in-flight.png')
    report.checks.push('jugador ejecuta una tirada privada y su lienzo 3D local funciona')
    const viewer = contextB.request
    const historyResponse = await viewer.get(new URL(`/api/dice/history?chronicleId=${chronicleId}`, baseUrl).toString())
    assert.equal(historyResponse.status(), 200)
    const history = await historyResponse.json()
    const items = Array.isArray(history) ? history : history.items
    assert.ok(Array.isArray(items), 'la API devuelve un listado de tiradas')
    assert.ok(items.some(item => item.visibility === 'contextual'), 'otro jugador ve la tirada compartida')
    assert.ok(items.every(item => item.visibility !== 'private'), 'otro jugador no recibe ninguna tirada privada')
    assert.equal(await pageB.getByRole('dialog', { name: 'Resultado de la tirada' }).count(), 0, 'la tirada privada no abre una animación en el navegador ajeno')
    report.checks.push('la API y la interfaz del segundo jugador excluyen la tirada privada')
    const narrator = await narratorContext.newPage()
    await login(narrator, accounts[0])
    const narratorHistoryResponse = await narrator.request.get(new URL(`/api/dice/history?chronicleId=${chronicleId}`, baseUrl).toString())
    assert.equal(narratorHistoryResponse.status(), 200)
    const narratorHistory = await narratorHistoryResponse.json()
    const narratorItems = Array.isArray(narratorHistory) ? narratorHistory : narratorHistory.items
    assert.ok(narratorItems.some(item => item.visibility === 'private'), 'el Narrador conserva acceso a la tirada privada')
    report.checks.push('el Narrador sí conserva acceso a la tirada privada')
    report.status = 'passed'
  } catch (error) {
    report.status = 'failed'
    report.failure = error instanceof Error ? error.message : String(error)
    if (artifactsDir) await pageA.screenshot({ path: path.join(artifactsDir, 'player-dice-failure.png'), fullPage: true }).catch(() => {})
    throw error
  } finally {
    await browser.close().catch(() => {})
    try {
      const userIds = registered.map(username => ids.get(username)).filter(Boolean)
      if (userIds.length) {
        await pool.query('DELETE FROM "auth_sessions" WHERE "userId" = ANY($1::uuid[])', [userIds])
        await pool.query('UPDATE "users" SET "status" = \'DISABLED\' WHERE "id" = ANY($1::uuid[]) AND "username" = ANY($2::text[])', [userIds, registered])
      }
      const retained = await pool.query('SELECT COUNT(*)::int AS n FROM "users" WHERE "username" = ANY($1::text[]) AND "status" = \'DISABLED\'', [registered])
      assert.equal(retained.rows[0].n, registered.length, 'las cuentas sintéticas quedan inhabilitadas')
      report.cleanup = `passed-with-retained-immutable-audit: invalidated sessions; disabled ${registered.length} synthetic accounts; preserved QA chronicle ${chronicleId} and immutable dice records`
    } catch (error) {
      report.cleanup = `failed: ${error instanceof Error ? error.message : String(error)}`
      report.status = 'failed-cleanup'
    } finally {
      await pool.end()
      if (artifactsDir) await writeFile(path.join(artifactsDir, 'player-dice-3d-privacy-results.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8')
    }
  }
  assert.match(report.cleanup, /^passed/)
})
