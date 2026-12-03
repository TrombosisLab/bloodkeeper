import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const component = readFileSync(new URL('../src/features/chronicles/components/ChronicleResourcesWorkspace.tsx', import.meta.url), 'utf8')
const styles = readFileSync(new URL('../src/features/chronicles/components/chronicle-resources-workspace.css', import.meta.url), 'utf8')

test('resource search is collapsed by default and accessible', () => {
  assert.match(component, /useState\(false\)/)
  assert.match(component, /aria-expanded=\{searchOpen\}/)
  assert.match(component, /aria-controls="chronicle-resources-search-field"/)
  assert.match(component, /searchOpen \? 'Cerrar búsqueda' : 'Buscar'/)
  assert.match(component, /type="search" value=\{query\}/)
})

test('closing search preserves the current query; changing category resets it', () => {
  assert.match(component, /onClick=\{\(\) => setSearchOpen\(\(open\) => !open\)\}/)
  assert.match(component, /onChange=\{\(event\) => setQuery\(event\.target\.value\)\}/)
  assert.match(component, /setQuery\(''\)[\s\S]*setSearchOpen\(false\)/)
  assert.match(component, /query \? <span className="chronicle-resources-workspace__search-indicator">Filtro activo<\/span>/)
})

test('collapsed search styling is local to the resources workspace', () => {
  assert.match(styles, /RESOURCE_SEARCH_COLLAPSE_V1/)
  assert.match(styles, /\.chronicle-resources-workspace__search-toggle/)
  assert.match(styles, /:focus-visible/)
})
