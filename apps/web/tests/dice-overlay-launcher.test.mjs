import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {bloodkeeperReveal} from '../src/features/dice/reveal/presentation.mjs'
const read = path => readFileSync(new URL('../src/features/'+path,import.meta.url),'utf8')
test('la presentación solo escucha el resultado de los cuatro modos de Jugar', () => {
  const play=read('chronicles/components/ChroniclePlayWorkspace.tsx')
  for(const mode of ['character','d10','rouse','discipline'])
    assert.equal(play.split("reveal.present(bloodkeeperReveal('"+mode+"', result))").length,2)
  const roll=read('dice/components/DiceRollPanel.tsx').split('async function rollPrepared()')[1].split('catch (rollError')[0]
  assert.match(roll,/if \(rollLock.current\) return[\s\S]*rollLock.current = true[\s\S]*await gateway.manual[\s\S]*setResult\(executed\)[\s\S]*onReveal\?\.\(executed\)/)
})
test('reservas grandes y tiradas vacías no se alteran para presentarlas', () => {
  for (const n of [0, 30]) {
    const dice = Array.from({length:n},(_,i)=>({value:1+i%10,type:i<5?'hunger':'normal'}))
    const view=bloodkeeperReveal('character',{roll:{dice,totalSuccesses:13,specialResult:'none',isSuccessful:true}})
    assert.deepEqual(view.dice.map(({value,type})=>({value,type})),dice)
    assert.equal(view.title,'Éxito · 13 éxitos')
  }
})
