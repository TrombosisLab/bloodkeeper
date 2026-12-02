export interface ChronicleAiProposalChange { readonly field: string; readonly value: unknown }
export interface ChronicleAiProposal {
  readonly clientId: string
  readonly operation: string
  readonly target: { readonly kind: string; readonly id: string } | null
  readonly expected: { readonly revision?: number; readonly updatedAt?: string; readonly fields?: readonly { readonly field: string; readonly value: unknown }[] } | null
  readonly changes: readonly ChronicleAiProposalChange[]
  readonly reason?: string
  readonly sourceRefs?: readonly { readonly kind: string; readonly id: string }[]
  readonly supported: boolean
}
export interface ChronicleAiProposalDocument { readonly schema: string; readonly schemaVersion: string; readonly chronicleId: string; readonly sourceExport: { readonly generatedAt: string }; readonly proposals: readonly ChronicleAiProposal[] }
export const MAX_PROPOSAL_BYTES: number
export const MAX_PROPOSALS: number
export function parseProposalDocument(source: string, chronicleId: string): ChronicleAiProposalDocument
