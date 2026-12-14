import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chronicleStoryMilestoneExpectedMismatch } from '../src/features/chronicles/domain/chronicle-ai-proposal-milestone.mjs'

const component = await readFile(fileURLToPath(new URL('../src/features/chronicles/components/ChronicleAiProposalImport.tsx', import.meta.url)), 'utf8')

const milestone = { key: 'hook', status: 'planned', completed: false, note: null, revision: 3 }

test('milestone preconditions recognize key, status and an explicit null note', () => {
  assert.equal(chronicleStoryMilestoneExpectedMismatch(milestone, [
    { field: 'milestone.key', value: 'hook' },
    { field: 'milestone.status', value: 'planned' },
    { field: 'milestone.note', value: null },
  ]), null)
})

test('milestone preconditions block incorrect values and distinguish null from absence', () => {
  assert.equal(chronicleStoryMilestoneExpectedMismatch(milestone, [{ field: 'milestone.status', value: 'achieved' }]), 'milestone.status')
  assert.equal(chronicleStoryMilestoneExpectedMismatch(milestone, [{ field: 'milestone.key', value: 'climax' }]), 'milestone.key')
  assert.equal(chronicleStoryMilestoneExpectedMismatch({ ...milestone, note: undefined }, [{ field: 'milestone.note', value: null }]), 'milestone.note')
  assert.equal(chronicleStoryMilestoneExpectedMismatch(milestone, [{ field: 'milestone.note', value: undefined }]), 'milestone.note')
})

test('milestone preconditions are checked in preview and immediately before the revisioned write', () => {
  assert.equal((component.match(/chronicleStoryMilestoneExpectedMismatch\(milestone, proposal\.expected\?\.fields \?\? \[\]\)/g) ?? []).length, 2)
  assert.match(component, /expectedRevision: story\.revision/)
  assert.doesNotMatch(component, /expectedRevision: milestone\.revision/)
})
