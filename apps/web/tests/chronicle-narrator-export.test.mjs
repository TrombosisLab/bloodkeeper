import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildNarratorContext, buildNarratorJson, buildNarratorSharedContext, filterNarratorExportSources, NARRATOR_EXPORT_INSTRUCTIONS } from '../src/features/chronicles/domain/chronicle-narrator-export.ts'
import { buildChronicleContext, safeExportText } from '../src/features/chronicles/domain/chronicle-context-export.ts'
import { loadNarratorExport, loadNarratorPlayerMechanics } from '../src/features/chronicles/infrastructure/chronicle-narrator-export.api.ts'
import { initialCharacterDraft } from '../src/features/character-creation/data/initial-character-draft.ts'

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

function activePlayerCharacter(overrides = {}) {
  const now = '2026-12-02T12:00:00.000Z'
  return {
    characterId:'player-character-id', ownerId:'private-owner-id', chronicleId:'c', status:'active', nature:'vampire', revision:3, createdAt:now, updatedAt:now,
    identity:{name:'Iria',concept:'NO_EXPORTAR_CONCEPTO',predatorTypeKey:'sandman',ambition:'Proteger el barrio',clanKey:'brujah',sire:'NO_EXPORTAR_SIRE',desire:'Encontrar respuestas',generation:10,ageCategory:'neonate'},
    creation:{schemaVersion:1,currentStep:'identity',creationMode:'standard',skillDistributionMethod:'balanced',predatorTypeChoices:{},updatedAt:now},
    attributes:{...initialCharacterDraft.attributes,strength:4}, blood:{bloodPotency:2,hunger:3},
    damage:{health:{superficial:1,aggravated:0},willpower:{superficial:0,aggravated:1}},
    skills:{...initialCharacterDraft.skills,brawl:3}, skillSpecialties:[{id:'private-specialty-id',skillKey:'brawl',name:'Boxeo',origin:'creation'}],
    disciplines:[{disciplineKey:'potence',rating:2,powerKeys:['lethal-body'],origin:'creation'}],
    bloodSorceryRituals:{ritualKeys:['ward-against-spirits']}, oblivionCeremonies:{ceremonyKeys:['shadow-cast']}, thinBloodAlchemy:{rating:0,method:null,formulaKeys:[]}, thinBloodTraits:[],
    advantages:{selections:[{selectionId:'private-selection-id',definitionKey:'resources',category:'background',rating:2,origin:'creation',parentSelectionId:null,details:{kind:'resources',source:'NO_EXPORTAR_DETALLE'}}]},
    humanity:{value:6,stains:1,convictions:[{convictionId:'private-conviction-id',text:'No abandonar a quien necesita ayuda',touchstoneId:'private-touchstone-id'}],touchstones:[{touchstoneId:'private-touchstone-id',name:'Mar',relationship:'Amiga de la infancia'}]},
    ...overrides,
  }
}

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
test('JSON 1.6 conserva sesión vinculada, estado y progressNotes por historia', () => {
  const data = input()
  data.stories[0].sessions = [{ id:'session-story-id', sessionNumber:8, title:'El archivo', realDate:null, status:'completed', progressNotes:'La historia descubre el vínculo.' }]
  const json = JSON.parse(buildNarratorJson(data))
  assert.equal(json.schemaVersion, '1.9.0')
  assert.deepEqual(json.stories[0].sessions, [{ id:'session-story-id', sessionNumber:8, title:'El archivo', realDate:null, status:'completed', progressNotes:'La historia descubre el vínculo.' }])
  assert.deepEqual(json.stories[0].sessionIds, ['session-story-id'])
})
test('la exportación privada incluye capacidades mecánicas de PNJ y excluye claves no válidas', () => {
  const data = input()
  data.narratorNpcs = [{ id:'npc-mechanics-id', chronicleId:'c', kind:'npc', name:'Guardia', metadata:{ npcDossier:{
    alias:'El Vigía', clan:'Nosferatu', generation:'8.ª', faction:'Círculo del puerto', influence:8, resources:10,
    attributes:{ Fuerza:9, Destreza:3, Resistencia:0, Intrusa:5 }, skills:{ Pelea:4, Sigilo:10, Latrocinio:8, Persuasión:9, Callejeo:0, Academicismo:7, Consciencia:9, Finanzas:8, Hackear:5 },
    traits:['Olfato agudo'], disciplines:['Ofuscación'], disciplineDetails:[{ name:'Ofuscación', rating:10, powers:['Manto de sombras'] }, { name:'Inválida', rating:11, powers:['Ignorar límites'] }],
    narrative:{ currentPlan:'Vigila el muelle' }, playerVisible:[], unexpectedSecret:'NO_EXPORTAR',
  } } }]
  const json = JSON.parse(buildNarratorJson(data))
  const npc = json.narratorNpcs[0]
  assert.equal(json.schemaVersion, '1.9.0')
  assert.equal(npc.identity.clan, 'Nosferatu')
  assert.equal(npc.capabilities.influence, 8)
  assert.equal(npc.capabilities.resources, 10)
  assert.deepEqual(npc.capabilities.attributes, { Fuerza:9, Destreza:3, Resistencia:0 })
  assert.deepEqual(npc.capabilities.skills, { Pelea:4, Sigilo:10, Latrocinio:8, Persuasión:9, Callejeo:0, Academicismo:7, Consciencia:9, Finanzas:8 })
  assert.deepEqual(npc.capabilities.disciplineDetails, [{ name:'Ofuscación', rating:10, powers:['Manto de sombras'] }])
  assert.equal(npc.narrative.currentPlan, 'Vigila el muelle')
  assert.ok(!JSON.stringify(json).includes('NO_EXPORTAR'))
  const markdown = buildNarratorContext(data)
  assert.match(markdown, /Capacidades mecánicas de PNJ/)
  assert.match(markdown, /Fuerza: 9\/10/)
  assert.match(markdown, /Ofuscación 10\/10 — Manto de sombras/)
  assert.ok(!buildChronicleContext(data.shared).includes('Nosferatu'))
  assert.ok(!buildChronicleContext(data.shared).includes('Manto de sombras'))
})
test('la opción de exportación omite mecánicas de PNJ sin eliminar su narrativa', () => {
  const data = input()
  data.narratorNpcs = [{ id:'npc-mechanics-id', chronicleId:'c', kind:'npc', name:'Guardia', metadata:{ npcDossier:{ attributes:{ Fuerza:4 }, narrative:{ currentPlan:'Vigila el muelle' } } } }]
  const json = JSON.parse(buildNarratorJson(data, '2026-11-30T00:00:00.000Z', { includeNpcMechanics:false }))
  const markdown = buildNarratorContext(data, '2026-11-30T00:00:00.000Z', { includeNpcMechanics:false })
  assert.equal(json.narratorNpcs[0].identity, undefined)
  assert.equal(json.narratorNpcs[0].capabilities, undefined)
  assert.equal(json.narratorNpcs[0].narrative.currentPlan, 'Vigila el muelle')
  assert.doesNotMatch(markdown, /Capacidades mecánicas de PNJ|Fuerza: 4\/5/)
})
test('las capacidades mecánicas de PJ son opt-in, allowlist privada y nunca pasan al archivo compartible', () => {
  const data = input()
  data.playerCharacters = [{
    id:'player-character-id', ownerId:'private-owner-id', name:'Iria', concept:'NO_EXPORTAR_CONCEPTO', nature:'vampire',
    identity:{clanKey:'brujah',generation:10,predatorTypeKey:'sandman',ambition:'Proteger el barrio',desire:'Encontrar respuestas',sire:'NO_EXPORTAR_SIRE'},
    attributes:{strength:4,invalidAttribute:5}, skills:{brawl:3,invalidSkill:5}, skillSpecialties:[{id:'secret-specialty-id',skillKey:'brawl',name:'Boxeo'}],
    blood:{bloodPotency:2,hunger:3,resonance:{resonanceKey:'animal'},dyscrasia:{key:'test'}}, damage:{health:{superficial:1,aggravated:0},willpower:{superficial:0,aggravated:1}},
    disciplines:[{disciplineKey:'potence',rating:2,powerKeys:['lethal-body']}], bloodSorceryRituals:['ward-against-spirits'], oblivionCeremonies:['shadow-cast'],
    thinBloodAlchemy:null, thinBloodTraits:[], advantages:[{definitionKey:'resources',category:'background',rating:2,details:{secret:'NO_EXPORTAR_DETALLE'}}],
    humanity:{value:6,stains:1,convictions:[{text:'No abandonar a quien necesita ayuda',convictionId:'secret-conviction-id'}],touchstones:[{name:'Mar',relationship:'Amiga de la infancia',touchstoneId:'secret-touchstone-id'}]},
  }]
  const defaultJson = JSON.parse(buildNarratorJson(data))
  assert.equal(defaultJson.selection.playerMechanicsIncluded, false)
  assert.equal(defaultJson.playerCharacters, undefined)
  assert.doesNotMatch(buildNarratorContext(data), /Iria|player-character-id/)
  const options = { includePlayerMechanics:true }
  const json = JSON.parse(buildNarratorJson(data, '2026-12-02T12:00:00.000Z', options))
  const markdown = buildNarratorContext(data, '2026-12-02T12:00:00.000Z', options)
  const character = json.playerCharacters[0]
  assert.equal(json.schemaVersion, '1.9.0')
  assert.deepEqual(json.selection, { scope:'complete', includedStoryCount:1, totalStoryCount:1, includedSessionCount:0, totalSessionCount:0, relatedResourcesIncluded:true, npcMechanicsIncluded:true, playerMechanicsIncluded:true, playerCharacterCount:1 })
  assert.deepEqual(Object.keys(character).sort(), ['advantages','attributes','blood','bloodSorceryRituals','damage','disciplines','humanity','id','identity','name','nature','oblivionCeremonies','skillSpecialties','skills','thinBloodAlchemy','thinBloodTraits'].sort())
  assert.deepEqual(character.attributes, { strength:4 })
  assert.deepEqual(character.skills, { brawl:3 })
  assert.equal(character.advantages[0].details, undefined)
  assert.ok(!JSON.stringify(json).includes('private-owner-id'))
  assert.ok(!JSON.stringify(json).includes('NO_EXPORTAR'))
  assert.match(markdown, /Capacidades mecánicas de personajes jugadores/)
  assert.match(markdown, /potence 2\/5 — lethal-body/)
  assert.ok(!buildNarratorSharedContext(data).includes('player-character-id'))
  assert.ok(!buildNarratorSharedContext(data).includes('Iria'))
  assert.throws(() => buildNarratorJson({ ...data, playerCharacters:undefined }, '2026-12-02T12:00:00.000Z', options), /no se han consultado/)
})
test('la consulta opcional de PJ exige narrador y solo carga fichas activas asociadas a la crónica', async () => {
  const original = globalThis.fetch
  const calls = []
  const now = '2026-12-02T12:00:00.000Z'
  const active = activePlayerCharacter()
  const archived = activePlayerCharacter({ characterId:'archived-character-id', status:'archived' })
  const summary = character => ({ characterId:character.characterId, ownerId:character.ownerId, chronicleId:'c', status:character.status, name:character.identity.name, concept:character.identity.concept, updatedAt:now })
  globalThis.fetch = async (url, init) => {
    const path = String(url); calls.push({ path, init })
    if (path.includes('/characters?limit=50&offset=0')) return Response.json({ items:[summary(active),summary(archived)], nextOffset:null })
    if (path.endsWith('/characters/player-character-id')) return Response.json(active)
    throw new Error('Endpoint inesperado: ' + path)
  }
  try {
    await assert.rejects(loadNarratorPlayerMechanics({id:'c',narratorId:'n'}, 'player', new AbortController().signal), /Solo el narrador/)
    assert.equal(calls.length, 0)
    const result = await loadNarratorPlayerMechanics({id:'c',narratorId:'n'}, 'n', new AbortController().signal)
    assert.equal(result.length, 1)
    assert.equal(result[0].id, 'player-character-id')
    assert.equal(result[0].attributes.strength, 4)
    assert.equal(result[0].advantages[0].definitionKey, 'resources')
    assert.equal('ownerId' in result[0], false)
    assert.equal('revision' in result[0], false)
    assert.ok(!JSON.stringify(result).includes('NO_EXPORTAR'))
    assert.equal(calls.filter(call => call.path.includes('/characters')).length, 2)
    assert.ok(calls.every(call => call.init?.signal instanceof AbortSignal))
  } finally { globalThis.fetch = original }
})
test('export selection filters stories, sessions, workspaces, resources and dangling story links', () => {
  const data = input()
  const otherStoryId = 'other-story-id'
  const firstSessionId = 'included-session-id'
  const otherSessionId = 'excluded-session-id'
  const resourceId = 'excluded-resource-id'
  data.shared.sessions = [
    { id:firstSessionId, sessionNumber:1, title:'Sesión incluida', status:'completed', realDate:null },
    { id:otherSessionId, sessionNumber:2, title:'Sesión excluida', status:'completed', realDate:null },
  ]
  data.shared.stories = [{ id:'story-id', title:'Cambio', status:'active', sharedSummary:'Resumen compartido', milestones:[], startedAt:null, completedAt:null, updatedAt:'2026-01-01T00:00:00Z' }, { id:otherStoryId, title:'Historia excluida', status:'planned', sharedSummary:'NO_SHARED_EXCLUDED', milestones:[], startedAt:null, completedAt:null, updatedAt:'2026-01-01T00:00:00Z' }]
  data.stories = [
    { ...data.stories[0], sessions:[{ id:firstSessionId, title:'Sesión incluida' }, { id:otherSessionId, title:'Sesión excluida' }], narratorGuide:{ ...data.stories[0].narratorGuide, cards:[{ ...data.stories[0].narratorGuide.cards[0], resourceIds:[resourceId], storyLinks:[{ storyId:otherStoryId, label:'secreto' }] }] } },
    { id:otherStoryId, chronicleId:'c', title:'Historia excluida', type:'main_arc', status:'planned', milestones:[], reminders:[], sessions:[], events:[], characters:[], npcs:[], locations:[], narratorGuide:null },
  ]
  data.resources = [{ id:resourceId, name:'Recurso excluido', kind:'document', status:'active', inChronicle:true, summary:null, narratorNotes:null, metadata:{} }]
  data.sessionWorkspaces = [{ sessionId:firstSessionId, scenes:[] }, { sessionId:otherSessionId, scenes:[] }]
  const filtered = filterNarratorExportSources(data, { storyIds:new Set(['story-id']), sessionIds:new Set([firstSessionId]), includeRelatedResources:false })
  const json = JSON.parse(buildNarratorJson(filtered, '2026-11-30T00:00:00.000Z'))
  assert.deepEqual(filtered.shared.sessions.map(item => item.id), [firstSessionId])
  assert.deepEqual(filtered.sessionWorkspaces.map(item => item.sessionId), [firstSessionId])
  assert.equal(json.stories.length, 1)
  assert.deepEqual(json.selection, { scope:'filtered', includedStoryCount:1, totalStoryCount:2, includedSessionCount:1, totalSessionCount:2, relatedResourcesIncluded:false, npcMechanicsIncluded:true, playerMechanicsIncluded:false })
  assert.deepEqual(json.stories[0].sessionIds, [firstSessionId])
  assert.deepEqual(json.stories[0].guide.cards[0].resourceIds, [])
  assert.deepEqual(json.stories[0].guide.cards[0].storyLinks, [])
  assert.deepEqual(json.resources, [])
  assert.ok(!JSON.stringify(json).includes(otherStoryId))
  assert.ok(!JSON.stringify(json).includes(otherSessionId))
  assert.ok(!JSON.stringify(json).includes(resourceId))
})
test('filtered private export keeps scene references from selected session workspaces', () => {
  const data = input()
  const includedSessionId = 'included-session-id'
  const excludedSessionId = 'excluded-session-id'
  const includedSceneId = 'included-scene-id'
  const excludedSceneId = 'excluded-scene-id'
  data.shared.sessions = [
    { id:includedSessionId, revision:1, sessionNumber:1, title:'Sesión incluida' },
    { id:excludedSessionId, revision:1, sessionNumber:2, title:'Sesión excluida' },
  ]
  data.stories[0].sessions = [
    { id:includedSessionId, title:'Sesión incluida' },
    { id:excludedSessionId, title:'Sesión excluida' },
  ]
  data.stories[0].narratorGuide.cards[0].knowledge = { references: [
    { kind:'scene', id:includedSceneId },
    { kind:'scene', id:excludedSceneId },
    { kind:'session', id:includedSessionId },
    { kind:'session', id:excludedSessionId },
  ] }
  data.sessionWorkspaces = [
    { sessionId:includedSessionId, scenes:[{ id:includedSceneId, title:'Escena incluida' }] },
    { sessionId:excludedSessionId, scenes:[{ id:excludedSceneId, title:'Escena excluida' }] },
  ]

  const filtered = filterNarratorExportSources(data, {
    storyIds:new Set(['story-id']),
    sessionIds:new Set([includedSessionId]),
    includeRelatedResources:true,
  })
  const json = JSON.parse(buildNarratorJson(filtered, '2026-12-06T00:00:00.000Z'))
  const expectedReferences = [
    { kind:'scene', id:includedSceneId },
    { kind:'session', id:includedSessionId },
  ]

  assert.deepEqual(filtered.stories[0].narratorGuide.cards[0].knowledge.references, expectedReferences)
  assert.deepEqual(json.stories[0].guide.cards[0].knowledge.references, expectedReferences)
  assert.deepEqual(json.sessions.map(session => session.id), [includedSessionId])
  assert.deepEqual(json.sessions[0].scenes.map(scene => scene.id), [includedSceneId])
  assert.ok(!JSON.stringify(json).includes(excludedSceneId))
  assert.ok(!JSON.stringify(json).includes(excludedSessionId))
})
test('la exportación compartible se construye solo desde la proyección compartida', () => {
  const data = input()
  data.stories[0].premise = 'PRIVATE_STORY_SECRET'
  data.stories[0].narrativeContext = { hiddenTruth:'PRIVATE_CONTEXT_SECRET', participants:[] }
  data.narratorNpcs = [{ id:'n', chronicleId:'c', kind:'npc', name:'PNJ', metadata:{ npcDossier:{ narrative:{ fears:'PRIVATE_NPC_SECRET' } } } }]
  data.notes[0].content = 'PRIVATE_NOTE_SECRET'
  data.shared.chronicle.description = 'PUBLIC_DESCRIPTION'
  const output = buildNarratorSharedContext(data, '2026-11-30T00:00:00.000Z')
  assert.ok(output.includes(safeExportText('PUBLIC_DESCRIPTION')))
  for (const secret of ['PRIVATE_STORY_SECRET','PRIVATE_CONTEXT_SECRET','PRIVATE_NPC_SECRET','PRIVATE_NOTE_SECRET']) assert.ok(!output.includes(secret))
  assert.match(output, /Solo contexto compartido/)
})
test('la interfaz ofrece filtros de texto y distingue el archivo compartible del privado', () => {
  const component = readFileSync(new URL('../src/features/chronicles/components/ChronicleNarratorExport.tsx', import.meta.url), 'utf8')
  assert.match(component, /Todas las historias/)
  assert.match(component, /Todas las sesiones/)
  assert.match(component, /Incluir fichas de recursos vinculados/)
  assert.match(component, /Incluir capacidades mecánicas de PNJ/)
  assert.match(component, /Incluir capacidades mecánicas de PJ activos/)
  assert.match(component, /buildNarratorSharedContext\(filteredSources\)/)
  assert.match(component, /Descargar compartible \.md/)
  assert.match(component, /Paquete visual privado \(sin estos filtros\)/)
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
  data.shared.sessions = [{ id:'session-db-id', revision:4, sessionNumber:1, title:'La noche', realDate:null, status:'preparation', summary:null, objective:null, plannedSummary:null, narratorNotes:null, narrativeContext:{ openingHook:'GANCHO_PRIVADO' } }]
  data.sessionWorkspaces = [{ sessionId:'session-db-id', scenes:[{ id:'scene-db-id', title:'Escena sintética', status:'pending', purpose:'PENDIENTE_PRIVADO', narrativeContext:{ readAloud:'Texto sintético para leer.', activationCondition:'Al regresar' } }] }]
  data.backdrop = { version:1, groups:[], links:[], notes:[{ id:'move-db-id', title:'La policía avanza', status:'idea', time:'future', knownBy:'Narrador', text:'', references:[], worldMove:{ actor:null, objective:'Objetivo', motivation:'Motivo', plannedAction:'Acción', activationCondition:'Condición', trigger:'Mañana', potentialConsequences:'Riesgo', status:'planned', clock:{label:'Alerta',current:1,total:4} } }] }
  data.backdropRevision = 7
  data.privateRelationships = { ownerId:'n', privateMap:{ cards:[], connections:[{ id:'edge-db-id', from:'a', to:'b', direction:'forward', relationType:'alliance', label:'', narrative:{ origin:'favor antiguo', trustLevel:2 } }] } }
  const json = JSON.parse(buildNarratorJson(data, '2026-11-30T00:00:00.000Z'))
  assert.equal(json.schemaVersion, '1.9.0')
  assert.equal(json.sessions[0].revision, 4)
  assert.equal(json.sessions[0].narrativeContext.openingHook, 'GANCHO_PRIVADO')
  assert.equal(json.sessions[0].scenes[0].status, 'pending')
  assert.equal(json.sessions[0].scenes[0].narrativeContext.readAloud, 'Texto sintético para leer.')
  assert.equal(json.worldMoves[0].status, 'idea')
  assert.equal(json.worldMoves[0].worldMove.status, 'planned')
  assert.equal(json.worldMoves[0].revision, 7)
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
test('knowledge cards export structured actor references and retain legacy free text', () => {
  const data = input()
  data.stories[0].npcs = [{ id:'npc-knowledge-id', name:'Elena Ferrer' }]
  data.stories[0].characters = [{ id:'character-knowledge-id' }]
  data.stories[0].narratorGuide.cards[0].knowledge = {
    classification:'hypothesis',
    whoKnows:'La coterie sospecha algo',
    knownBy:[
      { kind:'npc', id:'npc-knowledge-id', state:'misled' },
      { kind:'character', id:'character-knowledge-id', state:'suspects' },
    ],
  }
  const json = JSON.parse(buildNarratorJson(data))
  assert.deepEqual(json.stories[0].guide.cards[0].knowledge.knownBy, data.stories[0].narratorGuide.cards[0].knowledge.knownBy)
  const markdown = buildNarratorContext(data)
  assert.match(markdown, /PNJ Elena Ferrer \(npc-knowledge-id\): está desinformado/)
  assert.match(markdown, /personaje character-knowledge-id \(character-knowledge-id\): lo sospecha/)
  assert.match(markdown, /La coterie sospecha algo/)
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
      globalThis.fetch = async url => url.includes('/events?') ? Response.json({ items: [], nextOffset: null }) : url.endsWith('/notebook') ? Response.json({ canManage: true, viewerUserId: 'n', items: [] }) : url.endsWith('/relationships/me') ? Response.json({ ownerId:'n', privateMap:{ connections:[] }, sharedMap:{} }) : url.endsWith('/backdrop') ? Response.json({ state:{notes:[],groups:[],links:[]}, revision:0 }) : Response.json(page)
      await assert.rejects(loadNarratorExport({ id: 'c', narratorId: 'n' }, new AbortController().signal), /otra crónica|Paginación/)
    }
  } finally { globalThis.fetch = original }
})
test('authorized load queries only the narrator own private map and never other users private data', async () => {
  const original = globalThis.fetch
  const paths = []
  const eventId = '123e4567-e89b-42d3-a456-426614174000'
  const eventRow = {
    id: eventId, chronicleId: 'c', title: 'Acontecimiento sintético', description: 'Hecho ficticio',
    narratorNotes: 'SECRETO_DE_NARRADOR', narrativeTimeLabel: 'Noche de prueba', realDate: null,
    timelineOrder: 0, timelineRevision: 4, revision: 3, visibility: 'narrator_only',
    audienceUserIds: [], status: 'active', createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z',
  }
  const eventRelations = {
    characterIds: [], npcIds: [], locationIds: [], resourceIds: ['123e4567-e89b-42d3-a456-426614174001'],
    organizationIds: [], artifactIds: [], documentIds: [], otherResourceIds: [], storyIds: ['123e4567-e89b-42d3-a456-426614174002'],
    sessionIds: ['123e4567-e89b-42d3-a456-426614174003'], sceneIds: ['123e4567-e89b-42d3-a456-426614174004'], revision: 3,
  }
  globalThis.fetch = async url => {
    paths.push(url)
    if (url === '/api/history') return Response.json({ canManage: true, availableChronicles: [], items: [] })
    if (url.includes('/events?')) return Response.json({ items: [eventRow], nextOffset: null })
    if (url.endsWith(`/events/${eventId}/relations/complete`)) return Response.json(eventRelations)
    if (url.endsWith('/notebook')) return Response.json({ canManage: true, viewerUserId: 'n', items: input().notes })
    if (url.endsWith('/temporary-resource-slots')) return Response.json({ items: [{ id: 'temporary-slot-id', kind: 'npc', label: 'PNJ reutilizable', instances: [{ id: 'temporary-instance-id', state: 'RELEASED', startedAt: '2026-12-01T10:00:00.000Z', releasedAt: '2026-12-01T11:00:00.000Z', resource: { id: 'npc-id', name: 'PNJ QA', summary: 'Testigo', narratorNotes: 'Nota privada de ciclo temporal', metadata: { npcDossier: { narrative: { fears: 'MIEDO' } } }, bindings: [{ visibility: 'narrator_only', audiences: [] }] } }] }] })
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
    if (url.startsWith('/api/library/resources/catalog?')) {
      const requestUrl = new URL(url, 'http://bloodkeeper.test')
      const status = requestUrl.searchParams.get('status')
      const offset = Number(requestUrl.searchParams.get('offset'))
      const catalogRow = (id, name, kind, rowStatus) => ({ id, name, kind, status: rowStatus, summary: `${name} summary`, createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-02T10:00:00.000Z' })
      if (status === 'active' && offset === 0) return Response.json({ items: [catalogRow('npc-id', 'PNJ QA', 'npc', 'active'), ...Array.from({ length: 99 }, (_, index) => catalogRow(`extra-${index}`, `Recurso ${index}`, 'artifact', 'active'))], nextOffset: 100 })
      if (status === 'active' && offset === 100) return Response.json({ items: [catalogRow('unlinked-id', 'PNJ sin vínculo', 'npc', 'active')], nextOffset: null })
      if (status === 'archived' && offset === 0) return Response.json({ items: [catalogRow('archived-id', 'Recurso archivado', 'document', 'archived')], nextOffset: null })
      throw new Error('Unexpected resource catalog page')
    }
    throw new Error('Unexpected endpoint: ' + url)
  }
  try {
    const loaded = await loadNarratorExport({ id: 'c', narratorId: 'n' }, new AbortController().signal)
    assert.equal(loaded.notes.length, 1)
    assert.equal(loaded.notes[0].author.id, 'n')
    const exported = JSON.parse(buildNarratorJson(loaded))
    assert.equal(loaded.resourceCatalog.length, 102)
    assert.equal(loaded.resourceCatalog.find(item => item.id === 'npc-id').linkedToCurrentChronicle, true)
    assert.equal(loaded.resourceCatalog.find(item => item.id === 'unlinked-id').linkedToCurrentChronicle, false)
    assert.equal(loaded.resourceCatalog.find(item => item.id === 'archived-id').status, 'archived')
    assert.equal(exported.resourceCatalog.length, 102)
    assert.equal(exported.resourceCatalog.find(item => item.id === 'unlinked-id').linkedToCurrentChronicle, false)
    assert.equal(exported.resourceCatalog.find(item => item.id === 'npc-id').temporaryState, 'RELEASED')
    assert.equal(exported.temporaryResources[0].instances[0].resource.narratorNotes, 'Nota privada de ciclo temporal')
    assert.ok(!JSON.stringify(exported.resourceCatalog).includes('narratorNotes'))
    assert.ok(!JSON.stringify(exported.resourceCatalog).includes('metadata'))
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

test('AI export v1.4 includes safe NPC updates and the private library catalog', () => {
  const data = input()
  data.shared.sessions = [{ id: 'session-id', sessionNumber: 1, title: 'Preparación', status: 'preparation', revision: 6 }]
  data.sessionWorkspaces = [{ sessionId: 'session-id', scenes: [{ id: 'scene-id', title: 'Entrada', status: 'pending', revision: 3, resourceIds: ['npc-id'] }] }]
  data.resourceCatalog = [{ id: 'npc-id', kind: 'npc', name: 'María de los Santos', summary: 'Archivista', status: 'active', createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-03T10:00:00.000Z', linkedToCurrentChronicle: true, narratorNotes: 'NO_CATALOG_NOTES', metadata: { npcDossier: { narrative: { fears: 'NO_CATALOG_DOSSIER' } } } }]
  data.narratorNpcs = [{ id: 'npc-id', chronicleId: 'c', kind: 'npc', name: 'María de los Santos', summary: 'Archivista', narratorNotes: 'Sabe demasiado', updatedAt: '2026-12-03T10:00:00.000Z', metadata: { npcDossier: { alias: 'María', attributes: { resolve: 3 }, playerVisible: ['attributes'], narrative: { fears: 'Los incendios' }, inventedPrivateField: 'NO_EXPORTAR' } } }]
  data.backdrop = { version: 1, notes: [{ id: 'move-id', title: 'Cerrar el archivo', text: 'Una posibilidad', status: 'idea', time: 'future', knownBy: 'Narrador', x: 10, y: 10, groupId: null, references: [], worldMove: { actor: null, objective: 'Silenciar testigos', motivation: 'Proteger secretos', plannedAction: 'Enviar a un agente', activationCondition: '', trigger: '', potentialConsequences: '', status: 'proposed', clock: null } }], groups: [], links: [] }
  data.backdropRevision = 0
  data.privateRelationships = { ownerId: 'n', revision: 0, privateMap: { pages: [], cards: [{ id: 'relation-card-id', title: 'María', kind: 'npc', reference: { type: 'NPC', id: 'npc-id' } }], connections: [] }, sharedMap: { pages: [], cards: [], connections: [] } }
  const json = JSON.parse(buildNarratorJson(data))
  assert.equal(json.schemaVersion, '1.9.0')
  assert.deepEqual(json.resourceCatalog, [{ id: 'npc-id', kind: 'npc', name: 'María de los Santos', summary: 'Archivista', status: 'active', createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-03T10:00:00.000Z', linkedToCurrentChronicle: true }])
  assert.ok(!JSON.stringify(json.resourceCatalog).includes('NO_CATALOG'))
  assert.equal(json.narratorNpcs[0].updatedAt, data.narratorNpcs[0].updatedAt)
  assert.equal(json.narratorNpcs[0].summary, 'Archivista')
  assert.deepEqual(json.narratorNpcs[0].dossier, { alias: 'María', attributes: { resolve: 3 } })
  assert.equal(json.narratorNpcs[0].narrative.fears, 'Los incendios')
  assert.ok(!JSON.stringify(json.narratorNpcs[0]).includes('playerVisible'))
  assert.ok(!JSON.stringify(json.narratorNpcs[0]).includes('NO_EXPORTAR'))
  assert.equal(json.sessions[0].revision, 6)
  assert.deepEqual(json.sessions[0].scenes[0].resourceIds, ['npc-id'])
  assert.equal(json.worldMoveBoardRevision, 0)
  assert.equal(json.worldMoves[0].revision, 0)
  assert.equal(json.worldMoves[0].title, 'Cerrar el archivo')
  assert.equal(json.worldMoves[0].worldMove.status, 'proposed')
  assert.equal(json.privateRelationships.revision, 0)
  assert.equal(json.privateRelationships.cards[0].id, 'relation-card-id')
})

test('JSON 1.7 conserva el ciclo de vida temporal y marca sus identidades en el catálogo', () => {
  const data = input()
  data.resourceCatalog = [{ id: 'temporary-resource-id', kind: 'npc', name: 'Púa', summary: 'Testigo', status: 'active', createdAt: '2026-12-09T10:00:00.000Z', updatedAt: '2026-12-09T10:05:00.000Z', linkedToCurrentChronicle: true }]
  data.temporaryResources = [{ id: 'temporary-slot-id', kind: 'npc', label: 'Testigos temporales', instances: [{ id: 'temporary-instance-id', state: 'RELEASED', startedAt: '2026-12-08T10:00:00.000Z', releasedAt: '2026-12-08T12:00:00.000Z', resource: { id: 'temporary-resource-id', name: 'Púa', summary: 'Testigo', narratorNotes: 'No mostrar a jugadores', metadata: { npcDossier: { skills: { stealth: 2 } } }, bindings: [{ visibility: 'narrator_only', audiences: [] }] } }] }]
  const json = JSON.parse(buildNarratorJson(data))
  assert.equal(json.schemaVersion, '1.9.0')
  assert.deepEqual(json.temporaryResources[0].instances[0], { id: 'temporary-instance-id', state: 'RELEASED', startedAt: '2026-12-08T10:00:00.000Z', releasedAt: '2026-12-08T12:00:00.000Z', promotedAt: null, resource: { id: 'temporary-resource-id', name: 'Púa', summary: 'Testigo', narratorNotes: 'No mostrar a jugadores', metadata: { npcDossier: { skills: { stealth: 2 } } }, bindings: [{ visibility: 'narrator_only', audienceUserIds: [] }] } })
  assert.equal(json.resourceCatalog[0].temporarySlotId, 'temporary-slot-id')
  assert.equal(json.resourceCatalog[0].temporaryState, 'RELEASED')
})

test('a story-related NPC exports with legacy backdrop state missing notes', async () => {
  const original = globalThis.fetch
  const story = input().stories[0]
  const legacyStory = { ...story, id: 'legacy-story-id', title: 'Formato antiguo', narratorGuide: {}, sessions: undefined }
  story.narratorGuide.cards[0].resourceIds = ['related-npc-id']
  globalThis.fetch = async url => {
    if (url === '/api/history') return Response.json({ canManage: true, availableChronicles: [], items: [] })
    if (url.includes('/events?')) return Response.json({ items: [], nextOffset: null })
    if (url.endsWith('/notebook')) return Response.json({ canManage: true, viewerUserId: 'n', items: [] })
    if (url.endsWith('/temporary-resource-slots')) return Response.json({ items: [] })
    if (url.endsWith('/relationships/me')) return Response.json({ ownerId: 'n', revision: 0, privateMap: { pages: [], cards: [], connections: [] }, sharedMap: { pages: [], cards: [], connections: [] } })
    if (url.endsWith('/backdrop')) return Response.json({ revision: 0, state: { version: 1, groups: [], links: [] } })
    if (url.includes('/sessions?limit=50&offset=0')) return Response.json({ items: [], nextOffset: null })
    if (url.includes('/stories/shared?')) return Response.json({ items: [story, legacyStory], nextOffset: null })
    if (url.includes('/stories?')) return Response.json({ items: [story, legacyStory], nextOffset: null })
    if (url.includes('/resources?limit=50&offset=0')) return Response.json({ items: [], nextOffset: null })
    if (url.endsWith('/notebook/context')) return Response.json(shared().context)
    if (url.endsWith('/space-board')) return Response.json(shared().board)
    if (url.endsWith('/relationships/shared')) return Response.json([])
    if (url.startsWith('/api/library/resources/catalog?')) return Response.json({ items: [], nextOffset: null })
    if (url.includes('/guide-resources/related-npc-id')) return Response.json({ id: 'related-npc-id', chronicleId: 'c', kind: 'NPC', name: 'María de los Santos', summary: 'Archivista', narratorNotes: 'Sabe dónde está el expediente', updatedAt: '2026-12-03T10:00:00.000Z', metadata: { npcDossier: { narrative: { fears: 'Los incendios' } } } })
    throw new Error('Unexpected endpoint: ' + url)
  }
  try {
    const loaded = await loadNarratorExport({ id: 'c', narratorId: 'n' }, new AbortController().signal)
    const exported = JSON.parse(buildNarratorJson(loaded))
    assert.doesNotThrow(() => buildNarratorContext(loaded))
    assert.deepEqual(exported.narratorNpcs.map(npc => npc.id), ['related-npc-id'])
    assert.equal(exported.narratorNpcs[0].name, 'María de los Santos')
    assert.equal(exported.narratorNpcs[0].updatedAt, '2026-12-03T10:00:00.000Z')
    assert.deepEqual(exported.resources, [])
  } finally { globalThis.fetch = original }
})

test('a missing related resource fails closed instead of silently generating a partial private export', () => {
  const loader = readFileSync(new URL('../src/features/chronicles/infrastructure/chronicle-narrator-export.api.ts', import.meta.url), 'utf8')
  assert.match(loader, /if \(!resource\) throw new Error\('Un recurso citado ya no está disponible/)
})
