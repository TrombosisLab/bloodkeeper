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


const legacyResourceCategories = [
  'organizationIds',
  'artifactIds',
  'documentIds',
  'otherResourceIds',
]

export function legacyChronicleEventResourceCategory(resource) {
  switch (resource?.kind?.toLowerCase()) {
    case 'organization': return 'organizationIds'
    case 'artifact': return 'artifactIds'
    case 'document': return 'documentIds'
    case 'location':
    case 'npc': return 'otherResourceIds'
    default: return null
  }
}

export function normalizeLegacyChronicleEventResourceChanges(
  changes, resources, relations,
) {
  return changes.flatMap(change => {
    const match = /^(add|remove)[.]resourceIds$/.exec(change.field)
    if (!match) return [change]

    if (!Array.isArray(change.value)) {
      throw new Error('Lista de recursos no valida.')
    }

    const grouped = new Map()

    for (const id of change.value) {
      let category

      if (match[1] === 'remove') {
        const matches = legacyResourceCategories.filter(
          key => Array.isArray(relations[key]) && relations[key].includes(id),
        )

        if (matches.length !== 1) {
          throw new Error('El vinculo historico no existe o es ambiguo.')
        }

        category = matches[0]
      } else {
        category = legacyChronicleEventResourceCategory(resources.get(id))

        if (!category) {
          throw new Error('No se pudo determinar la categoria del recurso.')
        }
      }

      if (!grouped.has(category)) grouped.set(category, [])
      grouped.get(category).push(id)
    }

    return [...grouped].map(([category, ids]) => ({
      ...change,
      field: `${match[1]}.${category}`,
      value: ids,
    }))
  })
}
