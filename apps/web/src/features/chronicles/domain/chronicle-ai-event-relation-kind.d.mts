export interface ChronicleAiEventRelationChange {
  readonly field: string
  readonly value: unknown
}

export interface ChronicleAiEventRelationResource {
  readonly kind?: string | null
}

export function normalizeChronicleEventRelationChanges(
  changes: readonly ChronicleAiEventRelationChange[],
  resources: ReadonlyMap<string, ChronicleAiEventRelationResource>,
): ChronicleAiEventRelationChange[]

export function applyChronicleEventRelationChanges(
  relations: Record<string, unknown>,
  changes: readonly ChronicleAiEventRelationChange[],
): Record<string, unknown>


export function legacyChronicleEventResourceCategory(
  resource: ChronicleAiEventRelationResource | undefined,
): string | null

export function normalizeLegacyChronicleEventResourceChanges(
  changes: readonly ChronicleAiEventRelationChange[],
  resources: ReadonlyMap<string, ChronicleAiEventRelationResource>,
  relations: Record<string, unknown>,
): ChronicleAiEventRelationChange[]
