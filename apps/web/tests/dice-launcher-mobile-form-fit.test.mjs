import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const css = readFileSync(new URL('../src/features/chronicles/components/chronicle-play-workspace.css', import.meta.url), 'utf8')
const block = css.split('/* DICE_LAUNCHER_MOBILE_FORM_FIT_V1 */')[1] ?? ''

test('los formularios del lanzador se apilan solo en móvil estrecho', () => {
  assert.match(block, /@media\s*\(max-width:\s*460px\)/)
  assert.match(block, /chronicle-play-workspace__dice-modal-body \.dice-roll-panel__form[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)/)
  assert.match(block, /data-manual-variant="d10"[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)/)
  assert.match(block, /\.dice-roll-panel__form > \*[\s\S]*?min-width:\s*0/)
  assert.match(block, /:where\(input, select, textarea\)[\s\S]*?width:\s*100%[\s\S]*?min-width:\s*0/)
  assert.match(block, /button\[type="submit"\][\s\S]*?width:\s*100%/)
  assert.doesNotMatch(block, /!important/)
})

test('el ajuste no redefine la distribución de escritorio', () => {
  assert.doesNotMatch(block, /@media\s*\(min-width/)
  assert.doesNotMatch(block, /\.chronicle-play-workspace__dice-modal-body\s*\{/)
})
