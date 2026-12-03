import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { DirectorSceneController } = require('../dist/chronicles/presentation/director-scene.controller.js')
const id = n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const p = {chronicleId:id(1),sessionId:id(2),sceneId:id(3)}
const req = {user:{id:id(4)}}
function fixture(overrides={}) {
  const calls=[]
  const item={id:id(5),kind:'npc',name:'Lorna'}
  const tx={
    chronicleParticipant:{findFirst:async({where})=>{assert.deepEqual(where,{chronicleId:p.chronicleId,userId:req.user.id,role:'NARRATOR',status:'ACTIVE'});return {id:id(8)}}},
    chronicleSessionScene:{findFirst:async({where})=>{assert.deepEqual(where,{id:p.sceneId,sessionId:p.sessionId,chronicleId:p.chronicleId});return {session:{status:'PREPARATION'}}}},
    libraryResource:{findFirst:async({where})=>{assert.equal(where.ownerId,req.user.id);return where.id===item.id?item:null},create:async({data})=>{calls.push(data);return item}},
    chronicleResourceBinding:{upsert:async({update,create})=>{assert.deepEqual(update,{});assert.deepEqual(create,{chronicleId:p.chronicleId,resourceId:item.id,visibility:'narrator_only'});return {id:id(6),status:'attached'}}},
    directorSceneResource:{upsert:async({where,update,create})=>{assert.deepEqual(update,{});assert.deepEqual(where.sceneId_bindingId,create);calls.push(create)}},
    ...overrides,
  }
  return { calls, ctl:new DirectorSceneController({$transaction:async(fn,opts)=>{if(opts)assert.equal(opts.isolationLevel,'Serializable');return fn(tx)}}) }
}
test('crea una ficha del catálogo con nota privada y vincula la escena sin publicar',async()=>{
  const {ctl,calls}=fixture()
  await ctl.attach(req,p,{kind:'npc',name:' Lorna ',note:' Secreto '})
  assert.deepEqual(calls,[{ownerId:req.user.id,name:'Lorna',kind:'npc',narratorNotes:'Secreto'},{sceneId:p.sceneId,bindingId:id(6)}])
})
test('repetir un vínculo usa la misma clave sin tocar el público ni crear otra ficha',async()=>{
  const {ctl,calls}=fixture()
  for(let i=0;i<2;i++)await ctl.attach(req,p,{resourceId:id(5)})
  assert.deepEqual(calls,[{sceneId:p.sceneId,bindingId:id(6)},{sceneId:p.sceneId,bindingId:id(6)}])
})
test('sin sesión autenticada o sin rol contextual no hay acceso a datos',async()=>{
  const {ctl}=fixture({chronicleParticipant:{findFirst:async()=>null}})
  await assert.rejects(ctl.list({},p),e=>e.status===401)
  await assert.rejects(ctl.list(req,p),e=>e.status===403)
  await assert.rejects(ctl.catalog(req,p,'npc',''),e=>e.status===403)
  await assert.rejects(ctl.attach(req,p,{resourceId:id(5)}),e=>e.status===403)
})
test('una escena ajena o una sesión cerrada no admite escritura',async()=>{
  for(const [scene,status] of [[null,404],[{session:{status:'COMPLETED'}},409],[{session:{status:'ARCHIVED'}},409]]){
    const {ctl,calls}=fixture({chronicleSessionScene:{findFirst:async()=>scene}})
    await assert.rejects(ctl.attach(req,p,{kind:'npc',name:'X'}),e=>e.status===status)
    assert.deepEqual(calls,[])
  }
})
test('no adopta fichas ajenas, duplica nombres ni reactiva vínculos retirados',async()=>{
  const {ctl}=fixture()
  await assert.rejects(ctl.attach(req,p,{resourceId:id(99)}),e=>e.status===404)
  await assert.rejects(fixture({libraryResource:{findFirst:async()=>({id:id(5)})}}).ctl.attach(req,p,{kind:'npc',name:'Lorna'}),e=>e.status===409)
  await assert.rejects(fixture({chronicleResourceBinding:{upsert:async()=>({id:id(6),status:'detached'})}}).ctl.attach(req,p,{resourceId:id(5)}),e=>e.status===409)
})
test('rechaza instrucciones de visibilidad y campos no válidos',async()=>{
  const {ctl}=fixture()
  for(const body of [{kind:'npc',name:' '},{kind:'other',name:'Lorna'},{resourceId:id(5),visibility:'chronicle_participants'}]){
    await assert.rejects(ctl.attach(req,p,body),e=>e.status===400)
  }
})
