import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = process.env.BLOODKEEPER_ROOT ?? fileURLToPath(new URL('../../../', import.meta.url))
const css = readFileSync(`${root}/apps/web/src/features/chronicles/components/chronicle-resources-workspace.css`, 'utf8')
const catalogCss = readFileSync(`${root}/apps/web/src/features/chronicles/components/chronicle-resource-catalog.css`, 'utf8')
const workspace = readFileSync(`${root}/apps/web/src/features/chronicles/components/ChronicleResourcesWorkspace.tsx`, 'utf8')
const catalog = readFileSync(`${root}/apps/web/src/features/chronicles/components/ChronicleResourceCatalog.tsx`, 'utf8')
const marker = '/* RESOURCES_VISUAL_HIERARCHY_V1 */'
const additionStart = css.indexOf(marker)
const addition = additionStart < 0 ? '' : css.slice(additionStart)

test('visual hierarchy is limited to the resources feature, not the global shell', () => {
  assert.match(addition, /\.chronicle-resources-workspace/)
  assert.match(addition, /\.chronicle-resource-catalog/)
  assert.doesNotMatch(addition, /\.app-header|\.app-primary-navigation|\.chronicle-detail__tabs/)
  assert.match(addition, /@media \(max-width: 760px\)/)
})

test('resource type navigation and collapsible search remain present and accessible', () => {
  assert.match(workspace, /role="tablist" aria-label="Tipos de recurso"/)
  assert.match(workspace, /aria-expanded=\{searchOpen\}/)
  assert.match(workspace, /chronicle-resources-workspace__search-toggle/)
  assert.match(css + addition, /focus-visible/)
})

test('the narrator linking action remains the primary, functional entry point', () => {
  assert.match(catalog, /chronicle-resource-catalog__create-launcher/)
  assert.match(catalog, /Añadir recurso existente/)
  assert.match(catalog, /Añadir a esta crónica/)
  assert.match(catalogCss + addition, /chronicle-resource-catalog__create-launcher/)
  assert.match(catalogCss + addition, /chronicle-resource-catalog__create-panel/)
})

test('list, detail, privacy and management controls are preserved', () => {
  for (const text of ['chronicle-resource-catalog__browser', 'chronicle-resource-catalog__detail', 'Guardar visibilidad', 'Quitar de esta crónica', 'Jugadores seleccionados']) {
    assert.ok(catalog.includes(text), `Missing existing resource action: ${text}`)
  }
  assert.match(catalogCss + addition, /chronicle-resource-catalog__browser li button\.is-active/)
  assert.match(catalogCss + addition, /chronicle-resource-catalog__detail-grid > article\.is-private/)
})
