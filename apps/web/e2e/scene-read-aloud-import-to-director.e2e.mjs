import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import pg from 'pg'
import { chromium } from 'playwright'

const baseUrl = process.env.BK_E2E_APP_URL ?? 'http://127.0.0.1:5173'
const databaseUrl = process.env.DATABASE_URL
const artifactsDir = process.env.BK_E2E_ARTIFACT_DIR
const QA_USERNAME = 'qa-readaloud-e2e-84'
const tabContent = {
  direction: ['Al entrar en el andén sintético, la puerta se cierra sola.', 'Olor a lluvia, ozono y metal frío.', 'Tres luces se apagan en secuencia.', 'La salida segura queda al norte.'],
  location: 'QA RAL Localización de prueba',
  clueAvailability: 'La pista aparece al revisar la taquilla sintética.',
  clues: ['QA RAL Pista objeto', 'QA RAL Pista documento'],
  npc: 'QA RAL PNJ de prueba',
  rolls: 'Astucia + Investigación dificultad 3; solo prueba automatizada.',
  consequences: ['El éxito revela el pasadizo sintético.', 'El fallo consume tiempo ficticio.', 'Una complicación deja una marca de agua.'],
  resources: ['QA RAL Localización de prueba', 'QA RAL Pista objeto', 'QA RAL Pista documento', 'QA RAL PNJ de prueba', 'QA RAL Organización de prueba'],
}

const scenes = [
  ['Andén', 'El andén está cubierto por una película de agua oscura. Una lámpara parpadea al fondo y, entre cada destello, algo parece cambiar de sitio.\n\nEl aire trae sal húmeda y un zumbido bajo, constante, como si la estación siguiera respirando.'],
  ['Escalera', 'La escalera desciende en tramos estrechos. La barandilla está tan fría que la humedad se pega a la piel. Bajo los escalones suenan tres golpes metálicos, separados por un silencio demasiado largo.\n\nDesde abajo llega una corriente de aire que no mueve el polvo.'],
  ['Taquilla', 'La taquilla trece se abre con un chasquido seco. Dentro solo hay papeles pegados por la humedad y una rejilla de ventilación. Un hilo de aire escapa por ella con olor a ozono.\n\nEn el reverso de una ficha, alguien escribió una hora de mañana.'],
  ['Andén norte', 'El panel horario se apaga de golpe. En el silencio, el altavoz cruje y una voz pronuncia una estación que ya no existe.\n\nGotas saladas golpean el suelo en un ritmo irregular. Cada vez que la voz calla, el ritmo se detiene también.'],
  ['Cuarto eléctrico', 'El cuadro auxiliar está caliente pese a que todos los interruptores marcan apagado. Cobre, polvo y un zumbido grave llenan el cuarto.\n\nAl tocar el cable azul, el sonido se desplaza a la pared del fondo. Tras el yeso, algo responde con una vibración breve.'],
  ['Pasillo', 'La rejilla cae con un eco hueco. Detrás se abre un pasillo bajo, apenas suficiente para avanzar agachados. Una corriente helada roza los tobillos.\n\nEl olor tenue a algas se vuelve más intenso hacia una puerta sin manilla.'],
  ['Cabina', 'La lámpara de inspección ilumina una cabina cubierta de polvo. En la mesa hay una nota con tinta todavía fresca y una tela húmeda doblada con cuidado.\n\nAl otro lado de la puerta, una llave gira despacio, pero nadie entra.'],
  ['Sala de mapas', 'Los planos antiguos cubren la mesa. Las líneas de tinta no coinciden con los túneles actuales: algunas terminan en muros, otras continúan hacia espacios que no aparecen en ningún registro.\n\nBajo el papel, la sal forma una línea recta que vibra al acercar la mano.'],
  ['Túnel oeste', 'El agua llega a la primera marca pintada en el túnel. A cada paso el goteo acelera y el eco se acorta, como si las paredes se acercaran.\n\nEl olor a hierro domina el aire. Más adelante, una corriente empuja desde la oscuridad hacia ustedes.'],
  ['Cuarto de bombas', 'La válvula roja ofrece resistencia. Cuando empieza a girar, toda la tubería tiembla bajo las manos y una nube de vapor cubre las paredes.\n\nEl aire sabe a piedra y agua antigua. Del otro lado del muro llega un golpe, seguido por un silencio repentino.'],
  ['Archivo', 'Las cajas del archivo están cubiertas por una capa de polvo seco. Una ficha se resiste al salir del cajón; detrás de ella aparece un registro de transmisión con la última línea arrancada.\n\nLa radio de la sala hace un chasquido sin estar conectada.'],
  ['Escalera de servicio', 'La escalera de servicio termina en un rellano dividido por una pared caída. A la izquierda, la pintura aún huele fresca; a la derecha, el aire trae salmuera y un murmullo de agua.\n\nEn el suelo hay huellas que llegan hasta el centro y desaparecen.'],
  ['Compuerta', 'El indicador ámbar tiembla sin emitir sonido. Al otro lado de la compuerta, el agua golpea el metal y retrocede, dejando un rastro oscuro.\n\nLa luz vuelve a encenderse. Esta vez, detrás de la puerta, alguien golpea tres veces.'],
]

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
  const sections = page.getByRole('tablist', { name: 'Contenido de la crónica' })
  await sections.getByRole('tab', { name: 'Resumen' }).waitFor({ state: 'visible' })
  return sections
}

