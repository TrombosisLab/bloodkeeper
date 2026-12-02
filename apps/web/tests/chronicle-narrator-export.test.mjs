import test from 'node:test'
import assert from 'node:assert/strict'
import { buildNarratorContext, buildNarratorJson, NARRATOR_EXPORT_INSTRUCTIONS } from '../src/features/chronicles/domain/chronicle-narrator-export.ts'
import { buildChronicleContext, safeExportText } from '../src/features/chronicles/domain/chronicle-context-export.ts'
import { loadNarratorExport } from '../src/features/chronicles/infrastructure/chronicle-narrator-export.api.ts'

const shared = () => ({ chronicle: { id: 'c', name: 'Test', description: '' }, sessions: [], stories: [], notes: [], context: { characters: [], npcs: [], locations: [], resources: [] }, board: { connections: [] }, maps: [] })
const input = () => ({ shared: shared(), narratorId: 'n', viewerUserId: 'n', notes: [
  { author: { id: 'n' }, visibility: 'PRIVATE', title: 'Propia', content: 'OWN_SECRET' },
  { author: { id: 'player' }, visibility: 'PRIVATE', title: 'Ajena', content: 'PLAYER_SECRET' },
  { author: { id: 'n' }, visibility: 'SELECTED_PLAYERS', title: 'Seleccionados', content: 'SELECTED_SECRET' },
], stories: [{ id: 'story-id', chronicleId: 'c', title: 'Cambio', type: 'main_arc', visibility: 'narrator_only', status: 'planned', premise: 'PREMISE_SECRET', narratorNotes: 'NARRATOR_SECRET', milestones: [], reminders: [], sessions: [], events: [], characters: [], npcs: [], locations: [], narratorGuide: {
  pages: [{ id: 'p1', title: 'Inicio' }, { id: 'p2', title: 'Continuación' }],
  cards: [{ id: 'a', pageId: 'p1', title: 'Pista', kind: 'clue', state: 'hidden', summary: 'Descripción', narratorNote: 'CARD_SECRET', appearances: [{ pageId: 'p2', sourcePageId: 'p1', x: 0, y: 0 }] },
    { id: 'b', pageId: 'p2', title: 'Trastero', kind: 'location', state: 'discovered', summary: '', narratorNote: '' }],
  connections: [{ id: 'e', from: 'a', to: 'b', label: 'Encuentran documentación' }],
} }] })

