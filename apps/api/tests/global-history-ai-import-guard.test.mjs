import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const read = path => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')
const controller = read('../src/history/presentation/global-history.controller.ts')
const audit = read('../src/chronicles/presentation/chronicle-ai-proposal-audit.controller.ts')

test('global history updates can use a timestamp guard and report concurrent edits as conflicts', () => {
  const update = controller.slice(controller.indexOf('async update('), controller.indexOf("@Get('reference-catalog')"))
  assert.match(update, /expectedUpdatedAt/)
  assert.match(update, /globalHistoryEntry\.updateMany\(\{\s*where: \{ id, \...\(expectedUpdatedAt \? \{ updatedAt: expectedUpdatedAt \} : \{\}\) \}/)
  assert.match(update, /if \(expectedUpdatedAt\) throw new ConflictException/)
  assert.match(update, /database\.\$transaction\(async \(transaction: any\) => \{[\s\S]*?if \(chronicles !== undefined\)[\s\S]*?transaction\.globalHistoryEntry\.update\(\{ where: \{ id \}, data: \{ chronicles \} \}\)/)
  assert.match(audit, /'update_global_history_entry'/)
})

