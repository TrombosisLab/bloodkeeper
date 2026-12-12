import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/features/chronicles/components/chronicle-story-workspace.css', import.meta.url), 'utf8')
const sharedListRule = css.match(/\.story-workspace--shared \.story-browser__list\s*\{[^}]*grid-auto-rows:\s*max-content[^}]*\}/)?.[0]

test('las tarjetas compartidas crecen según su contenido sin solaparse', () => {
  assert.ok(sharedListRule, 'debe existir un ajuste de filas específico para la lista compartida')
  assert.match(sharedListRule, /grid-auto-rows:\s*max-content/)
  assert.match(css, /\.story-workspace--shared button\.story-card--shared\s*\{[^}]*padding:/s)
  assert.match(css, /\.story-workspace--shared \.story-card__shared-heading strong\s*\{[^}]*overflow-wrap:\s*anywhere;[^}]*white-space:\s*normal;/s)
  assert.doesNotMatch(css, /\.story-workspace--shared \.story-card__shared-heading strong\s*\{[^}]*text-overflow:\s*ellipsis;/s)
})