async function downloadPrivateExport(page, tempDir, evidenceName) {
  await page.getByRole('button', { name: 'Exportar contexto privado del narrador' }).click()
  const button = page.getByRole('button', { name: 'Descargar privado .json' })
  await button.waitFor({ state: 'visible' })
  const deadline = Date.now() + 15_000
  while (!(await button.isEnabled()) && Date.now() < deadline) await page.waitForTimeout(100)
  assert.equal(await button.isEnabled(), true, 'la exportación privada terminó de generarse')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button.click(),
  ])
  const file = path.join(tempDir, `private-export-${Date.now()}.json`)
  await download.saveAs(file)
  const parsed = JSON.parse(await readFile(file, 'utf8'))
  if (artifactsDir && evidenceName) await writeFile(path.join(artifactsDir, evidenceName), `${JSON.stringify(parsed, null, 2)}\n`, 'utf8')
  await page.getByRole('button', { name: 'Cerrar exportación privada' }).click()
  return parsed
}

async function visibleText(container, value, label) {
  const item = container.getByText(value, { exact: true }).first()
  await item.waitFor({ state: 'visible', timeout: 10_000 }).catch(error => { throw new Error(`${label}: no se mostró «${value}». ${error.message}`) })
}

async function assertFirstSceneTabsWithContent(page, dialog, artifactsDir) {
  const checks = [
    ['Dirección', 'direction', async () => {
      for (const value of [...tabContent.direction, 'Investigación sintética', '3/5']) await visibleText(dialog, value, 'Dirección')
    }],
    ['Lectura en mesa', 'read-aloud', async () => {
      await visibleText(dialog, scenes[0][1], 'Lectura en mesa')
    }],
    ['Localizaciones', 'locations', async () => {
      await visibleText(dialog, tabContent.location, 'Localizaciones')
    }],
    ['Pistas', 'clues', async () => {
      await visibleText(dialog, tabContent.clueAvailability, 'Pistas')
      for (const value of tabContent.clues) await visibleText(dialog, value, 'Pistas')
    }],
    ['PNJ', 'npcs', async () => {
      await visibleText(dialog, tabContent.npc, 'PNJ')
    }],
    ['Tiradas', 'rolls', async () => {
      await visibleText(dialog, 'QA synthetic investigation roll', 'Tiradas')
      await dialog.getByRole('button', { name: 'Preparar tirada', exact: true }).click()
      await page.route('**/api/dice/manual', async route => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          pool: {
            components: [{ key: 'manual', label: 'Reserva', value: 4 }],
            modifiers: [], basePool: 4, modifier: 0, finalPool: 4,
            normalDice: 2, hungerDice: 2, difficulty: 3,
            context: { source: 'manual', description: 'Investigation' },
          },
          roll: {
            dice: [
              { type: 'normal', value: 6, isSuccess: true, isCriticalTen: false, isBestialFailureDie: false },
              { type: 'normal', value: 3, isSuccess: false, isCriticalTen: false, isBestialFailureDie: false },
              { type: 'hunger', value: 4, isSuccess: false, isCriticalTen: false, isBestialFailureDie: false },
              { type: 'hunger', value: 2, isSuccess: false, isCriticalTen: false, isBestialFailureDie: false },
            ],
            difficulty: 3, regularSuccesses: 1, criticalPairs: 0,
            criticalBonusSuccesses: 0, totalSuccesses: 1, isSuccessful: false,
            specialResult: 'none',
            specialEvidence: { criticalTenIndices: [], hungerCriticalTenIndices: [], criticalPairs: [], bestialFailureDieIndices: [] },
            outcome: 'failure', meetsDifficulty: false,
          },
        }),
      }))
      await dialog.getByRole('button', { name: 'Preparar reserva' }).click()
      await dialog.getByText(/Reserva final:\s*4/).waitFor({ state: 'visible' })
      await dialog.getByRole('button', { name: 'Lanzar dados' }).click()
      const reveal = page.getByRole('dialog', { name: 'Resultado de la tirada' })
      await reveal.waitFor({ state: 'visible', timeout: 15_000 })
      const canvas = reveal.locator('canvas')
      await canvas.waitFor({ state: 'visible' })
      const canvasSize = await canvas.evaluate(element => ({ width: element.width, height: element.height }))
      assert.ok(canvasSize.width > 0 && canvasSize.height > 0, 'la revelación de dados 3D monta el lienzo')
      if (artifactsDir) await reveal.screenshot({ path: path.join(artifactsDir, 'director-dice-3d-in-flight.png') })
      const revealButton = reveal.getByRole('button', { name: /^(Ver resultado|Volver al historial)$/ })
      await revealButton.waitFor({ state: 'visible', timeout: 15_000 })
      if (await revealButton.innerText() === 'Ver resultado') {
        await revealButton.click()
        await reveal.getByRole('button', { name: 'Volver al historial' }).waitFor({ state: 'visible', timeout: 15_000 })
      }
      await visibleText(reveal, 'Fallo · 1 éxito', 'Resultado de dados 3D')
      await reveal.getByRole('button', { name: 'Volver al historial' }).click()
      await reveal.waitFor({ state: 'hidden' })
      await visibleText(dialog, 'QA synthetic investigation roll', 'Tiradas')
    }],
    ['Consecuencias', 'consequences', async () => {
      for (const value of tabContent.consequences) await visibleText(dialog, value, 'Consecuencias')
    }],
    ['Recursos', 'resources', async () => {
      for (const value of tabContent.resources) await visibleText(dialog, value, 'Recursos')
    }],
  ]
  for (const [label, id, verify] of checks) {
    await dialog.getByRole('tab', { name: label }).click()
    await verify()
    if (artifactsDir) await dialog.screenshot({ path: path.join(artifactsDir, `tab-${id}.png`) })
  }
}

