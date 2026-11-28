import type { ExecutedDiceRoll } from '../types/dice.types.ts'
import type { CharacterRouseCheckResult } from '../../character-sheet/types/character-rouse-check-persistence.types.ts'
export interface Face { value: number; type: 'normal' | 'hunger'; numbered: boolean; asset: string | null }
export interface Reveal { dice: Face[]; title: string; detail: string }
export function bloodkeeperReveal(mode: 'character' | 'd10', result: ExecutedDiceRoll): Reveal
export function bloodkeeperReveal(mode: 'discipline' | 'rouse', result: CharacterRouseCheckResult): Reveal
