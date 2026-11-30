import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const root = new URL('../src/features/chronicles/components/', import.meta.url)
const panel = await readFile(new URL('ChronicleSessionPanel.tsx', root), 'utf8')
const sidebar = await readFile(new URL('ChronicleSessionOperationalSidebar.tsx', root), 'utf8')
const styles = await readFile(new URL('chronicle-session-panel.css', root), 'utf8')

test('Sesiones responde al ancho real de su contenedor en escritorio, tablet y móvil', () => {
  assert.match(styles, /container-name:\s*sessions-workspace/)
  assert.match(styles, /@container sessions-workspace \(max-width: 1240px\)/)
  assert.match(styles, /@container sessions-workspace \(max-width: 920px\)/)
  assert.match(styles, /@container sessions-workspace \(max-width: 760px\)/)
  assert.match(styles, /grid-template-columns: minmax\(0, 1fr\) !important/)
})

test('Tiradas apila lanzador e historial para darles anchura legible', () => {
  assert.match(styles, /chronicle-session-panel__dice-context \{[\s\S]*?grid-template-columns: minmax\(0, 1fr\) !important/)
  assert.match(styles, /chronicle-session-panel__dice-context > \* \{[\s\S]*?min-width: 0/)
})

test('el historial de sesiones permite buscar y filtrar sin cambiar el orden recibido', () => {
  assert.match(panel, /aria-label="Buscar sesiones por título, fecha o resumen"/)
  assert.match(panel, /aria-label="Filtrar sesiones por estado"/)
  assert.match(panel, /normalizeSessionSearch\(sessionSearchQuery\.trim\(\)\)/)
  assert.match(panel, /visibleSessions\.map/)
  assert.match(panel, /No hay sesiones que coincidan/)
})

test('el alta mantiene los campos y recoge el resumen posterior en un desplegable opcional', () => {
  assert.match(panel, /formFields\([\s\S]*?'create-session',[\s\S]*?true,/)
  assert.match(panel, /Registro para después de jugar/)
  assert.match(panel, /name=\{`\$\{prefix\}-summary`\}/)
  assert.match(panel, /name=\{`\$\{prefix\}-narrator-notes`\}/)
  assert.match(panel, /requestFromForm\(createForm\)/)
})

test('la acción de asistencia distingue gestión abierta de consulta solo lectura', () => {
  assert.match(sidebar, /session\.status === 'preparation' \? 'Asistencia prevista' : 'Asistencia registrada'/)
  assert.match(sidebar, /session\.status === 'preparation' \? 'Gestionar asistencia' : 'Consultar asistencia'/)
})

test('la portada conserva un tamaño acotado y proporción consistente', () => {
  assert.match(styles, /chronicle-session-panel__visual-frame \{[\s\S]*?height: clamp\(12rem, 24vw, 21rem\)/)
  assert.match(styles, /aspect-ratio: 16 \/ 9/)
})
