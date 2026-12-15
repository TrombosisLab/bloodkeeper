export interface ChronicleAiMilestoneExpectedField {
  readonly field: string
  readonly value: unknown
}

export interface ChronicleAiMilestoneSnapshot {
  readonly key: string
  readonly status: string
  readonly completed: boolean
  readonly note: string | null
  readonly revision: number
}

export function chronicleStoryMilestoneExpectedMismatch(
  milestone: ChronicleAiMilestoneSnapshot,
  expectedFields?: readonly ChronicleAiMilestoneExpectedField[],
): string | null
