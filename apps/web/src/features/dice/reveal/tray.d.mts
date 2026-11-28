import type { Face } from './presentation.mjs'
export function buildBloodkeeperTray(canvas: HTMLCanvasElement, artwork: {decals: Record<string,string>}): {
  ready: Promise<unknown>; start(dice: Face[], options: {seed: number; still?: boolean; complete: () => void}): void
  finish(): void; dispose(): void
}
