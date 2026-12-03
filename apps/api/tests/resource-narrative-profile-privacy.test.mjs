import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = path => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')
const notebook = read('../src/chronicles/presentation/chronicle-notebook.controller.ts')
const chronicleResource = read('../src/chronicles/presentation/chronicle-resource.controller.ts')
const libraryResource = read('../src/chronicles/presentation/library-resource.controller.ts')

test('player notebook context projects resource dossiers through the explicit public allowlist', () => {
  assert.match(notebook, /resourcePublicProfile\('location', resource\.metadata\)/)
  assert.match(notebook, /resourcePublicProfile\('artifact', resource\.metadata\)/)
  assert.match(notebook, /resourcePublicProfile\('document', resource\.metadata\)/)
  assert.match(notebook, /resourceProfile: resourcePublicProfile\(targetType\.toLowerCase\(\), row\.metadata\)/)
  assert.doesNotMatch(notebook, /resources: sharedResources[\s\S]{0,20}metadata: resource\.metadata/)
})

test('resource update endpoints validate metadata against the canonical resource kind', () => {
  assert.match(chronicleResource, /validateLibraryResourceMetadata\(resourceKind \?\? String\(output\.kind \?\? ''\), input\.metadata\)/)
  assert.match(chronicleResource, /payload\(patchBody, true, String\(current\.kind\)\.toLowerCase\(\) as Kind\)/)
  assert.match(libraryResource, /validateLibraryResourceMetadata\(resourceKind\?\?x\.kind,x\.metadata\)/)
  assert.match(libraryResource, /LIBRARY_RESOURCE_KIND_IMMUTABLE/)
})
