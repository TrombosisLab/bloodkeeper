import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const css = await readFile(
  new URL('../src/features/chronicles/components/chronicle-session-dice-launcher.css', import.meta.url),
  'utf8',
)
const block = css.split('/* BLOODKEEPER_SESSIONS_DICE_MOBILE_FIT_V3 */')[1] ?? ''

test('el formulario de Sesiones evita columnas estrechas hasta 600 px', () => {
  assert.match(block, /@media \(max-width: 600px\)/)
  assert.match(block, /\.chronicle-session-dice-launcher__backdrop \.chronicle-session-dice-launcher__dialog \.dice-roll-panel__form\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\)/s)
  assert.match(block, /\.dice-roll-panel__form > \*\s*\{[^}]*grid-column: 1 \/ -1/s)
})

test('el selector de visibilidad y el botón quedan dentro del diálogo', () => {
  assert.match(block, /:where\(input, select, textarea\)\s*\{[^}]*width: 100%;[^}]*min-width: 0;[^}]*max-width: 100%/s)
  assert.match(block, /\.dice-roll-panel__form > button\s*\{\s*width: 100%;/s)
  assert.doesNotMatch(block, /chronicle-play-workspace/)
})
