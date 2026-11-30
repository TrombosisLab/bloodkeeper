import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const app = process.env.BLOODKEEPER_ROOT ?? process.cwd()
const component = readFileSync(`${app}/src/features/chronicles/components/ChronicleSharedSessionWorkspace.tsx`, 'utf8')
const css = readFileSync(`${app}/src/features/chronicles/components/chronicle-shared-session-workspace.css`, 'utf8')
const layout = css.slice(css.indexOf('/* SESIONES_DETAIL_IMAGE_LAYOUT_V1 */'))

test('la portada tiene un marco 16:9 estable e independiente del texto del título', () => {
  assert.match(component, /<SessionArtwork[^>]*variant="hero"/)
  assert.match(component, /<h2>\{title\(selected\)\}<\/h2>/)
  assert.match(layout, /detail-header[^\{]*\{\s*display:\s*grid/)
  assert.match(layout, /artwork--hero[^\{]*\{[^}]*aspect-ratio:\s*16\s*\/\s*9/)
  assert.match(layout, /object-fit:\s*cover/)
})

test('fecha, título y estado no comparten la fila flexible con la foto', () => {
  assert.match(layout, /detail-header > div\s*\{[^}]*grid-row:\s*2/)
  assert.match(layout, /detail-header > span\s*\{[^}]*grid-row:\s*2/)
  assert.match(layout, /grid-column:\s*1\s*\/\s*-1/)
})

test('el detalle sigue adaptándose a pantallas estrechas sin alterar navegación', () => {
  assert.match(layout, /@media \(max-width:\s*520px\)/)
  assert.match(layout, /grid-template-columns:\s*minmax\(0,\s*1fr\)/)
  assert.doesNotMatch(layout, /app-primary-navigation|chronicle-section-.*-tab/)
})
