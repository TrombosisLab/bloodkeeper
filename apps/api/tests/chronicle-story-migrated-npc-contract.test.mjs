import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../src/chronicles/infrastructure/prisma-chronicle-story.repository.ts', import.meta.url), 'utf8')

test('historias prefieren el recurso migrado y conservan la alternativa antigua', () => {
  assert.match(source, /const libraryNpcIds = new Set\(libraryNpcs\.map/)
  assert.match(source, /npcs\.filter\(\(row\) => !libraryNpcIds\.has\(row\.id\)\)/)
  assert.match(source, /row\.npcLinks\.filter\(\(link\) => !row\.resourceLinks\.some/)
  assert.match(source, /transaction\.chronicleStoryNpc\.createMany/)
  assert.match(source, /transaction\.chronicleStoryResource\.createMany/)
})
