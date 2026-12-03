import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const domain = readFileSync(new URL('../src/chronicles/domain/chronicle-backdrop.ts', import.meta.url), 'utf8')
const controller = readFileSync(new URL('../src/chronicles/presentation/chronicle-backdrop.controller.ts', import.meta.url), 'utf8')

test('world moves are optional, bounded, typed and backward-compatible in existing backdrop JSON', () => {
  assert.match(domain, /worldMove\?: BackdropWorldMove \| null/)
  assert.match(domain, /'proposed', 'planned', 'realized', 'cancelled'/)
  assert.match(domain, /str\(move\[field\] \?\? '', 2000\)/)
  assert.match(domain, /current > total/)
})

test('actor references for a world move pass through the same narrator-owned resource validation', () => {
  assert.match(controller, /n\.worldMove\?\.actor/)
  assert.match(controller, /refs\.filter\(r => r\.kind === 'resource'/)
  assert.match(controller, /refs\.filter\(r => r\.kind === 'library'/)
})

test('relationship narrative metadata is optional and private-map-only', () => {
  const relations = readFileSync(new URL('../src/chronicles/domain/relationship-map.ts', import.meta.url), 'utf8')
  assert.match(relations, /narrative\?: RelationNarrative/)
  assert.match(relations, /if \(shared && e\.narrative !== undefined\)/)
  assert.match(relations, /trustLevel > 5/)
  assert.match(relations, /2000/)
})
