import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const importer = readFileSync(
  fileURLToPath(new URL('../src/features/chronicles/components/ChronicleAiProposalImport.tsx', import.meta.url)),
  'utf8',
)

test('AI-created global history remains a narrator-only draft with no chronicle links', () => {
  assert.match(importer, /visibility: 'narrators_only', status: 'draft', tags: Array\.isArray\(fields\.tags\) \? fields\.tags as string\[\] : \[\], chronicleIds: \[\]/)
})
