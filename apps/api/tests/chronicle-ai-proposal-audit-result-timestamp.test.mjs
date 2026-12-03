import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = path => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')
const controller = read('../src/chronicles/presentation/chronicle-ai-proposal-audit.controller.ts')
const schema = read('../prisma/schema.prisma')
const migration = read('../prisma/migrations/20261202170000_add_ai_proposal_result_updated_at/migration.sql')

test('audit persists a server-produced post-update timestamp for reversible guarded updates', () => {
  assert.match(schema, /resultUpdatedAt\s+DateTime\?\s+@db\.Timestamptz\(3\)/)
  assert.match(migration, /ADD COLUMN "resultUpdatedAt" TIMESTAMPTZ\(3\)/)
  assert.match(controller, /'resultUpdatedAt'/)
  assert.match(controller, /timestampGuardedOperations = \['update_resource', 'update_npc', 'update_npc_motivation', 'update_npc_mechanics', 'update_global_history_entry'\]/)
  assert.match(controller, /resultUpdatedAt \? \{ resultUpdatedAt \} : \{\}/)
  assert.match(controller, /resultUpdatedAt: item\.resultUpdatedAt\?\.toISOString\(\) \?\? null/)
})
