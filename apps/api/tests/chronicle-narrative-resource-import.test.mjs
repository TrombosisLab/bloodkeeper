import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const controller = readFileSync(fileURLToPath(new URL('../src/chronicles/presentation/library-resource.controller.ts', import.meta.url)), 'utf8')

test('narrative NPC creation is narrator-gated and atomically creates a canonical library resource plus private chronicle binding', () => {
  assert.match(controller, /@Post\('for-chronicle\/:chronicleId'\)/)
  assert.match(controller, /findActiveMembership\(chronicleId,ownerId\)/)
  assert.match(controller, /membership\.role!=='narrator'/)
  assert.match(controller, /data:\{ownerId,\.\.\.data\}/)
  assert.match(controller, /chronicleResourceBinding\.create\(\{data:\{chronicleId,resourceId:resource\.id,status:'attached',visibility:'narrator_only'\}\}\)/)
  assert.match(controller, /this\.db\.\$transaction\(async\(transaction:any\)=>\{const resource=await transaction\.libraryResource\.create/)
  assert.match(controller, /LIBRARY_RESOURCE_NAME_ALREADY_EXISTS/)
  assert.doesNotMatch(controller, /transaction\.chronicleNpc\.create/)
})
