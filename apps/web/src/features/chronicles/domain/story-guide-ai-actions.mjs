const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const CARD_KINDS = new Set(['clue', 'npc', 'location', 'document', 'event', 'decision', 'outcome'])
const COLORS = new Set(['rose', 'gold', 'blue', 'green'])
const COORDINATE_MAX = 5000

function object(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} debe ser un objeto.`)
  return value
}
function keys(value, allowed, label) {
  if (Object.keys(value).some(key => !allowed.has(key))) throw new Error(`${label} contiene campos no permitidos.`)
}
function uuid(value, label) {
  if (typeof value !== 'string' || !UUID.test(value)) throw new Error(`${label} debe ser un UUID.`)
}
function text(value, label, max, optional = false) {
  if (optional && (value === undefined || value === null)) return
  if (typeof value !== 'string' || value.length > max || (!optional && !value.trim())) throw new Error(`${label} no es válido.`)
}
function coordinate(value, label) {
  if (!Number.isFinite(value) || value < 0 || value > COORDINATE_MAX) throw new Error(`${label} debe estar entre 0 y ${COORDINATE_MAX}.`)
}
function stable(value) {
  if (Array.isArray(value)) return value.map(stable)
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]))
  return value
}
function same(left, right) { return JSON.stringify(stable(left)) === JSON.stringify(stable(right)) }
function expectFields(expected, current, changed, label) {
  object(expected, `${label}.expected`)
  const expectedKeys = Object.keys(expected).sort()
  const changedKeys = [...changed].sort()
  if (!same(expectedKeys, changedKeys)) throw new Error(`${label} debe aportar el valor previo exacto de cada campo modificado.`)
  for (const field of changedKeys) {
    if (!same(current[field] ?? null, expected[field])) throw new Error(`${label}.${field} cambió desde la exportación.`)
  }
}
function resourceSet(value) { return value instanceof Set ? value : new Set(Array.isArray(value) ? value : []) }
function storyList(value) { return Array.isArray(value) ? value : [] }
const GUIDE_RESOURCE_KINDS = ['npc', 'location', 'organization', 'artifact', 'document']
function assertNoConflictingResourceLinkActions(actions) {
  const seen = new Set()
  for (const action of actions) {
    if (!action || typeof action !== 'object' || Array.isArray(action)) continue
    if (!['link_resource', 'unlink_resource'].includes(action.type)) continue
    if (typeof action.cardId !== 'string' || typeof action.resourceId !== 'string') continue
    const key = JSON.stringify([action.cardId, action.resourceId])
    if (seen.has(key)) throw new Error('Una propuesta no puede repetir ni invertir el vínculo del mismo recurso y tarjeta.')
    seen.add(key)
  }
}

export function storyGuideResourceKinds(proposals) {
  const needsGuideResourceCatalog = Array.isArray(proposals) && proposals.some(proposal =>
    proposal?.operation === 'update_story_guide'
    && Array.isArray(proposal.changes)
    && proposal.changes.some(change => change?.field === 'guide.actions'
      && Array.isArray(change.value)
      && change.value.some(action => ['link_resource', 'unlink_resource'].includes(action?.type))))
  return needsGuideResourceCatalog ? [...GUIDE_RESOURCE_KINDS] : []
}

export function applyStoryGuideActions(currentGuide, actions, options = {}) {
  object(currentGuide ?? {}, 'La guía actual')
  if (!Array.isArray(actions) || actions.length < 1 || actions.length > 30) throw new Error('guide.actions debe contener entre 1 y 30 acciones.')
  assertNoConflictingResourceLinkActions(actions)
  const guide = currentGuide ?? {}
  const pages = Array.isArray(guide.pages) ? guide.pages.map(page => ({ ...page })) : []
  const cards = Array.isArray(guide.cards) ? guide.cards.map(card => ({ ...card })) : []
  const connections = Array.isArray(guide.connections) ? guide.connections.map(connection => ({ ...connection })) : []
  const originalPageIds = new Set(pages.map(page => page.id))
  const originalCardIds = new Set(cards.map(card => card.id))
  const originalConnectionIds = new Set(connections.map(connection => connection.id))
  const resources = resourceSet(options.resourceIds)
  const stories = storyList(options.stories)
  const storyId = options.storyId
  const pageById = id => pages.find(page => page.id === id)
  const cardById = id => cards.find(card => card.id === id)
  const assertPage = (id, label) => { uuid(id, label); if (!originalPageIds.has(id) || !pageById(id)) throw new Error(`${label} no existe en la guía exportada; las referencias a páginas recién creadas requieren otra importación.`) }
  const assertCard = (id, label) => { uuid(id, label); if (!originalCardIds.has(id) || !cardById(id)) throw new Error(`${label} no existe en la guía exportada; las referencias a tarjetas recién creadas requieren otra importación.`) }
  const assertCoordinates = (x, y, label) => { coordinate(x, `${label}.x`); coordinate(y, `${label}.y`) }

  for (const [index, raw] of actions.entries()) {
    const action = object(raw, `Acción ${index + 1}`)
    const label = `Acción ${index + 1}`
    switch (action.type) {
      case 'add_page': {
        keys(action, new Set(['type', 'page']), label)
        const page = object(action.page, `${label}.page`)
        keys(page, new Set(['id', 'title']), `${label}.page`)
        uuid(page.id, `${label}.page.id`); text(page.title, `${label}.page.title`, 120)
        if (pages.length >= 30 || pageById(page.id)) throw new Error('La página ya existe o se alcanzó el límite de páginas.')
        pages.push({ id: page.id, title: page.title.trim() })
        break
      }
      case 'update_page': {
        keys(action, new Set(['type', 'pageId', 'expected', 'changes']), label)
        assertPage(action.pageId, `${label}.pageId`)
        const page = pageById(action.pageId)
        const changes = object(action.changes, `${label}.changes`)
        keys(changes, new Set(['title']), `${label}.changes`)
        if (!Object.keys(changes).length) throw new Error(`${label} no cambia ningún campo.`)
        expectFields(action.expected, page, Object.keys(changes), label)
        text(changes.title, `${label}.title`, 120)
        Object.assign(page, { title: changes.title.trim() })
        break
      }
      case 'add_card': {
        keys(action, new Set(['type', 'card']), label)
        const card = object(action.card, `${label}.card`)
        keys(card, new Set(['id', 'kind', 'title', 'summary', 'narratorNote', 'x', 'y', 'pageId']), `${label}.card`)
        uuid(card.id, `${label}.card.id`)
        if (!CARD_KINDS.has(card.kind)) throw new Error(`${label}.card.kind no es válido.`)
        text(card.title, `${label}.card.title`, 140)
        if (card.summary !== undefined) text(card.summary, `${label}.card.summary`, 1200, true)
        if (card.narratorNote !== undefined) text(card.narratorNote, `${label}.card.narratorNote`, 4000, true)
        assertCoordinates(card.x, card.y, `${label}.card`)
        if (card.pageId !== undefined) assertPage(card.pageId, `${label}.card.pageId`)
        if (cards.length >= 120 || cardById(card.id)) throw new Error('La tarjeta ya existe o se alcanzó el límite de tarjetas.')
        if (cards.some(item => item.kind === card.kind && item.title.trim().toLocaleLowerCase() === card.title.trim().toLocaleLowerCase())) throw new Error('Ya existe una tarjeta del mismo tipo y título.')
        cards.push({ id: card.id, kind: card.kind, state: 'hidden', title: card.title.trim(), summary: card.summary ?? '', narratorNote: card.narratorNote ?? '', x: card.x, y: card.y, ...(card.pageId ? { pageId: card.pageId } : {}) })
        break
      }
      case 'update_card': {
        keys(action, new Set(['type', 'cardId', 'expected', 'changes']), label)
        assertCard(action.cardId, `${label}.cardId`)
        const card = cardById(action.cardId)
        const changes = object(action.changes, `${label}.changes`)
        const allowed = new Set(['title', 'summary', 'narratorNote', 'pageId', 'state'])
        keys(changes, allowed, `${label}.changes`)
        if (!Object.keys(changes).length) throw new Error(`${label} no cambia ningún campo.`)
        expectFields(action.expected, card, Object.keys(changes), label)
        if (changes.title !== undefined) text(changes.title, `${label}.title`, 140)
        if (changes.summary !== undefined) text(changes.summary, `${label}.summary`, 1200)
        if (changes.narratorNote !== undefined) text(changes.narratorNote, `${label}.narratorNote`, 4000)
        if (changes.pageId !== undefined && changes.pageId !== null) assertPage(changes.pageId, `${label}.pageId`)
        if (changes.state !== undefined && (changes.state !== 'resolved' || card.state === 'resolved' || typeof changes.narratorNote !== 'string' || !changes.narratorNote.trim())) throw new Error(`${label}.state solo puede cerrar una tarjeta con una nota privada que explique la rama superada; no puede descubrirse ni reabrirse mediante propuestas.`)
        Object.assign(card, changes, changes.title === undefined ? {} : { title: changes.title.trim() })
        break
      }
      case 'move_card': {
        keys(action, new Set(['type', 'cardId', 'expected', 'x', 'y']), label)
        assertCard(action.cardId, `${label}.cardId`)
        const card = cardById(action.cardId)
        expectFields(action.expected, card, ['x', 'y'], label)
        assertCoordinates(action.x, action.y, label)
        card.x = action.x; card.y = action.y
        break
      }
      case 'add_connection': {
        keys(action, new Set(['type', 'connection']), label)
        const edge = object(action.connection, `${label}.connection`)
        keys(edge, new Set(['id', 'from', 'to', 'label', 'color']), `${label}.connection`)
        uuid(edge.id, `${label}.connection.id`); assertCard(edge.from, `${label}.connection.from`); assertCard(edge.to, `${label}.connection.to`)
        if (edge.from === edge.to) throw new Error('Una conexión no puede enlazar una tarjeta consigo misma.')
        text(edge.label, `${label}.connection.label`, 120, true)
        if (!COLORS.has(edge.color)) throw new Error(`${label}.connection.color no es válido.`)
        const normalizedLabel = edge.label.trim()
        if (connections.some(item => item.id === edge.id || (item.from === edge.from && item.to === edge.to && item.label === normalizedLabel))) throw new Error('La conexión ya existe.')
        connections.push({ id: edge.id, from: edge.from, to: edge.to, label: normalizedLabel, color: edge.color })
        break
      }
      case 'update_connection': {
        keys(action, new Set(['type', 'connectionId', 'expected', 'changes']), label)
        uuid(action.connectionId, `${label}.connectionId`)
        if (!originalConnectionIds.has(action.connectionId)) throw new Error(`${label}: solo se pueden actualizar conexiones presentes en la exportación.`)
        const edge = connections.find(item => item.id === action.connectionId)
        if (!edge) throw new Error(`${label}: la conexión no existe.`)
        const changes = object(action.changes, `${label}.changes`)
        keys(changes, new Set(['from', 'to', 'label', 'color']), `${label}.changes`)
        if (!Object.keys(changes).length) throw new Error(`${label} no cambia ningún campo.`)
        expectFields(action.expected, edge, Object.keys(changes), label)
        const next = { ...edge, ...changes }
        assertCard(next.from, `${label}.from`); assertCard(next.to, `${label}.to`)
        if (next.from === next.to) throw new Error('Una conexión no puede enlazar una tarjeta consigo misma.')
        text(next.label, `${label}.label`, 120, true)
        if (changes.label !== undefined) next.label = next.label.trim()
        if (!COLORS.has(next.color)) throw new Error(`${label}.color no es válido.`)
        if (connections.some(item => item.id !== edge.id && item.from === next.from && item.to === next.to && item.label === next.label)) throw new Error('La conexión resultante duplicaría otra conexión.')
        Object.assign(edge, next)
        break
      }
      case 'remove_connection': {
        keys(action, new Set(['type', 'connectionId', 'expected']), label)
        uuid(action.connectionId, `${label}.connectionId`)
        if (!originalConnectionIds.has(action.connectionId)) throw new Error(`${label}: solo se pueden retirar conexiones presentes en la exportación.`)
        const index = connections.findIndex(item => item.id === action.connectionId)
        if (index < 0) throw new Error(`${label}: la conexión ya no existe.`)
        expectFields(action.expected, connections[index], ['from', 'to', 'label', 'color'], label)
        connections.splice(index, 1)
        break
      }
      case 'add_appearance': {
        keys(action, new Set(['type', 'cardId', 'appearance']), label)
        assertCard(action.cardId, `${label}.cardId`)
        const appearance = object(action.appearance, `${label}.appearance`)
        keys(appearance, new Set(['pageId', 'sourcePageId', 'x', 'y']), `${label}.appearance`)
        assertPage(appearance.pageId, `${label}.appearance.pageId`); assertPage(appearance.sourcePageId, `${label}.appearance.sourcePageId`)
        assertCoordinates(appearance.x, appearance.y, `${label}.appearance`)
        const card = cardById(action.cardId)
        if (appearance.pageId === card.pageId) throw new Error(`${label}: la tarjeta ya tiene su página principal; la aparición requiere otra página.`)
        const appearances = [...(card.appearances ?? [])]
        if (appearances.some(item => item.pageId === appearance.pageId && item.sourcePageId === appearance.sourcePageId)) throw new Error('La aparición de tarjeta ya existe en esa página.')
        appearances.push({ pageId: appearance.pageId, sourcePageId: appearance.sourcePageId, x: appearance.x, y: appearance.y })
        card.appearances = appearances
        break
      }
      case 'move_appearance': {
        keys(action, new Set(['type', 'cardId', 'pageId', 'sourcePageId', 'expected', 'x', 'y']), label)
        assertCard(action.cardId, `${label}.cardId`)
        const card = cardById(action.cardId)
        const appearances = [...(card.appearances ?? [])]
        const index = appearances.findIndex(item => item.pageId === action.pageId && item.sourcePageId === action.sourcePageId)
        if (index < 0) throw new Error(`${label}: la aparición no existe.`)
        expectFields(action.expected, appearances[index], ['x', 'y'], label)
        assertCoordinates(action.x, action.y, label)
        appearances[index] = { ...appearances[index], x: action.x, y: action.y }
        card.appearances = appearances
        break
      }
      case 'link_resource': {
        keys(action, new Set(['type', 'cardId', 'resourceId']), label)
        assertCard(action.cardId, `${label}.cardId`); uuid(action.resourceId, `${label}.resourceId`)
        if (!resources.has(action.resourceId)) throw new Error('El recurso no está activo y vinculado a esta crónica.')
        const card = cardById(action.cardId)
        const resourceIds = [...(card.resourceIds ?? [])]
        if (resourceIds.includes(action.resourceId)) throw new Error('El recurso ya está vinculado a esta tarjeta.')
        if (resourceIds.length >= 12) throw new Error('La tarjeta alcanzó el límite de recursos vinculados.')
        card.resourceIds = [...resourceIds, action.resourceId]
        break
      }
      case 'unlink_resource': {
        keys(action, new Set(['type', 'cardId', 'resourceId', 'expected']), label)
        assertCard(action.cardId, `${label}.cardId`); uuid(action.resourceId, `${label}.resourceId`)
        const expected = object(action.expected, `${label}.expected`)
        keys(expected, new Set(['linked']), `${label}.expected`)
        if (Object.keys(expected).length !== 1 || expected.linked !== true) throw new Error(`${label}.expected debe ser exactamente { linked: true }.`)
        const originalCard = (Array.isArray(guide.cards) ? guide.cards : []).find(item => item.id === action.cardId)
        if (!Array.isArray(originalCard?.resourceIds) || !originalCard.resourceIds.includes(action.resourceId)) {
          throw new Error(`${label}: el recurso no estaba vinculado a esta tarjeta en la guía exportada.`)
        }
        const card = cardById(action.cardId)
        const resourceIds = Array.isArray(card.resourceIds) ? card.resourceIds : []
        if (!resourceIds.includes(action.resourceId)) throw new Error(`${label}: el vínculo cambió desde la exportación.`)
        card.resourceIds = resourceIds.filter(resourceId => resourceId !== action.resourceId)
        break
      }
      case 'link_story': {
        keys(action, new Set(['type', 'cardId', 'storyLink']), label)
        assertCard(action.cardId, `${label}.cardId`)
        const link = object(action.storyLink, `${label}.storyLink`)
        keys(link, new Set(['id', 'storyId', 'cardId', 'label']), `${label}.storyLink`)
        uuid(link.id, `${label}.storyLink.id`); uuid(link.storyId, `${label}.storyLink.storyId`)
        if (link.storyId === storyId || !stories.some(item => item.id === link.storyId)) throw new Error('La historia vinculada no existe o coincide con la historia actual.')
        if (link.cardId !== undefined) {
          uuid(link.cardId, `${label}.storyLink.cardId`)
          const targetStory = stories.find(item => item.id === link.storyId)
          if (!targetStory?.narratorGuide?.cards?.some(item => item.id === link.cardId)) throw new Error('La tarjeta de destino no existe en la historia vinculada.')
        }
        text(link.label, `${label}.storyLink.label`, 160)
        const card = cardById(action.cardId)
        const links = [...(card.storyLinks ?? [])]
        if (links.some(item => item.storyId === link.storyId && item.cardId === link.cardId)) throw new Error('El vínculo entre historias ya existe.')
        card.storyLinks = [...links, { id: link.id, storyId: link.storyId, ...(link.cardId ? { cardId: link.cardId } : {}), label: link.label.trim() }]
        break
      }
      default: throw new Error(`${label}: tipo de acción no admitido; no se permiten borrados de tarjetas ni reemplazos integrales.`)
    }
  }
  return { ...guide, ...(pages.length ? { pages } : {}), cards, connections }
}
