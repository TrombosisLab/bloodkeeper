import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { readSceneResource, detailRows } from '../src/features/chronicles/components/director-resource-reader.mjs'
const source = file => readFile(new URL('../src/features/chronicles/components/' + file, import.meta.url), 'utf8')
const signal = new AbortController().signal
const response = page => ({ ok:true, json: async () => page })
for (const kind of ['npc', 'location', 'artifact', 'document', 'organization']) {
  test('lee la ficha completa, también fuera de la primera página: '+kind, async () => {
    const selected = {id:'r', kind, name:'Entrada', summary:'Primer párrafo.\n\nSegundo.', narratorNotes:'Secreto', metadata:{role:'Vigía'}}
    let calls = 0
    const actual = await readSceneResource('c', selected, signal, async (url, options) => {
      const {pathname,searchParams:q} = new URL(url, 'http://localhost')
      assert.equal(pathname, '/api/chronicles/c/resources')
      assert.equal(q.get('kind'),kind); assert.equal(options.signal, signal)
      assert.equal(options.credentials, 'include'); assert.equal(options.method ?? 'GET','GET')
      return calls++ === 0 ? response({items:[{id:'otro',kind}],nextOffset:100}) :
        (assert.equal(q.get('offset'),'100'),response({items:[selected],nextOffset:null}))
    })
    assert.equal(actual,selected); assert.equal(calls,2)
  })
}
test('denegación, vínculo ausente y paginación inválida no devuelven fichas ajenas', async () => {
  const r={id:'r',kind:'npc'}
  await assert.rejects(readSceneResource('c',r,signal, async()=>({ok:false,status:403})), /acceso/)
  await assert.rejects(readSceneResource('c',r,signal, async()=>response({items:[],nextOffset:null})), /disponible/)
  await assert.rejects(readSceneResource('c',r,signal, async()=>response({items:[],nextOffset:0})), /catálogo/)
})
test('mantiene saltos y datos anidados sin identificadores internos', () => {
  assert.deepEqual(detailRows({npcDossier:{history:'A\n\nB',allies:['X','Y'],locationId:'oculto'}}),
    [['Dossier del PNJ › Historia','A\n\nB'],['Dossier del PNJ › Aliados','X · Y']])
})
test('la consulta es común a todos los vínculos, de solo lectura, con salida y cancelación', async () => {
  const desk=await source('DirectorDesk.tsx'), sheet=await source('DirectorResourceSheet.tsx')
  assert.match(desk,/visibleLinks\.map\(r=>[\s\S]*?aria-haspopup="dialog"[\s\S]*?setOpened\(r\)/)
  for(const part of ['showModal()', 'onCancel=', 'onClick={onDismiss}', 'trigger.focus(', 'c.abort()', 'data.summary', 'data.narratorNotes']) assert.ok(sheet.includes(part),part)
  assert.doesNotMatch(sheet,/method:\s*['"](?:POST|PATCH|PUT|DELETE)/)
})
test('la mesa permite marcar escenas realizadas y pendientes con revisión, conserva campos y muestra el contador', async () => {
  const desk=await source('DirectorDesk.tsx')
  assert.match(desk,/Escenas realizadas:[\s\S]*?completed.*?length/)
  assert.match(desk,/Marcar como realizada/)
  assert.match(desk,/Marcar como pendiente/)
  assert.match(desk,/sessionWorkspaceApi\.updateScene\(chronicleId, sessionId, current\.id, current\.revision/)
  for(const field of ['title: current.title','purpose: current.purpose','narrativePhase: current.narrativePhase','intensity: current.intensity','narrativeContext: current.narrativeContext']) assert.ok(desk.includes(field),field)
  assert.match(desk,/SESSION_WORKSPACE_REVISION_CONFLICT/)
  assert.match(desk,/sessionWorkspaceApi\.load\(chronicleId, sessionId\)/)
})
test('Interpretación muestra solo el dossier narrativo permitido para los cinco tipos', async () => {
  const sheet=await source('DirectorResourceSheet.tsx')
  for(const kind of ['npc','organization','location','artifact','document']) assert.ok(sheet.includes(`${kind}: { dossier:`),kind)
  assert.match(sheet,/aria-pressed=\{view === 'interpretation'\}/)
  assert.match(sheet,/Sin información narrativa registrada/)
  assert.match(sheet,/config\.fields\.filter/)
  assert.doesNotMatch(sheet,/attributes|skills|disciplines/)
})
test('traduce al español las etiquetas del dossier interpretativo', () => {
  assert.deepEqual(detailRows({ambition:'Plan', currentDesire:'Ahora'}), [['Ambición','Plan'],['Deseo actual','Ahora']])
})

test('historial plegado al final; sigue permitiendo búsqueda, selección y paginación', async () => {
  const panel=await source('ChronicleSessionPanel.tsx'), css=await source('director-session-reading.css')
  const footer=panel.indexOf('<details className="session-history-footer"')
  assert.ok(footer > panel.indexOf('<ChronicleSessionOperationalSidebar'))
  const history=panel.slice(footer)
  assert.match(history,/^<details[^>]+>/); assert.doesNotMatch(history.split('>')[0],/\bopen\b/)
  for (const part of ['Buscar sesión','Filtrar sesiones por estado','consultSession(','loadMoreSessions()']) assert.ok(history.includes(part))
  assert.match(css,/white-space: pre-wrap/); assert.match(css,/@container sessions-workspace/)
})
