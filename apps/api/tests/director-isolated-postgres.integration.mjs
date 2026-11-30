import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { DatabaseService } = require('../dist/database/database.service.js')
const { DirectorSceneController } = require('../dist/chronicles/presentation/director-scene.controller.js')
const fixtureUrl = 'postgresql://postgres:local_only@director-db:5432/director_qa'
test('ensayo aislado: persistencia, visibilidad y duplicados', {skip:process.env.DIRECTOR_ISOLATED_QA!=='1'},async()=>{
  assert.equal(process.env.DATABASE_URL,fixtureUrl,'Solo se ejecuta en la base efímera de ensayo')
  const db=new DatabaseService(), ctl=new DirectorSceneController(db)
  try {
    const user=await db.user.create({data:{username:'director-test',displayName:'Narrador',passwordHash:'fixture'}})
    const player=await db.user.create({data:{username:'player-test',displayName:'Jugador',passwordHash:'fixture'}})
    const c=await db.chronicle.create({data:{name:'Ensayo',narratorId:user.id}})
    await db.chronicleParticipant.createMany({data:[{chronicleId:c.id,userId:user.id,role:'NARRATOR'},{chronicleId:c.id,userId:player.id,role:'PLAYER'}]})
    const s=await db.chronicleSession.create({data:{chronicleId:c.id,title:'Ensayo'}})
    const scene=await db.chronicleSessionScene.create({data:{sessionId:s.id,chronicleId:c.id,title:'Tienda',sortOrder:0}})
    const req={user}, p={chronicleId:c.id,sessionId:s.id,sceneId:scene.id}
    const resource=await ctl.attach(req,p,{kind:'npc',name:'Lorna',note:'Privada'})
    const binding=await db.chronicleResourceBinding.findFirstOrThrow({where:{resourceId:resource.id}})
    assert.equal(binding.visibility,'narrator_only')
    const saved=await db.libraryResource.findUniqueOrThrow({where:{id:resource.id}})
    assert.equal(saved.summary,null);assert.equal(saved.narratorNotes,'Privada')
    await db.chronicleResourceBinding.update({where:{id:binding.id},data:{visibility:'selected_players'}})
    await db.chronicleResourceAudience.create({data:{bindingId:binding.id,userId:player.id}})
    await ctl.attach(req,p,{resourceId:resource.id})
    assert.deepEqual(await ctl.list(req,p),[resource])
    assert.deepEqual(await ctl.catalog(req,p,'npc','lor'),[resource])
    assert.equal((await db.chronicleResourceBinding.findUniqueOrThrow({where:{id:binding.id}})).visibility,'selected_players')
    assert.equal(await db.chronicleResourceAudience.count({where:{bindingId:binding.id,userId:player.id}}),1)
    await assert.rejects(ctl.list({user:player},p),e=>e.status===403)
    await assert.rejects(ctl.attach(req,p,{kind:'npc',name:'lorna'}),e=>e.status===409)
    const results=await Promise.allSettled([1,2].map(()=>ctl.attach(req,p,{kind:'document',name:'Carta'})))
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
    assert.equal(await db.libraryResource.count({where:{ownerId:user.id,name:'Carta'}}),1)
    assert.equal(await db.directorSceneResource.count({where:{sceneId:scene.id}}),2)
    assert.equal(await db.chronicleSessionResource.count({where:{sessionId:s.id}}),0)
  } finally { await db.$disconnect() }
})
