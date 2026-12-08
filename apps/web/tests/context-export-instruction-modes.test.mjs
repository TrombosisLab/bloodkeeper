import test from 'node:test'
import assert from 'node:assert/strict'
import { CONTEXT_EXPORT_INSTRUCTION_MODES, RESEARCH_DOSSIER_PDF_INSTRUCTIONS, PDF_PACKAGE_INSTRUCTIONS, toggleExclusiveInstructionMode } from '../src/features/chronicles/domain/context-visual-package.ts'

test('context export exposes the three mutually exclusive instruction modes', () => {
  assert.deepEqual(Object.keys(CONTEXT_EXPORT_INSTRUCTION_MODES), ['analysis', 'dossierPdf', 'illustratedChroniclePdf'])
  assert.match(CONTEXT_EXPORT_INSTRUCTION_MODES.analysis.instructions, /entrada global de Historia \(GH\)/)
  assert.equal(CONTEXT_EXPORT_INSTRUCTION_MODES.dossierPdf.instructions, RESEARCH_DOSSIER_PDF_INSTRUCTIONS)
  assert.equal(CONTEXT_EXPORT_INSTRUCTION_MODES.illustratedChroniclePdf.instructions, PDF_PACKAGE_INSTRUCTIONS)
})

test('research dossier asks for a sourced, designed PDF without inventing evidence', () => {
  assert.match(RESEARCH_DOSSIER_PDF_INSTRUCTIONS, /Crea y entrega un PDF/)
  assert.match(RESEARCH_DOSSIER_PDF_INSTRUCTIONS, /Historia global \(GH\)/)
  assert.match(RESEARCH_DOSSIER_PDF_INSTRUCTIONS, /No inventes hechos, fechas, conexiones/)
  assert.match(RESEARCH_DOSSIER_PDF_INSTRUCTIONS, /todas las fotos y mapas autorizados/)
  assert.match(RESEARCH_DOSSIER_PDF_INSTRUCTIONS, /revisa visualmente todas sus páginas/)
})

test('illustrated chronicle preserves source-grounded narrative and all authorized visual material', () => {
  assert.match(PDF_PACKAGE_INSTRUCTIONS, /historia ilustrada de la partida/)
  assert.match(PDF_PACKAGE_INSTRUCTIONS, /entradas de Historia global/)
  assert.match(PDF_PACKAGE_INSTRUCTIONS, /Usa todas las fotos y mapas autorizados/)
  assert.match(PDF_PACKAGE_INSTRUCTIONS, /sin inventar/)
})

test('checking a new mode replaces the old one and unchecking the active mode clears selection', () => {
  let selected = 'analysis'
  selected = toggleExclusiveInstructionMode(selected, 'dossierPdf', true)
  assert.equal(selected, 'dossierPdf')
  selected = toggleExclusiveInstructionMode(selected, 'illustratedChroniclePdf', true)
  assert.equal(selected, 'illustratedChroniclePdf')
  selected = toggleExclusiveInstructionMode(selected, 'illustratedChroniclePdf', false)
  assert.equal(selected, null)
  assert.equal(toggleExclusiveInstructionMode('dossierPdf', 'analysis', false), 'dossierPdf')
})
