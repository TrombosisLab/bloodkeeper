import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dto = await readFile(resolve(root, 'src/chronicles/presentation/chronicle-story.dto.ts'), 'utf8')
const domain = await readFile(resolve(root, 'src/chronicles/domain/chronicle-story.types.ts'), 'utf8')
const sharedProjection = dto.slice(dto.indexOf('export interface SharedChronicleStoryResponseDto'))

test('knowledge annotations are optional, bounded, allowlisted and restricted to clue/document cards', () => {
  const parser = dto.slice(dto.indexOf('function parseNarratorGuide'), dto.indexOf('function parseStoryNarrativeContext'))
  assert.match(parser, /'knowledge'/)
  assert.match(parser, /knowledge is only valid for clues and documents/)
  assert.match(parser, /'confirmed', 'false', 'rumor', 'hypothesis'/)
  assert.match(parser, /knowledge\.whoKnows`, 1000\)/)
  assert.match(parser, /supportedKeys\(profile, \['classification', 'whoKnows', 'knownBy', 'references'\]\)/)
  assert.match(parser, /profile\.references\.length > 24/)
  assert.match(parser, /Duplicate knowledge entity reference/)
  assert.match(parser, /'character', 'npc', 'location', 'event', 'story', 'session', 'scene'/)
  assert.match(domain, /ChronicleStoryGuideCard\s*\{[\s\S]*readonly knowledge\?: ChronicleStoryGuideKnowledge/)
})

test('knowledge annotations stay in the narrator-only story guide projection', () => {
  assert.doesNotMatch(sharedProjection, /narratorGuide/)
})
