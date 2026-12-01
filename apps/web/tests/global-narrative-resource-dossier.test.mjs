import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read=path=>readFileSync(fileURLToPath(new URL(path,import.meta.url)),'utf8')
const component=read('../src/features/resources/components/GlobalNarrativeResourceDossier.tsx')
const library=read('../src/features/resources/components/ResourceLibrary.tsx')
const css=read('../src/features/resources/components/global-narrative-resource-dossier.css')

test('location, artifact and document each receive a typed narrator dossier editor',()=>{
  for(const key of ['locationDossier','artifactDossier','documentDossier'])assert.ok(component.includes(key))
  assert.match(component,/sharedFields:Array\.isArray\(dossier\.sharedFields\)[\s\S]*?:\[\]/)
  assert.match(component,/Compartir este campo con los jugadores/)
  assert.match(component,/Información privada del Narrador/)
  assert.match(library,/setNarrativeDossier\(sheet\)/)
  assert.match(library,/\[key\]:profile/)
})

test('resource dossier layout supports narrow screens, keyboard semantics and reduced motion',()=>{
  assert.match(component,/role="dialog" aria-modal="true"/)
  assert.match(component,/aria-labelledby=/)
  assert.match(css,/@media\(max-width:640px\)/)
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/)
  assert.match(css,/grid-template-columns:minmax\(0,1fr\)/)
})
