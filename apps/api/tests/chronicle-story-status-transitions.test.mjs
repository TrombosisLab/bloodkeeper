import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { canTransitionChronicleStory } from '../src/chronicles/domain/chronicle-story.rules.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const repository = await readFile(resolve(root, 'src/chronicles/infrastructure/prisma-chronicle-story.repository.ts'), 'utf8')
const dto = await readFile(resolve(root, 'src/chronicles/presentation/chronicle-story.dto.ts'), 'utf8')
const operationId = '00000000-0000-4000-8000-000000000003'

test('el dominio permite solo planned→active, planned→archived, active→completed/archived y completed→archived', () => {
  const allowed = new Set(['planned:active', 'planned:archived', 'active:completed', 'active:archived', 'completed:archived'])
  for (const from of ['planned', 'active', 'completed', 'archived']) {
    for (const to of ['planned', 'active', 'completed', 'archived']) {
      assert.equal(canTransitionChronicleStory(from, to), allowed.has(`${from}:${to}`), `${from} → ${to}`)
    }
  }
})

test('la finalización exige resolución y confirmación explícita', () => {
  assert.match(dto, /body\.confirmed must be true/)
  assert.match(dto, /resolution:\s*requiredText\(value\.resolution, 'body\.resolution', 8000\)/)
  assert.match(dto, /expectedRevision:\s*revision\(value\.expectedRevision\)/)
  assert.match(repository, /if \(data\.resolution\.trim\(\)\.length === 0\)/)
  assert.match(repository, /if \(story\.status !== PrismaStoryStatus\.ACTIVE\)/)
  assert.match(repository, /preparation_sessions_linked/)
  assert.match(repository, /eligible_session_required/)
})

test('las transiciones usan compare-and-swap sobre la revisión y no sobrescriben hitos ni vínculos', () => {
  const start = repository.indexOf('async transition(')
  const end = repository.indexOf('async updateMilestone(', start)
  assert.notEqual(start, -1)
  assert.notEqual(end, -1)
  const transition = repository.slice(start, end)
  assert.match(transition, /revision:\s*data\.expectedRevision/)
  assert.match(transition, /revision:\s*\{\s*increment:\s*1,?\s*\}/)
  assert.match(transition, /if \(updated\.count !== 1\)[\s\S]*ChronicleStoryWriteConflictError/)
  assert.match(transition, /return this\.requiredStory\(/)
  assert.doesNotMatch(transition, /chronicleStoryMilestone|sessionLinks|progressNotes/)
  assert.match(transition, /data:\s*\{[\s\S]*?status:[\s\S]*?revision:/)
})
