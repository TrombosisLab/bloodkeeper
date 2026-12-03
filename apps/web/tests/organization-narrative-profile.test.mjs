import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('global organization resource opens an optional structured dossier without a new resource model', () => {
  const library = read('../src/features/resources/components/ResourceLibrary.tsx')
  const dossier = read('../src/features/resources/components/GlobalOrganizationDossier.tsx')
  assert.match(library, /organizationDossier/)
  assert.match(library, /Dossier de organización guardado/)
  for (const label of ['Objetivo público', 'Ideología y principios', 'Liderazgo conocido', 'Áreas de influencia', 'Objetivo real', 'Operaciones en curso', 'Próximos movimientos']) {
    assert.ok(dossier.includes(label), `missing organization field: ${label}`)
  }
  assert.match(dossier, /Compartir este campo con los jugadores/)
  assert.match(dossier, /maxLength=\{5000\}/)
  assert.match(dossier, /details className="global-organization-dossier__private"/)
})

test('organization dossier layout adapts to narrow screens and respects reduced motion', () => {
  const css = read('../src/features/resources/components/global-organization-dossier.css')
  assert.match(css, /@media\s*\(max-width:\s*640px\)/)
  assert.match(css, /grid-template-columns:minmax\(0,1fr\)/)
  assert.match(css, /prefers-reduced-motion:\s*reduce/)
})

test('player shared context projects only narrator-selected organization public fields', () => {
  const controller = read('../../api/src/chronicles/presentation/chronicle-notebook.controller.ts')
  const validator = read('../../api/src/chronicles/presentation/npc-narrative-validation.ts')
  const referenceController = read('../../api/src/chronicles/presentation/chronicle-notebook.controller.ts')
  const details = read('../src/features/notebook/components/NotebookResourceDetails.tsx')
  assert.match(controller, /organizationProfile:\s*organizationPublicProfile\(resource\.metadata\)/)
  assert.match(referenceController, /organizationProfile:\s*targetType === 'ORGANIZATION' \? organizationPublicProfile\(row\.metadata\) : null/)
  assert.match(referenceController, /metadata:\s*narrator \? row\.metadata : null/)
  assert.match(details, /Información pública de la organización/)
  assert.match(validator, /sharedFields/)
  assert.match(validator, /organizationNarrativeFields/)
})
