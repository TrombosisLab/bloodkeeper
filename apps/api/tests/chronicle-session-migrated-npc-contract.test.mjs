import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../src/chronicles/infrastructure/prisma-chronicle-session-context.repository.ts', import.meta.url), 'utf8')

test('el contexto de sesión prioriza recursos migrados sin duplicar PNJ heredados', () => {
  assert.match(source, /npcLinks\.filter\(\(\{ npc \}\) => !resourceLinks\.some/)
  assert.match(source, /const migratedNpcIds = new Set/)
  assert.match(source, /const legacyNpcIds = data\.npcIds\.filter/)
  assert.match(source, /const resolvedResourceIds = \[\.\.\.new Set/)
  assert.match(source, /transaction\.chronicleSessionNpc\.createMany/)
  assert.match(source, /transaction\.chronicleSessionResource\.createMany/)
})
