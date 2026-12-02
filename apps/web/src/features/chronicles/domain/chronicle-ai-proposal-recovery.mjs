export function buildRecoveryProposals(auditedItems) {
  if (!Array.isArray(auditedItems)) return []
  return auditedItems.flatMap(item => {
    const proposal = item?.proposal
    if (item?.status !== 'applied' || !proposal?.target || !proposal.expected || !Array.isArray(proposal.expected.fields) || !Array.isArray(proposal.changes) || !proposal.changes.length) return []
    const timestampGuarded = typeof proposal.expected.updatedAt === 'string'
    const revisionGuarded = Number.isSafeInteger(proposal.expected.revision)
    if (timestampGuarded) {
      const reversibleTimestampOperations = new Set(['update_resource', 'update_npc', 'update_npc_motivation', 'update_npc_mechanics'])
      if (!reversibleTimestampOperations.has(proposal.operation) || typeof item.resultUpdatedAt !== 'string' || Number.isNaN(Date.parse(item.resultUpdatedAt)) || item.resultUpdatedAt === proposal.expected.updatedAt) return []
    } else if (!revisionGuarded) return []
    const previous = new Map(proposal.expected.fields.filter(field => field && typeof field.field === 'string').map(field => [field.field, field.value]))
    const changed = proposal.changes.filter(change => change && typeof change.field === 'string')
    if (changed.length !== proposal.changes.length || changed.some(change => !previous.has(change.field))) return []
    const changedFields = new Set(changed.map(change => change.field))
    const guards = proposal.expected.fields.filter(field => !changedFields.has(field.field))
    const expected = timestampGuarded
      ? { updatedAt: item.resultUpdatedAt, fields: [...changed.map(change => ({ field: change.field, value: change.value })), ...guards] }
      : { revision: proposal.expected.revision + 1, fields: [...changed.map(change => ({ field: change.field, value: change.value })), ...guards] }
    return [{
      ...proposal,
      expected,
      changes: changed.map(change => ({ field: change.field, value: previous.get(change.field) })),
      reason: 'Propuesta de recuperación generada desde auditoría. Revisa conflictos y valores antes de aprobar.',
    }]
  })
}
