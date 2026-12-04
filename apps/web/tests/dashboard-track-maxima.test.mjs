import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const source = readFileSync(fileURLToPath(new URL('../src/features/dashboard/components/Dashboard.tsx', import.meta.url)), 'utf8')

test('dashboard renders health and willpower tracks with the persisted character maxima', () => {
  assert.match(source, /healthMaximum:\s*metricMaximum\(selectedCharacter\?\.health\)/)
  assert.match(source, /willpowerMaximum:\s*metricMaximum\(selectedCharacter\?\.willpower\)/)
  assert.match(source, /Track label="Salud" value=\{statValues\.health\} max=\{statValues\.healthMaximum\}/)
  assert.match(source, /Track label="Voluntad" value=\{statValues\.willpower\} max=\{statValues\.willpowerMaximum\}/)
  assert.match(source, /function metricMaximum\(value: unknown, fallback = 5\)/)
})
