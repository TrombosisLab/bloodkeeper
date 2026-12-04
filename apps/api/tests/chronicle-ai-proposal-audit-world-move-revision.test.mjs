import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const controller = readFileSync(fileURLToPath(new URL('../src/chronicles/presentation/chronicle-ai-proposal-audit.controller.ts', import.meta.url)), 'utf8')

test('audit accepts revision zero for the first world-move write and keeps other revisions positive', () => {
  assert.match(controller, /const minimumExpectedRevision = item\.operation === 'create_world_move' \? 0 : 1/)
  assert.match(controller, /Number\(expected\.revision\) < minimumExpectedRevision/)
})
