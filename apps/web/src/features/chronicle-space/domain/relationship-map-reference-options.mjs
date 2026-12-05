export function buildRelationshipReferenceOptions(context) {
  const characters = Array.isArray(context?.characters) ? context.characters : []
  const resources = Array.isArray(context?.resources) ? context.resources : []
  const candidates = [
    ...characters
      .filter(item => item && typeof item.id === 'string' && typeof item.name === 'string')
      .map(item => ({ targetType: 'CHARACTER', targetId: item.id, title: item.name })),
    ...resources.flatMap(item => {
      const kind = typeof item?.kind === 'string' ? item.kind.toUpperCase() : ''
      if (!item || !['NPC', 'ORGANIZATION'].includes(kind) || typeof item.id !== 'string' || typeof item.name !== 'string') return []
      return [{ targetType: kind, targetId: item.id, title: item.name }]
    }),
  ]
  const seen = new Set()
  return candidates.filter(item => {
    const key = item.targetType + ':' + item.targetId
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