async function selectSessionFromHistory(page, title) {
  const target = page
    .locator('button.chronicle-session-panel__select')
    .filter({ hasText: title })

  const history = target.locator('xpath=ancestor::details[1]')

  await page.getByRole('button', { name: /Ver historial de sesiones/ }).click()
  await target.waitFor({ state: 'visible' })
  await target.click()

  // Wait for the asynchronous session selection to finish.
  await history.and(page.locator('details:not([open])'))
    .waitFor({ state: 'attached' })

  await target.and(page.locator('[aria-pressed="true"]'))
    .waitFor({ state: 'attached' })

  assert.equal(await target.getAttribute('aria-pressed'), 'true')
}

async function assertAllScenesRendered(page, sessionTitle, expectedScenes, captureTabs = false) {
  const sections = page.getByRole('tablist', { name: 'Contenido de la crónica' })
  await sections.getByRole('tab', { name: 'Sesiones' }).click()
  await page.getByRole('button', { name: 'Dirigir sesión' }).waitFor({ state: 'visible' })
  await selectSessionFromHistory(page, sessionTitle)
  await page.getByRole('button', { name: 'Dirigir sesión' }).click()
  const sceneSelect = page.getByRole('combobox', { name: 'Escena en tu mesa' })
  await sceneSelect.waitFor({ state: 'visible' })
  for (let index = 0; index < expectedScenes.length; index += 1) {
    const scene = expectedScenes[index]
    await sceneSelect.selectOption({ label: scene.title })
    await page.getByRole('button', { name: 'Dirigir escena' }).click()
    const dialog = page.getByRole('dialog', { name: scene.title })
    await dialog.getByRole('tab', { name: 'Lectura en mesa' }).click()
    assert.equal(await dialog.getByRole('blockquote').innerText(), scene.readAloud, `${scene.title}: texto renderizado`)
    if (index === 0 && captureTabs) await assertFirstSceneTabsWithContent(page, dialog, artifactsDir)
    await dialog.getByRole('button', { name: 'Cerrar dirección de escena' }).click()
  }
}

