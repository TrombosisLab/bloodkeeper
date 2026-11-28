const key = 'bloodkeeper:dice:motion:v1'
export function normalizeMotion(value) {
  return value === 'always' || value === 'still' ? value : 'auto'
}
export function readMotion() {
  try { return normalizeMotion(window.localStorage.getItem(key)) } catch { return 'auto' }
}
export function saveMotion(value) {
  try { window.localStorage.setItem(key, normalizeMotion(value)) } catch { /* Keep the in-memory choice. */ }
}
export function animateMotion(value, reduced) {
  return value === 'always' || (normalizeMotion(value) === 'auto' && !reduced)
}
