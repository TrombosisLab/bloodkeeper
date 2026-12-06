export interface StoryGuideActionOptions {
  readonly storyId: string
  readonly resourceIds: readonly string[] | ReadonlySet<string>
  readonly stories: readonly { readonly id: string; readonly narratorGuide?: { readonly cards?: readonly { readonly id: string }[] } | null }[]
}
export declare function applyStoryGuideActions(currentGuide: unknown, actions: readonly unknown[], options: StoryGuideActionOptions): Record<string, unknown>
export type StoryGuideResourceKind = 'npc' | 'location' | 'organization' | 'artifact' | 'document'
export declare function storyGuideResourceKinds(proposals: readonly unknown[]): StoryGuideResourceKind[]
