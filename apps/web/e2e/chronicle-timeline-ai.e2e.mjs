import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import pg from 'pg'
import { chromium } from 'playwright'

const baseUrl = process.env.BK_E2E_APP_URL ?? 'http://127.0.0.1:5173'
const databaseUrl = process.env.DATABASE_URL
const artifactsDir = process.env.BK_E2E_ARTIFACT_DIR
const uuid = () => randomUUID()
async function json(response, status, label) {
  const body = await response.json().catch(() => null)
  assert.equal(response.status(), status, `${label}: ${response.status()} ${JSON.stringify(body)}`)
  return body
}
async function save(name, value) {
  if (artifactsDir) await writeFile(path.join(artifactsDir, name), `${JSON.stringify(value, null, 2)}\n`)
}
async function exportPrivate(page, name) {
  await page.getByRole('button', { name: 'Exportar contexto privado del narrador' }).click()
  const button = page.getByRole('button', { name: 'Descargar privado .json' })
  await button.waitFor({ state: 'visible' })
  const end = Date.now() + 20000
  while (!(await button.isEnabled()) && Date.now() < end) await page.waitForTimeout(100)
  assert.equal(await button.isEnabled(), true)
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
  const file = path.join(artifactsDir ?? '/tmp', name)
  await download.saveAs(file)
  const data = JSON.parse(await readFile(file, 'utf8'))
  await save(name, data)
  await page.getByRole('button', { name: 'Cerrar exportación privada' }).click()
  return data
}
function envelope(chronicleId, source, proposals) {
  return { schema: 'bloodkeeper.ai-proposals', schemaVersion: '1.6.0', chronicleId,
    sourceExport: { schema: source.schema, schemaVersion: source.schemaVersion, generatedAt: source.generatedAt }, proposals }
}
async function cleanup(pool, x) {
  const c = await pool.connect()
  try {
    await c.query('BEGIN')
    if (x.chronicleId) {
      await c.query('DELETE FROM "chronicle_ai_proposal_imports" WHERE "chronicleId"=$1', [x.chronicleId])
      await c.query('DELETE FROM "chronicle_events" WHERE "chronicleId"=$1', [x.chronicleId])
      await c.query('DELETE FROM "chronicle_participants" WHERE "chronicleId"=$1', [x.chronicleId])
      const d = await c.query('DELETE FROM "chronicles" WHERE "id"=$1 AND "narratorId"=$2', [x.chronicleId, x.narratorId])
      assert.equal(d.rowCount, 1)
    }
    for (const [knownId, name] of [[x.narratorId,x.narrator],[x.playerId,x.player]]) {
      const id = knownId ?? (await c.query('SELECT "id" FROM "users" WHERE "username"=$1',[name])).rows[0]?.id
      if (id) await c.query('DELETE FROM "users" WHERE "id"=$1 AND "username"=$2', [id,name])
      const q = await c.query('SELECT COUNT(*)::int n FROM "users" WHERE "username"=$1', [name])
      assert.equal(q.rows[0].n, 0, `QA ${name} eliminada`)
    }
    await c.query('COMMIT')
    return { chronicleDeleted: true, accountsDeleted: [x.narrator,x.player] }
  } catch (e) { await c.query('ROLLBACK').catch(()=>{}); throw e }
  finally { c.release() }
}

