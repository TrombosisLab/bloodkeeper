import type { ChronicleApiSnapshot } from '../types/chronicle-api.types.ts'
import type { ChronicleStoryApiSnapshot } from '../types/chronicle-story-api.types.ts'
import type { NotebookPage } from '../../notebook/types/notebook.types.ts'
import type { NarratorExportSources } from '../domain/chronicle-narrator-export.ts'
import { loadChronicleExport } from './chronicle-context-export.api.ts'
import { readGuideResource } from './story-guide-resources.api.ts'
import type { GuideResource } from './story-guide-resources.api.ts'
import type { BackdropSnapshot } from '../domain/chronicle-backdrop.ts'
import { sessionWorkspaceApi } from './chronicle-session-workspace.api.ts'
import type { SessionWorkspaceSnapshot } from './chronicle-session-workspace.api.ts'
import type { RelationSnapshot } from '../../chronicle-space/domain/relationship-map.ts'
import { createChronicleGateway } from './chronicle.api.ts'
import type { ChronicleCharacterApiSummary } from '../types/chronicle-api.types.ts'
import { parseCharacterDraftApiSnapshotResponse } from '../../character-creation/infrastructure/character-draft.api.ts'
import type { CharacterDraftApiSnapshot } from '../../character-creation/types/character-draft-api.types.ts'
import type { NarratorPlayerCharacterMechanics } from '../domain/chronicle-narrator-export.ts'

const MAX_PLAYER_CHARACTERS = 100
const MAX_CHARACTER_LIST_ROWS = 500
const MAX_CHARACTER_DETAIL_BYTES = 512 * 1024
const MAX_PLAYER_MECHANICS_BYTES = 8 * 1024 * 1024

async function readBoundedJson(response: Response, maxBytes: number): Promise<unknown> {
  if (!response.ok || !response.body) throw new Error('No se pudo consultar una ficha; se cancela la exportación para no omitir datos.')
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const part = await reader.read()
      if (part.done) break
      size += part.value.byteLength
      if (size > maxBytes) throw new Error('Una ficha mecánica supera el límite de lectura; exportación cancelada.')
      chunks.push(part.value)
    }
  } catch (error) { await reader.cancel().catch(() => undefined); throw error }
  finally { reader.releaseLock() }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength }
  try { return JSON.parse(new TextDecoder().decode(bytes)) as unknown }
  catch { throw new Error('La respuesta de una ficha no es JSON válido; exportación cancelada.') }
}

function projectPlayerCharacter(character: CharacterDraftApiSnapshot): NarratorPlayerCharacterMechanics {
  return {
    id: character.characterId,
    name: character.identity.name,
    nature: character.nature,
    identity: {
      clanKey: character.identity.clanKey,
      generation: character.identity.generation,
      predatorTypeKey: character.identity.predatorTypeKey,
      ambition: character.identity.ambition,
      desire: character.identity.desire,
    },
    attributes: character.attributes,
    skills: character.skills,
    skillSpecialties: character.skillSpecialties.map(({ skillKey, name }) => ({ skillKey, name })),
    blood: character.blood ? {
      bloodPotency: character.blood.bloodPotency,
      hunger: character.blood.hunger,
      resonance: character.blood.resonance ? {
        sourceKind: character.blood.resonance.sourceKind,
        resonanceKey: character.blood.resonance.resonanceKey,
        specialAffinityKey: character.blood.resonance.specialAffinityKey,
        temperament: character.blood.resonance.temperament,
      } : null,
      dyscrasia: character.blood.dyscrasia ? { key: character.blood.dyscrasia.key, acquisitionMode: character.blood.dyscrasia.acquisitionMode } : null,
    } : null,
    damage: { health: { ...character.damage.health }, willpower: { ...character.damage.willpower } },
    disciplines: character.disciplines.map(({ disciplineKey, rating, powerKeys }) => ({ disciplineKey, rating, powerKeys: [...powerKeys] })),
    bloodSorceryRituals: [...character.bloodSorceryRituals.ritualKeys],
    oblivionCeremonies: [...character.oblivionCeremonies.ceremonyKeys],
    thinBloodAlchemy: character.thinBloodAlchemy ? { rating: character.thinBloodAlchemy.rating, method: character.thinBloodAlchemy.method, formulaKeys: [...character.thinBloodAlchemy.formulaKeys] } : null,
    thinBloodTraits: character.thinBloodTraits.map(trait => ({
      definitionKey: trait.definitionKey,
      clanCurseDetails: trait.clanCurseDetails ? { clanKey: trait.clanCurseDetails.clanKey } : null,
      disciplineAffinityDetails: trait.disciplineAffinityDetails ? { disciplineKey: trait.disciplineAffinityDetails.disciplineKey, powerKey: trait.disciplineAffinityDetails.powerKey } : null,
    })),
    advantages: character.advantages.selections.map(({ definitionKey, category, rating }) => ({ definitionKey, category, rating })),
    humanity: {
      value: character.humanity.value,
      stains: character.humanity.stains,
      convictions: character.humanity.convictions.map(({ text }) => ({ text })),
      touchstones: character.humanity.touchstones.map(({ name, relationship }) => ({ name, relationship })),
    },
  }
}

