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
