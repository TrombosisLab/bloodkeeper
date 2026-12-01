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

test('story narrative context validates optional text, UUID actor references, size and duplicate participants', () => {
  const parser = dtoSource.slice(dtoSource.indexOf('function parseStoryNarrativeContext'), dtoSource.indexOf('function storyType'))
  assert.match(parser, /supportedKeys\(context, \[\.\.\.storyNarrativeFields, 'participants'\]\)/)
  assert.match(parser, /optionalText\(context\[field\] \?\? null[\s\S]*?, 4000\)/)
  assert.match(parser, /uuid\(participant\.id/)
  assert.match(parser, /participant\.kind !== 'character' && participant\.kind !== 'npc'/)
  assert.match(parser, /seen\.has\(key\)/)
  assert.match(parser, /participantsInput\.length > 100/)
  assert.match(parser, /JSON\.stringify\(parsed\)\.length > 250_000/)
})

test('private narrative is narrator-only, references linked actors and uses an additive nullable migration', () => {
  assert.match(dtoSource, /narrativeContext:\s*story\.narrativeContext/)
  const sharedProjection = dtoSource.slice(dtoSource.indexOf('export interface SharedChronicleStoryResponseDto'))
  assert.doesNotMatch(sharedProjection, /narrativeContext/)
  assert.match(useCases, /currentStory\.characters\.some/)
  assert.match(useCases, /currentStory\.npcs\.some/)
  assert.match(schema, /narrativeContext\s+Json\?\s*$/m)
  assert.match(migration, /ADD COLUMN "narrativeContext" JSONB/)
  assert.doesNotMatch(migration, /UPDATE|DROP|NOT NULL|DEFAULT/i)
})

test('new stories can persist private narrative context in the same create request', async () => {
  const create = dtoSource.slice(dtoSource.indexOf('export function parseCreateChronicleStoryRequest'), dtoSource.indexOf('export function parseUpdateChronicleStoryRequest'))
  assert.match(create, /'narrativeContext'/)
  assert.match(create, /parseStoryNarrativeContext\(value\.narrativeContext\)/)
  assert.match(useCases.slice(useCases.indexOf('export interface CreateChronicleStoryCommand'), useCases.indexOf('@Injectable()', useCases.indexOf('export interface CreateChronicleStoryCommand'))), /narrativeContext\?/)
  const repo = await readFile(resolve(root, 'src/chronicles/infrastructure/prisma-chronicle-story.repository.ts'), 'utf8')
  const createRepo = repo.slice(repo.indexOf('async create('), repo.indexOf('async update('))
  assert.match(createRepo, /narrativeContext: data\.narrativeContext/)
})
