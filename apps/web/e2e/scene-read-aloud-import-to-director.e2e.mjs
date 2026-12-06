Attempting to perform the InitializeDefaultDrives operation on the 'FileSystem' provider failed.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright'

const baseUrl = process.env.BK_E2E_APP_URL ?? 'http://127.0.0.1:5173'
const username = process.env.BK_E2E_NARRATOR_USERNAME
const password = process.env.BK_E2E_NARRATOR_PASSWORD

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

async function openChronicle(page, chronicleId) {
  const url = new URL(baseUrl)
  url.searchParams.set('chronicle-space', 'fresh')
  url.searchParams.set('chronicleId', chronicleId)
  url.searchParams.set('section', 'ARCHIVE')
  url.hash = '/chronicles'
  await page.goto(url.toString())
  const sections = page.getByRole('tablist', { name: 'Contenido de la crónica' })
  await sections.getByRole('tab', { name: 'Resumen' }).waitFor({ state: 'visible' })
  return sections
}

async function downloadPrivateExport(page, tempDir) {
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
  return JSON.parse(await readFile(file, 'utf8'))
}

async function assertAllScenesRendered(page, sessionTitle, expectedScenes) {
  const sections = page.getByRole('tablist', { name: 'Contenido de la crónica' })
  await sections.getByRole('tab', { name: 'Sesiones' }).click()
  await page.getByRole('button', { name: 'Dirigir sesión' }).waitFor({ state: 'visible' })
  const history = page.getByRole('button', { name: /Ver historial de sesiones/ })
  await history.click()
  await page.getByRole('button', { name: new RegExp(sessionTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).click()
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
    if (index === 0) {
      for (const tabName of ['Dirección', 'Localizaciones', 'Pistas', 'PNJ', 'Tiradas', 'Consecuencias', 'Recursos']) {
        await dialog.getByRole('tab', { name: tabName }).click()
        assert.equal(await dialog.getByRole('tabpanel', { name: tabName }).count(), 1, `${scene.title}: pestaña ${tabName}`)
      }
    }
    await dialog.getByRole('button', { name: 'Cerrar dirección de escena' }).click()
  }
}

test('importa 13 update_scene desde la UI, exporta y renderiza los mismos textos tras recarga, cambio de sesión y reautenticación', { timeout: 240_000 }, async () => {
  assert.ok(username && password, 'Define BK_E2E_NARRATOR_USERNAME y BK_E2E_NARRATOR_PASSWORD para una cuenta QA de Narrador.')
  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({ acceptDownloads: true })
  const page = await context.newPage()
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'bk-read-aloud-e2e-'))
  let chronicleId
  let sessionId
  const suffix = `E2E ${new Date().toISOString()} ${Math.random().toString(16).slice(2, 8)}`
  const sessionTitle = `QA lectura · ${suffix}`
  try {
    await page.goto(baseUrl)
    await page.getByRole('textbox', { name: 'Usuario' }).fill(username)
    await page.getByRole('textbox', { name: 'Contraseña' }).fill(password)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await page.getByRole('button', { name: /Nueva crónica/ }).waitFor({ state: 'visible' })

    const api = context.request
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
      const created = await expectStatus(await api.post(new URL(`/api/chronicles/${chronicleId}/sessions/${sessionId}/workspace/scenes`, baseUrl).toString(), {
        data: {
          title,
          purpose: `Escena sintética ${index + 1}: validar la lectura preparada.`,
          narrativePhase: 'investigation',
          intensity: 2,
          narrativeContext: {
            activationCondition: `Al llegar al espacio ${index + 1}.`,
            sensoryReferences: `Referencia sensorial sintética ${index + 1}: olor salino y un zumbido tenue.`,
          },
          completed: false,
        },
      }), 201, `crear ${title}`)
      assert.equal(created.narrativeContext?.readAloud ?? null, null)
      expectedScenes.push({ id: created.id, title, readAloud })
    }

    const sections = await openChronicle(page, chronicleId)
    await sections.getByRole('tab', { name: 'Resumen' }).click()
    const before = await downloadPrivateExport(page, tempDir)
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

    await page.getByRole('button', { name: 'Revisar propuestas IA' }).click()
    await page.locator('input[type="file"]').setInputFiles(proposalFile)
    await page.getByText('13 propuestas', { exact: false }).waitFor({ state: 'visible' })
    await page.getByRole('button', { name: 'Seleccionar las disponibles' }).click()
    await page.getByRole('button', { name: 'Aplicar 13 propuestas' }).click()
    await page.getByText('Aplicada correctamente.', { exact: false }).nth(12).waitFor({ state: 'visible' })
    assert.equal(await page.getByText('Aplicada correctamente.', { exact: false }).count(), 13)

    const after = await downloadPrivateExport(page, tempDir)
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

    await assertAllScenesRendered(page, sessionTitle, expectedScenes)
    await page.reload()
    await openChronicle(page, chronicleId)
    await assertAllScenesRendered(page, sessionTitle, expectedScenes)

    const secondSession = await expectStatus(await api.post(new URL(`/api/chronicles/${chronicleId}/sessions`, baseUrl).toString(), {
      data: { title: `QA cambio de sesión · ${suffix}`, objective: 'Cambiar de sesión y regresar sin perder lecturas.', plannedSummary: 'Solo sintético.' },
    }), 201, 'crear sesión secundaria')
    assert.ok(secondSession.id)
    await page.reload()
    await openChronicle(page, chronicleId)
    const sessionTabs = page.getByRole('tablist', { name: 'Contenido de la crónica' })
    await sessionTabs.getByRole('tab', { name: 'Sesiones' }).click()
    await page.getByRole('button', { name: /Ver historial de sesiones/ }).click()
    await page.getByRole('button', { name: new RegExp(`QA cambio de sesión · ${suffix}`) }).click()
    await page.getByRole('button', { name: /Ver historial de sesiones/ }).click()
    await page.getByRole('button', { name: new RegExp(sessionTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).click()
    await assertAllScenesRendered(page, sessionTitle, expectedScenes)

    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click()
    await page.getByRole('textbox', { name: 'Usuario' }).fill(username)
    await page.getByRole('textbox', { name: 'Contraseña' }).fill(password)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await page.getByRole('button', { name: /Nueva crónica/ }).waitFor({ state: 'visible' })
    await openChronicle(page, chronicleId)
    await assertAllScenesRendered(page, sessionTitle, expectedScenes)
  } finally {
    await browser.close()
    await rm(tempDir, { recursive: true, force: true })
  }
})

