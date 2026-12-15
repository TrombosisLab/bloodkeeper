import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { normalizeChronicleEventRelationChanges, applyChronicleEventRelationChanges } from '../src/features/chronicles/domain/chronicle-ai-event-relation-kind.mjs'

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


test('BK-QA-05: normalized library locations and other resources accumulate', () => {
  const original = {
    otherResourceIds: ['existing'],
    locationIds: [],
  }

  const changes = normalizeChronicleEventRelationChanges([
    { field: 'add.locationIds', value: [libraryLocationId, chronicleLocationId] },
    { field: 'add.otherResourceIds', value: ['another-resource'] },
  ], libraryResourceKinds)

  const result = applyChronicleEventRelationChanges(original, changes)

  assert.deepEqual(result.otherResourceIds, [
    'existing',
    libraryLocationId,
    'another-resource',
  ])
  assert.deepEqual(result.locationIds, [chronicleLocationId])
  assert.deepEqual(original.otherResourceIds, ['existing'])
  assert.deepEqual(original.locationIds, [])
})

test('BK-QA-05: additions and removals preserve accumulated changes', () => {
  const original = {
    otherResourceIds: ['existing', libraryLocationId],
  }

  const changes = normalizeChronicleEventRelationChanges([
    { field: 'remove.locationIds', value: [libraryLocationId] },
    { field: 'add.otherResourceIds', value: ['new-resource'] },
  ], libraryResourceKinds)

  const result = applyChronicleEventRelationChanges(original, changes)

  assert.deepEqual(result.otherResourceIds, ['existing', 'new-resource'])
  assert.deepEqual(original.otherResourceIds, ['existing', libraryLocationId])
})

test('BK-QA-05: importer uses cumulative relation application', () => {
  assert.ok(component.includes('Object.assign(next, applyChronicleEventRelationChanges('))
})


import { normalizeLegacyChronicleEventResourceChanges } from '../src/features/chronicles/domain/chronicle-ai-event-relation-kind.mjs'

test('BK-QA-07: legacy resources are classified into canonical categories', () => {
  const resources = new Map([
    ['org', { kind: 'organization' }],
    ['art', { kind: 'artifact' }],
    ['doc', { kind: 'document' }],
    ['loc', { kind: 'location' }],
    ['npc', { kind: 'npc' }],
  ])

  const result = normalizeLegacyChronicleEventResourceChanges([
    { field: 'add.resourceIds', value: ['org', 'art', 'doc', 'loc', 'npc'] },
  ], resources, {})

  assert.deepEqual(result, [
    { field: 'add.organizationIds', value: ['org'] },
    { field: 'add.artifactIds', value: ['art'] },
    { field: 'add.documentIds', value: ['doc'] },
    { field: 'add.otherResourceIds', value: ['loc', 'npc'] },
  ])
})

test('BK-QA-07: archived resources can be unlinked using existing relations', () => {
  const relations = {
    organizationIds: ['archived-org'],
    artifactIds: [],
    documentIds: ['existing-doc'],
    otherResourceIds: ['archived-location'],
  }

  const changes = normalizeLegacyChronicleEventResourceChanges([
    { field: 'remove.resourceIds', value: ['archived-org', 'archived-location'] },
  ], new Map(), relations)

  const result = applyChronicleEventRelationChanges(relations, changes)

  assert.deepEqual(result.organizationIds, [])
  assert.deepEqual(result.otherResourceIds, [])
  assert.deepEqual(result.documentIds, ['existing-doc'])
  assert.deepEqual(relations.organizationIds, ['archived-org'])
  assert.deepEqual(relations.otherResourceIds, ['archived-location'])
})

test('BK-QA-07: unknown resources cannot be added', () => {
  assert.throws(() => normalizeLegacyChronicleEventResourceChanges([
    { field: 'add.resourceIds', value: ['unknown'] },
  ], new Map(), {}), /categoria/)
})

test('BK-QA-07: unknown resource types cannot be added', () => {
  const resources = new Map([
    ['unknown', { kind: 'unsupported' }],
  ])

  assert.throws(() => normalizeLegacyChronicleEventResourceChanges([
    { field: 'add.resourceIds', value: ['unknown'] },
  ], resources, {}), /categoria/)
})

test('BK-QA-07: missing historical relations cannot be removed', () => {
  assert.throws(() => normalizeLegacyChronicleEventResourceChanges([
    { field: 'remove.resourceIds', value: ['missing'] },
  ], new Map(), {}), /historico/)
})

test('BK-QA-07: ambiguous historical categories are rejected', () => {
  assert.throws(() => normalizeLegacyChronicleEventResourceChanges([
    { field: 'remove.resourceIds', value: ['duplicate'] },
  ], new Map(), {
    organizationIds: ['duplicate'],
    documentIds: ['duplicate'],
  }), /ambiguo/)
})

test('BK-QA-07: canonical changes remain unchanged', () => {
  const changes = [
    { field: 'add.documentIds', value: ['document'] },
    { field: 'add.locationIds', value: ['location'] },
  ]

  assert.deepEqual(
    normalizeLegacyChronicleEventResourceChanges(changes, new Map(), {}),
    changes,
  )
})