/** Load the opt-in private mechanics projection. The API independently enforces narrator permissions. */
export async function loadNarratorPlayerMechanics(
  chronicle: ChronicleApiSnapshot,
  viewerUserId: string,
  signal: AbortSignal,
): Promise<readonly NarratorPlayerCharacterMechanics[]> {
  if (!viewerUserId || viewerUserId !== chronicle.narratorId) throw new Error('Solo el narrador de esta crónica puede consultar fichas mecánicas de PJ.')
  signal.throwIfAborted()
  const gateway = createChronicleGateway((input, init) => globalThis.fetch(input, { ...init, signal }))
  const summaries: ChronicleCharacterApiSummary[] = []
  const seen = new Set<string>()
  let offset: number | null = 0
  while (offset !== null) {
    signal.throwIfAborted()
    const page = await gateway.charactersPage(chronicle.id, { limit: 50, offset })
    if (!Array.isArray(page.items) || !(page.nextOffset === null || Number.isSafeInteger(page.nextOffset) && page.nextOffset > offset)) throw new Error('Paginación de personajes inválida; no se genera una exportación parcial.')
    for (const item of page.items) {
      if (item.chronicleId !== chronicle.id || !item.characterId || seen.has(item.characterId)) throw new Error('La lista contiene personajes duplicados o de otra crónica; exportación cancelada.')
      seen.add(item.characterId)
      if (item.status === 'active') summaries.push(item)
    }
    if (seen.size > MAX_CHARACTER_LIST_ROWS) throw new Error('La crónica supera el límite de 500 fichas asociadas; exportación cancelada sin truncar.')
    if (summaries.length > MAX_PLAYER_CHARACTERS) throw new Error('La crónica supera el límite de 100 fichas activas; exportación cancelada sin truncar.')
    offset = page.nextOffset
  }
  let totalBytes = 0
  const projected = new Array<NarratorPlayerCharacterMechanics>(summaries.length)
  let cursor = 0
  async function worker() {
    while (true) {
      const index = cursor++
      if (index >= summaries.length) return
      signal.throwIfAborted()
      const summary = summaries[index]
      const response = await globalThis.fetch(`/api/chronicles/${encodeURIComponent(chronicle.id)}/characters/${encodeURIComponent(summary.characterId)}`, {
        credentials: 'include', cache: 'no-store', signal, headers: { Accept: 'application/json' },
      })
      const contentLength = Number(response.headers.get('content-length'))
      if (Number.isFinite(contentLength) && contentLength > MAX_CHARACTER_DETAIL_BYTES) throw new Error('Una ficha mecánica supera el límite de lectura; exportación cancelada.')
      const raw = await readBoundedJson(response, MAX_CHARACTER_DETAIL_BYTES)
      totalBytes += new TextEncoder().encode(JSON.stringify(raw)).byteLength
      if (totalBytes > MAX_PLAYER_MECHANICS_BYTES) throw new Error('Las fichas mecánicas superan 8 MiB; exportación cancelada sin truncar.')
      let character: CharacterDraftApiSnapshot
      try { character = parseCharacterDraftApiSnapshotResponse(raw) }
      catch { throw new Error('Una ficha activa devolvió datos incompletos; exportación cancelada sin generar un documento parcial.') }
      if (character.characterId !== summary.characterId || character.ownerId !== summary.ownerId || character.chronicleId !== chronicle.id || character.status !== 'active') throw new Error('Una ficha cambió de propietario, crónica o estado durante la consulta; vuelve a intentarlo.')
      projected[index] = projectPlayerCharacter(character)
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, summaries.length) }, () => worker()))
  signal.throwIfAborted()
  return projected
}

