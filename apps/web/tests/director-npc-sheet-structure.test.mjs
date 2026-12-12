import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const read = path => readFile(new URL(path, import.meta.url), 'utf8')

test('la consulta del PNJ agrupa mecánicas y reserva la lista técnica para campos desconocidos', async () => {
  const [sheet, sections] = await Promise.all([
    read('../src/features/chronicles/components/DirectorResourceSheet.tsx'),
    read('../src/features/chronicles/components/DirectorNpcSheetSections.tsx'),
  ])
  assert.match(sheet, /resource\.kind === 'npc' \? directorNpcUnknownRows/)
  assert.match(sheet, /DirectorNpcSheetSections metadata=/)
  assert.match(sections, /Atributos del PNJ/)
  assert.match(sections, /Habilidades · 27/)
  assert.match(sections, /Disciplinas, poderes y capacidades/)
  assert.match(sections, /Historia y relaciones/)
  assert.match(sections, /Sociales: \['Trato con Animales'/)
  assert.match(sections, /specialties\.filter\(item => item\.skillKey === name/)
  const interpretationStart = sheet.indexOf("view === 'interpretation'")
  const npcSectionsStart = sheet.indexOf("resource.kind === 'npc' ? <DirectorNpcSheetSections")
  const rollStart = sheet.indexOf('<DirectorNpcQuickRoll')
  assert.ok(interpretationStart >= 0 && interpretationStart < npcSectionsStart)
  assert.match(sheet.slice(interpretationStart, npcSectionsStart), /data\.summary[\s\S]*data\.narratorNotes/)
  assert.ok(npcSectionsStart < rollStart)
  assert.doesNotMatch(sheet.slice(sheet.indexOf('</> : <>', interpretationStart), npcSectionsStart), /<h3>Descripción<\/h3>|Notas privadas/)
})

test('la consulta rápida del PNJ prioriza mecánicas y reserva narrativa para Interpretación', async () => {
  const sheet = await read('../src/features/chronicles/components/DirectorResourceSheet.tsx')
  const interpretationStart = sheet.indexOf("view === 'interpretation'")
  const sheetStart = sheet.indexOf('</> : <>', interpretationStart)
  assert.ok(interpretationStart >= 0 && sheetStart > interpretationStart)
  const interpretation = sheet.slice(interpretationStart, sheetStart)
  const sheetView = sheet.slice(sheetStart)
  assert.match(interpretation, /data\.summary/)
  assert.match(interpretation, /data\.narratorNotes/)
  const mechanicsIndex = sheetView.indexOf('<DirectorNpcSheetSections')
  const rollIndex = sheetView.indexOf('<DirectorNpcQuickRoll')
  assert.ok(mechanicsIndex >= 0 && rollIndex > mechanicsIndex)
  assert.doesNotMatch(sheetView.slice(0, mechanicsIndex), /<h3>Descripción<\/h3>|Notas privadas/)
  assert.match(sheetView, /resource\.kind !== 'npc'/)
})


test('las fichas distinguen puntuaciones ausentes y ofrecen tirada rápida privada del PNJ', async () => {
  const [sections, quickRoll, panel] = await Promise.all([
    read('../src/features/chronicles/components/DirectorNpcSheetSections.tsx'),
    read('../src/features/chronicles/components/DirectorNpcQuickRoll.tsx'),
    read('../src/features/dice/components/DiceRollPanel.tsx'),
  ])
  assert.match(sections, /: 'No definido'/)
  assert.match(sections, /Math\.min\(10, values\[name\]\)/)
  assert.match(sections, /repeat\(10 - value\)/)
  assert.match(sections, /score\(attributes, name\)\} de 10/)
  assert.match(sections, /: '—'/)
  assert.match(quickRoll, /Hambre del PNJ/)
  assert.match(quickRoll, /useState<'private' \| 'contextual'>\('private'\)/)
  assert.match(quickRoll, /manualPreset=\{\{ pool, hunger: diceHunger, .*visibility \}\}/)
  assert.match(panel, /manualPreset\?\.visibility \?\? 'contextual'/)
  assert.match(quickRoll, /useDiceReveal/)
})


test('al vincular un recurso la actualización del padre no ocurre dentro del updater de estado', async () => {
  const desk = await read('../src/features/chronicles/components/DirectorDesk.tsx')
  assert.match(desk, /const next=\[\.\.\.\(links\?\?\[\]\)\.filter\(x=>x\.id!==item\.id\),item\];setLinks\(next\);onLinksChange\(next\)/)
  assert.doesNotMatch(desk, /setLinks\(prev=>\{[^}]*onLinksChange/)
})
