import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = readFileSync(new URL('../src/features/chronicles/components/ChronicleResourceCatalog.tsx', import.meta.url), 'utf8')

test('el dossier completo solo se ofrece al consultar una organización vinculada', () => {
  assert.match(source, /kind === 'organization' \? <button[\s\S]*?Abrir dossier narrativo<\/button> : null\}/)
  assert.match(source, /kind === 'organization' && selected && organizationDossierOpen \? <GlobalOrganizationDossier/)
  assert.match(source, /metadata: selected\.metadata[\s\S]*?as Record<string, unknown>/)
})

test('guardar el dossier actualiza metadata de la ficha global y vuelve a cargar la selección', () => {
  assert.match(source, /fetch\('\/api\/library\/resources\/' \+ selected\.id/)
  assert.match(source, /method: 'PATCH',[\s\S]*?body: JSON\.stringify\(\{ metadata: \{ \.\.\.metadata, organizationDossier: profile \} \}\)/)
  assert.match(source, /await load\(selected\.id\)/)
})

test('el acceso conserva el contrato privado de narrador del dossier compartido', () => {
  const dossier = readFileSync(new URL('../src/features/resources/components/GlobalOrganizationDossier.tsx', import.meta.url), 'utf8')
  assert.match(dossier, /Inteligencia del Narrador/)
  assert.match(dossier, /Compartir este campo con los jugadores/)
  assert.match(dossier, /sharedFields: Object\.fromEntries|sharedFields: PublicKey\[\]/)
})
