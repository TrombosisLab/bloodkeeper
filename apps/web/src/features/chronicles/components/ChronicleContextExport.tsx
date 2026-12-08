import { useEffect, useRef, useState } from 'react'
import type { ChronicleApiSnapshot } from '../types/chronicle-api.types.ts'
import { buildChronicleContext } from '../domain/chronicle-context-export.ts'
import { CONTEXT_EXPORT_INSTRUCTION_MODES, toggleExclusiveInstructionMode } from '../domain/context-visual-package.ts'
import type { ContextExportInstructionMode } from '../domain/context-visual-package.ts'
import { loadChronicleExport } from '../infrastructure/chronicle-context-export.api.ts'
import './chronicle-context-export.css'
import { ChronicleVisualPackage } from './ChronicleVisualPackage.tsx'
import { ChronicleRelationshipExport } from './ChronicleRelationshipExport.tsx'

export function ChronicleContextExport({ chronicle, active = true }: { readonly chronicle: ChronicleApiSnapshot; readonly active?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const request = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [document, setDocument] = useState('')
  const [error, setError] = useState('')
  const [instructionMode, setInstructionMode] = useState<ContextExportInstructionMode | null>('analysis')
  const [kind, setKind] = useState<'context' | 'relationships'>('context')
  function clear() {
    request.current?.abort()
    request.current = null
    setBusy(false)
    setDocument('')
    setError('')
  }
  useEffect(() => {
    if (!active) { dialog.current?.close(); clear() }
    return () => { request.current?.abort(); request.current = null }
  }, [active, chronicle.id])

  async function generate() {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setBusy(true); setError(''); setDocument('')
    const timeout = window.setTimeout(() => controller.abort(), 60000)
    try {
      const sources = await loadChronicleExport(chronicle, controller.signal)
      if (request.current === controller) setDocument(buildChronicleContext(sources))
    } catch (cause) {
      if (request.current === controller) setError(controller.signal.aborted ? 'La consulta superó 60 segundos. Puedes reintentar; no se generó un archivo parcial.' : cause instanceof Error ? cause.message : 'No se pudo generar el contexto.')
    } finally {
      window.clearTimeout(timeout)
      if (request.current === controller) { request.current = null; setBusy(false) }
    }
  }
  function open() {
    clear(); setInstructionMode('analysis'); setKind('context')
    dialog.current?.showModal()
    void generate()
  }
  function download() {
    const instructions = instructionMode ? CONTEXT_EXPORT_INSTRUCTION_MODES[instructionMode].instructions : ''
    const content = document + (instructions ? '\n\n' + instructions : '')
    const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }))
    const link = window.document.createElement('a')
    const name = chronicle.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 80) || 'cronica'
    link.href = url
    link.download = `contexto-${name}-${new Date().toISOString().slice(0, 10)}.md`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const selectedInstructions = instructionMode ? CONTEXT_EXPORT_INSTRUCTION_MODES[instructionMode].instructions : ''
  const bytes = new TextEncoder().encode(document + (selectedInstructions ? '\n\n' + selectedInstructions : '')).byteLength
  return <>
    <button className="summary-inline-button" type="button" onClick={open}>Exportar contexto</button>
    <dialog ref={dialog} className="chronicle-context-export" aria-labelledby="chronicle-context-export-title" onClose={clear}>
      <header><div><small>CRÓNICA · INFORMACIÓN COMPARTIDA</small><h2 id="chronicle-context-export-title">Exportar contexto</h2></div><button type="button" onClick={() => dialog.current?.close()} aria-label="Cerrar exportación">Cerrar</button></header>
      <div className="chronicle-context-export__content">
        <label className="chronicle-context-export__option">Qué quieres exportar <select aria-label="Qué quieres exportar" value={kind} onChange={event => { const next = event.target.value as 'context' | 'relationships'; clear(); setKind(next); if (next === 'context') void generate() }}><option value="context">Contexto de la crónica</option><option value="relationships">Relaciones compartidas</option></select></label>
        {kind === 'relationships' ? <ChronicleRelationshipExport chronicle={chronicle} /> : <>
        <p>Historia global publicada, sesiones realizadas, hitos de historias compartidas, notas publicadas, Sala de investigación y mapas compartidos. Historia global y datos sin fecha se separan de la cronología de sesiones.</p>
        <p className="chronicle-context-export__notice">No incluye guiones, notas o mapas privados ni fichas completas. El Markdown es solo texto; el ZIP opcional añade fotos y mapas autorizados. Revisa el contenido antes de compartirlo: lo descargado deja de estar protegido por los permisos de la web. No se envía a ninguna IA.</p>
        {busy ? <p role="status">Consultando fuentes autorizadas…</p> : null}
        {error ? <div role="alert"><p>{error}</p><button type="button" onClick={() => void generate()}>Reintentar</button></div> : null}
        {document ? <>
          <p>Vista previa · {(bytes / 1024).toFixed(1)} KiB · Markdown de texto</p>
          <pre tabIndex={0} aria-label="Vista previa del contexto">{document}</pre>
          <fieldset className="chronicle-context-export__instruction-modes">
            <legend>Instrucciones para IA (selecciona como máximo una)</legend>
            {(['analysis', 'dossierPdf', 'illustratedChroniclePdf'] as const).map(mode => {
              const option = CONTEXT_EXPORT_INSTRUCTION_MODES[mode]
              return <label key={mode}>
                <input type="checkbox" name="context-export-instruction-mode" checked={instructionMode === mode} onChange={event => setInstructionMode(current => toggleExclusiveInstructionMode(current, mode, event.target.checked))} />
                <span><strong>{option.label}</strong><small>{option.description}</small></span>
              </label>
            })}
          </fieldset>
          <details><summary>Ver instrucciones para IA</summary><pre>{selectedInstructions || 'No se añadirán instrucciones al archivo.'}</pre></details>
          <ChronicleVisualPackage chronicle={chronicle} scope="shared" includeInstructions={instructionMode !== null} instructionMode={instructionMode} />
        </> : null}
        </>}
      </div>
      <footer><span>Se genera en memoria, sin guardar archivos en el servidor.</span>{kind === 'context' ? <button type="button" disabled={busy || !document} onClick={download}>Descargar .md</button> : null}</footer>
    </dialog>
  </>
}
