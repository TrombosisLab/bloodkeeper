import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'

const component = await readFile(new URL('../src/features/chronicles/components/ChronicleAiProposalImport.tsx', import.meta.url), 'utf8')
const api = await readFile(new URL('../../api/src/chronicles/application/chronicle-story.use-cases.ts', import.meta.url), 'utf8')

test('completed and archived stories are blocked in preview and rechecked immediately before update_story_context writes', () => {
  const previewStart = component.indexOf("if (proposal.operation === 'update_story_context' && proposal.target)")
  const applyStart = component.lastIndexOf("} else if (proposal.operation === 'update_story_context' && proposal.target)")
  const preview = component.slice(previewStart, component.indexOf("if (proposal.operation === 'update_story_guide'", previewStart))
  const apply = component.slice(applyStart, component.indexOf("} else if (proposal.operation === 'update_story_visibility'", applyStart))
  for (const section of [preview, apply]) {
    assert.match(section, /story\.status === 'completed' \|\| story\.status === 'archived'/)
    assert.match(section, /La historia está cerrada y ya no admite cambios\./)
  }
  assert.match(api, /story\.status === 'completed' \|\|\s*story\.status === 'archived'/)
})

test('the importer reports each proposal separately and continues after one failure', () => {
  assert.match(component, /for \(const proposal of selectedProposals\)/)
  assert.match(component, /catch \(cause\) \{\s*setApplied\(current => \(\{ \.\.\.current, \[proposal\.clientId\]: 'failed' \}\)\)/)
})
