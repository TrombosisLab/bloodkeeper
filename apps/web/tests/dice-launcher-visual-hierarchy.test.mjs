import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const css = await readFile(
  new URL('../src/features/chronicles/components/chronicle-play-workspace.css', import.meta.url),
  'utf8',
)
const block = css.split('/* DICE_MODAL_ACTION_HIERARCHY_V1 */')[1] ?? ''

test('la preparación queda secundaria y el lanzamiento destaca en carmesí', () => {
  assert.match(block, /dice-roll-panel__form > button\[type="submit"\][\s\S]*?background: linear-gradient\(180deg, rgba\(121, 91, 43, \.76\), rgba\(82, 61, 30, \.82\)\)/)
  assert.match(block, /dice-pool-preview__heading > button[\s\S]*?background: linear-gradient\(180deg, #b93b4c, #982d3c\)/)
})

test('la reserva y los dados de hambre tienen acentos propios', () => {
  assert.match(block, /dice-pool-preview[\s\S]*?border-left: 3px solid var\(--play-gold\)/)
  assert.match(block, /dice-pool-preview__totals div:nth-child\(3\) dd[\s\S]*?color: #e1c27d/)
  assert.match(block, /dice-pool-preview__totals div:nth-child\(5\) dd[\s\S]*?color: #ef8995/)
})

test('en móvil las opciones y el resumen se compactan sin cambiar escritorio', () => {
  assert.match(block, /@media \(max-width: 760px\)[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/)
  assert.match(block, /@media \(max-width: 460px\)[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/)
})

test('los modos de control y disciplina separan contexto, datos y acción', () => {
  assert.match(block, /DICE_MODAL_MODE_VISUAL_HIERARCHY_V1/)
  assert.match(block, /\.rouse-check__toolbar[\s\S]*?grid-template-columns: minmax\(0, 1fr\) auto/)
  assert.match(block, /\.discipline-rouse-panel__summary[\s\S]*?border-left: 2px solid var\(--play-gold\)/)
  assert.match(block, /\.discipline-rouse-panel__form > button[\s\S]*?background: linear-gradient\(180deg, #b93b4c, #982d3c\)/)
})

test('Dados d10 agrupa sus opciones y destaca la preparación en dorado', () => {
  assert.match(block, /data-manual-variant="d10"[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/)
  assert.match(block, /dice-roll-panel__form > button\[type="submit"\][\s\S]*?background: linear-gradient\(180deg, rgba\(121, 91, 43, \.76\), rgba\(82, 61, 30, \.82\)\)/)
})
