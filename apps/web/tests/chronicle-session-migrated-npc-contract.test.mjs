import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../src/features/chronicles/components/ChronicleSessionContextPanel.tsx', import.meta.url), 'utf8')

test('desmarcar un PNJ elimina las dos referencias y guardar prioriza la biblioteca', () => {
  assert.match(source, /if \(selectedNpcIds\.includes\(option\.id\)\)/)
  assert.match(source, /setNpcIds\(npcIds\.filter\(\(id\) => id !== option\.id\)\)/)
  assert.match(source, /setNpcResourceIds\(npcResourceIds\.filter\(\(id\) => id !== option\.id\)\)/)
  assert.match(source, /npcIds: npcIds\.filter\(\(id\) => !npcOptions\.some/)
})
