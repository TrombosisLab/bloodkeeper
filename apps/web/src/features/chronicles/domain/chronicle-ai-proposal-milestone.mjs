const milestoneExpectedFields = new Set([
  'milestone.key',
  'milestone.status',
  'milestone.completed',
  'milestone.note',
  'milestone.revision',
])

function sameValue(left, right) {
  const normalize = value => Array.isArray(value) ? value.map(normalize)
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, normalize(item)]))
      : value
  return JSON.stringify(normalize(left)) === JSON.stringify(normalize(right))
}

function milestoneFieldValue(milestone, field) {
  switch (field) {
    case 'milestone.key': return milestone.key
    case 'milestone.status': return milestone.status
    case 'milestone.completed': return milestone.completed
    case 'milestone.note': return milestone.note
    case 'milestone.revision': return milestone.revision
    default: return undefined
  }
}

/** Returns the first unsupported or stale expected field, preserving null/absence semantics. */
export function chronicleStoryMilestoneExpectedMismatch(milestone, expectedFields = []) {
  for (const expected of expectedFields) {
    if (!milestoneExpectedFields.has(expected.field)) return expected.field
    if (!sameValue(milestoneFieldValue(milestone, expected.field), expected.value)) return expected.field
  }
  return null
}
