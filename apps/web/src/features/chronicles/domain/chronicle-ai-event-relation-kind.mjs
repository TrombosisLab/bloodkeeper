/**
 * A library location and a ChronicleLocation have different persistence IDs and
 * relation tables. Proposal files may call both "locations"; route library
 * locations through the resource relation category before saving.
 */
export function normalizeChronicleEventRelationChanges(changes, resources) {
  return changes.flatMap(change => {
    const match = /^(add|remove)\.locationIds$/.exec(change.field)
    if (!match || !Array.isArray(change.value)) return [change]

    const libraryLocations = []
    const chronicleLocations = []
    for (const id of change.value) {
      if (resources.get(id)?.kind?.toLowerCase() === 'location') libraryLocations.push(id)
      else chronicleLocations.push(id)
    }

    if (libraryLocations.length === 0) return [change]
    return [
      ...(chronicleLocations.length ? [{ ...change, value: chronicleLocations }] : []),
      { ...change, field: `${match[1]}.otherResourceIds`, value: libraryLocations },
    ]
  })
}

/**
 * Apply relation changes cumulatively without mutating the original relations.
 */
export function applyChronicleEventRelationChanges(relations, changes) {
  const next = { ...relations }

  for (const { field, value } of changes) {
    const kind = field.slice(field.indexOf('.') + 1)
    const ids = new Set(next[kind] ?? [])

    for (const id of value) {
      if (field.startsWith('add.')) ids.add(id)
      else ids.delete(id)
    }

    next[kind] = [...ids]
  }

  return next
}
