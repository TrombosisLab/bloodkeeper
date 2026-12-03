import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const mapPage = readFileSync(
  fileURLToPath(new URL('../src/features/map/components/ChronicleMapPage.tsx', import.meta.url)),
  'utf8',
)

test('el mapa permite iniciar con teclado una interacción en un punto accesible', () => {
  assert.match(mapPage, /className=\{['"]chronicle-map-canvas/)
  assert.match(mapPage, /role="application"/)
  assert.match(mapPage, /tabIndex=\{0\}/)
  assert.match(mapPage, /Pulsa Intro o Espacio/)
  assert.match(mapPage, /event\.key !== 'Enter' && event\.key !== ' '/)
  assert.match(mapPage, /openMapInteractionAt\(\{ x: \.5, y: \.5 \}\)/)
  assert.match(mapPage, /if \(workspace\?\.canManage && !editing\) return/)
})

test('el diálogo de recurso tiene un cierre explícito y no depende del fondo', () => {
  const backdrop = mapPage.match(/className="chronicle-map-resource-backdrop"[^>]*>/)?.[0] ?? ''
  assert.notEqual(backdrop, '')
  assert.doesNotMatch(backdrop, /onClick=/)
  assert.match(mapPage, /className="chronicle-map-dialog__close" onClick=\{closeResourcePreview\}/)
})
