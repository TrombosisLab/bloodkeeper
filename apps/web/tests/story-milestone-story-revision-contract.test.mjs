import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const component = readFileSync(fileURLToPath(new URL('../src/features/chronicles/components/ChronicleAiProposalImport.tsx', import.meta.url)), 'utf8')
const exporter = readFileSync(fileURLToPath(new URL('../src/features/chronicles/domain/chronicle-narrator-export.ts', import.meta.url)), 'utf8')

test('milestone import checks and submits the parent story revision', () => {
  const storyRevisionGuards = component.match(/(?:matchesStoryRevision\(story, proposal\.expected\?\.revision\)|story\.revision !== proposal\.expected\?\.revision)/g) ?? []
  assert.ok(storyRevisionGuards.length >= 2)
  assert.match(component, /expectedRevision: story\.revision/)
  assert.doesNotMatch(component, /expectedRevision: milestone\.revision/)
})

test('private JSON export provides the story revision required for milestone proposals', () => {
  assert.match(exporter, /stories: input\.stories\.map\(story => \(\{ id: story\.id, revision: story\.revision, title: story\.title/)
})
