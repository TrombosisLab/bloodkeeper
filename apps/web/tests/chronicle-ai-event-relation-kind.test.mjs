import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { normalizeChronicleEventRelationChanges } from '../src/features/chronicles/domain/chronicle-ai-event-relation-kind.mjs'

const component = await readFile(fileURLToPath(new URL('../src/features/chronicles/components/ChronicleAiProposalImport.tsx', import.meta.url)), 'utf8')
const libraryLocationId = 'c0ffee00-0000-4000-8000-000000000001'
const chronicleLocationId = 'c0ffee00-0000-4000-8000-000000000002'
const libraryResourceKinds = new Map([[libraryLocationId, { kind: 'location' }]])

test('library locations in locationIds proposals are routed to the resource relation without changing legacy locations', () => {
  const changes = normalizeChronicleEventRelationChanges([
    { field: 'add.locationIds', value: [libraryLocationId, chronicleLocationId] },
    { field: 'remove.locationIds', value: [libraryLocationId] },
  ], libraryResourceKinds)

  assert.deepEqual(changes, [
    { field: 'add.locationIds', value: [chronicleLocationId] },
    { field: 'add.otherResourceIds', value: [libraryLocationId] },
    { field: 'remove.otherResourceIds', value: [libraryLocationId] },
  ])
})

test('location resource classification is loaded before relation proposals are approved and applied', () => {
  assert.match(component, /needsEventLocationKinds[\s\S]*kind === 'location' && needsEventLocationKinds/)
  assert.match(component, /normalizeChronicleEventRelationChanges\(proposal\.changes, resources\)/)
  assert.match(component, /localización\(es\) de biblioteca se guardarán como recurso\(s\) vinculado\(s\)/)
})
