import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const root = new URL('../src/', import.meta.url)
const resourceComponent = readFileSync(new URL('features/chronicles/components/ChronicleResourceCatalog.tsx', root), 'utf8')
const resourceStyles = readFileSync(new URL('features/chronicles/components/chronicle-resource-catalog.css', root), 'utf8')
const researchRoom = readFileSync(new URL('features/chronicle-space/components/ChronicleSpacePrototype.tsx', root), 'utf8')

test('la lista de recursos ofrece un salto accesible a la ficha en diseños apilados', () => {
  assert.match(resourceComponent, /chronicle-resource-catalog__jump-to-detail/)
  assert.match(resourceComponent, /aria-controls="chronicle-resource-catalog-detail"/)
  assert.match(resourceComponent, /detailRef\.current\?\.focus\(\{ preventScroll: true \}\)/)
  assert.match(resourceStyles, /@media \(max-width: 1250px\)[\s\S]*\.chronicle-resource-catalog__jump-to-detail \{ display: inline-flex/)
  assert.match(resourceStyles, /\.chronicle-resource-catalog__detail:focus/)
})

test('el ajuste de la pizarra en móvil conserva el zoom legible de la vista vertical', () => {
  assert.match(researchRoom, /matchMedia\('\(max-width: 760px\)'\)[\s\S]*setBoardZoom\(1\)[\s\S]*block: 'start'/)
})
