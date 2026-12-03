import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const domain = readFileSync(new URL('../src/features/chronicles/domain/chronicle-narrator-export.ts', import.meta.url), 'utf8')
const loader = readFileSync(new URL('../src/features/chronicles/infrastructure/chronicle-narrator-export.api.ts', import.meta.url), 'utf8')
const component = readFileSync(new URL('../src/features/chronicles/components/ChronicleNarratorExport.tsx', import.meta.url), 'utf8')

test('narrator Markdown distinguishes session plans, actual outcomes, scenes and world moves', () => {
  assert.match(domain, /Preparación privada de sesiones y escenas/)
  assert.match(domain, /Acontecimientos confirmados tras jugar/)
  assert.match(domain, /pendiente; no se presume que haya ocurrido/)
  assert.match(domain, /Movimientos del mundo y relojes narrativos/)
  assert.match(domain, /No se genera un archivo parcial/)
})

test('private JSON export is versioned, narrator-gated, bounded, and deliberately excludes image/map payloads', () => {
  assert.match(domain, /schema: 'bloodkeeper\.ai-narrative-context', schemaVersion: '1\.2\.0', privacy: 'narrator_private'/)
  assert.match(domain, /capabilities/)
  assert.match(domain, /input\.viewerUserId !== input\.narratorId/)
  assert.match(domain, /EXPORT_MAX_BYTES/)
  assert.doesNotMatch(domain.slice(domain.indexOf('export function buildNarratorJson')), /imageUrl|mapImage|base64/i)
})

test('private export loads narrator-only backdrop and scene workspaces through authenticated endpoints', () => {
  assert.match(loader, /get<BackdropSnapshot>\('\/backdrop'\)/)
  assert.match(loader, /sessionWorkspaceApi\.load\(chronicle\.id, session\.id, signal\)/)
  assert.match(loader, /'\/relationships\/me'/)
  assert.match(loader, /privateRelationships\.ownerId !== notebook\.viewerUserId/)
  assert.match(component, /Descargar privado \.json/)
  assert.match(component, /Descargar privado \.md/)
})

test('relationship narrative editor is folded, asymmetric per owner, and hidden from shared-map editing', () => {
  const ui = readFileSync(new URL('../src/features/chronicle-space/components/RelationshipMaps.tsx', import.meta.url), 'utf8')
  assert.match(ui, /scope==='private'\?<details className="relationship-narrative"/)
  assert.match(ui, /Contexto narrativo privado/)
  assert.match(ui, /narrative:relationNarrative/)
})
