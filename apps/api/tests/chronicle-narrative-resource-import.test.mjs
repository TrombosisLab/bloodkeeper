import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const controller = readFileSync(fileURLToPath(new URL('../src/chronicles/presentation/library-resource.controller.ts', import.meta.url)), 'utf8')

test('all canonical resource kinds are narrator-gated and atomically created with a private chronicle binding', () => {
  assert.match(controller, /@Post\('for-chronicle\/:chronicleId'\)/)
  assert.match(controller, /findActiveMembership\(chronicleId,ownerId\)/)
  assert.match(controller, /membership\.role!=='narrator'/)
  assert.match(controller, /data:\{ownerId,\.\.\.data,metadata\}/)
  assert.match(controller, /chronicleResourceBinding\.create\(\{data:\{chronicleId,resourceId:resource\.id,status:'attached',visibility:'narrator_only'\}\}\)/)
  assert.match(controller, /this\.db\.\$transaction\(async\(transaction:any\)=>\{const resource=await transaction\.libraryResource\.create/)
  assert.match(controller, /LIBRARY_RESOURCE_NAME_ALREADY_EXISTS/)
  assert.match(controller, /validateLibraryResourceMetadata\(data\.kind as string,data\.metadata\)/)
  assert.match(controller, /kind:data\.kind,name:\{equals:data\.name,mode:'insensitive'\}/)
  assert.match(controller, /bindings:\{some:\{chronicleId,status:'attached'\}\}/)
  assert.match(controller, /if\(data\.kind==='npc'&&!metadata\.npcDossier\)metadata\.npcDossier=\{playerVisible:\[\]\}/)
  assert.match(controller, /data\.summary as string\)\.length>5000/)
  assert.match(controller, /data\.narratorNotes as string\)\.length>12000/)
  assert.doesNotMatch(controller, /transaction\.chronicleNpc\.create/)
})
