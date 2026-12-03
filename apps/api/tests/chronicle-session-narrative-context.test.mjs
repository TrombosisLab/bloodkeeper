import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dto = await readFile(resolve(root, 'src/chronicles/presentation/chronicle-session.dto.ts'), 'utf8')
const load = await readFile(resolve(root, 'src/chronicles/application/load-chronicle-session.use-case.ts'), 'utf8')
const list = await readFile(resolve(root, 'src/chronicles/application/list-chronicle-sessions.use-case.ts'), 'utf8')
const schema = await readFile(resolve(root, 'prisma/schema.prisma'), 'utf8')
const migration = await readFile(resolve(root, 'prisma/migrations/20261130130000_add_session_scene_narrative_context/migration.sql'), 'utf8')

test('session narrative context is bounded, optional, allowlisted and additive', () => {
  assert.match(dto, /openingHook.*startingSituation.*plannedRevelations.*keyConflicts/s)
  assert.match(dto, /text\.length > 4000/)
  assert.match(dto, /narrativeContext: value\.narrativeContext === undefined \? null/)
  assert.match(schema, /narrativeContext\s+Json\?/)
  assert.match(migration, /ALTER TABLE "chronicle_sessions"[\s\S]*ADD COLUMN "narrativeContext" JSONB/)
  assert.match(migration, /ALTER TABLE "chronicle_session_scenes"[\s\S]*ADD COLUMN "narrativeContext" JSONB/)
  assert.doesNotMatch(migration, /UPDATE|DROP|NOT NULL|DEFAULT/i)
})

test('session planning is removed from both player projections', () => {
  assert.match(load, /narrativeContext: null/)
  assert.match(list, /narrativeContext: null/)
})
