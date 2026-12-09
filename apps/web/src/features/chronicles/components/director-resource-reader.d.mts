export type ResourceRecord = {
  id: string; name: string; kind: string; summary: string | null; narratorNotes: string | null;
  metadata: unknown; visibility: 'narrator_only' | 'chronicle_participants' | 'selected_players';
}
export function readSceneResource(chronicleId: string, sceneId: string, resource: { id: string; kind: string }, signal: AbortSignal, request?: typeof fetch): Promise<ResourceRecord>
export function detailRows(input: unknown): [string, string][]
