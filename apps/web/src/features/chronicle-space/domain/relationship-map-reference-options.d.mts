export type RelationshipReferenceOption = {
  readonly targetType: 'CHARACTER' | 'NPC' | 'ORGANIZATION'
  readonly targetId: string
  readonly title: string
}
export function buildRelationshipReferenceOptions(context: {
  readonly characters?: readonly { readonly id: string; readonly name: string }[]
  readonly resources?: readonly { readonly id: string; readonly kind: string; readonly name: string }[]
} | null | undefined): RelationshipReferenceOption[]