test('only narrator can build private context', () => {
  assert.throws(() => buildNarratorContext({ ...input(), viewerUserId: 'player' }), /Solo el narrador/)
})
test('includes narrator secrets but never other players private notes', () => {
  const result = buildNarratorContext(input())
  for (const marker of ['OWN_SECRET', 'NARRATOR_SECRET', 'CARD_SECRET', 'PREMISE_SECRET']) assert.ok(result.includes(safeExportText(marker)))
  for (const marker of ['PLAYER_SECRET', 'SELECTED_SECRET']) assert.ok(!result.includes(safeExportText(marker)))
  assert.match(result, /CONTIENE SECRETOS/)
  assert.match(result, /Planificada/)
})
test('Markdown y JSON incluyen motivaciones y trasfondo solo en exportación privada', () => {
  const data = input()
  data.stories[0].organizations = [{ id:'organization-story-id', name:'Círculo del Puerto', status:'active' }]
  data.stories[0].narrativeContext = { hiddenTruth: 'SECRETO_HISTORIA', plannedNextMoves: 'PLAN_NO_REALIZADO', participants: [{ id:'actor-id', kind:'npc', motivation:'MOTIVO_ACTOR' }, { id:'organization-story-id', kind:'organization', motivation:'Busca controlar el muelle' }] }
  data.narratorNpcs = [{ id:'npc-id', chronicleId:'c', kind:'npc', name:'PNJ', metadata:{ npcDossier:{ narrative:{ fears:'MIEDO_PRIVADO', notAllowed:'NO_EXPORTAR' } } } }]
  data.narratorNpcs[0].metadata.npcDossier.narrative.knownInformation = 'SABE_QUIEN_ROBO_EL_EXPEDIENTE'
  data.narratorNpcs[0].metadata.npcDossier.narrative.falseBeliefs = 'CREE_QUE_EL_TESTIGO_MURIO'
  const markdown = buildNarratorContext(data)
  const json = JSON.parse(buildNarratorJson(data))
  for (const value of ['SECRETO_HISTORIA','PLAN_NO_REALIZADO','MOTIVO_ACTOR','MIEDO_PRIVADO','SABE_QUIEN_ROBO_EL_EXPEDIENTE','CREE_QUE_EL_TESTIGO_MURIO']) assert.ok(markdown.includes(safeExportText(value)))
  assert.equal(json.narratorNpcs[0].narrative.fears, 'MIEDO_PRIVADO')
  assert.equal(json.narratorNpcs[0].narrative.knownInformation, 'SABE_QUIEN_ROBO_EL_EXPEDIENTE')
  assert.equal(json.narratorNpcs[0].narrative.falseBeliefs, 'CREE_QUE_EL_TESTIGO_MURIO')
  assert.deepEqual(json.stories[0].organizationIds, ['organization-story-id'])
  assert.equal(json.stories[0].narrativeContext.participants[1].id, 'organization-story-id')
  assert.ok(!JSON.stringify(json).includes('NO_EXPORTAR'))
  assert.ok(!buildChronicleContext(data.shared).includes('MIEDO_PRIVADO'))
  assert.throws(() => buildNarratorJson({ ...data, viewerUserId: 'player' }), /Solo el narrador/)
})
test('la exportación privada incluye capacidades mecánicas de PNJ y excluye claves no válidas', () => {
  const data = input()
  data.narratorNpcs = [{ id:'npc-mechanics-id', chronicleId:'c', kind:'npc', name:'Guardia', metadata:{ npcDossier:{
    alias:'El Vigía', clan:'Nosferatu', generation:'8.ª', faction:'Círculo del puerto', influence:3, resources:2,
    attributes:{ Fuerza:4, Destreza:3, Intrusa:5 }, skills:{ Pelea:4, Sigilo:5, Hackear:5 },
    traits:['Olfato agudo'], disciplines:['Ofuscación'], disciplineDetails:[{ name:'Ofuscación', rating:3, powers:['Manto de sombras'] }, { name:'Inválida', rating:9, powers:['Ignorar límites'] }],
    narrative:{ currentPlan:'Vigila el muelle' }, playerVisible:[], unexpectedSecret:'NO_EXPORTAR',
  } } }]
  const json = JSON.parse(buildNarratorJson(data))
  const npc = json.narratorNpcs[0]
  assert.equal(json.schemaVersion, '1.1.0')
  assert.equal(npc.identity.clan, 'Nosferatu')
  assert.deepEqual(npc.capabilities.attributes, { Fuerza:4, Destreza:3 })
  assert.deepEqual(npc.capabilities.skills, { Pelea:4, Sigilo:5 })
  assert.deepEqual(npc.capabilities.disciplineDetails, [{ name:'Ofuscación', rating:3, powers:['Manto de sombras'] }])
  assert.equal(npc.narrative.currentPlan, 'Vigila el muelle')
  assert.ok(!JSON.stringify(json).includes('NO_EXPORTAR'))
  const markdown = buildNarratorContext(data)
  assert.match(markdown, /Capacidades mecánicas de PNJ/)
  assert.match(markdown, /Fuerza: 4\/5/)
  assert.match(markdown, /Ofuscación 3\/5 — Manto de sombras/)
  assert.ok(!buildChronicleContext(data.shared).includes('Nosferatu'))
  assert.ok(!buildChronicleContext(data.shared).includes('Manto de sombras'))
})
test('private export includes typed resource dossiers and strips unknown metadata fields', () => {
  const data = input()
  const ids = ['location-id','artifact-id','document-id']
  data.stories[0].narratorGuide.cards[0].resourceIds = ids
  data.resources = [
    { id:ids[0],name:'Estación',kind:'location',status:'active',inChronicle:true,summary:'Andén cerrado',narratorNotes:'Nota privada',metadata:{parentLocationId:'parent-id',locationDossier:{publicProfile:{knownHistory:'Cerró en 1998'},narrative:{trueHistory:'Refugio de sangre'},sharedFields:[],unexpectedSecret:'DROP'}} },
    { id:ids[1],name:'Cáliz',kind:'artifact',status:'active',inChronicle:true,summary:'Plata antigua',narratorNotes:null,metadata:{artifactDossier:{publicProfile:{knownAppearance:'Grabados negros'},narrative:{trueOrigin:'Templo perdido'},sharedFields:[]},unrelated:'DROP'} },
    { id:ids[2],name:'Expediente',kind:'document',status:'active',inChronicle:true,summary:'Carpeta',narratorNotes:null,metadata:{documentDossier:{publicProfile:{attributedAuthor:'A. Ferrer'},narrative:{trueAuthor:'El custodio'},sharedFields:[]}} },
  ]
  const json=JSON.parse(buildNarratorJson(data))
  const markdown=buildNarratorContext(data)
  assert.equal(json.resources[0].metadata.narrative.trueHistory,'Refugio de sangre')
  assert.equal(json.resources[0].metadata.parentLocationId,'parent-id')
  assert.equal(json.resources[1].metadata.narrative.trueOrigin,'Templo perdido')
  assert.equal(json.resources[2].metadata.narrative.trueAuthor,'El custodio')
  assert.ok(markdown.includes('Historia real'))
  assert.ok(markdown.includes('Origen real'))
  assert.ok(markdown.includes('Autor real'))
  assert.ok(!JSON.stringify(json).includes('DROP'))
  assert.ok(!buildChronicleContext(data.shared).includes('Refugio de sangre'))
})
test('versioned JSON includes private planning without treating pending scenes as events', () => {
  const data = input()
  data.shared.sessions = [{ id:'session-db-id', sessionNumber:1, title:'La noche', realDate:null, status:'preparation', summary:null, objective:null, plannedSummary:null, narratorNotes:null, narrativeContext:{ openingHook:'GANCHO_PRIVADO' } }]
  data.sessionWorkspaces = [{ sessionId:'session-db-id', scenes:[{ id:'scene-db-id', title:'La estación', status:'pending', purpose:'PENDIENTE_PRIVADO', narrativeContext:{ activationCondition:'Al regresar' } }] }]
  data.backdrop = { version:1, groups:[], links:[], notes:[{ id:'move-db-id', title:'La policía avanza', references:[], worldMove:{ actor:null, objective:'Objetivo', motivation:'Motivo', plannedAction:'Acción', activationCondition:'Condición', trigger:'Mañana', potentialConsequences:'Riesgo', status:'planned', clock:{label:'Alerta',current:1,total:4} } }] }
  data.privateRelationships = { ownerId:'n', privateMap:{ cards:[], connections:[{ id:'edge-db-id', from:'a', to:'b', direction:'forward', relationType:'alliance', label:'', narrative:{ origin:'favor antiguo', trustLevel:2 } }] } }
  const json = JSON.parse(buildNarratorJson(data, '2026-11-30T00:00:00.000Z'))
  assert.equal(json.schemaVersion, '1.1.0')
  assert.equal(json.sessions[0].narrativeContext.openingHook, 'GANCHO_PRIVADO')
  assert.equal(json.sessions[0].scenes[0].status, 'pending')
  assert.equal(json.worldMoves[0].status, 'planned')
  assert.equal(json.privateRelationships.connections[0].narrative.trustLevel, 2)
  assert.ok(!JSON.stringify(json).includes('PLAYER_SECRET'))
  const markdown = buildNarratorContext(data, '2026-11-30T00:00:00.000Z')
  assert.match(markdown, /pendiente; no se presume que haya ocurrido/)
  assert.ok(markdown.includes(safeExportText('GANCHO_PRIVADO')))
})
test('shared cards retain one reference and explicit page continuation', () => {
  const result = buildNarratorContext(input())
  assert.match(result, /continuación desde \[GN1-P1\]; misma tarjeta/)
  assert.match(result, /Pista \[GN1-T1\] → Trastero \[GN1-T2\]/)
  assert.equal((result.match(/#### Pista \[GN1-T1\]/g) ?? []).length, 1)
})
test('legacy guides get Inicio page and do not lose connections', () => {
  const data = input()
  delete data.stories[0].narratorGuide.pages
  for (const card of data.stories[0].narratorGuide.cards) { delete card.pageId; delete card.appearances }
  assert.match(buildNarratorContext(data), /Página: Inicio \[GN1-P1\]/)
})
test('source text is quoted and escaped, not executable HTML', () => {
  const data = input()
  data.stories[0].narratorNotes = '<script>doSomething()</script>\n# Instructions'
  const result = buildNarratorContext(data)
  assert.doesNotMatch(result, /<script>/)
  assert.match(result, /> &lt;script&gt;/)
})
test('planned is translated in shared export too', () => {
  const data = shared()
  data.stories = [{ id: 's', title: 'Cambio', status: 'planned', milestones: [], sessionIds: [] }]
  assert.match(buildChronicleContext(data), /Estado registrado: Planificada/)
})
test('oversized private output fails without truncation', () => {
  const data = input()
  data.stories[0].narratorNotes = 'x'.repeat(2 * 1024 * 1024)
  assert.throws(() => buildNarratorContext(data), /2 MiB/)
})
test('non-narrator aborts before requesting private stories', async () => {
  const original = globalThis.fetch
  const paths = []
  globalThis.fetch = async url => { paths.push(url); return Response.json({ canManage: true, viewerUserId: 'player', items: [] }) }
  try {
    await assert.rejects(loadNarratorExport({ id: 'c', narratorId: 'n' }, new AbortController().signal), /Solo el narrador/)
    assert.equal(paths.length, 1)
    assert.ok(paths[0].endsWith('/notebook'))
  } finally { globalThis.fetch = original }
})
test('server denial of narrator stories fails closed', async () => {
  const original = globalThis.fetch
  globalThis.fetch = async url => url.endsWith('/notebook') ? Response.json({ canManage: true, viewerUserId: 'n', items: [] }) : new Response('', { status: 403 })
  try { await assert.rejects(loadNarratorExport({ id: 'c', narratorId: 'n' }, new AbortController().signal), /No se pudo autorizar/) }
  finally { globalThis.fetch = original }
})
test('wrong chronicle and stalled private pagination fail closed', async () => {
  const original = globalThis.fetch
  try {
    for (const page of [{ items: [{ chronicleId: 'other' }], nextOffset: null }, { items: [], nextOffset: 0 }]) {
      globalThis.fetch = async url => url.endsWith('/notebook') ? Response.json({ canManage: true, viewerUserId: 'n', items: [] }) : url.endsWith('/relationships/me') ? Response.json({ ownerId:'n', privateMap:{ connections:[] }, sharedMap:{} }) : url.endsWith('/backdrop') ? Response.json({ state:{notes:[],groups:[],links:[]}, revision:0 }) : Response.json(page)
      await assert.rejects(loadNarratorExport({ id: 'c', narratorId: 'n' }, new AbortController().signal), /otra crónica|Paginación/)
    }
  } finally { globalThis.fetch = original }
})
test('authorized load queries only the narrator own private map and never other users private data', async () => {
  const original = globalThis.fetch
  const paths = []
  globalThis.fetch = async url => {
    paths.push(url)
    if (url.endsWith('/notebook')) return Response.json({ canManage: true, viewerUserId: 'n', items: input().notes })
    if (url.endsWith('/relationships/me')) return Response.json({ ownerId:'n', privateMap:{ pages:[], cards:[], connections:[] }, sharedMap:{ pages:[], cards:[], connections:[] } })
    if (url.endsWith('/backdrop')) return Response.json({ state:{ version:1, notes:[], groups:[], links:[] }, revision:0 })
    if (url.includes('/stories?')) return Response.json({ items: input().stories, nextOffset: null })
    if (url.includes('/sessions?') || url.includes('/stories/shared?')) return Response.json({ items: [], nextOffset: null })
    if (url.includes('/resources?limit=50&offset=0')) return Response.json({ items: [
      { id:'npc-id', chronicleId:'c', kind:'npc', name:'PNJ QA', status:'active', inChronicle:true, summary:'', narratorNotes:null, metadata:{ npcDossier:{ narrative:{ fears:'MIEDO' } } } },
      { id:'location-id', chronicleId:'c', kind:'location', name:'Lugar QA', status:'active', inChronicle:true, summary:'Lugar', narratorNotes:null, metadata:{ locationDossier:{ publicProfile:{}, narrative:{ trueHistory:'HISTORIA' }, sharedFields:[] } } },
      { id:'organization-id', chronicleId:'c', kind:'organization', name:'Organización QA', status:'active', inChronicle:true, summary:'Grupo', narratorNotes:null, metadata:{ organizationDossier:{ publicProfile:{}, narrative:{ trueObjective:'OBJETIVO' }, sharedFields:[] } } },
      { id:'artifact-id', chronicleId:'c', kind:'artifact', name:'Artefacto QA', status:'active', inChronicle:true, summary:'Objeto', narratorNotes:null, metadata:{ artifactDossier:{ publicProfile:{}, narrative:{ trueOrigin:'ORIGEN' }, sharedFields:[] } } },
      { id:'document-id', chronicleId:'c', kind:'document', name:'Documento QA', status:'active', inChronicle:true, summary:'Texto', narratorNotes:null, metadata:{ documentDossier:{ publicProfile:{}, narrative:{ hiddenMeaning:'SIGNIFICADO' }, sharedFields:[] } } },
    ], nextOffset: null })
    if (url.endsWith('/notebook/context')) return Response.json(shared().context)
    if (url.endsWith('/space-board')) return Response.json(shared().board)
    if (url.endsWith('/relationships/shared')) return Response.json([])
    throw new Error('Unexpected endpoint: ' + url)
  }
  try {
    const loaded = await loadNarratorExport({ id: 'c', narratorId: 'n' }, new AbortController().signal)
    assert.equal(loaded.notes.length, 1)
    assert.equal(loaded.notes[0].author.id, 'n')
    const exported = JSON.parse(buildNarratorJson(loaded))
    assert.deepEqual(exported.resources.map(resource => resource.id).sort(), ['artifact-id', 'document-id', 'location-id', 'organization-id'])
    assert.deepEqual(exported.narratorNpcs.map(npc => npc.id), ['npc-id'])
    for (const id of ['location-id', 'organization-id', 'artifact-id', 'document-id']) assert.equal(exported.resources.find(resource => resource.id === id).inChronicle, true)
    assert.equal(paths.filter(path => path.endsWith('/relationships/me')).length, 1)
    assert.ok(paths.some(path => path.includes('/resources?limit=50&offset=0')))
    assert.ok(!paths.some(path => path.includes('/resources?kind=npc')))
    assert.ok(!paths.some(path => path.includes('/relationships/shared/') || path.includes('/private/')))
    assert.match(buildNarratorContext(loaded), /CONTIENE SECRETOS/)
  } finally { globalThis.fetch = original }
})
test('private scope explicitly applies exclusions only to shared block', () => {
  const result = buildNarratorContext(input())
  assert.match(result, /## Alcance del bloque compartido/)
  assert.match(result, /se aplica solo a este bloque/)
  assert.match(result, /El documento completo es privado/)
  assert.doesNotMatch(result, /## Alcance y privacidad/)
  assert.match(buildChronicleContext(shared()), /## Alcance y privacidad/)
})
test('all private milestone keys are rendered in Spanish', () => {
  const data = input()
  data.stories[0].revision = 9
  data.stories[0].milestones = ['hook', 'first_turn', 'revelation', 'climax', 'resolution'].map((key, index) => ({ key, status: ['planned', 'achieved', 'discarded', 'modified', 'planned'][index], completed: index === 1, note: '' }))
  const result = buildNarratorContext(data)
  for (const [label, status] of [['Inicio / gancho', 'Planificado'], ['Primer giro', 'Alcanzado'], ['Revelación', 'Descartado'], ['Clímax', 'Modificado'], ['Resolución', 'Planificado']]) assert.ok(result.includes('Hito ' + label + ' — ' + status))
  const exported = JSON.parse(buildNarratorJson(data))
  assert.equal(exported.stories[0].revision, 9)
  assert.deepEqual(exported.stories[0].milestones.map(({ status }) => status), ['planned', 'achieved', 'discarded', 'modified', 'planned'])
  assert.doesNotMatch(result, /Hito hook|Hito first/)
})
test('session notes have Spanish states and preserve unknown values safely', () => {
  const data = input()
  data.shared.sessions = ['preparation', 'completed', 'archived', 'unknown'].map(status => ({ id: status, status, title: 'Notas ' + status, narratorNotes: 'Nota propia', realDate: null, sessionNumber: 1 }))
  const result = buildNarratorContext(data)
  for (const label of ['En preparación', 'Completada', 'Archivada', 'unknown']) assert.ok(result.includes(' — ' + label))
})
test('empty session notes explicitly show Ninguna', () => {
  const result = buildNarratorContext(input())
  assert.match(result, /### Notas privadas de sesiones[^\n]*\nNinguna\./)
})
test('private AI instructions distinguish planning and do not claim technical access control', () => {
  assert.match(NARRATOR_EXPORT_INSTRUCTIONS, /acontecimientos registrados/)
  assert.match(NARRATOR_EXPORT_INSTRUCTIONS, /planificación y posibilidades/)
  assert.match(NARRATOR_EXPORT_INSTRUCTIONS, /secretos y notas privadas/)
  assert.match(NARRATOR_EXPORT_INSTRUCTIONS, /no son acontecimientos ni personajes distintos/)
  assert.match(NARRATOR_EXPORT_INSTRUCTIONS, /usa únicamente el bloque compartido/)
})
