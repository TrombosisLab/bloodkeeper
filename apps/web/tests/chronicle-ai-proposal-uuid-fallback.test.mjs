import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const component = readFileSync(fileURLToPath(new URL('../src/features/chronicles/components/ChronicleAiProposalImport.tsx', import.meta.url)), 'utf8')

test('AI-created cards and relationships use secure UUID generation outside secure contexts', () => {
  assert.match(component, /function createProposalUuid\(\): string/)
  assert.match(component, /cryptoApi\.getRandomValues\(new Uint8Array\(16\)\)/)
  assert.equal((component.match(/id: createProposalUuid\(\)/g) ?? []).length, 2)
  assert.doesNotMatch(component, /crypto\.randomUUID\(\)/)
})