async function removeSyntheticAccountAndChronicle(pool, { chronicleId, userId, username }) {
  if (!userId && !username) return
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    if (!userId && username) {
      const found = await client.query('SELECT "id" FROM "users" WHERE "username" = $1', [username])
      userId = found.rows[0]?.id ?? null
    }
    if (chronicleId) {
      await client.query('DELETE FROM "dice_roll_records" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "director_scene_resources" WHERE "sceneId" IN (SELECT "id" FROM "chronicle_session_scenes" WHERE "chronicleId" = $1)', [chronicleId])
      await client.query('DELETE FROM "chronicle_session_scenes" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_session_preparation_items" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_session_participant_notes" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_sessions" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_resource_bindings" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_participants" WHERE "chronicleId" = $1', [chronicleId])
      await client.query('DELETE FROM "chronicle_ai_proposal_imports" WHERE "chronicleId" = $1', [chronicleId])
      const removedChronicle = await client.query('DELETE FROM "chronicles" WHERE "id" = $1 AND "narratorId" = $2', [chronicleId, userId])
      assert.equal(removedChronicle.rowCount, 1, 'limpieza: eliminar solo la crónica sintética propia')
    }
    if (userId) {
      await client.query('DELETE FROM "library_resources" WHERE "ownerId" = $1', [userId])
      await client.query('DELETE FROM "users" WHERE "id" = $1 AND "username" = $2', [userId, username])
      const remaining = await client.query('SELECT COUNT(*)::int AS count FROM "users" WHERE "id" = $1 OR "username" = $2', [userId, username])
      assert.equal(remaining.rows[0].count, 0, 'limpieza: cuenta QA eliminada')
    }
    await client.query('COMMIT')
    return { chronicleDeleted: Boolean(chronicleId), accountDeleted: Boolean(userId) }
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}

