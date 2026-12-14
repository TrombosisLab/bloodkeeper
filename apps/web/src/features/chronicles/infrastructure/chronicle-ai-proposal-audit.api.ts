import type { ChronicleAiProposal, ChronicleAiProposalDocument } from '../domain/chronicle-ai-proposals.mjs'

export interface ChronicleAiProposalAuditBatch {
  readonly id: string
  readonly createdAt: string
  readonly items: readonly { readonly id: string; readonly clientId: string; readonly status: 'pending' | 'applied' | 'failed' }[]
}

class AuditHttpError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`No se pudo guardar la auditoría privada (HTTP ${status}).`)
    this.status = status
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, credentials: 'include', headers: { Accept: 'application/json', ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers } })
  if (!response.ok) throw new AuditHttpError(response.status)
  return response.json() as Promise<T>
}

async function recordWithRetry<T>(url: string, init: RequestInit): Promise<T> {
  try { return await request<T>(url, init) }
  catch (cause) {
    if (cause instanceof AuditHttpError && cause.status < 500) throw cause
    // Recording is idempotent on the server. Retrying this request never reapplies the proposal.
    return request<T>(url, init)
  }
}

export function createChronicleAiProposalAuditApi() {
  return {
    create(chronicleId: string, document: ChronicleAiProposalDocument, proposals: readonly ChronicleAiProposal[]) {
      return request<ChronicleAiProposalAuditBatch>(`/api/chronicles/${chronicleId}/ai-proposal-imports`, {
        method: 'POST',
        body: JSON.stringify({
          sourceExportGeneratedAt: document.sourceExport.generatedAt,
          items: proposals.map(({ clientId, operation, target, expected, changes }) => ({ clientId, operation, target, expected, changes })),
        }),
      })
    },
    record(chronicleId: string, batchId: string, itemId: string, status: 'applied' | 'failed', resultCode: string, resultUpdatedAt?: string) {
      return recordWithRetry<{ readonly recorded: true; readonly status: string }>(`/api/chronicles/${chronicleId}/ai-proposal-imports/${batchId}/items/${itemId}`, {
        method: 'PATCH', body: JSON.stringify({ status, resultCode, ...(resultUpdatedAt ? { resultUpdatedAt } : {}) }),
      })
    },
    list(chronicleId: string) {
      return request<{ readonly items: readonly { readonly id: string; readonly createdAt: string; readonly proposalCount: number; readonly items: readonly { readonly clientId: string; readonly operation: string; readonly status: string; readonly resultCode: string | null }[] }[] }>(`/api/chronicles/${chronicleId}/ai-proposal-imports`)
    },
    detail(chronicleId: string, batchId: string) {
      return request<{ readonly id: string; readonly items: readonly { readonly clientId: string; readonly status: string; readonly proposal: Record<string, any>; readonly resultUpdatedAt: string | null }[] }>(`/api/chronicles/${chronicleId}/ai-proposal-imports/${batchId}`)
    },
  }
}
