import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { lookup } from 'node:dns/promises'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import pg from 'pg'
import { chromium } from 'playwright'

const baseUrl = process.env.BK_E2E_APP_URL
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
  if (!x.safeToWrite) return { skipped: 'DB identity was not verified; no writes were authorized' }
  const c = await pool.connect()
  try {
    await c.query('BEGIN')
    const usernames = [x.narrator, x.player]
    const userRows = await c.query('SELECT "id","username" FROM "users" WHERE "username"=ANY($1::text[])', [usernames])
    const narratorId = x.narratorId ?? userRows.rows.find((row) => row.username === x.narrator)?.id ?? null
    const playerId = x.playerId ?? userRows.rows.find((row) => row.username === x.player)?.id ?? null
    const userIds = [...new Set([narratorId, playerId].filter(Boolean))]
    const chronicleRows = narratorId
      ? await c.query('SELECT "id" FROM "chronicles" WHERE "narratorId"=$1 AND "name"=$2', [narratorId, x.chronicleName])
      : { rows: [] }
    const chronicleIds = [...new Set([...(x.chronicleId ? [x.chronicleId] : []), ...chronicleRows.rows.map((row) => row.id)])]
    const resourceNames = [x.libraryResourceName, ...(x.extraLibraryResourceNames ?? [])]
    const resourceRows = narratorId
      ? await c.query('SELECT "id" FROM "library_resources" WHERE "ownerId"=$1 AND "name"=ANY($2::text[])', [narratorId, resourceNames])
      : { rows: [] }
    const resourceIds = [...new Set([...(x.libraryResourceId ? [x.libraryResourceId] : []), ...resourceRows.rows.map((row) => row.id)])]

    const eventRows = chronicleIds.length
      ? await c.query('SELECT "id" FROM "chronicle_events" WHERE "chronicleId"=ANY($1::uuid[])', [chronicleIds])
      : { rows: [] }
    const storyRows = chronicleIds.length
      ? await c.query('SELECT "id" FROM "chronicle_stories" WHERE "chronicleId"=ANY($1::uuid[])', [chronicleIds])
      : { rows: [] }
    const sessionRows = chronicleIds.length
      ? await c.query('SELECT "id" FROM "chronicle_sessions" WHERE "chronicleId"=ANY($1::uuid[])', [chronicleIds])
      : { rows: [] }
    const auditRows = chronicleIds.length
      ? await c.query('SELECT "id" FROM "chronicle_ai_proposal_imports" WHERE "chronicleId"=ANY($1::uuid[])', [chronicleIds])
      : { rows: [] }

    if (chronicleIds.length) {
      for (const chronicleId of chronicleIds) {
        await c.query('DELETE FROM "chronicle_ai_proposal_imports" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_event_character_links" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_event_npc_links" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_event_location_links" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_event_resource_links" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_event_scene_links" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_session_event_links" WHERE "eventId" IN (SELECT "id" FROM "chronicle_events" WHERE "chronicleId"=$1)', [chronicleId])
        await c.query('DELETE FROM "chronicle_story_event_links" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_events" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_story_completion_operations" WHERE "storyId" IN (SELECT "id" FROM "chronicle_stories" WHERE "chronicleId"=$1)', [chronicleId])
        await c.query('DELETE FROM "chronicle_story_reminders" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_story_session_links" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_story_character_links" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_story_npc_links" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_story_location_links" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_story_resource_links" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_story_milestones" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_stories" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_session_resource_links" WHERE "resourceId"=ANY($1::uuid[])', [resourceIds])
        await c.query('DELETE FROM "chronicle_sessions" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_resource_bindings" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "chronicle_resources" WHERE "chronicleId"=$1', [chronicleId])
        await c.query('DELETE FROM "temporary_resource_instances" WHERE "resourceId"=ANY($1::uuid[])', [resourceIds])
        if (narratorId) await c.query('DELETE FROM "temporary_resource_slots" WHERE "chronicleId"=$1 AND "ownerId"=$2', [chronicleId, narratorId])
        await c.query('DELETE FROM "chronicle_participants" WHERE "chronicleId"=$1', [chronicleId])
        const deleted = await c.query('DELETE FROM "chronicles" WHERE "id"=$1 AND "narratorId"=$2 AND "name"=$3', [chronicleId, narratorId, x.chronicleName])
        assert.equal(deleted.rowCount, 1, `synthetic chronicle ${chronicleId} deleted by exact id/owner/name`)
      }
    }

    if (resourceIds.length) {
      await c.query('DELETE FROM "library_resources" WHERE "id"=ANY($1::uuid[]) AND "ownerId"=$2 AND "name"=ANY($3::text[])', [resourceIds, narratorId, resourceNames])
    }
    for (const userId of userIds) await c.query('DELETE FROM "auth_sessions" WHERE "userId"=$1', [userId])
    if (narratorId) await c.query('DELETE FROM "users" WHERE "id"=$1 AND "username"=$2', [narratorId, x.narrator])
    if (playerId) await c.query('DELETE FROM "users" WHERE "id"=$1 AND "username"=$2', [playerId, x.player])
    await c.query('COMMIT')

    const remaining = {
      accounts: Number((await c.query('SELECT COUNT(*)::int AS n FROM "users" WHERE "username"=ANY($1::text[])', [usernames])).rows[0].n),
      authSessions: userIds.length ? Number((await c.query('SELECT COUNT(*)::int AS n FROM "auth_sessions" WHERE "userId"=ANY($1::uuid[])', [userIds])).rows[0].n) : 0,
      chronicles: Number((await c.query('SELECT COUNT(*)::int AS n FROM "chronicles" WHERE "id"=ANY($1::uuid[]) OR ("narratorId"=$2 AND "name"=$3)', [chronicleIds, narratorId, x.chronicleName])).rows[0].n),
      libraryResources: Number((await c.query('SELECT COUNT(*)::int AS n FROM "library_resources" WHERE "id"=ANY($1::uuid[]) OR ("ownerId"=$2 AND "name"=ANY($3::text[]))', [resourceIds, narratorId, resourceNames])).rows[0].n),
      sessionEventLinks: eventRows.rows.length ? Number((await c.query('SELECT COUNT(*)::int AS n FROM "chronicle_session_event_links" WHERE "eventId"=ANY($1::uuid[])', [eventRows.rows.map((row) => row.id)])).rows[0].n) : 0,
      storyCompletionOperations: storyRows.rows.length ? Number((await c.query('SELECT COUNT(*)::int AS n FROM "chronicle_story_completion_operations" WHERE "storyId"=ANY($1::uuid[])', [storyRows.rows.map((row) => row.id)])).rows[0].n) : 0,
      auditItems: auditRows.rows.length ? Number((await c.query('SELECT COUNT(*)::int AS n FROM "chronicle_ai_proposal_import_items" WHERE "batchId"=ANY($1::uuid[])', [auditRows.rows.map((row) => row.id)])).rows[0].n) : 0,
      chronicleRows: {},
      resourceLinks: {},
    }
    const chronicleTables = [
      'chronicle_participants', 'chronicle_events', 'chronicle_event_character_links', 'chronicle_event_npc_links',
      'chronicle_event_location_links', 'chronicle_event_resource_links', 'chronicle_event_scene_links',
      'chronicle_story_event_links', 'chronicle_story_reminders', 'chronicle_story_session_links',
      'chronicle_story_character_links', 'chronicle_story_npc_links', 'chronicle_story_location_links',
      'chronicle_story_resource_links', 'chronicle_story_milestones', 'chronicle_stories', 'chronicle_sessions',
      'chronicle_resource_bindings', 'chronicle_resources', 'chronicle_ai_proposal_imports',
    ]
    for (const table of chronicleTables) {
      remaining.chronicleRows[table] = chronicleIds.length
        ? Number((await c.query(`SELECT COUNT(*)::int AS n FROM "${table}" WHERE "chronicleId"=ANY($1::uuid[])`, [chronicleIds])).rows[0].n)
        : 0
    }
    const resourceTables = ['chronicle_session_resource_links', 'temporary_resource_instances', 'chronicle_map_markers', 'chronicle_map_requests', 'chronicle_maps']
    for (const table of resourceTables) {
      const column = table === 'chronicle_maps' ? 'linkedResourceId' : 'resourceId'
      remaining.resourceLinks[table] = resourceIds.length
        ? Number((await c.query(`SELECT COUNT(*)::int AS n FROM "${table}" WHERE "${column}"=ANY($1::uuid[])`, [resourceIds])).rows[0].n)
        : 0
    }
    assert.ok(Object.values(remaining).every((value) => typeof value === 'number' ? value === 0 : Object.values(value).every((count) => count === 0)), `cleanup left synthetic records: ${JSON.stringify(remaining)}`)
    return { chronicleDeleted: chronicleIds.length, accountsDeleted: usernames, libraryResourcesDeleted: resourceIds.length, remaining }
  } catch (e) { await c.query('ROLLBACK').catch(()=>{}); throw e }
  finally { c.release() }
}