test('importación visual de cronología y privacidad de jugadores', { timeout: 180000 }, async () => {
  assert.ok(databaseUrl && artifactsDir, 'se requieren la base QA y destino de evidencias')
  await mkdir(artifactsDir,{recursive:true})
  const pool=new pg.Pool({connectionString:databaseUrl,max:2})
  const suffix=randomBytes(5).toString('hex')
  const x={narrator:`qa-timeline-${suffix}`,player:`qa-player-${suffix}`,narratorId:null,playerId:null,chronicleId:null}
  const pass=randomBytes(24).toString('base64url'), playerPass=randomBytes(24).toString('base64url')
  let browser,narratorContext,playerContext
  const result={status:'running',checks:[],cleanup:'pending',startedAt:new Date().toISOString()}
  try {
    browser=await chromium.launch({headless:true,...(process.env.BK_E2E_CHROMIUM_PATH?{executablePath:process.env.BK_E2E_CHROMIUM_PATH,args:['--no-sandbox']}: {})})
    narratorContext=await browser.newContext({acceptDownloads:true})
    const page=await narratorContext.newPage(); await page.goto(baseUrl)
    const api=narratorContext.request
    await json(await api.post(new URL('/api/users/register',baseUrl).toString(),{data:{username:x.narrator,displayName:'QA Narrador cronología',password:pass}}),201,'alta narrador')
    x.narratorId=(await pool.query('SELECT "id" FROM "users" WHERE "username"=$1',[x.narrator])).rows[0].id
    await pool.query('UPDATE "users" SET "roles"=ARRAY[\'NARRATOR\']::"UserRole"[] WHERE "id"=$1',[x.narratorId])
    await page.getByRole('textbox',{name:'Usuario'}).fill(x.narrator)
    await page.getByRole('textbox',{name:'Contraseña'}).fill(pass)
    await page.getByRole('button',{name:'Entrar'}).click()
    await page.getByRole('button',{name:'Cerrar sesión',exact:true}).waitFor({state:'visible'})
    const ch=await json(await api.post(new URL('/api/chronicles',baseUrl).toString(),{data:{name:`QA cronología ${suffix}`,description:'Ficción de prueba.'}}),201,'crear crónica')
    x.chronicleId=ch.id
    const secret=`NARRATOR_SECRET_${suffix}`
    const ev=await json(await api.post(new URL(`/api/chronicles/${ch.id}/events`,baseUrl).toString(),{data:{title:`Acontecimiento previo ${suffix}`,description:'Descripción anterior.',narratorNotes:secret,narrativeTimeLabel:'Noche ficticia',visibility:'narrator_only',audienceUserIds:[]}}),201,'crear suceso privado')
    await json(await api.post(new URL('/api/users/register',baseUrl).toString(),{data:{username:x.player,displayName:'QA Jugador cronología',password:playerPass}}),201,'alta jugador')
    x.playerId=(await pool.query('SELECT "id" FROM "users" WHERE "username"=$1',[x.player])).rows[0].id
    await pool.query('INSERT INTO "chronicle_participants" ("id","chronicleId","userId","role","status","revision","createdAt","updatedAt") VALUES ($1,$2,$3,\'PLAYER\',\'ACTIVE\',1,NOW(),NOW())',[uuid(),ch.id,x.playerId])
    result.checks.push('cuentas y datos QA sintéticos creados')
    const url=new URL(baseUrl); url.searchParams.set('chronicle-space','fresh'); url.hash='/chronicles'
    await page.goto(url.toString())
    await page.getByRole('button',{name:/Abrir crónica/}).click()
    const tabs=page.getByRole('tablist',{name:'Contenido de la crónica'})
    await tabs.getByRole('tab',{name:'Resumen'}).waitFor({state:'visible'})
    const before=await exportPrivate(page,'timeline-private-before.json')
    assert.equal(before.schemaVersion,'1.9.0')
    assert.ok(before.events.some(item=>item.id===ev.id && item.narratorNotes===secret))
    result.checks.push('exportación privada 1.9.0 incluye evento, secreto y revisión')

    const proposals=[
      {clientId:`upd-${suffix}`,operation:'update_event',target:{kind:'event',id:ev.id},expected:{revision:ev.revision,fields:[{field:'description',value:ev.description}]},changes:[{field:'description',value:`IMPORTADO_${suffix}`}],reason:'Edición ficticia aprobada por narrador.'},
      {clientId:`new-${suffix}`,operation:'create_event',target:null,expected:null,changes:[
        {field:'title',value:`Evento IA ${suffix}`},{field:'confirmed',value:true},
        {field:'description',value:'Acontecimiento sintético para jugador autorizado.'},
        {field:'narratorNotes',value:`PLAYER_SECRET_${suffix}`},{field:'narrativeTimeLabel',value:'Madrugada inventada'},
        {field:'visibility',value:'selected_players'},{field:'audienceUserIds',value:[x.playerId]},
      ],reason:'Alta ficticia mediante IA.'},
    ]
    const doc=envelope(ch.id,before,proposals)
    const file=path.join(artifactsDir,'timeline-proposals-1.6.0.json')
    await writeFile(file,`${JSON.stringify(doc,null,2)}\n`)
    await page.getByRole('button',{name:'Revisar propuestas IA'}).click()
    const dialog=page.getByRole('dialog',{name:'Revisar propuesta de IA'})
    await dialog.locator('input[type="file"]').setInputFiles(file)
    const select=dialog.getByRole('button',{name:'Seleccionar las disponibles'})
    await select.waitFor({state:'visible'}); await select.click()
    await page.screenshot({path:path.join(artifactsDir,'timeline-review.png'),fullPage:true})
    const apply=dialog.getByRole('button',{name:'Aplicar 2 propuestas'})
    await apply.waitFor({state:'visible'}); assert.equal(await apply.isEnabled(),true); await apply.click()
    await page.getByText('Aplicada correctamente.',{exact:false}).waitFor({state:'visible',timeout:20000})
    await page.screenshot({path:path.join(artifactsDir,'timeline-applied.png'),fullPage:true})
    await dialog.getByRole('button',{name:'Cerrar',exact:true}).click()
    const after=await exportPrivate(page,'timeline-private-after.json')
    const created=after.events.find(item=>item.title===`Evento IA ${suffix}`)
    const updated=after.events.find(item=>item.id===ev.id)
    assert.ok(created); assert.equal(created.visibility,'selected_players')
    assert.deepEqual(created.audienceUserIds,[x.playerId])
    assert.equal(created.narratorNotes,`PLAYER_SECRET_${suffix}`)
    assert.equal(updated.description,`IMPORTADO_${suffix}`)
    assert.equal(updated.narratorNotes,secret)
    result.checks.push('aprobación en UI para create_event/update_event; exportación posterior y campos intactos')

    const nr=await api.get(new URL(`/api/chronicles/${ch.id}/events`,baseUrl).toString())
    assert.equal(nr.status(),200); assert.match(nr.headers()['cache-control']??'',/no-store/)
    const narratorBody=await nr.json(); assert.ok(narratorBody.items.some(item=>item.narratorNotes===secret))
    playerContext=await browser.newContext(); const pp=await playerContext.newPage(); await pp.goto(baseUrl)
    await pp.getByRole('textbox',{name:'Usuario'}).fill(x.player)
    await pp.getByRole('textbox',{name:'Contraseña'}).fill(playerPass)
    await pp.getByRole('button',{name:'Entrar'}).click()
    await pp.getByRole('button',{name:'Cerrar sesión',exact:true}).waitFor({state:'visible'})
    const pr=await playerContext.request.get(new URL(`/api/chronicles/${ch.id}/events`,baseUrl).toString())
    assert.equal(pr.status(),200); const playerBody=await pr.json()
    assert.ok(playerBody.items.some(item=>item.id===created.id))
    assert.ok(!playerBody.items.some(item=>item.id===ev.id))
    assert.ok(!JSON.stringify(playerBody).includes(secret))
    assert.ok(!JSON.stringify(playerBody).includes(`PLAYER_SECRET_${suffix}`))
    result.checks.push('jugador autorizado solo ve su audiencia; notas privadas excluidas; API no-store')

    const races=await Promise.all([
      api.patch(new URL(`/api/chronicles/${ch.id}/events/${ev.id}`,baseUrl).toString(),{data:{expectedRevision:updated.revision,description:`RACE_A_${suffix}`}}),
      api.patch(new URL(`/api/chronicles/${ch.id}/events/${ev.id}`,baseUrl).toString(),{data:{expectedRevision:updated.revision,description:`RACE_B_${suffix}`}}),
    ])
    assert.deepEqual(races.map(r=>r.status()).sort(),[200,409])
    result.checks.push('concurrencia real: una escritura 200 y otra 409 sobre igual revisión')
    result.status='passed'
  } catch(e) { result.status='failed'; result.error=String(e); throw e }
  finally {
    await playerContext?.close().catch(()=>{}); await narratorContext?.close().catch(()=>{}); await browser?.close().catch(()=>{})
    try { result.cleanup=await cleanup(pool,x) } catch(e) { result.status='cleanup-failed'; result.cleanup={error:String(e)} }
    result.finishedAt=new Date().toISOString(); await save('timeline-e2e-result.json',result)
    await pool.end()
  }
})
