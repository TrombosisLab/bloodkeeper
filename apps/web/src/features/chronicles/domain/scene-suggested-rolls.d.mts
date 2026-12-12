export interface SceneStaticRollSuggestion {
  readonly id: string; readonly mode: 'static'; readonly title: string; readonly pool: number; readonly hunger: number
  readonly difficulty?: number; readonly description?: string; readonly visibility: 'private' | 'contextual'
}
export interface SceneDynamicRollSuggestion {
  readonly id: string; readonly mode: 'dynamic'; readonly title: string; readonly actorKind: 'npc' | 'character'; readonly actorId: string
  readonly attributeKey: string; readonly skillKey?: string; readonly disciplineKey?: string; readonly specialty?: string
  readonly modifier: number; readonly reserveHint?: number; readonly difficulty?: number; readonly description?: string
  readonly visibility: 'private' | 'contextual'
}
export type SceneRollSuggestion = SceneStaticRollSuggestion | SceneDynamicRollSuggestion
export interface SceneRollPreset { readonly pool: number; readonly hunger: number; readonly difficulty?: number; readonly description: string; readonly visibility: 'private' | 'contextual' }
export function parseSceneSuggestedRolls(value: unknown): readonly SceneRollSuggestion[]
export function resolveSceneDynamicRoll(suggestion: SceneDynamicRollSuggestion, actor: unknown): SceneRollPreset
