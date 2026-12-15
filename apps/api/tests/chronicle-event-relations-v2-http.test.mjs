import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'

const controller = await readFile(new URL('../src/chronicles/presentation/chronicle-event-relations-v2.controller.ts', import.meta.url), 'utf8')
const useCase = await readFile(new URL('../src/chronicles/application/manage-chronicle-event-relations-v2.use-case.ts', import.meta.url), 'utf8')

test('complete relation replacement requires every list so an incomplete payload cannot erase hidden links', () => {
  assert.match(controller, /const list = body\[key\]/)
  assert.doesNotMatch(controller, /body\[key\] \?\? \[\]/)
  assert.match(controller, /expectedRevision/)
})

test('relation validation is narrator-scoped, checks chronicle, active state, ownership and type', () => {
  assert.match(useCase, /assertChronicleEventNarrator/)
  for (const fragment of [
    'character_not_in_chronicle', 'character_inactive', 'npc_not_in_chronicle', 'npc_inactive',
    'location_not_in_chronicle', 'location_inactive', 'resource_not_attached_to_chronicle',
    'resource_inactive_or_not_owned', 'resource_set_mismatch', 'story_archived', 'session_archived', 'scene_session_archived',
    'resource_kind_mismatch',
  ]) assert.ok(useCase.includes(fragment), `missing internal validation reason: ${fragment}`)
  assert.match(useCase, /resource\.ownerId !== actor/)
  assert.match(useCase, /new ChronicleEventRevisionConflictError\(\)/)
})

test('invalid targets keep one non-enumerating HTTP code while logs contain only a reason category', () => {
  assert.match(controller, /this\.logger\.warn\(JSON\.stringify\(\{ code: 'INVALID_CHRONICLE_EVENT_RELATION_TARGET', reason: error\.reason, \.\.\.context \}\)\)/)
  assert.match(controller, /code: 'INVALID_CHRONICLE_EVENT_RELATION_TARGET'/)
  assert.doesNotMatch(controller, /logger\.warn\([^\n]*(?:targetId|resourceId|characterId)/)
})
