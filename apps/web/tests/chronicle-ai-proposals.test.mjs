import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseProposalDocument } from '../src/features/chronicles/domain/chronicle-ai-proposals.mjs'
const proposalImportComponent = readFileSync(fileURLToPath(new URL('../src/features/chronicles/components/ChronicleAiProposalImport.tsx', import.meta.url)), 'utf8')

test('applied proposals show a success message instead of their now-stale preview warning', () => {
  assert.match(proposalImportComponent, /isApplied === 'done' \? 'Aplicada correctamente\./)
})
test('update_story_guide loads existing stories before validating its target', () => {
  const storyLoader = proposalImportComponent.match(/const needsStories = ([^\n]+)\n\s*const needsEvents/)
  assert.ok(storyLoader, 'story-loading condition should remain explicit')
  assert.match(storyLoader[1], /'update_story_guide'/)
})


const chronicleId = '00000000-0000-4000-8000-000000000001'
const sessionId = '00000000-0000-4000-8000-000000000003'
const storyId = '00000000-0000-4000-8000-000000000004'
const sceneId = '00000000-0000-4000-8000-000000000005'
const resourceId = '00000000-0000-4000-8000-000000000006'
const libraryLocationId = '00000000-0000-4000-8000-000000000009'
const base = { schema: 'bloodkeeper.ai-proposals', schemaVersion: '1.0.0', chronicleId,
  sourceExport: { schema: 'bloodkeeper.ai-narrative-context', schemaVersion: '1.0.0', generatedAt: '2026-11-30T12:00:00.000Z' }, proposals: [] }
const scene = { clientId: 'scene-1', operation: 'create_scene', target: null, expected: null,
  changes: [{ field: 'sessionId', value: sessionId }, { field: 'title', value: 'La cámara' }, { field: 'narrativeContext', value: { sensoryReferences: 'Olor a tierra mojada' } }] }
const milestone = { clientId: 'milestone-1', operation: 'update_story_milestone', target: { kind: 'story', id: storyId }, expected: { revision: 3 },
  changes: [{ field: 'milestone.key', value: 'revelation' }, { field: 'milestone.note', value: 'La verdad sale a la luz' }] }
const storyContextUpdate = { clientId: 'story-context-1', operation: 'update_story_context', target: { kind: 'story', id: storyId }, expected: { revision: 4, fields: [{ field: 'narrativeContext.hiddenTruth', value: 'La versión anterior' }] },
  changes: [{ field: 'narrativeContext.hiddenTruth', value: 'La verdad revisada' }] }
const storyParticipantUpdate = { clientId: 'story-participant-1', operation: 'update_story_participant', target: { kind: 'story', id: storyId }, expected: { revision: 4, fields: [{ field: 'participant.exists', value: true }, { field: 'participant.hiddenInterest', value: null }] },
  changes: [{ field: 'participant.id', value: resourceId }, { field: 'participant.kind', value: 'npc' }, { field: 'participant.hiddenInterest', value: 'Quiere proteger a su sire.' }] }
const sceneUpdate = { clientId: 'scene-update-1', operation: 'update_scene', target: { kind: 'scene', id: sceneId }, expected: { revision: 2, fields: [{ field: 'purpose', value: 'Interrogar al testigo' }, { field: 'narrativeContext.suggestedRolls', value: null }] },
  changes: [{ field: 'sessionId', value: sessionId }, { field: 'purpose', value: 'Negociar con el testigo' }, { field: 'narrativeContext.suggestedRolls', value: 'Perspicacia + Subterfugio' }] }
const sessionUpdate = { clientId: 'session-update-1', operation: 'update_session', target: { kind: 'session', id: sessionId }, expected: { revision: 3, fields: [{ field: 'objective', value: 'Investigar' }, { field: 'narrativeContext.plannedRevelations', value: null }] },
  changes: [{ field: 'objective', value: 'Interrogar al testigo' }, { field: 'narrativeContext.plannedRevelations', value: 'La carta es falsa' }] }
const worldMoveUpdate = { clientId: 'move-update-1', operation: 'update_world_move', target: { kind: 'world_move', id: resourceId }, expected: { revision: 7, fields: [{ field: 'worldMove.status', value: 'planned' }, { field: 'worldMove.clock', value: { label: 'Presión policial', current: 1, total: 4 } }] },
  changes: [{ field: 'worldMove.status', value: 'realized' }, { field: 'worldMove.clock', value: { label: 'Presión policial', current: 2, total: 4 } }] }
const npcMechanicsUpdate = { clientId: 'npc-mechanics-1', operation: 'update_npc_mechanics', target: { kind: 'npc', id: resourceId }, expected: { updatedAt: '2026-12-01T12:00:00.000Z', fields: [{ field: 'npcDossier.attributes', value: { Fuerza: 2 } }] },
  changes: [{ field: 'npcDossier.attributes', value: { Fuerza: 4 } }] }
const resourceLink = { clientId: 'link-1', operation: 'link_resources', target: { kind: 'scene', id: sceneId }, expected: null,
  changes: [{ field: 'sessionId', value: sessionId }, { field: 'resourceId', value: resourceId }, { field: 'resourceKind', value: 'npc' }] }
const worldMoveCreate = { clientId:'move-create-1', operation:'create_world_move', target:null, expected:{revision:0}, changes:[{field:'title',value:'La policía rastrea el refugio'},{field:'worldMove.objective',value:'Encontrar a la coterie'},{field:'worldMove.status',value:'proposed'}] }
const relationshipCreate = { clientId:'relationship-create-1', operation:'create_relationship', target:null, expected:{revision:0}, changes:[{field:'fromCardId',value:sceneId},{field:'toCardId',value:resourceId},{field:'relationType',value:'enemy'},{field:'direction',value:'forward'},{field:'narrative.reason',value:'Una deuda antigua'}] }
const knowledgeCreate = { clientId:'knowledge-create-1', operation:'create_knowledge_card', target:{kind:'story',id:storyId}, expected:{revision:4}, changes:[{field:'card.kind',value:'clue'},{field:'card.title',value:'La carta sellada'},{field:'knowledge.classification',value:'rumor'},{field:'knowledge.references',value:[{kind:'npc',id:resourceId}]}] }
const sessionLink = { clientId:'session-link-1', operation:'link_story_session', target:{kind:'story',id:storyId}, expected:{revision:4,fields:[{field:'sessionIds',value:[]}]}, changes:[{field:'sessionId',value:sessionId}] }
const sessionProgress = { clientId:'session-progress-1', operation:'update_story_session_progress', target:{kind:'story',id:storyId}, expected:{revision:4,fields:[{field:'sessionId',value:sessionId},{field:'progressNotes',value:null}]}, changes:[{field:'sessionId',value:sessionId},{field:'progressNotes',value:'La sesión terminó con una pista.'}] }
const storyStatus = { clientId:'story-status-1', operation:'update_story_status', target:{kind:'story',id:storyId}, expected:{revision:4,fields:[{field:'status',value:'planned'}]}, changes:[{field:'status',value:'active'}] }
const storyVisibility = { clientId:'story-visibility-1', operation:'update_story_visibility', target:{kind:'story',id:storyId}, expected:{revision:4,fields:[{field:'visibility',value:'narrator_only'},{field:'audienceUserIds',value:[]},{field:'sharedSummary',value:null}]}, changes:[{field:'visibility',value:'selected_players'},{field:'audienceUserIds',value:[resourceId]},{field:'sharedSummary',value:'La ciudad teme al príncipe.'}] }
const participantLink = { clientId:'participant-link-1', operation:'link_story_participant', target:{kind:'story',id:storyId}, expected:{revision:4,fields:[{field:'participant.linked',value:false}]}, changes:[{field:'participant.id',value:resourceId},{field:'participant.kind',value:'npc'}] }
const guideUpdate = { clientId:'guide-update-1', operation:'update_story_guide', target:{kind:'story',id:storyId}, expected:{revision:4}, changes:[{field:'guide.actions',value:[{type:'move_card',cardId:sceneId,expected:{x:10,y:20},x:30,y:40}]}] }

function parse(proposals = [scene]) { return parseProposalDocument(JSON.stringify({ ...base, proposals }), chronicleId) }

const temporarySlotId = '00000000-0000-4000-8000-000000000007'
const temporaryInstanceId = '00000000-0000-4000-8000-000000000008'
const temporarySlotCreate = { clientId: 'temp-slot-create', operation: 'create_temporary_resource_slot', target: null, expected: null,
  changes: [{ field: 'kind', value: 'npc' }, { field: 'label', value: 'TEMP — PNJ' }] }
const temporarySlotRename = { clientId: 'temp-slot-rename', operation: 'update_temporary_resource_slot', target: { kind: 'temporary_resource_slot', id: temporarySlotId }, expected: { fields: [{ field: 'slot.label', value: 'TEMP — PNJ' }] },
  changes: [{ field: 'label', value: 'TEMP — Testigo' }] }
const temporaryInstantiate = { clientId: 'temp-instance', operation: 'instantiate_temporary_resource', target: { kind: 'temporary_resource_slot', id: temporarySlotId }, expected: { fields: [{ field: 'slot.kind', value: 'npc' }, { field: 'slot.activeInstanceId', value: null }] },
  changes: [{ field: 'name', value: 'Irene QA' }, { field: 'metadata', value: { npcDossier: { attributes: { Astucia: 2 }, narrative: { currentDesire: 'Proteger el archivo' } } } }, { field: 'sessionIds', value: [sessionId] }, { field: 'sceneIds', value: [sceneId] }, { field: 'visibility', value: 'narrator_only' }] }
const temporaryAttach = { clientId: 'temp-attach', operation: 'attach_temporary_resource', target: { kind: 'temporary_resource_instance', id: temporaryInstanceId }, expected: { fields: [{ field: 'instance.state', value: 'IN_USE' }] },
  changes: [{ field: 'sessionIds', value: [sessionId] }, { field: 'sceneIds', value: [sceneId] }] }
const temporaryRelease = { clientId: 'temp-release', operation: 'release_temporary_resource', target: { kind: 'temporary_resource_instance', id: temporaryInstanceId }, expected: { fields: [{ field: 'instance.state', value: 'IN_USE' }] }, changes: [{ field: 'state', value: 'RELEASED' }] }
const temporaryPromote = { clientId: 'temp-promote', operation: 'promote_temporary_resource', target: { kind: 'temporary_resource_instance', id: temporaryInstanceId }, expected: { fields: [{ field: 'instance.state', value: 'IN_USE' }] }, changes: [{ field: 'state', value: 'PROMOTED' }] }
function parseTemporary(proposals, schemaVersion = '1.4.0') {
  return parseProposalDocument(JSON.stringify({ ...base, schemaVersion, proposals }), chronicleId)
}

test('temporary-resource lifecycle proposals require v1.4 and validate slot, identity, links, release and promotion', () => {
  for (const proposal of [temporarySlotCreate, temporarySlotRename, temporaryInstantiate, temporaryAttach, temporaryRelease, temporaryPromote]) {
    assert.equal(parseTemporary([proposal]).proposals[0].supported, true, proposal.operation)
  }
  assert.throws(() => parseTemporary([temporaryInstantiate], '1.3.0'), /1\.4\.0/)
  assert.throws(() => parseTemporary([{ ...temporaryInstantiate, expected: { fields: [{ field: 'slot.kind', value: 'npc' }, { field: 'slot.activeInstanceId', value: temporaryInstanceId }] } }]), /actualmente libre/)
  assert.throws(() => parseTemporary([{ ...temporaryInstantiate, changes: [...temporaryInstantiate.changes.filter(change => change.field !== 'visibility'), { field: 'audienceUserIds', value: [] }, { field: 'visibility', value: 'selected_players' }] }]), /selected_players/)
  assert.throws(() => parseTemporary([{ ...temporaryAttach, changes: [{ field: 'sceneIds', value: [sceneId, sceneId] }] }]), /UUID únicos/)
  assert.throws(() => parseTemporary([{ ...temporaryRelease, expected: { fields: [{ field: 'instance.state', value: 'RELEASED' }] } }]), /sigue|uso/)
  assert.equal(parse([scene]).proposals[0].supported, true, 'legacy 1.0 envelope remains supported')
})

test('publication proposals require v1.5, exact preconditions and a non-empty audience', () => {
  const document = { ...base, schemaVersion: '1.5.0', sourceExport: { ...base.sourceExport, schemaVersion: '1.8.0' }, proposals: [storyVisibility] }
  assert.equal(parseProposalDocument(JSON.stringify(document), chronicleId).proposals[0].supported, true)
  assert.throws(() => parse([storyVisibility]), /requiere propuestas 1.5.0/)
  assert.throws(() => parseProposalDocument(JSON.stringify({ ...document, proposals: [{ ...storyVisibility, changes: storyVisibility.changes.map(change => change.field === 'audienceUserIds' ? { ...change, value: [] } : change) }] }), chronicleId), /al menos un jugador/)
  assert.throws(() => parseProposalDocument(JSON.stringify({ ...document, proposals: [{ ...storyVisibility, expected: { ...storyVisibility.expected, fields: storyVisibility.expected.fields.slice(1) } }] }), chronicleId), /valor esperado/)
})

test('acepta las operaciones añadidas de historia y rechaza transiciones no canónicas', () => {
  for (const proposal of [sessionLink, sessionProgress, storyStatus]) assert.equal(parse([proposal]).proposals[0].supported, true)
  assert.throws(() => parse([{ ...storyStatus, changes:[{field:'status',value:'planned'}] }]), /transición/)
  assert.throws(() => parse([{ ...sessionProgress, expected:{revision:4,fields:[{field:'sessionId',value:sessionId}]} }]), /exactamente/)
  assert.throws(() => parse([{ ...sessionLink, expected:{revision:4,fields:[{field:'sessionIds',value:[sessionId]}]} }]), /vinculada/)
})
test('accepts a same-chronicle scene proposal as reviewable and supported', () => {
  const result = parse()
  assert.equal(result.proposals[0].supported, true)
  assert.equal(result.proposals[0].changes[1].value, 'La cámara')
})
test('accepts proposals based on narrator export schema 1.7.0 and keeps 1.6 compatibility', () => {
  const latest = { ...base, sourceExport: { ...base.sourceExport, schemaVersion: '1.7.0' }, proposals: [scene] }
  assert.equal(parseProposalDocument(JSON.stringify(latest), chronicleId).proposals[0].supported, true)
  const previous = { ...base, sourceExport: { ...base.sourceExport, schemaVersion: '1.6.0' }, proposals: [scene] }
  assert.equal(parseProposalDocument(JSON.stringify(previous), chronicleId).proposals[0].supported, true)
})
test('accepts proposals based on the additive narrator export schema 1.1.0', () => {
  const document = { ...base, sourceExport: { ...base.sourceExport, schemaVersion: '1.1.0' }, proposals: [scene] }
  assert.equal(parseProposalDocument(JSON.stringify(document), chronicleId).proposals[0].supported, true)
})
test('accepts proposals based on narrator export schema 1.2.0 with opt-in player mechanics', () => {
  const document = { ...base, sourceExport: { ...base.sourceExport, schemaVersion: '1.2.0' }, proposals: [scene] }
  assert.equal(parseProposalDocument(JSON.stringify(document), chronicleId).proposals[0].supported, true)
})
test('accepts additive narrator export schema 1.3.0 while retaining older contracts', () => {
  const document = { ...base, sourceExport: { ...base.sourceExport, schemaVersion: '1.3.0' }, proposals: [scene] }
  assert.equal(parseProposalDocument(JSON.stringify(document), chronicleId).proposals[0].supported, true)
  for (const schemaVersion of ['1.0.0','1.1.0','1.2.0']) assert.equal(parseProposalDocument(JSON.stringify({ ...base, sourceExport:{...base.sourceExport,schemaVersion}, proposals:[scene] }), chronicleId).proposals[0].supported, true)
})
test('accepts narrator export schema 1.4.0 with the global owner resource catalog', () => {
  const document = { ...base, sourceExport: { ...base.sourceExport, schemaVersion: '1.4.0' }, proposals: [scene] }
  assert.equal(parseProposalDocument(JSON.stringify(document), chronicleId).proposals[0].supported, true)
})
test('accepts a revision-bound story milestone proposal', () => {
  assert.equal(parse([milestone]).proposals[0].operation, 'update_story_milestone')
})
test('proposal format 1.1 enables atomic, revision-bound guide actions without deletion actions', () => {
  const document = { ...base, schemaVersion:'1.1.0', proposals:[guideUpdate] }
  assert.equal(parseProposalDocument(JSON.stringify(document), chronicleId).proposals[0].supported, true)
  assert.equal(parseProposalDocument(JSON.stringify({ ...document, schemaVersion: '1.4.0' }), chronicleId).proposals[0].supported, true, 'la actualización de guion sigue siendo compatible con la versión aditiva 1.4.0')
  assert.throws(() => parse([guideUpdate]), /requiere el formato.*1\.1\.0/)
  assert.throws(() => parseProposalDocument(JSON.stringify({ ...document, proposals:[{ ...guideUpdate, changes:[{field:'guide.actions',value:[{type:'delete_card',cardId:sceneId}]}] }] }), chronicleId), /no se permiten borrados/)
  assert.throws(() => parseProposalDocument(JSON.stringify({ ...document, proposals:[{ ...guideUpdate, changes:[{field:'guide.actions',value:[{type:'move_card',cardId:sceneId,expected:{x:1},x:2,y:3}]}] }] }), chronicleId), /exactamente cada campo/)
})
test('proposal format 1.2 safely removes one unchanged connection and closes a superseded card', () => {
  const actions = [
    { type: 'remove_connection', connectionId: resourceId, expected: { from: sceneId, to: sessionId, label: 'conduce a', color: 'rose' } },
    { type: 'update_card', cardId: sceneId, expected: { state: 'discovered', narratorNote: '' }, changes: { state: 'resolved', narratorNote: 'Rama superada por la alternativa.' } },
  ]
  const document = { ...base, schemaVersion: '1.2.0', proposals: [{ ...guideUpdate, changes: [{ field: 'guide.actions', value: actions }] }] }
  assert.equal(parseProposalDocument(JSON.stringify(document), chronicleId).proposals[0].supported, true)
  assert.throws(() => parseProposalDocument(JSON.stringify({ ...document, schemaVersion: '1.1.0' }), chronicleId), /remove_connection requiere.*1\.2\.0/)
  assert.throws(() => parseProposalDocument(JSON.stringify({ ...document, proposals: [{ ...guideUpdate, changes: [{ field: 'guide.actions', value: [{ type: 'update_card', cardId: sceneId, expected: { state: 'hidden' }, changes: { state: 'discovered' } }] }] }] }), chronicleId), /solo puede clasificar.*resuelta/)
  assert.throws(() => parseProposalDocument(JSON.stringify({ ...document, proposals: [{ ...guideUpdate, changes: [{ field: 'guide.actions', value: [{ type: 'update_card', cardId: sceneId, expected: { state: 'discovered' }, changes: { state: 'resolved' } }] }] }] }), chronicleId), /nota privada sobre la rama superada/)
  assert.throws(() => parseProposalDocument(JSON.stringify({ ...document, proposals: [{ ...guideUpdate, changes: [{ field: 'guide.actions', value: [{ type: 'remove_connection', connectionId: resourceId, expected: { from: sceneId, to: sessionId, label: 'conduce a' } }] }] }] }), chronicleId), /exactamente extremos, etiqueta y color/)
})
test('guide proposal preview names obsolete links and resolved branches without implying card deletion or discovery', () => {
  assert.match(proposalImportComponent, /Retirar conexión: «\$\{from\}» — \$\{edge\.label\} → «\$\{to\}»/)
  assert.match(proposalImportComponent, /Marcar rama como Resuelto:/)
  assert.match(proposalImportComponent, /No se borrarán tarjetas o páginas ni se descubrirán pistas/)
})
test('accepts revision-bound updates to existing private story context', () => {
  const result = parse([storyContextUpdate]).proposals[0]
  assert.equal(result.supported, true)
  assert.equal(result.changes[0].value, 'La verdad revisada')
})
test('rejects story-context updates without exact prior values or with shared fields', () => {
  assert.throws(() => parse([{ ...storyContextUpdate, expected: { revision: 4, fields: [] } }]), /Falta el valor esperado/)
  assert.throws(() => parse([{ ...storyContextUpdate, changes: [{ field: 'sharedSummary', value: 'Público' }] }]), /no permitidos/)
  assert.throws(() => parse([{ ...storyContextUpdate, expected: { revision: 4, fields: [...storyContextUpdate.expected.fields, { field: 'premise', value: null }] } }]), /exactamente/)
})
test('accepts revision-bound private participant perspectives and rejects incomplete or extra expectations', () => {
  const result = parse([storyParticipantUpdate]).proposals[0]
  assert.equal(result.supported, true)
  assert.throws(() => parse([{ ...storyParticipantUpdate, expected: { revision: 4, fields: [{ field: 'participant.hiddenInterest', value: null }] } }]), /participant.exists/)
  assert.throws(() => parse([{ ...storyParticipantUpdate, expected: { revision: 4, fields: [...storyParticipantUpdate.expected.fields, { field: 'participant.role', value: 'Aliado' }] } }]), /exactamente/)
  assert.throws(() => parse([{ ...storyParticipantUpdate, changes: storyParticipantUpdate.changes.map(change => change.field === 'participant.kind' ? { ...change, value: 'player' } : change) }]), /actor válido/)
  assert.throws(() => parse([{ ...storyParticipantUpdate, changes: [...storyParticipantUpdate.changes, { field: 'participant.isPublic', value: true }] }]), /no permitidos/)
})
test('accepts revision-bound edits to an existing scene including its operational status', () => {
  assert.equal(parse([sceneUpdate]).proposals[0].supported, true)
  assert.equal(parse([{...sceneUpdate, expected:{...sceneUpdate.expected, fields:[...sceneUpdate.expected.fields,{field:'completed',value:false}]}, changes:[...sceneUpdate.changes,{field:'completed',value:true}]}]).proposals[0].supported, true)
  assert.throws(() => parse([{ ...sceneUpdate, expected: { revision: 2, fields: [] } }]), /exactamente/)
  assert.throws(() => parse([{ ...sceneUpdate, expected: { ...sceneUpdate.expected, fields: [...sceneUpdate.expected.fields, { field: 'completed', value: false }] }, changes: [...sceneUpdate.changes, { field: 'completed', value: 'yes' }] }]), /debe ser booleano/)
  assert.throws(() => parse([{ ...sceneUpdate, expected: { revision: 2, fields: [...sceneUpdate.expected.fields, { field: 'title', value: 'T' }] } }]), /exactamente/)
})
test('accepts create operations for world moves and private relations with an empty-board revision', () => {
  assert.equal(parse([worldMoveCreate]).proposals[0].supported, true)
  assert.equal(parse([relationshipCreate]).proposals[0].supported, true)
  assert.throws(() => parse([{...relationshipCreate, changes:relationshipCreate.changes.map(item=>item.field==='fromCardId'?{...item,value:'not-a-uuid'}:item)}]), /dos tarjetas existentes/)
})
test('accepts knowledge-card creation and successive participant association proposals', () => {
  assert.equal(parse([knowledgeCreate]).proposals[0].supported, true)
  assert.equal(parse([participantLink]).proposals[0].supported, true)
  assert.throws(() => parse([{...participantLink,expected:{revision:4,fields:[{field:'participant.linked',value:true}]}}]), /confirmar que el actor todavía no está asociado/)
  assert.throws(() => parse([{...knowledgeCreate,changes:knowledgeCreate.changes.map(item=>item.field==='card.kind'?{...item,value:'npc'}:item)}]), /tipo pista o documento/)
})
test('accepts revision-bound session preparation edits and rejects public workflow fields', () => {
  assert.equal(parse([sessionUpdate]).proposals[0].supported, true)
  assert.throws(() => parse([{ ...sessionUpdate, expected: { ...sessionUpdate.expected, fields: [] } }]), /Falta el valor esperado/)
  assert.throws(() => parse([{ ...sessionUpdate, changes: [{ field: 'status', value: 'completed' }] }]), /no permitidos/)
  assert.throws(() => parse([{ ...sessionUpdate, expected: { ...sessionUpdate.expected, revision: undefined } }]), /revisión actual/)
})
test('accepts revision-bound world-move and manual clock edits without implicit progress', () => {
  assert.equal(parse([worldMoveUpdate]).proposals[0].supported, true)
  assert.throws(() => parse([{ ...worldMoveUpdate, changes: [{ field: 'worldMove.status', value: 'done' }] }]), /estado del movimiento/)
  assert.throws(() => parse([{ ...worldMoveUpdate, changes: [{ field: 'worldMove.clock', value: { label: 'Reloj', current: 5, total: 4 } }] }]), /avance del reloj/)
  assert.throws(() => parse([{ ...worldMoveUpdate, expected: { ...worldMoveUpdate.expected, fields: [] } }]), /valores esperados/)
})
test('accepts only revision-guarded mechanical NPC capability updates', () => {
  assert.equal(parse([npcMechanicsUpdate]).proposals[0].supported, true)
  assert.throws(() => parse([{ ...npcMechanicsUpdate, expected: { ...npcMechanicsUpdate.expected, updatedAt: undefined } }]), /updatedAt válido/)
  assert.throws(() => parse([{ ...npcMechanicsUpdate, changes: [{ field: 'npcDossier.narrative.hiddenInterests', value: 'secreto' }] }]), /campos no permitidos/)
  assert.throws(() => parse([{ ...npcMechanicsUpdate, changes: [{ field: 'npcDossier.attributes', value: { Hack: 5 } }] }]), /campos no permitidos/)
})
test('accepts explicit milestone states and rejects invalid or conflicting states', () => {
  for (const status of ['planned', 'achieved', 'discarded', 'modified']) {
    const proposal = { ...milestone, changes: [{ field: 'milestone.key', value: 'revelation' }, { field: 'milestone.status', value: status }] }
    assert.equal(parse([proposal]).proposals[0].supported, true)
  }
  assert.throws(() => parse([{ ...milestone, changes: [{ field: 'milestone.key', value: 'revelation' }, { field: 'milestone.status', value: 'discarded' }, { field: 'milestone.completed', value: true }] }]), /no ambos/)
  assert.throws(() => parse([{ ...milestone, changes: [{ field: 'milestone.key', value: 'revelation' }, { field: 'milestone.status', value: 'maybe' }] }]), /estado narrativo/)
})
test('accepts an existing-resource link scoped to a scene and session', () => {
  assert.equal(parse([resourceLink]).proposals[0].supported, true)
})
test('rejects a proposal addressed to another chronicle', () => {
  assert.throws(() => parseProposalDocument(JSON.stringify({ ...base, chronicleId: '00000000-0000-4000-8000-000000000099', proposals: [scene] }), chronicleId), /no pertenece/)
})
test('rejects unknown envelope keys and duplicate client ids', () => {
  assert.throws(() => parseProposalDocument(JSON.stringify({ ...base, injected: true, proposals: [scene] }), chronicleId), /campos no permitidos/)
  assert.throws(() => parse([scene, scene]), /clientId repetido/)
})
test('rejects malformed, oversized, empty and over-limit documents', () => {
  assert.throws(() => parseProposalDocument('{', chronicleId), /JSON válido/)
  assert.throws(() => parseProposalDocument(' '.repeat(1_048_577), chronicleId), /1 MiB/)
  assert.throws(() => parseProposalDocument(JSON.stringify({ ...base, proposals: [] }), chronicleId), /entre 1 y 50/)
  assert.throws(() => parse(Array.from({ length: 51 }, (_, i) => ({ ...scene, clientId: `s-${i}` }))), /entre 1 y 50/)
})
test('rejects invalid scene fields and unknown milestone keys', () => {
  assert.throws(() => parse([{ ...scene, changes: [...scene.changes, { field: 'completed', value: true }] }]), /cambios no permitidos/)
  assert.throws(() => parse([{ ...milestone, changes: [{ field: 'milestone.key', value: 'made_up' }, { field: 'milestone.completed', value: true }] }]), /hito indicado no existe/)
})
test('validates canonical NPC create/update proposals and keeps motivations private', () => {
  const create = { clientId: 'npc-create', operation: 'create_npc', target: null, expected: null,
    changes: [{ field: 'name', value: 'La testigo' }, { field: 'narrative.currentPlan', value: 'Ocultar la carta' }] }
  const update = { clientId: 'npc-update', operation: 'update_npc_motivation', target: { kind: 'npc', id: resourceId },
    expected: { updatedAt: '2026-12-01T12:00:00.000Z', fields: [{ field: 'narrative.currentPlan', value: null }] },
    changes: [{ field: 'narrative.currentPlan', value: 'Buscar a Lorna' }] }
  assert.equal(parse([create]).proposals[0].supported, true)
  assert.equal(parse([update]).proposals[0].supported, true)
  assert.throws(() => parse([{ ...create, changes: [...create.changes, { field: 'legacyNpc.attributes', value: {} }] }]), /no permitidos/)
  assert.throws(() => parse([{ ...update, expected: null }]), /valores actuales esperados/)
  assert.throws(() => parse([{ ...update, changes: [{ field: 'npcDossier', value: { alias: 'No' } }] }]), /solo se admite al crear/)
})

test('update_npc accepts existing dossier capabilities but never edits player-visible allowlists', () => {
  const proposal = { clientId: 'npc-dossier-update', operation: 'update_npc', target: { kind: 'npc', id: resourceId }, expected: { updatedAt: '2026-12-01T12:00:00.000Z', fields: [{ field: 'npcDossier.attributes', value: { Fuerza: 2 } }] },
    changes: [{ field: 'npcDossier.attributes', value: { Fuerza: 4 } }] }
  assert.equal(parse([proposal]).proposals[0].supported, true)
  assert.throws(() => parse([{ ...proposal, changes: [{ field: 'npcDossier.playerVisible', value: ['attributes'] }] }]), /dossier no permitidos/)
  assert.throws(() => parse([{ ...proposal, expected: { fields: proposal.expected.fields } }]), /expected.updatedAt válido/)
})

test('accepts complete narrator-only dossiers when creating every canonical resource kind', () => {
  const npc = { clientId: 'npc-full', operation: 'create_npc', target: null, expected: null, changes: [
    { field: 'name', value: 'Alba Varela' },
    { field: 'npcDossier', value: {
      alias: 'La Vigía', clan: 'Toreador', generation: '8.ª', influence: 3, resources: 2,
      traits: ['Observadora'], disciplines: ['Auspex'],
      disciplineDetails: [{ name: 'Auspex', rating: 2, powers: ['Sentir lo invisible'] }],
      attributes: { Fuerza: 2, Inteligencia: 4 }, skills: { Investigación: 3 },
      allies: ['Lorna'], rivals: ['Elías'], history: 'Llegó a la ciudad hace años.',
      narrative: { currentPlan: 'Vigilar el puerto' }, playerVisible: [],
    } },
  ] }
  const resources = [
    { kind: 'location', name: 'Almacén 37', summary: 'Un almacén portuario.', metadata: { parentLocationId: resourceId, locationDossier: { publicProfile: { knownHistory: 'Cerró hace años' }, narrative: { trueHistory: 'Fue un refugio', hiddenAreas: 'Sótano' }, sharedFields: [] } } },
    { kind: 'organization', name: 'Círculo de Sal', metadata: { organizationDossier: {
      publicProfile: { publicObjective: 'Proteger el barrio' },
      narrative: { trueObjective: 'Ocultar el cáliz', vulnerabilities: 'Desconfianza interna' },
      sharedFields: [],
    } } },
    { kind: 'artifact', name: 'Cáliz de plata', summary: 'Grabados en el borde.', metadata: { artifactDossier: { publicProfile: { knownAppearance: 'Plata ennegrecida' }, narrative: { trueOrigin: 'Un templo desaparecido', powers: 'Responde a sangre antigua' }, sharedFields: [] } } },
    { kind: 'document', name: 'Expediente 37', narratorNotes: 'No mostrar a jugadores.', metadata: { documentDossier: { publicProfile: { attributedAuthor: 'A. Ferrer' }, narrative: { trueAuthor: 'El custodio', hiddenMeaning: 'Cifrado en las fechas' }, sharedFields: [] } } },
  ].map((resource, index) => ({ clientId: `resource-${index}`, operation: 'create_resource', target: null, expected: null,
    changes: Object.entries(resource).map(([field, value]) => ({ field, value })) }))

  const result = parse([npc, ...resources])
  assert.equal(result.proposals.length, 5)
  assert.equal(result.proposals.every(item => item.supported), true)
})

test('rejects unknown structured fields and keeps organization sharing explicitly allowlisted', () => {
  const proposal = (kind, metadata) => ({ clientId: `${kind}-test`, operation: 'create_resource', target: null, expected: null,
    changes: [{ field: 'kind', value: kind }, { field: 'name', value: 'Recurso' }, { field: 'metadata', value: metadata }] })
  assert.throws(() => parse([proposal('organization', { organizationDossier: { narrative: { secret: 'x' } } })]), /campos no permitidos/)
  assert.throws(() => parse([proposal('organization', { organizationDossier: { sharedFields: ['trueObjective'] } })]), /sharedFields no es válido/)
  assert.throws(() => parse([proposal('artifact', { hiddenField: 'x' })]), /campos no permitidos/)
  assert.throws(() => parse([proposal('location', { parentLocationId: 'not-an-id' })]), /UUID válido/)
})

test('accepts typed location, artifact and document dossiers while keeping sharing opt-in', () => {
  const proposal = (kind, metadata) => ({ clientId: `${kind}-dossier`, operation: 'create_resource', target: null, expected: null,
    changes: [{ field: 'kind', value: kind }, { field: 'name', value: `Recurso ${kind}` }, { field: 'metadata', value: metadata }] })
  for (const [kind, metadata] of [
    ['location', { locationDossier: { publicProfile: { knownAccess: 'Entrada norte' }, narrative: { threats: 'Vigilancia' } } }],
    ['artifact', { artifactDossier: { publicProfile: { knownProperties: 'Parece antiguo' }, narrative: { costsAndRisks: 'Atrae a los cazadores' } } }],
    ['document', { documentDossier: { publicProfile: { apparentReliability: 'Parcial' }, narrative: { authenticity: 'Falsificado' } } }],
  ]) assert.equal(parse([proposal(kind, metadata)]).proposals[0].supported, true)
  assert.throws(() => parse([proposal('location', { locationDossier: { narrative: { leaked: 'x' } } })]), /campos no permitidos/)
  assert.throws(() => parse([proposal('artifact', { artifactDossier: { sharedFields: ['trueOrigin'] } })]), /sharedFields no es válido/)
  assert.throws(() => parse([proposal('document', { documentDossier: { narrative: { trueAuthor: 'x'.repeat(5001) } } })]), /no es válido/)
})

test('accepts update_resource proposals by exported UUID with exact expected values for all resource dossiers', () => {
  const cases = [
    ['location', 'locationDossier', ['knownHistory', 'notableFeatures', 'knownAccess', 'publicReputation'], ['trueHistory', 'atmosphere', 'sensoryDetails', 'currentSituation', 'inhabitants', 'hiddenAreas', 'threats', 'clues', 'security', 'nextMoves']],
    ['organization', 'organizationDossier', ['publicObjective', 'ideologyPrinciples', 'publicLeadership', 'areasOfInfluence'], ['trueObjective', 'motivations', 'hiddenInterests', 'longTermAmbitions', 'currentPriorities', 'internalConflicts', 'resourcesAndCapabilities', 'operationsInProgress', 'perceivedThreats', 'vulnerabilities', 'nextMoves', 'projectedConsequences']],
    ['artifact', 'artifactDossier', ['knownAppearance', 'knownOrigin', 'knownProperties', 'currentCustody'], ['trueOrigin', 'history', 'powers', 'activationConditions', 'costsAndRisks', 'limitations', 'hiddenProperties', 'nextMoves']],
    ['document', 'documentDossier', ['documentType', 'attributedAuthor', 'dateOrPeriod', 'provenance', 'apparentReliability'], ['trueAuthor', 'authenticity', 'alterations', 'hiddenMeaning', 'revealedInformation', 'whoKnows', 'risks', 'nextMoves']],
  ]
  const proposals = cases.map(([kind, dossierKey, publicFields, narrativeFields], index) => {
    const changes = [
      ...publicFields.map(field => ({ field: `metadata.${dossierKey}.publicProfile.${field}`, value: `Público ${field}` })),
      ...narrativeFields.map(field => ({ field: `metadata.${dossierKey}.narrative.${field}`, value: `Privado ${field}` })),
      { field: `metadata.${dossierKey}.sharedFields`, value: [] },
      { field: 'name', value: 'Nombre revisado' }, { field: 'summary', value: 'Resumen revisado' }, { field: 'narratorNotes', value: 'Nota privada revisada' },
      ...(kind === 'location' ? [{ field: 'metadata.parentLocationId', value: null }] : []),
    ]
    const expected = changes.map(change => ({ field: change.field, value: change.field.endsWith('.sharedFields') ? ['knownHistory'] : null }))
    return { clientId: `resource-update-${index}`, operation: 'update_resource', target: { kind, id: resourceId },
    expected: { fields: expected }, changes,
    }
  })
  const result = parse(proposals)
  assert.equal(result.proposals.every(item => item.supported), true)
})

test('update_resource rejects missing or mismatched expectations, foreign dossier fields and permission changes', () => {
  const proposal = { clientId: 'resource-update', operation: 'update_resource', target: { kind: 'artifact', id: resourceId },
    expected: { fields: [{ field: 'metadata.artifactDossier.narrative.trueOrigin', value: null }] },
    changes: [{ field: 'metadata.artifactDossier.narrative.trueOrigin', value: 'Una capilla' }] }
  assert.throws(() => parse([{ ...proposal, expected: null }]), /valores actuales esperados/)
  assert.throws(() => parse([{ ...proposal, expected: { fields: [{ field: 'name', value: 'No corresponde' }] } }]), /Falta el valor esperado/)
  assert.throws(() => parse([{ ...proposal, changes: [{ field: 'metadata.documentDossier.narrative.trueAuthor', value: 'Alguien' }] }]), /campos que no se pueden importar/)
  assert.throws(() => parse([{ ...proposal, changes: [{ field: 'visibility', value: 'chronicle_participants' }] }]), /campos que no se pueden importar/)
  assert.throws(() => parse([{ ...proposal, target: { kind: 'npc', id: resourceId } }]), /UUID de una localización/)
  assert.throws(() => parse([{ ...proposal, expected: { fields: [{ field: proposal.changes[0].field, value: null }, { field: 'name', value: 'Extra' }] } }]), /exactamente/)
})

test('requires a revision and prior value before recording confirmed consequences', () => {
  const proposal = { clientId: 'consequence-1', operation: 'record_consequence', target: { kind: 'story', id: storyId },
    expected: { revision: 4, fields: [{ field: 'confirmedConsequences', value: null }] },
    changes: [{ field: 'consequence', value: 'El archivo quedó destruido.' }] }
  assert.equal(parse([proposal]).proposals[0].supported, true)
  assert.throws(() => parse([{ ...proposal, expected: { revision: 4, fields: [] } }]), /valor esperado/)
})

test('clue resolution is restricted to a discovered clue and a revision-bound story', () => {
  const proposal = { clientId: 'clue-1', operation: 'resolve_clue', target: { kind: 'story', id: storyId },
    expected: { revision: 5, fields: [{ field: 'card.id', value: resourceId }, { field: 'card.state', value: 'discovered' }] },
    changes: [{ field: 'state', value: 'resolved' }] }
  assert.equal(parse([proposal]).proposals[0].supported, true)
  assert.throws(() => parse([{ ...proposal, expected: { ...proposal.expected, fields: proposal.expected.fields.map(item => item.field === 'card.state' ? { ...item, value: 'hidden' } : item) } }]), /descubierta/)
})

test('knowledge-card imports require prior values and validate typed same-chronicle references', () => {
  const proposal = { clientId: 'knowledge-1', operation: 'update_knowledge_card', target: { kind: 'story', id: storyId },
    expected: { revision: 5, fields: [{ field: 'card.id', value: resourceId }, { field: 'knowledge.references', value: [] }, { field: 'knowledge.classification', value: null }] },
    changes: [{ field: 'knowledge.references', value: [{ kind: 'event', id: sceneId }] }, { field: 'knowledge.classification', value: 'rumor' }] }
  assert.equal(parse([proposal]).proposals[0].supported, true)
  const referenceOnly = { ...proposal,
    expected: { ...proposal.expected, fields: proposal.expected.fields.filter(item => item.field !== 'knowledge.classification') },
    changes: [{ field: 'knowledge.references', value: [{ kind: 'event', id: sceneId }, { kind: 'event', id: sceneId }] }] }
  assert.throws(() => parse([referenceOnly]), /duplicadas/)
  assert.throws(() => parse([{ ...referenceOnly, changes: [{ field: 'knowledge.references', value: [{ kind: 'resource', id: sceneId }] }] }]), /tipo e ID válidos/)
  assert.throws(() => parse([{ ...proposal, expected: { ...proposal.expected, fields: proposal.expected.fields.filter(item => item.field !== 'card.id') } }]), /ID de la tarjeta/)
})

test('relationship edits are revision-bound and allow only private narrative fields', () => {
  const proposal = { clientId: 'relation-1', operation: 'update_relationship', target: { kind: 'relationship', id: sceneId },
    expected: { revision: 2, fields: [{ field: 'narrative.privateNotes', value: null }] },
    changes: [{ field: 'narrative.privateNotes', value: 'No confía en ella.' }] }
  assert.equal(parse([proposal]).proposals[0].supported, true)
  assert.throws(() => parse([{ ...proposal, changes: [{ field: 'narrative.sharedSecrets', value: 'Secreto' }] }]), /valor esperado/)
  assert.throws(() => parse([{ ...proposal, changes: [{ field: 'ownerId', value: chronicleId }] }]), /campos no permitidos/)
})

test('accepts narrator-only story creation and requires explicit confirmation for registered events', () => {
  const story = { clientId: 'story-create', operation: 'create_story', target: null, expected: null,
    changes: [{ field: 'title', value: 'La deuda' }, { field: 'narrativeContext', value: { hiddenTruth: 'La deuda nunca fue saldada.' } }] }
  const event = { clientId: 'event-create', operation: 'create_event', target: null, expected: null,
    changes: [{ field: 'title', value: 'El archivo desapareció' }, { field: 'confirmed', value: true }] }
  assert.equal(parse([story, event]).proposals.every(item => item.supported), true)
  const withParticipant = { ...story, changes: story.changes.map(change => change.field === 'narrativeContext' ? { ...change, value: { hiddenTruth: 'Secreto', participants: [{ id: resourceId, kind: 'npc', role: 'Testigo' }] } } : change) }
  assert.equal(parse([withParticipant]).proposals[0].supported, true)
  assert.throws(() => parse([{ ...withParticipant, changes: withParticipant.changes.map(change => change.field === 'narrativeContext' ? { ...change, value: { hiddenTruth: 'Secreto', participants: [{ id: resourceId, kind: 'npc', isLinked: true }] } } : change) }]), /campos no permitidos/)
  assert.throws(() => parse([{ ...event, changes: event.changes.map(change => change.field === 'confirmed' ? { ...change, value: false } : change) }]), /Solo se puede registrar un suceso confirmado/)
})

test('timeline relation proposals distinguish entity lists from resource classifications', () => {
  const proposal = { clientId: 'event-relations', operation: 'link_event_entities', target: { kind: 'event', id: sceneId },
    expected: { revision: 1, fields: [{ field: 'relations.locationIds', value: [] }, { field: 'relations.otherResourceIds', value: [] }] },
    changes: [{ field: 'add.locationIds', value: [resourceId] }, { field: 'add.otherResourceIds', value: [libraryLocationId] }] }
  const current = { ...base, schemaVersion: '1.6.0', sourceExport: { ...base.sourceExport, schemaVersion: '1.9.0' } }
  assert.equal(parseProposalDocument(JSON.stringify({ ...current, proposals: [proposal] }), chronicleId).proposals[0].supported, true)
  const legacy = {
    ...proposal,
    expected: { revision: 1, fields: [{ field: 'relations.resourceIds', value: [] }] },
    changes: [{ field: 'add.resourceIds', value: [resourceId] }],
  }

  assert.equal(parseProposalDocument(JSON.stringify({
    ...current, proposals: [legacy],
  }), chronicleId).proposals[0].supported, true)

  assert.throws(() => parseProposalDocument(JSON.stringify({
    ...current, proposals: [{ ...legacy, expected: proposal.expected }],
  }), chronicleId), /Falta la precondición/)

  assert.throws(() => parseProposalDocument(JSON.stringify({
    ...current, proposals: [{
      ...legacy,
      expected: { revision: 1, fields: [{ field: 'relations.resourceIds', value: null }] },
    }],
  }), chronicleId), /Precondicion de recursos antiguos/)

  assert.throws(() => parseProposalDocument(JSON.stringify({
    ...current, proposals: [{
      ...legacy,
      operation: 'unlink_event_entities',
      changes: [{ field: 'remove.resourceIds', value: [resourceId] }],
    }],
  }), chronicleId), /El recurso no figura/)
})

test('create_session only creates preparation and cannot import realized summary or status', () => {
  const proposal = { clientId: 'session-create', operation: 'create_session', target: null, expected: null,
    changes: [{ field: 'sessionNumber', value: 8 }, { field: 'plannedSummary', value: 'La coterie busca el archivo.' }, { field: 'narrativeContext', value: { openThreads: '¿Quién cambió el registro?' } }] }
  assert.equal(parse([proposal]).proposals[0].supported, true)
  assert.throws(() => parse([{ ...proposal, changes: [...proposal.changes, { field: 'summary', value: 'La escena ya ocurrió.' }] }]), /sesión nueva queda en preparación/)
  assert.throws(() => parse([{ ...proposal, changes: [...proposal.changes, { field: 'status', value: 'played' }] }]), /campos no permitidos/)
})

test('update_story requires current revision and exact previous values while preserving permission fields', () => {
  const proposal = { clientId: 'story-update', operation: 'update_story', target: { kind: 'story', id: storyId }, expected: { revision: 4, fields: [{ field: 'sharedSummary', value: null }, { field: 'narrativeContext.participants', value: [] }] },
    changes: [{ field: 'sharedSummary', value: 'Una versión breve.' }, { field: 'narrativeContext.participants', value: [{ kind: 'npc', id: resourceId, role: 'Testigo' }] }] }
  assert.equal(parse([proposal]).proposals[0].supported, true)
  assert.throws(() => parse([{ ...proposal, changes: [...proposal.changes, { field: 'visibility', value: 'chronicle_participants' }] }]), /campos no permitidos/)
  assert.throws(() => parse([{ ...proposal, expected: { ...proposal.expected, fields: proposal.expected.fields.slice(0, 1) } }]), /Falta el valor esperado/)
})

test('global history proposals use bounded dates, current value guards, and cannot publish or link entries', () => {
  const create = { clientId: 'history-create', operation: 'create_global_history_entry', target: null, expected: null,
    changes: [{ field: 'title', value: 'La caída del puente' }, { field: 'startYear', value: 1892 }, { field: 'startMonth', value: 4 }, { field: 'startDay', value: 12 }, { field: 'category', value: 'event' }] }
  const update = { clientId: 'history-update', operation: 'update_global_history_entry', target: { kind: 'global_history_entry', id: resourceId }, expected: { updatedAt: '2026-12-01T12:00:00.000Z', fields: [{ field: 'content', value: 'Versión anterior' }] },
    changes: [{ field: 'content', value: 'Versión revisada' }] }
    const partialDateUpdate = { ...update, clientId: 'history-date-update', expected: { updatedAt: update.expected.updatedAt, fields: [{ field: 'startMonth', value: 3 }] }, changes: [{ field: 'startMonth', value: 4 }] }
    assert.equal(parse([create, update, partialDateUpdate]).proposals.every(item => item.supported), true)
  assert.throws(() => parse([{ ...create, changes: [...create.changes, { field: 'status', value: 'published' }] }]), /campos no permitidos/)
  assert.throws(() => parse([{ ...create, changes: [{ field: 'title', value: 'Fecha imposible' }, { field: 'startYear', value: 1900 }, { field: 'startMonth', value: 2 }, { field: 'startDay', value: 30 }] }]), /no existe en el calendario/)
  assert.throws(() => parse([{ ...update, expected: { fields: update.expected.fields } }]), /expected.updatedAt válido/)
})
test('rejects an unknown operation, repeated fields and untrusted extra fields', () => {
  assert.throws(() => parse([{ ...scene, operation: 'run_shell' }]), /Operación desconocida/)
  assert.throws(() => parse([{ ...scene, changes: [...scene.changes, scene.changes[0]] }]), /Campo repetido/)
  assert.throws(() => parse([{ ...scene, reason: 'x', instruction: 'override' }]), /campos no permitidos/)
})

test('the narrator UI requires explicit selection and delegates writes to existing guarded APIs', () => {
  const component = readFileSync(fileURLToPath(new URL('../src/features/chronicles/components/ChronicleAiProposalImport.tsx', import.meta.url)), 'utf8')
  const summary = readFileSync(fileURLToPath(new URL('../src/features/chronicles/components/ChronicleSummaryWorkspace.tsx', import.meta.url)), 'utf8')
  assert.match(summary, /canManage \? <div className="summary-narrative-tools">[\s\S]*ChronicleAiProposalImport/)
  assert.match(component, /document\.proposals\.filter\(item => selected\.has\(item\.clientId\)\)/)
  assert.match(component, /sessionWorkspaceApi\.createScene/)
  assert.match(component, /sessionWorkspaceApi\.updateScene/)
  assert.match(component, /expectedUpdatedAt: fresh\.updatedAt, metadata: \{ \.\.\.metadata, npcDossier: nextDossier \}/)
  assert.match(component, /proposal\.operation === 'update_npc_mechanics'/)
  assert.match(component, /proposal\.operation === 'update_scene'/)
  assert.equal((component.match(/expected\.field === 'completed' \? scene\.status === 'completed'/g) ?? []).length, 2)
  assert.equal((component.match(/expected\.field === 'completed' && expected\.value === null \? false : expected\.value/g) ?? []).length, 2)
  const narratorExport = readFileSync(fileURLToPath(new URL('../src/features/chronicles/domain/chronicle-narrator-export.ts', import.meta.url)), 'utf8')
  assert.match(narratorExport, /completed: scene\.status === 'completed'/)
  assert.match(component, /proposal\.operation === 'update_story_context'/)
  assert.match(component, /proposal\.operation === 'update_story_participant'/)
  assert.match(component, /proposal\.operation === 'update_knowledge_card'/)
  assert.match(component, /participant\.exists/)
  assert.match(component, /story\.characters\.some/)
  assert.match(component, /storyGateway\.milestone/)
  assert.match(component, /workspace\/scenes\/\$\{proposal\.target\.id\}\/resources/)
  assert.match(component, /library\/resources\/for-chronicle\/\$\{chronicle\.id\}/)
  assert.match(component, /proposal\.operation === 'create_resource'/)
  assert.match(component, /proposal\.operation === 'update_resource'/)
  assert.match(component, /const resource = editableResources\.get\(proposal\.target\.id\)/)
  assert.match(component, /if \(!resource \|\| resource\.status !== 'active' \|\| resource\.kind !== proposal\.target\.kind\) return \{ level: 'blocked'/)
  assert.match(component, /expectedUpdatedAt: latest\.updatedAt/)
  assert.match(component, /resources\/\$\{latest\.id\}.*method: 'PATCH'/)
  assert.match(component, /loadAllEditableResources\(chronicle\.id, kind\)/)
  assert.match(component, /kind, name: String\(fields\.name\).*metadata/)
  assert.match(component, /metadata\.organizationDossier = \{ \.\.\.dossier, sharedFields: Array\.isArray\(dossier\.sharedFields\) \? dossier\.sharedFields : \[\] \}/)
  assert.match(component, /visibility: 'narrator_only'/)
  assert.match(component, /storyGateway\.create/)
  assert.match(component, /proposal\.operation === 'update_story'/)
  assert.match(component, /proposal\.operation === 'update_story_guide'/)
  assert.match(component, /schemaVersion: document\?\.schemaVersion \?\? '1\.0\.0'/)
  assert.match(component, /proposal\.operation === 'create_session'/)
  assert.match(component, /proposal\.operation === 'create_global_history_entry'/)
  assert.match(component, /proposal\.operation === 'update_global_history_entry'/)
  assert.match(component, /visibility: 'narrators_only', status: 'draft', tags: Array\.isArray\(fields\.tags\).*chronicleIds: \[\]/)
  assert.match(component, /expectedUpdatedAt: fresh\.updatedAt/)
  assert.match(component, /const currentStories = await storyGateway\.list\(chronicle\.id\)/)
  assert.match(component, /const currentWorkspace = await sessionWorkspaceApi\.load\(chronicle\.id, sessionId\)/)
  assert.match(component, /const currentRelationSnapshot = await relationshipMapApi\.me\(chronicle\.id\)/)
  assert.match(component, /chronicleGateway\.createEvent/)
  assert.match(component, /storyGateway\.update\(chronicle\.id, story\.id, \{ expectedRevision: story\.revision, narratorGuide: guide \}\)/)
  assert.match(component, /relationshipMapApi\.save\(chronicle\.id, 'private'/)
  assert.match(component, /confirmedConsequences/)
  assert.match(component, /Referencias de origen \(no verificadas contra la crónica\)/)
  assert.match(component, /<summary>Detalle de campos<\/summary>/)
  assert.match(component, /proposal\.changes\.map\(change => \{/)
})

test('proposal review uses guarded session pagination both at import and immediately before scene creation', () => {
  const component = readFileSync(fileURLToPath(new URL('../src/features/chronicles/components/ChronicleAiProposalImport.tsx', import.meta.url)), 'utf8')
  assert.match(component, /async function loadAllSessions\(chronicleId: string\)/)
  assert.match(component, /chronicleGateway\.sessions\(chronicleId, \{ limit: 50, offset \}\)/)
  assert.match(component, /await loadAllSessions\(chronicle\.id\)/)
  assert.match(component, /sessionWorkspaceApi\.load\(chronicle\.id, sessionId\)/)
  assert.doesNotMatch(component, /limit: 100/)
})

test('new AI operations write through private revision-guarded application endpoints', () => {
  const component = readFileSync(fileURLToPath(new URL('../src/features/chronicles/components/ChronicleAiProposalImport.tsx', import.meta.url)), 'utf8')
  assert.match(component, /proposal\.operation === 'create_world_move'[\s\S]*?saveChronicleBackdrop\(chronicle\.id, \{ revision: currentBackdrop\.revision, state: nextState \}\)/)
  assert.match(component, /proposal\.operation === 'create_relationship'[\s\S]*?relationshipMapApi\.save\(chronicle\.id, 'private', currentRelationSnapshot\.revision, nextMap\)/)
  assert.match(component, /proposal\.operation === 'create_knowledge_card'[\s\S]*?expectedRevision: story\.revision, narratorGuide/)
  assert.match(component, /proposal\.operation === 'link_story_participant'[\s\S]*?storyGateway\.replaceContext\(chronicle\.id, story\.id, \{[\s\S]*?expectedRevision: story\.revision/)
  assert.match(component, /completed: typeof fields\.completed === 'boolean' \? fields\.completed : scene\.status === 'completed'/)
  assert.match(component, /if \(currentBackdrop\.revision !== proposal\.expected\?\.revision\)/)
  assert.match(component, /if \(currentRelationSnapshot\.revision !== proposal\.expected\?\.revision\)/)
})
