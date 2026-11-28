export type MotionChoice = 'auto' | 'always' | 'still'
export function normalizeMotion(value: unknown): MotionChoice
export function readMotion(): MotionChoice
export function saveMotion(value: MotionChoice): void
export function animateMotion(value: MotionChoice, reduced: boolean): boolean
