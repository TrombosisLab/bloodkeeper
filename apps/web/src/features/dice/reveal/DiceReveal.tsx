import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Reveal } from './presentation.mjs'
import { animateMotion, normalizeMotion, readMotion, saveMotion } from './motion-choice.mjs'
import './reveal.css'
import './motion-choice.css'

// An in-flight result belongs to one opening of one launcher, not the next one.
export function useDiceReveal(scope: string, mode: string, open: boolean, closeLauncher: () => void) {
  const opener = useRef<HTMLButtonElement>(null)
  const [motion, setMotion] = useState(readMotion)
  const token = useMemo(() => ({}), [scope, mode, open])
  const active = useRef<object | null>(null)
  const [result, setResult] = useState<Reveal | null>(null)
  useLayoutEffect(() => { active.current = open ? token : null; return () => { active.current = null } }, [open, token])
  useLayoutEffect(() => { setResult(null) }, [scope])
  function present(value: Reveal) {
    if (active.current !== token) return
    active.current = null
    setResult(value)
    closeLauncher()
  }
  const motionControl = <label className="bk-dice-motion-choice">Animación de dados
    <select value={motion} onChange={event => {
      const choice = normalizeMotion(event.currentTarget.value)
      setMotion(choice)
      saveMotion(choice)
    }}>
      <option value="auto">Automática</option>
      <option value="always">Siempre</option>
      <option value="still">Sin movimiento</option>
    </select>
  </label>
  return { opener, present, motionControl, overlay: result ? <DiceReveal value={result}
    animate={animateMotion(motion, window.matchMedia('(prefers-reduced-motion: reduce)').matches)} dismiss={() => {
    setResult(null)
    requestAnimationFrame(() => opener.current?.focus({ preventScroll: true }))
  }} /> : null }
}

function DiceReveal({value, animate, dismiss}: {value: Reveal; animate: boolean; dismiss: () => void}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const skip = useRef<() => void>(() => {})
  const [done, setDone] = useState(false)
  const [staticView, setStaticView] = useState(false)
  useLayoutEffect(() => {
    const el = dialog.current!, surface = canvas.current!
    el.showModal()
    let active = true
    let tray: ReturnType<typeof import('./tray.mjs').buildBloodkeeperTray> | undefined
    const fallback = () => { if (active) { setStaticView(true); setDone(true) } }
    let started = false
    skip.current = () => { if (tray && started) tray.finish(); else { fallback(); active = false } }
    async function play() {
      try {
        if (!value.dice.length || value.dice.length > 12) { fallback(); return }
        const [engine, art] = await Promise.all([import('./tray.mjs'), import('./decals.json')])
        if (!active) return
        if (!surface.getContext('2d')) { fallback(); return }
        tray = engine.buildBloodkeeperTray(surface, art.default)
        await tray.ready
        if (!active) return
        tray.start(value.dice, { seed: Date.now() >>> 0, still: !animate, complete: () => { if (active) setDone(true) } })
        started = true
      } catch { fallback() }
    }
    void play()
    return () => { active = false; tray?.dispose(); el.close() }
  }, [value, animate])
  return createPortal(<dialog ref={dialog} className="bk-dice-reveal" aria-label="Resultado de la tirada"
    onCancel={e => { e.preventDefault(); dismiss() }}>
    <canvas ref={canvas} aria-hidden="true" />
    <section className="bk-dice-reveal__card">
      <div aria-live="polite" aria-atomic="true">
        <strong>{done ? value.title : animate ? 'Dados en juego…' : 'Mostrando las caras…'}</strong>
        {done && <p>{value.detail}</p>}
      </div>
      {done && staticView && value.dice.length > 0 && <ol className="bk-dice-static-faces" aria-label="Caras de la tirada">
        {value.dice.map((d,i) => <li key={i}>{d.asset
          ? <img src={'/assets/dice/' + d.asset + '.png'} alt={(d.type === 'hunger' ? 'Hambre' : 'Normal') + ': ' + d.value} />
          : <b>{d.value}</b>}</li>)}
      </ol>}
      {done && value.dice.length > 0 && !value.dice.every(d => d.numbered) &&
        <details><summary>Ver caras ({value.dice.length})</summary><p>{value.dice.map(d => d.type === 'hunger' ? d.value + ' (Hambre)' : d.value).join(' · ')}</p></details>}
      <button type="button" autoFocus onClick={() => done ? dismiss() : skip.current()}>{done ? 'Volver al historial' : 'Ver resultado'}</button>
    </section>
  </dialog>, document.body)
}
