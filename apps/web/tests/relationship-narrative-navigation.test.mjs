import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const read=path=>readFile(new URL(path,import.meta.url),'utf8')
test('research room exposes the existing relationship map as its own section',async()=>{const s=await read('../src/features/chronicle-space/components/ChronicleSpacePrototype.tsx');assert.match(s,/label: 'Relaciones'/);assert.match(s,/<RelationshipMaps chronicleId=/);assert.match(s,/targetType:'ORGANIZATION'/)})
test('relationship editor explains perspective and only renders private notes in private scope',async()=>{const s=await read('../src/features/chronicle-space/components/RelationshipMaps.tsx');assert.match(s,/Para reflejar otra percepción, crea el vínculo inverso/);assert.match(s,/scope==='private'.*Notas privadas/s);assert.match(s,/o.targetType === 'ORGANIZATION'/);assert.match(s,/Contexto narrativo privado · opcional/)})
