import test from 'node:test'
import assert from 'node:assert/strict'
import { animateMotion, normalizeMotion, readMotion, saveMotion } from '../src/features/dice/reveal/motion-choice.mjs'

test('automática respeta el sistema, siempre y sin movimiento son decisiones explícitas', () => {
  for (const reduced of [true,false]) {
    assert.equal(animateMotion('auto',reduced),!reduced)
    assert.equal(animateMotion('always',reduced),true)
    assert.equal(animateMotion('still',reduced),false)
  }
})
test('una preferencia desconocida o almacenamiento inaccesible no impide tirar', () => {
  assert.equal(normalizeMotion('invalida'),'auto')
  assert.equal(readMotion(),'auto')
  assert.doesNotThrow(()=>saveMotion('always'))
})
