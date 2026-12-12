export interface NpcDisciplinePower {
  readonly key?: string
  readonly name: string
  readonly custom: boolean
  readonly amalgam?: string
}
export interface NpcDisciplineEntry {
  readonly key?: string
  readonly name: string
  readonly rating: number | null
  readonly custom: boolean
  readonly powers: NpcDisciplinePower[]
}
export function readNpcDisciplineEditorEntries(dossier: unknown): NpcDisciplineEntry[]
export function readNpcDisciplineEntries(dossier: unknown): NpcDisciplineEntry[]
export function serializeNpcDisciplineEntries(value: unknown): { disciplineEntries: NpcDisciplineEntry[]; disciplines: string[]; disciplineDetails: { name: string; rating: number; powers: string[] }[] }
export function deriveNpcTracks(dossier: unknown): { health: { maximum: number | null; current: number | null; superficialDamage: number; aggravatedDamage: number }; willpower: { maximum: number | null; current: number | null; superficialDamage: number; aggravatedDamage: number } }
export function deriveNpcDicePool(attributes: unknown, skills: unknown, attributeKey: string, skillKey: string, modifier?: number): number | null
export function synchronizeNpcBackgroundCompatibility(dossier: unknown, mode?: 'merge' | 'advantages' | 'legacy', legacyFields?: readonly string[]): Record<string, unknown>
export const NPC_NATURES: readonly { key: string; label: string }[]
