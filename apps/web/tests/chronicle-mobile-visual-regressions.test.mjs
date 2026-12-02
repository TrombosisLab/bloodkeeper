import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const read = path => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')
const timeline = read('../src/features/chronicles/components/chronicle-event-panel.css')
const story = read('../src/features/chronicles/components/chronicle-story-workspace.css')
const npcDossier = read('../src/features/resources/components/global-npc-narrative.css')

test('mobile timeline overrides the fixed three-column desktop grid', () => {
  const desktopGrid = timeline.lastIndexOf('grid-template-columns:minmax(12rem,.72fr) minmax(0,1.75fr) minmax(13rem,.82fr)!important')
  const mobileGrid = timeline.lastIndexOf('grid-template-columns: minmax(0, 1fr) !important')

  assert.notEqual(desktopGrid, -1)
  assert.notEqual(mobileGrid, -1)
  assert.ok(mobileGrid > desktopGrid)
  assert.match(timeline.slice(mobileGrid - 180, mobileGrid + 220), /@media \(max-width: 760px\)/)
  assert.match(timeline.slice(mobileGrid - 180, mobileGrid), /\.chronicle-detail \.chronicle-event-panel \.chronicle-event-panel__workspace/)
  assert.match(timeline.slice(mobileGrid, mobileGrid + 180), /overflow-x: clip/)
})

test('story session progress editor uses the full mobile card width', () => {
  assert.match(story, /@media \(max-width: 560px\)[\s\S]*?\.story-session-list article > div:last-child \{ grid-template-columns: minmax\(0, 1fr\); \}/)
  assert.match(story, /\.story-session-list textarea,[\s\S]*?\.story-session-list button \{ box-sizing: border-box; grid-column: 1 \/ -1; width: 100%; \}/)
})

test('global NPC narrative action stays in document flow on mobile', () => {
  const mobileRules = npcDossier.slice(npcDossier.lastIndexOf('@media(max-width:620px)'))

  assert.match(mobileRules, /\.global-npc-narrative__open\{position:static/)
  assert.doesNotMatch(mobileRules, /\.global-npc-narrative__open\{[^}]*position:fixed/)
})
