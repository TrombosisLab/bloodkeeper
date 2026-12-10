import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const root = new URL('../', import.meta.url)
const desk = await readFile(new URL('src/features/chronicles/components/DirectorDesk.tsx', root), 'utf8')
const workspace = await readFile(new URL('src/features/chronicles/infrastructure/chronicle-session-workspace.api.ts', root), 'utf8')
const preparation = await readFile(new URL('src/features/chronicles/components/ChronicleSessionPreparationWorkspace.tsx', root), 'utf8')
const proposal = await readFile(new URL('src/features/chronicles/domain/chronicle-ai-proposals.mjs', root), 'utf8')
const exporter = await readFile(new URL('src/features/chronicles/domain/chronicle-narrator-export.ts', root), 'utf8')

test('the narrator direction sheet navigates scenes without writing workflow status', () => {
  assert.match(desk, /director-scene-nav/)
  assert.match(desk, /← Anterior/)
  assert.match(desk, /Siguiente →/)
  assert.match(desk, /bk:director-scene:\$\{chronicleId\}:\$\{sessionId\}/)
  assert.match(desk, /localStorage\.getItem\(selectedStorageKey\)/)
  assert.match(desk, /localStorage\.setItem\(selectedStorageKey, sceneId\)/)
  assert.match(desk, /sessionWorkspaceApi\.load\(chronicleId, sessionId, controller\.signal\)/)
  assert.match(desk, /if \(!editable \|\| busy \|\| lock\.current\) return/)
})

test('read-aloud text is explicitly authored, exported and copied without surrounding scene data', () => {
  assert.match(workspace, /'readAloud'/)
  assert.match(preparation, /\['readAloud','Texto para leer en voz alta'\]/)
  assert.match(desk, /scene\.narrativeContext\?\.readAloud/)
  assert.match(desk, /navigator\.clipboard\.writeText\(text\)/)
  assert.match(desk, /Copiar solo este texto/)
  assert.match(proposal, /'readAloud'/)
  assert.match(exporter, /schemaVersion: '1\.7\.0'/)
  assert.match(exporter, /scenes: \(input\.sessionWorkspaces[\s\S]{0,400}\.\.\.scene/)
})
