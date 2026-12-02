import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = process.env.BLOODKEEPER_ROOT ?? fileURLToPath(new URL('../../../', import.meta.url))
const component = readFileSync(`${root}/apps/web/src/features/chronicles/components/ChronicleResourceCatalog.tsx`, 'utf8')
const css = readFileSync(`${root}/apps/web/src/features/chronicles/components/chronicle-resources-workspace.css`, 'utf8')
const marker = '/* RESOURCES_DETAIL_HIERARCHY_V1 */'
const refinement = css.slice(css.indexOf(marker))

test('narrator notes and visibility are grouped under a clear management heading', () => {
  assert.match(component, /<section className="chronicle-resource-catalog__management" aria-label="Gestión de la crónica">/)
  assert.match(component, /chronicle-resource-catalog__management-heading">Gestión de la crónica/)
  assert.match(component, /className="is-private"/)
  assert.match(component, /chronicle-resource-catalog__visibility-editor/)
  assert.match(refinement, /chronicle-resource-catalog__management/)
  assert.match(refinement, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/)
})

test('registration dates are collapsed by default and remain available accessibly', () => {
  assert.match(component, /<details className="chronicle-resource-catalog__record">/)
  assert.match(component, /<summary>Registro <span>Fechas y actualizaciones<\/span><\/summary>/)
  assert.match(component, /displayDate\(selected\.createdAt\)/)
  assert.match(component, /displayDate\(selected\.updatedAt\)/)
  assert.match(refinement, /\.chronicle-resource-catalog__record\[open\]/)
})

test('the linking, visibility, and detach behavior remains present', () => {
  for (const text of ['Añadir recurso existente', 'Añadir a esta crónica', 'Guardar visibilidad', 'Quitar de esta crónica']) {
    assert.ok(component.includes(text), `Missing existing action: ${text}`)
  }
  assert.match(refinement, /detail-heading > div:last-child > button:hover/)
})

test('the refinement stays local and adapts the management group for narrow screens', () => {
  assert.match(refinement, /@media \(max-width: 760px\)/)
  assert.match(refinement, /grid-template-columns: minmax\(0, 1fr\)/)
  assert.doesNotMatch(refinement, /\.app-header|#app-primary-navigation|chronicle-section-.*-tab/)
})
