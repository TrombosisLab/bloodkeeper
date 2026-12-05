import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const component = await readFile(new URL('../src/features/chronicles/components/DirectorDesk.tsx', import.meta.url), 'utf8')
const styles = await readFile(new URL('../src/features/chronicles/components/director-desk.css', import.meta.url), 'utf8')

test('la mesa conserva Dirigir sesión y abre el detalle de la escena en una ventana amplia', () => {
  assert.match(component, /function DirectorDesk\(/)
  assert.match(component, />Dirigir escena<\/button>/)
  assert.match(component, /<dialog ref=\{sceneDialog\} className="director-scene-dialog"/)
  assert.match(styles, /width:min\(1100px,94vw\)/)
})

test('la escena divide su contenido en los ocho apartados acordados', () => {
  const labels = ['Dirección', 'Lectura en mesa', 'Localizaciones', 'Pistas', 'PNJ', 'Tiradas', 'Consecuencias', 'Recursos']
  for (const label of labels) assert.ok(component.includes(`label: '${label}'`), `Falta la pestaña ${label}`)
  assert.match(component, /role="tablist"/)
  assert.match(component, /aria-selected=\{activeTab === tab\.id\}/)
  assert.match(component, /ArrowLeft.*ArrowRight.*Home.*End/)
})

test('la lectura para jugadores queda separada de notas y campos privados', () => {
  assert.match(component, /LECTURA EN MESA · PARA LEER A LOS JUGADORES/)
  assert.match(component, /scene\.narrativeContext\?\.readAloud/)
  assert.doesNotMatch(component, /sceneDetails\.map/)
  assert.match(component, /narrativeContext\?\.activationCondition/)
  assert.match(component, /narrativeContext\?\.clueAvailability/)
  assert.match(component, /narrativeContext\?\.suggestedRolls/)
  assert.match(component, /narrativeContext\?\.successConsequences/)
})

test('los PNJ y demás recursos vinculados abren sus fichas desde la escena', () => {
  assert.match(component, /category="location"/)
  assert.match(component, /category="clue"/)
  assert.match(component, /category="npc"/)
  assert.match(component, /<DirectorResourceSheet/)
  assert.match(component, /onLinksChange\(items\)/)
  assert.match(component, /Ver ficha ›/)
  assert.match(component, /category === 'clue'.*resource\.kind === 'artifact'.*resource\.kind === 'document'/)
})

test('cerrar el diálogo devuelve el foco y mantiene la selección y la posición', () => {
  assert.match(component, /bk:director-scene:\$\{chronicleId\}:\$\{sessionId\}/)
  assert.match(component, /dialogTrigger\.current = trigger/)
  assert.match(component, /previousScroll\.current = \{ x: window\.scrollX, y: window\.scrollY \}/)
  assert.match(component, /trigger\.focus\(\{ preventScroll: true \}\)/)
  assert.match(component, /window\.scrollTo\(scroll\.x, scroll\.y\)/)
  assert.match(component, /event\.clientX < box\.left[\s\S]*?closeSceneDialog\(\)/)
})

test('el modal ocupa el viewport en móvil, conserva scroll interno y controles táctiles', () => {
  assert.match(styles, /@media\(max-width:760px\)/)
  assert.match(styles, /height:100dvh/)
  assert.match(styles, /overflow:auto;overscroll-behavior:contain/)
  assert.match(styles, /min-height:44px/)
  assert.match(styles, /overflow-x:auto/)
})
