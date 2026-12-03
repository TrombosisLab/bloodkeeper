import type { BackdropState } from './chronicle-backdrop'

export type ChronicleWorldMoveTransitionAction = 'created' | 'removed' | 'status_changed' | 'clock_changed' | 'details_changed'
export interface ChronicleWorldMoveTransition {
  readonly noteId: string
  readonly action: ChronicleWorldMoveTransitionAction
  readonly beforeMove: NonNullable<BackdropState['notes'][number]['worldMove']> | null
  readonly afterMove: NonNullable<BackdropState['notes'][number]['worldMove']> | null
}

export function worldMoveChanges(before: BackdropState | null, after: BackdropState): ChronicleWorldMoveTransition[] {
  const previous = new Map((before?.notes ?? []).flatMap(note => note.worldMove ? [[note.id, note.worldMove] as const] : []))
  const next = new Map(after.notes.flatMap(note => note.worldMove ? [[note.id, note.worldMove] as const] : []))
  const ids = new Set([...previous.keys(), ...next.keys()])
  return [...ids].flatMap(noteId => {
    const beforeMove = previous.get(noteId) ?? null
    const afterMove = next.get(noteId) ?? null
    if (JSON.stringify(beforeMove) === JSON.stringify(afterMove)) return []
    const action: ChronicleWorldMoveTransitionAction = beforeMove === null ? 'created'
      : afterMove === null ? 'removed'
        : beforeMove.status !== afterMove.status ? 'status_changed'
          : JSON.stringify(beforeMove.clock) !== JSON.stringify(afterMove.clock) ? 'clock_changed'
            : 'details_changed'
    return [{ noteId, action, beforeMove, afterMove }]
  })
}
