import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { worldMoveChanges } from '../src/chronicles/domain/chronicle-world-move-history.ts'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const board = (worldMove) => ({ version:1, groups:[], links:[], notes:[{ id:'note-id', title:'El consejo actúa', text:'', status:'developing', time:'future', knownBy:'', x:0, y:0, groupId:null, references:[], ...(worldMove === undefined ? {} : { worldMove }) }] })
const move = (patch = {}) => ({ actor:null, objective:'Objetivo', motivation:'Motivo', plannedAction:'Acción', activationCondition:'Condición', trigger:'Luna nueva', potentialConsequences:'Riesgo', status:'proposed', clock:null, ...patch })

test('world move history detects creation, removal, status, clock and details without logging no-op saves', () => {
  assert.equal(worldMoveChanges(null, board(move()))[0].action, 'created')
  assert.equal(worldMoveChanges(board(move()), board(undefined))[0].action, 'removed')
  assert.equal(worldMoveChanges(board(move()), board(move({ status:'planned' })))[0].action, 'status_changed')
  assert.equal(worldMoveChanges(board(move()), board(move({ clock:{ label:'Alerta', current:1, total:4 } })))[0].action, 'clock_changed')
  assert.equal(worldMoveChanges(board(move()), board(move({ objective:'Nuevo objetivo' })))[0].action, 'details_changed')
  assert.deepEqual(worldMoveChanges(board(move()), board(move())), [])
})

test('world move history is written with backdrop revisions in one transaction and narrator-only reads', async () => {
  const controller = await readFile(resolve(root, 'src/chronicles/presentation/chronicle-backdrop.controller.ts'), 'utf8')
  const schema = await readFile(resolve(root, 'prisma/schema.prisma'), 'utf8')
  const migration = await readFile(resolve(root, 'prisma/migrations/20261202160000_add_world_move_history/migration.sql'), 'utf8')
  assert.match(schema, /model ChronicleWorldMoveTransition[\s\S]*?beforeMove\s+Json\?[\s\S]*?afterMove\s+Json\?/)
  assert.match(migration, /CHECK \("action" IN \('created', 'removed', 'status_changed', 'clock_changed', 'details_changed'\)\)/)
  assert.match(controller, /@Get\('world-moves\/history'\)/)
  assert.match(controller, /this\.db\.\$transaction\(async transaction/)
  assert.match(controller, /transaction\.chronicleWorldMoveTransition\.createMany/)
  assert.match(controller, /backdropRevision: savedRevision/)
  assert.match(controller, /const \{ chronicleId \} = await this\.access\(req, raw\)/)
})
