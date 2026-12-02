export interface AuditedProposalItem {
  readonly status: string
  readonly proposal: Record<string, unknown>
  readonly resultUpdatedAt?: string | null
}

export function buildRecoveryProposals(items: readonly AuditedProposalItem[]): Record<string, unknown>[]