export async function loadNarratorExport(chronicle: ChronicleApiSnapshot, signal: AbortSignal): Promise<NarratorExportSources> {
  const base = '/api/chronicles/' + encodeURIComponent(chronicle.id)
  let received = 0
  async function get<T>(path: string): Promise<T> {
    signal.throwIfAborted()
    const response = await fetch(base + path, { credentials: 'include', signal, cache: 'no-store', headers: { Accept: 'application/json' } })
    if (!response.ok || !response.body) throw new Error('No se pudo autorizar o consultar el contexto privado; no se genera un documento parcial.')
    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let size = 0
    try {
      while (true) {
        const part = await reader.read()
        if (part.done) break
        received += part.value.byteLength
        size += part.value.byteLength
        if (received > 8 * 1024 * 1024) throw new Error('El contexto privado supera el límite de lectura de 8 MiB.')
        chunks.push(part.value)
      }
    } catch (error) { await reader.cancel().catch(() => undefined); throw error }
    finally { reader.releaseLock() }
    const bytes = new Uint8Array(size)
    let at = 0
    for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length }
    return JSON.parse(new TextDecoder().decode(bytes)) as T
  }
  const notebook = await get<NotebookPage>('/notebook')
  if (!notebook.canManage || notebook.viewerUserId !== chronicle.narratorId) throw new Error('Solo el narrador de esta crónica puede exportar secretos.')
  const privateRelationships = await get<RelationSnapshot>('/relationships/me')
  if (privateRelationships.ownerId !== notebook.viewerUserId) throw new Error('El mapa privado de relaciones no pertenece al narrador; exportación cancelada.')
  const stories: ChronicleStoryApiSnapshot[] = []
  let offset: number | null = 0
  while (offset !== null) {
    // This existing server endpoint enforces narrator authorization, independently of UI.
    const page: { items: ChronicleStoryApiSnapshot[]; nextOffset: number | null } = await get(`/stories?limit=50&offset=${offset}`)
    if (!Array.isArray(page.items) || !(page.nextOffset === null || Number.isInteger(page.nextOffset) && page.nextOffset > offset)) throw new Error('Paginación privada inválida.')
    if (page.items.some(story => story.chronicleId !== chronicle.id)) throw new Error('Respuesta de otra crónica; exportación cancelada.')
    stories.push(...page.items)
    if (stories.length > 200 || stories.length === 200 && page.nextOffset !== null) throw new Error('El límite es 200 historias; no se trunca el documento.')
    offset = page.nextOffset
  }
  const shared = await loadChronicleExport(chronicle, signal)
  // El endpoint exige rol de narrador y lista todos los recursos vinculados a esta crónica.
  // Exportar solo PNJ aquí dejaba fuera las fichas independientes no citadas en guiones.
  const linkedResources: (GuideResource & { readonly chronicleId: string; readonly metadata: unknown })[] = []
  let resourceOffset: number | null = 0
  while (resourceOffset !== null) {
    const page: { items: (GuideResource & { readonly chronicleId: string; readonly metadata: unknown })[]; nextOffset: number | null } = await get(`/resources?limit=50&offset=${resourceOffset}`)
    if (!Array.isArray(page.items) || !(page.nextOffset === null || Number.isInteger(page.nextOffset) && page.nextOffset > resourceOffset)) throw new Error('Paginación de recursos inválida; no se genera un documento parcial.')
    if (page.items.some(item => item.chronicleId !== chronicle.id || !['npc', 'location', 'organization', 'artifact', 'document'].includes(item.kind))) throw new Error('Recurso de otra crónica o tipo inesperado; exportación cancelada.')
    linkedResources.push(...page.items)
    if (linkedResources.length > 200 || linkedResources.length === 200 && page.nextOffset !== null) throw new Error('El límite es 200 recursos vinculados; no se trunca el documento.')
    resourceOffset = page.nextOffset
  }
  const narratorNpcs = linkedResources.filter(item => item.kind === 'npc')
  const backdrop: BackdropSnapshot = await get<BackdropSnapshot>('/backdrop')
  const sessionWorkspaces: SessionWorkspaceSnapshot[] = []
  for (const session of shared.sessions) {
    signal.throwIfAborted()
    const workspace = await sessionWorkspaceApi.load(chronicle.id, session.id, signal)
    if (workspace.sessionId !== session.id) throw new Error('Respuesta de preparación de otra sesión; exportación cancelada.')
    sessionWorkspaces.push(workspace)
  }
  const resourceIds = [...new Set([
    ...stories.flatMap(story => story.narratorGuide?.cards.flatMap(card => card.resourceIds ?? []) ?? []),
    ...backdrop.state.notes.flatMap(note => note.worldMove?.actor && (note.worldMove.actor.kind === 'resource' || note.worldMove.actor.kind === 'library') ? [note.worldMove.actor.id] : []),
  ])]
  if (resourceIds.length > 200) throw new Error('La exportación supera 200 recursos relacionados; no se genera un documento parcial.')
  const resourcesById = new Map<string, GuideResource>(linkedResources.filter(item => item.kind !== 'npc').map(item => [item.id, item]))
  for (const id of resourceIds) {
    const resource = await readGuideResource<GuideResource>(chronicle.id, '/' + encodeURIComponent(id), signal)
    if (resource) {
      if (resource.id !== id) throw new Error('Referencia de recurso inválida.')
      resourcesById.set(resource.id, resource)
    }
  }
  const resources = [...resourcesById.values()]
  const resourceBytes = resources.reduce((total, resource) => total + new TextEncoder().encode(JSON.stringify(resource)).length, 0)
  if (resourceBytes > 8 * 1024 * 1024) throw new Error('Las fichas vinculadas superan 8 MiB.')
  signal.throwIfAborted()
  return { shared, stories, resources, narratorNpcs, backdrop: backdrop.state, backdropRevision: backdrop.revision, sessionWorkspaces, privateRelationships, notes: notebook.items.filter(note => note.author.id === notebook.viewerUserId && note.visibility === 'PRIVATE'), narratorId: chronicle.narratorId, viewerUserId: notebook.viewerUserId }
}