test('importa 13 update_scene desde la UI, exporta y renderiza los mismos textos tras recarga, cambio de sesión y reautenticación', { timeout: 240_000 }, async () => {
  assert.ok(databaseUrl, 'Define DATABASE_URL para la base de datos de pruebas de .84.')
  if (artifactsDir) await mkdir(artifactsDir, { recursive: true })
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 2 })
  const browser = await chromium.launch({ headless: true })
  const viewport = process.env.BK_E2E_VIEWPORT?.match(/^(\d+)x(\d+)$/)
  const context = await browser.newContext({ acceptDownloads: true, ...(viewport ? { viewport: { width: Number(viewport[1]), height: Number(viewport[2]) } } : {}) })
  const page = await context.newPage()
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'bk-read-aloud-e2e-'))
  const username = QA_USERNAME
  const password = randomBytes(24).toString('base64url')
  let userId
  let accountCreated = false
  let registrationAttempted = false
  let chronicleId
  let sessionId
  const suffix = `E2E ${new Date().toISOString()} ${Math.random().toString(16).slice(2, 8)}`
  const sessionTitle = `QA lectura · ${suffix}`
  const evidence = { startedAt: new Date().toISOString(), username, status: 'running', expectedScenes: 13, verifiedTabs: [], cleanup: 'pending' }
  try {
    const existing = await pool.query('SELECT "id" FROM "users" WHERE "username" = $1', [username])
    assert.equal(existing.rowCount, 0, 'la cuenta QA fija no existía antes de comenzar')
    await page.goto(baseUrl)
    const api = context.request
    registrationAttempted = true
    const registered = await expectStatus(await api.post(new URL('/api/users/register', baseUrl).toString(), {
      data: { username, displayName: 'QA Lectura en mesa 84', password },
    }), 201, 'crear cuenta QA temporal')
    accountCreated = true
    assert.equal(registered.username, username)
    userId = (await pool.query('SELECT "id" FROM "users" WHERE "username" = $1', [username])).rows[0]?.id
    assert.ok(userId, 'la cuenta QA se registró en la base')
    const elevated = await pool.query('UPDATE "users" SET "roles" = ARRAY[\'NARRATOR\']::"UserRole"[] WHERE "id" = $1 AND "username" = $2', [userId, username])
    assert.equal(elevated.rowCount, 1, 'la cuenta QA temporal obtiene únicamente rol Narrador')
    await page.getByRole('textbox', { name: 'Usuario' }).fill(username)
    await page.getByRole('textbox', { name: 'Contraseña' }).fill(password)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).waitFor({ state: 'visible' })

    const chronicle = await expectStatus(await api.post(new URL('/api/chronicles', baseUrl).toString(), {
      data: { name: `QA ReadAloud E2E · ${suffix}`, description: 'Datos totalmente ficticios para automatización E2E de Lectura en mesa.' },
    }), 201, 'crear crónica')
    chronicleId = chronicle.id
    const session = await expectStatus(await api.post(new URL(`/api/chronicles/${chronicleId}/sessions`, baseUrl).toString(), {
      data: {
        title: sessionTitle,
        objective: 'Probar importación, persistencia, exportación y lectura privada de trece escenas.',
        plannedSummary: 'Sesión sintética sin datos de partidas reales.',
      },
    }), 201, 'crear sesión')
    sessionId = session.id

    const expectedScenes = []
    for (let index = 0; index < scenes.length; index += 1) {
      const [shortName, readAloud] = scenes[index]
      const title = `QA RAL ${String(index + 1).padStart(2, '0')} · ${shortName}`
      const firstScene = index === 0
      const created = await expectStatus(await api.post(new URL(`/api/chronicles/${chronicleId}/sessions/${sessionId}/workspace/scenes`, baseUrl).toString(), {
        data: {
          title,
          purpose: `Escena sintética ${index + 1}: validar la lectura preparada.`,
          narrativePhase: firstScene ? 'Investigación sintética' : 'investigation',
          intensity: firstScene ? 3 : 2,
          narrativeContext: {
            activationCondition: `Al llegar al espacio ${index + 1}.`,
            sensoryReferences: `Referencia sensorial sintética ${index + 1}: olor salino y un zumbido tenue.`,
            ...(firstScene ? {
              activationCondition: tabContent.direction[0],
              sensoryReferences: tabContent.direction[1],
              interactiveElements: tabContent.direction[2],
              alternativesAndTransitions: tabContent.direction[3],
              clueAvailability: tabContent.clueAvailability,
              suggestedRolls: index === 0 ? JSON.stringify([{ title: 'QA synthetic investigation roll', pool: 4, hunger: 2, difficulty: 3, description: 'Investigation' }]) : tabContent.rolls,
              successConsequences: tabContent.consequences[0],
              failureConsequences: tabContent.consequences[1],
              complications: tabContent.consequences[2],
            } : {}),
          },
          completed: false,
        },
      }), 201, `crear ${title}`)
      assert.equal(created.narrativeContext?.readAloud ?? null, null)
      expectedScenes.push({ id: created.id, title, readAloud })
    }

    const firstSceneId = expectedScenes[0].id
    const sceneResourcesUrl = `/api/chronicles/${chronicleId}/sessions/${sessionId}/workspace/scenes/${firstSceneId}/resources`
    for (const [kind, name] of [
      ['location', tabContent.location], ['artifact', tabContent.clues[0]], ['document', tabContent.clues[1]],
      ['npc', tabContent.npc], ['organization', tabContent.resources[4]],
    ]) {
      await expectStatus(await api.post(new URL(sceneResourcesUrl, baseUrl).toString(), {
        data: { kind, name, note: 'Dato totalmente ficticio de la prueba E2E.' },
      }), 201, `crear y vincular recurso sintético ${name}`)
    }

    const sections = await openChronicle(page)
    await sections.getByRole('tab', { name: 'Resumen' }).click()
    const before = await downloadPrivateExport(page, tempDir, 'private-export-before.json')
    assert.equal(before.schema, 'bloodkeeper.ai-narrative-context')
    const beforeScenes = before.sessions?.find(item => item.id === sessionId)?.scenes ?? []
    assert.equal(beforeScenes.length, 13, 'exportación inicial con trece escenas')
    assert.ok(beforeScenes.every(scene => scene.narrativeContext?.readAloud == null), 'la exportación inicial no contiene lecturas')

    const proposals = {
      schema: 'bloodkeeper.ai-proposals',
      schemaVersion: '1.2.0',
      chronicleId,
      sourceExport: {
        schema: before.schema,
        schemaVersion: before.schemaVersion,
        generatedAt: before.generatedAt,
      },
      proposals: expectedScenes.map((scene, index) => {
        const source = beforeScenes.find(item => item.id === scene.id)
        assert.ok(source, `la escena ${scene.id} aparece en la exportación inicial`)
        return {
          clientId: `qa-readaloud-e2e-${String(index + 1).padStart(2, '0')}`,
          operation: 'update_scene',
          target: { kind: 'scene', id: scene.id },
          expected: { revision: source.revision, fields: [{ field: 'narrativeContext.readAloud', value: null }] },
          changes: [
            { field: 'sessionId', value: sessionId },
            { field: 'narrativeContext.readAloud', value: scene.readAloud },
          ],
        }
      }),
    }
    const proposalFile = path.join(tempDir, 'proposals.json')
    await writeFile(proposalFile, JSON.stringify(proposals, null, 2), 'utf8')
    if (artifactsDir) await writeFile(path.join(artifactsDir, 'proposals-update-13-scenes.json'), `${JSON.stringify(proposals, null, 2)}\n`, 'utf8')

    await page.getByRole('button', { name: 'Revisar propuestas IA' }).click()
    const importDialog = page.getByRole('dialog', { name: 'Revisar propuesta de IA' })
    await importDialog.locator('input[type="file"]').setInputFiles(proposalFile)
    await page.getByText('13 propuestas', { exact: false }).waitFor({ state: 'visible' })
    await page.getByRole('button', { name: 'Seleccionar las disponibles' }).click()
    await page.getByRole('button', { name: 'Aplicar 13 propuestas' }).click()
    await page.getByText('Aplicada correctamente.', { exact: false }).nth(12).waitFor({ state: 'visible' })
    assert.equal(await page.getByText('Aplicada correctamente.', { exact: false }).count(), 13)
    await importDialog.getByRole('button', { name: 'Cerrar', exact: true }).click()

    const after = await downloadPrivateExport(page, tempDir, 'private-export-after-13-scenes.json')
    const afterScenes = after.sessions?.find(item => item.id === sessionId)?.scenes ?? []
    assert.equal(afterScenes.length, 13)
    for (const expected of expectedScenes) {
      const exported = afterScenes.find(scene => scene.id === expected.id)
      assert.equal(exported?.narrativeContext?.readAloud, expected.readAloud, `${expected.title}: exportación privada`)
      assert.ok(exported.revision > 1, `${expected.title}: revisión incrementada`)
    }

    const workspacePath = `/api/chronicles/${chronicleId}/sessions/${sessionId}/workspace`
    const workspaceResponse = await api.get(new URL(workspacePath, baseUrl).toString())
    const workspace = await expectStatus(workspaceResponse, 200, 'leer espacio de sesión')
    assert.equal(workspace.scenes.length, 13)
    for (const expected of expectedScenes) {
      const storedProjection = workspace.scenes.find(scene => scene.id === expected.id)
      assert.equal(storedProjection?.narrativeContext?.readAloud, expected.readAloud, `${expected.title}: respuesta HTTP`)
    }

    await assertAllScenesRendered(page, sessionTitle, expectedScenes, true)
    evidence.verifiedTabs = ['Dirección', 'Lectura en mesa', 'Localizaciones', 'Pistas', 'PNJ', 'Tiradas', 'Consecuencias', 'Recursos']
    await page.reload()
    await openChronicle(page)
    await assertAllScenesRendered(page, sessionTitle, expectedScenes)

    const secondSession = await expectStatus(await api.post(new URL(`/api/chronicles/${chronicleId}/sessions`, baseUrl).toString(), {
      data: { title: `QA cambio de sesión · ${suffix}`, objective: 'Cambiar de sesión y regresar sin perder lecturas.', plannedSummary: 'Solo sintético.' },
    }), 201, 'crear sesión secundaria')
    assert.ok(secondSession.id)
    await page.reload()
    await openChronicle(page)
    const sessionTabs = page.getByRole('tablist', { name: 'Contenido de la crónica' })
    await sessionTabs.getByRole('tab', { name: 'Sesiones' }).click()
    await selectSessionFromHistory(page, `QA cambio de sesión · ${suffix}`)
    await selectSessionFromHistory(page, sessionTitle)
    await assertAllScenesRendered(page, sessionTitle, expectedScenes)

    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click()
    await page.getByRole('textbox', { name: 'Usuario' }).fill(username)
    await page.getByRole('textbox', { name: 'Contraseña' }).fill(password)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).waitFor({ state: 'visible' })
    await openChronicle(page)
    await assertAllScenesRendered(page, sessionTitle, expectedScenes)
    evidence.status = 'passed'
  } catch (error) {
    evidence.status = 'failed'
    evidence.failure = error instanceof Error ? error.message : String(error)
    evidence.pageText = await page.locator('body').innerText().catch(() => '')
    if (artifactsDir) await page.screenshot({ path: path.join(artifactsDir, 'failure-state.png'), fullPage: true }).catch(() => {})
    throw error
  } finally {
    evidence.chronicleId = chronicleId ?? null
    evidence.sessionId = sessionId ?? null
    await browser.close().catch(() => {})
    try {
      evidence.cleanup = registrationAttempted || userId
        ? await removeSyntheticAccountAndChronicle(pool, { chronicleId, userId, username })
        : 'not-needed: no se creó ni se modificó cuenta'
    } catch (error) {
      evidence.cleanup = { status: 'failed', error: error instanceof Error ? error.message : String(error) }
      evidence.status = 'failed-cleanup'
    } finally {
      await pool.end()
      evidence.finishedAt = new Date().toISOString()
      if (artifactsDir) await writeFile(path.join(artifactsDir, 'e2e-results.json'), `${JSON.stringify(evidence, null, 2)}\n`, 'utf8')
      await rm(tempDir, { recursive: true, force: true })
    }
    assert.ok((!registrationAttempted && !userId) || (evidence.cleanup?.accountDeleted && (!chronicleId || evidence.cleanup?.chronicleDeleted)), 'la limpieza de cuenta y datos sintéticos terminó correctamente')
  }
})

