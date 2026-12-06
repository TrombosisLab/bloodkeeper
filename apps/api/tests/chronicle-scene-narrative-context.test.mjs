import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const controller = await readFile(resolve(root, 'src/chronicles/presentation/chronicle-session-workspace.controller.ts'), 'utf8')
const load = await readFile(resolve(root, 'src/chronicles/application/load-chronicle-session-workspace.use-case.ts'), 'utf8')
const schema = await readFile(resolve(root, 'prisma/schema.prisma'), 'utf8')
const migration = await readFile(resolve(root, 'prisma/migrations/20261130130000_add_session_scene_narrative_context/migration.sql'), 'utf8')

test('scene narrative fields are optional, allowlisted, bounded and persisted additively', () => {
  assert.match(controller, /readAloud.*activationCondition.*sensoryReferences.*interactiveElements.*clueAvailability.*suggestedRolls/s)
  assert.match(controller, /field\.length > \(key === 'readAloud' \? 6000 : 2000\)/)
  assert.match(controller, /JSON\.stringify\(result\)\.length > 20_000/)
  assert.match(schema, /narrativeContext Json\?/)
  assert.match(migration, /ADD COLUMN "narrativeContext" JSONB/)
  assert.doesNotMatch(migration, /UPDATE|DROP|NOT NULL|DEFAULT/i)
})

test('private scene context is returned only to narrator memberships', () => {
  assert.match(load, /membership\.role === 'narrator' \? \{ narrativeContext:/)
  assert.match(controller, /private sceneContext\(value: unknown\)/)
})
