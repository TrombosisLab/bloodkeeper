export interface StoryGuideActionOptions {
  readonly storyId: string
  readonly resourceIds: readonly string[] | ReadonlySet<string>
  readonly stories: readonly { readonly id: string; readonly narratorGuide?: { readonly cards?: readonly { readonly id: string }[] } | null }[]
}
export declare function applyStoryGuideActions(currentGuide: unknown, actions: readonly unknown[], options: StoryGuideActionOptions): Record<string, unknown>
