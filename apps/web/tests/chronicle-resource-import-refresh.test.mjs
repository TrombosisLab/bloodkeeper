import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const componentPath = new URL('../src/features/chronicles/components/ChronicleAiProposalImport.tsx', import.meta.url)
const catalogPath = new URL('../src/features/chronicles/components/ChronicleResourceCatalog.tsx', import.meta.url)
const importer = readFileSync(fileURLToPath(componentPath), 'utf8')
const catalog = readFileSync(fileURLToPath(catalogPath), 'utf8')

test('a successful imported resource update notifies the mounted resource catalog', () => {
  const successCheck = importer.indexOf("if (!updateResponse.ok) throw new Error(`No se pudo actualizar el recurso")
  const notification = importer.indexOf("new CustomEvent('bk:chronicle-resource-updated'", successCheck)
  assert.notEqual(successCheck, -1)
  assert.ok(notification > successCheck, 'the refresh event must only fire after the PATCH succeeds')
  assert.match(importer.slice(notification, notification + 220), /chronicleId: chronicle\.id, kind, resourceId: latest\.id/)
})

test('the resource catalog reloads and replaces its selected item after an imported update', () => {
  assert.match(catalog, /window\.addEventListener\('bk:chronicle-resource-updated',refresh\)/)
  assert.match(catalog, /const refreshed = data\.items\.find\(item => item\.id === change\.resourceId\)/)
  assert.match(catalog, /setSelected\(previous => previous\?\.id === change\.resourceId \? refreshed : previous\)/)
  assert.match(catalog, /window\.removeEventListener\('bk:chronicle-resource-updated',refresh\)/)
})