test('importación visual de cronología y privacidad de jugadores', { timeout: 180000 }, async () => {
  assert.ok(databaseUrl && artifactsDir, 'se requieren la base QA y destino de evidencias')
  const runToken = process.env.BK_QA_RUN_TOKEN
  assert.ok(
    typeof runToken === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(runToken),
    'Se requiere un token de ejecucion QA sintetica valido',
  )
  assert.ok(baseUrl, 'Se requiere una URL de aplicacion QA explicita')
  const appUrl = new URL(baseUrl)
  assert.equal(appUrl.protocol, 'http:')
  assert.equal(appUrl.port, '5173')
  assert.equal(appUrl.pathname, '/')
  assert.ok(!appUrl.username && !appUrl.password && !appUrl.search && !appUrl.hash)

  const parsedDatabaseUrl = new URL(databaseUrl)
  assert.ok(['postgresql:', 'postgres:'].includes(parsedDatabaseUrl.protocol))
  assert.ok(!parsedDatabaseUrl.search && !parsedDatabaseUrl.hash)
  assert.ok(!parsedDatabaseUrl.port || parsedDatabaseUrl.port === '5432')
  assert.equal(parsedDatabaseUrl.hostname, 'bkqa-pg-synthetic', 'la E2E solo puede escribir en el PostgreSQL sintético aislado')
  assert.equal(parsedDatabaseUrl.pathname, '/bloodkeeper_test', 'la E2E solo puede escribir en bloodkeeper_test')
  assert.equal(parsedDatabaseUrl.username, 'qa_test', 'la E2E debe usar el rol sintético temporal')
  await mkdir(artifactsDir,{recursive:true})
  const pool=new pg.Pool({connectionString:databaseUrl,max:2})
  const suffix=randomBytes(5).toString('hex')
  const x={narrator:`qa-timeline-${suffix}`,player:`qa-player-${suffix}`,narratorId:null,playerId:null,chronicleId:null,libraryResourceId:null,chronicleName:`QA cronología ${suffix}`,libraryResourceName:`Localización sintética ${suffix}`,safeToWrite:false}
  const pass=randomBytes(24).toString('base64url'), playerPass=randomBytes(24).toString('base64url')
  let browser,narratorContext,playerContext
  const result={status:'running',checks:[],cleanup:'pending',startedAt:new Date().toISOString()}
  try {
    const identityConnection = await pool.connect()
    try {
      const identity = (await identityConnection.query(`SELECT current_database() AS database_name, current_user AS role_name, inet_server_port() AS port, inet_server_addr()::text AS address, current_setting('bkqa.run_token', true) AS run_token`)).rows[0]
      const resolved = await lookup(parsedDatabaseUrl.hostname, { all: true })
      assert.ok(
        identity.run_token === runToken,
        'PostgreSQL no pertenece a esta ejecucion sintetica QA',
      )
      const address = identity.address.split('/')[0]
      assert.equal(identity.database_name, 'bloodkeeper_test')
      assert.equal(identity.role_name, 'qa_test')
      assert.equal(Number(identity.port), 5432)
      assert.ok(resolved.some((entry) => entry.address === address), 'PostgreSQL debe resolver al contenedor del hostname sintético')
      const existingUsers = await identityConnection.query('SELECT COUNT(*)::int AS n FROM "users" WHERE "username"=ANY($1::text[])', [[x.narrator, x.player]])
      const existingChronicles = await identityConnection.query('SELECT COUNT(*)::int AS n FROM "chronicles" WHERE "name"=$1', [x.chronicleName])
      const existingResources = await identityConnection.query('SELECT COUNT(*)::int AS n FROM "library_resources" WHERE "name"=$1', [x.libraryResourceName])
      assert.equal(existingUsers.rows[0].n, 0, 'las cuentas aleatorias no existen antes de esta ejecución')
      assert.equal(existingChronicles.rows[0].n, 0, 'la crónica aleatoria no existe antes de esta ejecución')
      assert.equal(existingResources.rows[0].n, 0, 'el recurso aleatorio no existe antes de esta ejecución')
      x.safeToWrite = true
      result.database={database:identity.database_name,address,port:Number(identity.port),role:identity.role_name}
    } finally { identityConnection.release() }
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
    const ch=await json(await api.post(new URL('/api/chronicles',baseUrl).toString(),{data:{name:x.chronicleName,description:'Ficción de prueba.'}}),201,'crear crónica')
    x.chronicleId=ch.id
    await json(await api.patch(new URL(`/api/chronicles/${ch.id}/lifecycle`,baseUrl).toString(),{data:{nextStatus:'active'}}),200,'activar crónica sintética')
    const secret=`NARRATOR_SECRET_${suffix}`
    const ev=await json(await api.post(new URL(`/api/chronicles/${ch.id}/events`,baseUrl).toString(),{data:{title:`Acontecimiento previo ${suffix}`,description:'Descripción anterior.',narratorNotes:secret,narrativeTimeLabel:'Noche ficticia',visibility:'narrator_only',audienceUserIds:[]}}),201,'crear suceso privado')
    const relationEvent=await json(await api.post(new URL(`/api/chronicles/${ch.id}/events`,baseUrl).toString(),{data:{title:`Acontecimiento de relación ${suffix}`,description:'Suceso sintético separado para probar vínculos.'}}),201,'crear suceso para relación')
    const libraryLocation=await json(await api.post(new URL(`/api/library/resources/for-chronicle/${ch.id}`,baseUrl).toString(),{data:{kind:'location',name:x.libraryResourceName,summary:'Recurso de prueba para relaciones de cronología.'}}),201,'crear localización de biblioteca')
    x.libraryResourceId=libraryLocation.id
    const historicalShape={expectedRevision:relationEvent.revision,characterIds:[],npcIds:[],locationIds:[libraryLocation.id],resourceIds:[],organizationIds:[],artifactIds:[],documentIds:[],otherResourceIds:[],storyIds:[],sessionIds:[],sceneIds:[]}
    const reproduced=await api.patch(new URL(`/api/chronicles/${ch.id}/events/${relationEvent.id}/relations/complete`,baseUrl).toString(),{data:historicalShape})
    const reproducedBody=await json(reproduced,400,'reproducir BK-QA-02 con localización de biblioteca enviada como locationIds')
    assert.equal(reproducedBody.code,'INVALID_CHRONICLE_EVENT_RELATION_TARGET')
    const afterRejectedRelation=await json(await api.get(new URL(`/api/chronicles/${ch.id}/events/${relationEvent.id}/relations/complete`,baseUrl).toString()),200,'leer relaciones tras el rechazo controlado')
    assert.equal(afterRejectedRelation.revision,relationEvent.revision,'el rechazo revierte la revisión dentro de la transacción')
    assert.deepEqual(afterRejectedRelation.locationIds,[])
    assert.deepEqual(afterRejectedRelation.otherResourceIds,[])
    result.checks.push('BK-QA-02 reproducido en datos sintéticos: LibraryResource(location) enviado a locationIds recibe 400 genérico y la transacción no cambia relaciones ni revisión')
    const milestoneStory=await json(await api.post(new URL(`/api/chronicles/${ch.id}/stories`,baseUrl).toString(),{data:{title:`Historia de hito ${suffix}`,type:'main_arc'}}),201,'crear historia para hito')
    const activeMilestoneStory=await json(await api.post(new URL(`/api/chronicles/${ch.id}/stories/${milestoneStory.id}/activate`,baseUrl).toString(),{data:{expectedRevision:milestoneStory.revision}}),201,'activar historia para hito')
    const closedStory=await json(await api.post(new URL(`/api/chronicles/${ch.id}/stories`,baseUrl).toString(),{data:{title:`Historia cerrada ${suffix}`,type:'secondary_arc'}}),201,'crear historia para solo lectura')
    const activeClosedStory=await json(await api.post(new URL(`/api/chronicles/${ch.id}/stories/${closedStory.id}/activate`,baseUrl).toString(),{data:{expectedRevision:closedStory.revision}}),201,'activar historia para cierre')
    const completionSession=await json(await api.post(new URL(`/api/chronicles/${ch.id}/sessions`,baseUrl).toString(),{data:{title:`Sesión completada ${suffix}`,summary:'Sesión sintética para completar historia.'}}),201,'crear sesión de cierre sintética')
    await json(await api.patch(new URL(`/api/chronicles/${ch.id}/sessions/${completionSession.id}/complete`,baseUrl).toString()),200,'completar sesión sintética')
    const linkedClosedStory=await json(await api.put(new URL(`/api/chronicles/${ch.id}/stories/${closedStory.id}/context`,baseUrl).toString(),{data:{expectedRevision:activeClosedStory.revision,sessionIds:[completionSession.id],eventIds:[],characterIds:[],npcIds:[],locationIds:[],organizationIds:[]}}),200,'vincular sesión completada a historia')
    const completedStory=await json(await api.post(new URL(`/api/chronicles/${ch.id}/stories/${closedStory.id}/complete`,baseUrl).toString(),{data:{expectedRevision:linkedClosedStory.revision,operationId:uuid(),resolution:'Resolución ficticia de QA.',confirmed:true}}),201,'completar historia sintética')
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
      {clientId:`loc-${suffix}`,operation:'link_event_entities',target:{kind:'event',id:relationEvent.id},expected:{revision:relationEvent.revision,fields:[{field:'relations.locationIds',value:[]}]},changes:[{field:'add.locationIds',value:[libraryLocation.id]}],reason:'La localización de biblioteca debe guardarse como recurso vinculado.'},
      {clientId:`milestone-${suffix}`,operation:'update_story_milestone',target:{kind:'story',id:activeMilestoneStory.id},expected:{revision:activeMilestoneStory.revision,fields:[{field:'milestone.key',value:'hook'},{field:'milestone.status',value:'planned'},{field:'milestone.note',value:null}]},changes:[{field:'milestone.key',value:'hook'},{field:'milestone.status',value:'achieved'},{field:'milestone.note',value:'Hito sintético aprobado en QA.'}],reason:'Verificar precondiciones de hito.'},
      {clientId:`closed-${suffix}`,operation:'update_story_context',target:{kind:'story',id:completedStory.id},expected:{revision:completedStory.revision,fields:[{field:'narrativeContext.hiddenTruth',value:null}]},changes:[{field:'narrativeContext.hiddenTruth',value:'No debe escribirse.'}],reason:'La historia completada permanece de solo lectura.'},
    ]
    const doc=envelope(ch.id,before,proposals)
    const file=path.join(artifactsDir,'timeline-proposals-1.6.0.json')
    await writeFile(file,`${JSON.stringify(doc,null,2)}\n`)
    await page.getByRole('button',{name:'Revisar propuestas IA'}).click()
    const dialog=page.getByRole('dialog',{name:'Revisar propuesta de IA'})
    await dialog.locator('input[type="file"]').setInputFiles(file)
    const select=dialog.getByRole('button',{name:'Seleccionar las disponibles'})
    await select.waitFor({state:'visible'}); await select.click()
    await dialog.getByText('La historia está cerrada y ya no admite cambios.',{exact:true}).waitFor({state:'visible'})
    await page.screenshot({path:path.join(artifactsDir,'timeline-review.png'),fullPage:true})
    const apply=dialog.getByRole('button',{name:'Aplicar 4 propuestas'})
    await apply.waitFor({state:'visible'}); assert.equal(await apply.isEnabled(),true); await apply.click()
    await page.getByText('Aplicada correctamente.',{exact:false}).first().waitFor({state:'visible',timeout:20000})
    const applying=dialog.getByRole('button',{name:'Aplicando…'})
    await applying.waitFor({state:'detached',timeout:30000})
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
    const relationUpdated=after.events.find(item=>item.id===relationEvent.id)
    assert.deepEqual(relationUpdated.relations.locationIds,[])
    assert.deepEqual(relationUpdated.relations.otherResourceIds,[libraryLocation.id])
    assert.deepEqual(relationUpdated.relations.resourceIds,[libraryLocation.id])
    const updatedStory=after.stories.find(item=>item.id===activeMilestoneStory.id)
    assert.equal(updatedStory.milestones.find(item=>item.key==='hook')?.status,'achieved')
    assert.equal(updatedStory.milestones.find(item=>item.key==='hook')?.note,'Hito sintético aprobado en QA.')
    result.checks.push('aprobación UI 1.6.0: create_event, update_event, localización de biblioteca normalizada y milestone; exportación privada 1.9.0 confirma cambios')

    const auditResponse=await api.get(new URL(`/api/chronicles/${ch.id}/ai-proposal-imports`,baseUrl).toString())
    assert.equal(auditResponse.status(),200)
    const auditHistory=await auditResponse.json()
    const auditBatch=auditHistory.items.find(batch=>batch.items.some(item=>item.clientId===`upd-${suffix}`))
    assert.ok(auditBatch)
    assert.ok(auditBatch.completedAt,`la auditoría sigue abierta: ${JSON.stringify(auditBatch.items.map(({clientId,status,resultCode})=>({clientId,status,resultCode})))}`)
    assert.equal(auditBatch.items.filter(item=>item.status==='applied').length,4)
    assert.equal(auditBatch.items.find(item=>item.clientId===`loc-${suffix}`)?.status,'applied')
    assert.equal(auditBatch.items.find(item=>item.clientId===`closed-${suffix}`),undefined,'la propuesta bloqueada no entra en el lote aprobado')
    result.checks.push('auditoría completada con 4 propuestas aplicadas y sin registrar la propuesta bloqueada')


    // BK-QA-07: legacy relation proposals through the actual browser UI.
    x.extraLibraryResourceNames = []

    async function createLegacyResource(kind, label) {
      const name = `QA ${label} ${suffix}`
      x.extraLibraryResourceNames.push(name)

      return json(await api.post(
        new URL(`/api/library/resources/for-chronicle/${ch.id}`,baseUrl).toString(),
        {data:{kind,name,summary:'Recurso sintetico BK-QA-07.'}},
      ),201,`crear recurso ${label}`)
    }

    const legacyDocument = await createLegacyResource('document','documento')
    const legacyArtifact = await createLegacyResource('artifact','artefacto')
    const legacyLocation = await createLegacyResource('location','localizacion antigua')
    const canonicalLocation = await createLegacyResource('location','localizacion canonica')

    const relationUrl = new URL(
      `/api/chronicles/${ch.id}/events/${relationEvent.id}/relations/complete`,
      baseUrl,
    ).toString()

    const readRelations = async () =>
      json(await api.get(relationUrl),200,'consultar relaciones BK-QA-07')

    const makeRelationProposal = (id, operation, revision, fields, changes) => ({
      clientId:`${id}-${suffix}`,
      operation,
      target:{kind:'event',id:relationEvent.id},
      expected:{revision,fields},
      changes,
      reason:'Comprobacion sintetica de compatibilidad BK-QA-07.',
    })

    async function importLegacyProposals(label, items, count, blockedMessage) {
      const sourceExport = await exportPrivate(page,`${label}-before.json`)
      const proposalFile = path.join(artifactsDir,`${label}-proposals.json`)

      await writeFile(proposalFile,JSON.stringify(envelope(ch.id,sourceExport,items)))

      await page.getByRole('button',{name:'Revisar propuestas IA'}).click()

      const review = page.getByRole('dialog',{name:'Revisar propuesta de IA'})
      await review.locator('input[type="file"]').setInputFiles(proposalFile)

      if (blockedMessage) {
        await review.getByText(blockedMessage,{exact:false}).first().waitFor({state:'visible'})
      }

      const available = review.getByRole('button',{name:'Seleccionar las disponibles'})
      await available.waitFor({state:'visible'})
      await available.click()

      const applyButton = review.getByRole('button',{
        name:new RegExp(`Aplicar ${count} propuesta`),
      })

      await applyButton.waitFor({state:'visible'})
      assert.equal(await applyButton.isEnabled(),true)
      await applyButton.click()

      await review.getByRole('button',{name:'Aplicando…'}).waitFor({
        state:'detached',timeout:30000,
      })

      await page.screenshot({
        path:path.join(artifactsDir,`${label}-result.png`),
        fullPage:true,
      })

      await review.getByRole('button',{name:'Cerrar',exact:true}).click()
    }

    const initial = await readRelations()

    const legacyAdd = makeRelationProposal(
      'legacy-add','link_event_entities',initial.revision,
      [
        {field:'relations.resourceIds',value:initial.resourceIds},
        {field:'relations.otherResourceIds',value:initial.otherResourceIds},
      ],
      [
        {field:'add.resourceIds',value:[
          legacyDocument.id,legacyArtifact.id,legacyLocation.id,
        ]},
        {field:'add.otherResourceIds',value:[canonicalLocation.id]},
      ],
    )

    const unknownAdd = makeRelationProposal(
      'legacy-unknown','link_event_entities',initial.revision,
      [{field:'relations.resourceIds',value:initial.resourceIds}],
      [{field:'add.resourceIds',value:[uuid()]}],
    )

    await importLegacyProposals(
      'legacy-add',[legacyAdd,unknownAdd],1,
      'No se pudo determinar la categoria del recurso.',
    )

    const added = await readRelations()

    assert.equal(added.revision,initial.revision+1)
    assert.deepEqual(added.documentIds,[legacyDocument.id])
    assert.deepEqual(added.artifactIds,[legacyArtifact.id])

    assert.deepEqual(
      [...added.otherResourceIds].sort(),
      [libraryLocation.id,legacyLocation.id,canonicalLocation.id].sort(),
    )

    assert.deepEqual(
      [...added.resourceIds].sort(),
      [
        libraryLocation.id,legacyDocument.id,legacyArtifact.id,
        legacyLocation.id,canonicalLocation.id,
      ].sort(),
    )

    result.checks.push('BK-QA-07: altas antiguas y canonicas acumuladas; UUID desconocido bloqueado')

    // Archive only the synthetic resource created by this test.
    const archived = await pool.query(
      `UPDATE "library_resources"
       SET "status"='archived'
       WHERE "id"=$1 AND "ownerId"=$2 AND "status"='active'`,
      [legacyDocument.id,x.narratorId],
    )

    assert.equal(archived.rowCount,1)

    const beforeRemove = await readRelations()

    const legacyRemove = makeRelationProposal(
      'legacy-remove','unlink_event_entities',beforeRemove.revision,
      [{field:'relations.resourceIds',value:[...beforeRemove.resourceIds].reverse()}],
      [{field:'remove.resourceIds',value:[legacyDocument.id]}],
    )

    await importLegacyProposals('legacy-remove',[legacyRemove],1)

    const removed = await readRelations()

    assert.equal(removed.revision,beforeRemove.revision+1)
    assert.deepEqual(removed.documentIds,[])

    assert.deepEqual(
      [...removed.resourceIds].sort(),
      beforeRemove.resourceIds.filter(id=>id!==legacyDocument.id).sort(),
    )

    for (const key of ['characterIds','npcIds','locationIds','organizationIds',
      'artifactIds','otherResourceIds','storyIds','sessionIds','sceneIds']) {
      assert.deepEqual([...removed[key]].sort(),[...beforeRemove[key]].sort())
    }

    const archivedStatus = await pool.query(
      'SELECT "status" FROM "library_resources" WHERE "id"=$1',
      [legacyDocument.id],
    )

    assert.equal(archivedStatus.rows[0].status,'archived')

    result.checks.push('BK-QA-07: desvinculacion archivada sin reactivar recurso ni perder otros vinculos')

    const stale = makeRelationProposal(
      'legacy-stale','link_event_entities',removed.revision,
      [{field:'relations.resourceIds',value:[]}],
      [{field:'add.resourceIds',value:[legacyArtifact.id]}],
    )

    await importLegacyProposals('legacy-stale',[stale],1)

    const afterStale = await readRelations()

    assert.equal(afterStale.revision,removed.revision)
    assert.deepEqual([...afterStale.resourceIds].sort(),[...removed.resourceIds].sort())

    result.checks.push('BK-QA-07: precondicion incorrecta rechazada sin modificar revision ni relaciones')

    const legacyAudit = await json(await api.get(
      new URL(`/api/chronicles/${ch.id}/ai-proposal-imports`,baseUrl).toString(),
    ),200,'auditoria BK-QA-07')

    const legacyItems = legacyAudit.items.flatMap(batch=>batch.items)

    assert.equal(legacyItems.find(item=>item.clientId===legacyAdd.clientId)?.status,'applied')
    assert.equal(legacyItems.find(item=>item.clientId===legacyRemove.clientId)?.status,'applied')
    assert.equal(legacyItems.find(item=>item.clientId===unknownAdd.clientId),undefined)
    assert.notEqual(legacyItems.find(item=>item.clientId===stale.clientId)?.status,'applied')

    result.checks.push('BK-QA-07: auditorias coherentes con las operaciones realizadas')
    console.log('BK-QA-07 E2E: PASS')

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
  assert.equal(result.status,'passed',JSON.stringify(result.cleanup))
})
