import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dtoSource = await readFile(resolve(root, 'src/chronicles/presentation/chronicle-story.dto.ts'), 'utf8')
const useCases = await readFile(resolve(root, 'src/chronicles/application/chronicle-story.use-cases.ts'), 'utf8')
const schema = await readFile(resolve(root, 'prisma/schema.prisma'), 'utf8')
const migration = await readFile(resolve(root, 'prisma/migrations/20261130120000_add_chronicle_story_narrative_context/migration.sql'), 'utf8')
const milestoneMigration = await readFile(resolve(root, 'prisma/migrations/20261202120000_add_story_milestone_status/migration.sql'), 'utf8')
const auditMigration = await readFile(resolve(root, 'prisma/migrations/20261202150000_add_ai_proposal_import_audit/migration.sql'), 'utf8')

test('story narrative context validates optional text, UUID actor references, size and duplicate participants', () => {
  const parser = dtoSource.slice(dtoSource.indexOf('function parseStoryNarrativeContext'), dtoSource.indexOf('function storyType'))
  assert.match(parser, /supportedKeys\(context, \[\.\.\.storyNarrativeFields, 'participants'\]\)/)
  assert.match(parser, /optionalText\(context\[field\] \?\? null[\s\S]*?, 4000\)/)
  assert.match(parser, /uuid\(participant\.id/)
  assert.match(parser, /participant\.kind !== 'character' && participant\.kind !== 'npc' && participant\.kind !== 'organization'/)
  assert.match(parser, /seen\.has\(key\)/)
  assert.match(parser, /participantsInput\.length > 100/)
  assert.match(parser, /JSON\.stringify\(parsed\)\.length > 250_000/)
})

test('private narrative is narrator-only, references linked actors and uses an additive nullable migration', async () => {
  assert.match(dtoSource, /narrativeContext:\s*story\.narrativeContext/)
  const sharedProjection = dtoSource.slice(dtoSource.indexOf('export interface SharedChronicleStoryResponseDto'))
  assert.doesNotMatch(sharedProjection, /narrativeContext/)
  assert.match(useCases, /currentStory\.characters\.some/)
  assert.match(useCases, /currentStory\.npcs\.some/)
  assert.match(useCases, /currentStory\.organizations/)
  const repo = await readFile(resolve(root, 'src/chronicles/infrastructure/prisma-chronicle-story.repository.ts'), 'utf8')
  assert.match(repo, /kind: 'organization', status: 'active'/)
  assert.match(repo, /organizations: row\.resourceLinks\.filter/)
  assert.match(schema, /narrativeContext\s+Json\?\s*$/m)
  assert.match(migration, /ADD COLUMN "narrativeContext" JSONB/)
  assert.doesNotMatch(migration, /UPDATE|DROP|NOT NULL|DEFAULT/i)
})

test('milestone status separates planning from occurrence and backfills legacy completions', () => {
  assert.match(schema, /model ChronicleStoryMilestone[\s\S]*?status\s+String\s+@default\("planned"\)/)
  assert.match(dtoSource, /'planned', 'achieved', 'discarded', 'modified'/)
  assert.match(dtoSource, /body must contain status or completed/)
  assert.match(dtoSource, /value\.status !== undefined && value\.completed !== undefined[\s\S]*?body must contain status or completed, not both/)
  assert.match(milestoneMigration, /ADD COLUMN "status" TEXT NOT NULL DEFAULT 'planned'/)
  assert.match(milestoneMigration, /SET "status" = 'achieved'[\s\S]*?WHERE "completedAt" IS NOT NULL/)
  assert.match(dtoSource, /status: milestone\.status/)
  const sharedProjection = dtoSource.slice(dtoSource.indexOf('export interface SharedChronicleStoryResponseDto'))
  assert.doesNotMatch(sharedProjection, /readonly status: 'planned' \| 'achieved' \| 'discarded' \| 'modified'/)
})

test('editing an achieved milestone preserves its original completion timestamp and actor', async () => {
  const repository = await readFile(resolve(root, 'src/chronicles/infrastructure/prisma-chronicle-story.repository.ts'), 'utf8')
  const update = repository.slice(repository.indexOf('async updateMilestone('), repository.indexOf('async createReminder('))
  assert.match(update, /data\.completed === undefined\s*\? current\.status/)
  assert.match(update, /current\.completedAt \?\? new Date\(\)/)
  assert.match(update, /current\.completedById \?\? data\.actorUserId/)
})

test('new stories can persist private narrative context in the same create request', async () => {
  const create = dtoSource.slice(dtoSource.indexOf('export function parseCreateChronicleStoryRequest'), dtoSource.indexOf('export function parseUpdateChronicleStoryRequest'))
  assert.match(create, /'narrativeContext'/)
  assert.match(create, /parseStoryNarrativeContext\(value\.narrativeContext\)/)
  assert.match(useCases.slice(useCases.indexOf('export interface CreateChronicleStoryCommand'), useCases.indexOf('@Injectable()', useCases.indexOf('export interface CreateChronicleStoryCommand'))), /narrativeContext\?/)
  const repo = await readFile(resolve(root, 'src/chronicles/infrastructure/prisma-chronicle-story.repository.ts'), 'utf8')
  const createRepo = repo.slice(repo.indexOf('async create('), repo.indexOf('async update('))
  assert.match(createRepo, /narrativeContext: data\.narrativeContext/)
  assert.match(createRepo, /data\.narrativeContext\?\.participants/)
  assert.match(createRepo, /this\.assertContextReferences\(transaction, \{[\s\S]*?createdById/)
  assert.match(createRepo, /chronicleStoryCharacter\.createMany/)
  assert.match(createRepo, /chronicleStoryNpc\.createMany/)
  assert.match(createRepo, /chronicleStoryResource\.createMany/)
})

test('knowledge cards validate unique structured references and require actors already linked to the story', () => {
  assert.match(dtoSource, /supportedKeys\(profile, \['classification', 'whoKnows', 'knownBy', 'references'\]\)/)
  assert.match(dtoSource, /profile\.knownBy\.length > 50/)
  assert.match(dtoSource, /knowledge\.knownBy actor references must be unique/)
  assert.match(dtoSource, /'knows', 'suspects', 'misled', 'unaware'/)
  assert.match(useCases, /for \(const actor of card\.knowledge\?\.knownBy \?\? \[\]\)/)
  assert.match(useCases, /currentStory\.characters\.some\(\(item\) => item\.id === actor\.id\)/)
  assert.match(useCases, /currentStory\.npcs\.some\(\(item\) => item\.id === actor\.id\)/)
  assert.match(useCases, /for \(const reference of card\.knowledge\?\.references \?\? \[\]\)/)
  assert.match(useCases, /currentStory\.sessions\.some\(\(session\) => \(session\.scenes \?\? \[\]\)\.some/)
})

test('import audit is narrator-scoped, bounded, result-only and preserves proposal values for recovery', async () => {
  const controller = await readFile(resolve(root, 'src/chronicles/presentation/chronicle-ai-proposal-audit.controller.ts'), 'utf8')
  assert.match(schema, /model ChronicleAiProposalImport[\s\S]*?proposalCount\s+Int[\s\S]*?items\s+ChronicleAiProposalImportItem\[\]/)
  assert.match(schema, /model ChronicleAiProposalImportItem[\s\S]*?proposal\s+Json[\s\S]*?status\s+String/)
  assert.match(auditMigration, /CHECK \("proposalCount" BETWEEN 1 AND 50\)/)
  assert.match(auditMigration, /CHECK \("status" IN \('pending', 'applied', 'failed'\)\)/)
  assert.match(controller, /where: \{ id: chronicleId, narratorId: userId \}/)
  assert.match(controller, /take: 20/)
  assert.match(controller, /status: 'pending'/)
  assert.match(controller, /resultCode: body\.resultCode/)
  assert.doesNotMatch(controller, /body\.error|errorMessage|failureMessage/)
  assert.match(controller, /Number\.isSafeInteger\(expected\.revision\)/)
  assert.match(controller, /expectedNames\.has\(field\.field\)/)
  assert.match(controller, /changeNames\.has\(change\.field\)/)
  assert.match(controller, /Buffer\.byteLength\(JSON\.stringify\(proposal\), 'utf8'\) > 100_000/)
  assert.match(controller, /Buffer\.byteLength\(JSON\.stringify\(items\.map\(\(\{ proposal \}\) => proposal\)\), 'utf8'\) > 1_048_576/)
})
