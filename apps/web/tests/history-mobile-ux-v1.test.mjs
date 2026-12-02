import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const component = readFileSync(
  new URL('../src/features/history/components/GlobalHistoryPage.tsx', import.meta.url),
  'utf8',
)
const styles = readFileSync(
  new URL('../src/features/history/components/global-history-page.css', import.meta.url),
  'utf8',
)

test('Historia abre el detalle en móvil y ofrece retorno accesible al listado', () => {
  assert.match(component, /mobileDetailOpen/)
  assert.match(component, /aria-label="Volver al listado"/)
  assert.match(component, /setMobileDetailOpen\(true\)/)
  assert.match(component, /setMobileDetailOpen\(false\)/)
  assert.match(styles, /HISTORY_MOBILE_UX_V2/)
  assert.match(styles, /@media\s*\(max-width:\s*760px\)/)
  assert.match(styles, /global-history:not\(\.is-mobile-detail-open\) \.global-history__detail/)
  assert.match(styles, /global-history\.is-mobile-detail-open \.global-history__timeline/)
})

test('La imagen no hereda el degradado global de los botones', () => {
  assert.match(component, /className="history-image-button"/)
  assert.match(styles, /history-figure > button\.history-image-button[\s\S]*?background-image:\s*none/)
})

test('Las categorías móviles forman una fila deslizable y la imagen cabe en pantalla', () => {
  assert.match(styles, /flex-wrap:\s*nowrap/)
  assert.match(styles, /overflow-x:\s*auto/)
  assert.match(styles, /max-height:\s*min\(55svh,\s*480px\)/)
})
