export const NPC_SKILLS = Object.freeze([
  'Atletismo', 'Pelea', 'Artesanía', 'Conducir', 'Armas de Fuego', 'Latrocinio',
  'Armas Cuerpo a Cuerpo', 'Sigilo', 'Supervivencia', 'Trato con Animales',
  'Etiqueta', 'Perspicacia', 'Intimidación', 'Liderazgo', 'Interpretación',
  'Persuasión', 'Callejeo', 'Subterfugio', 'Academicismo', 'Consciencia',
  'Finanzas', 'Investigación', 'Medicina', 'Ocultismo', 'Política', 'Ciencia',
  'Tecnología',
])
const legacyNames = Object.freeze({
  'Armas de Fuego': ['Armas de fuego'],
  'Armas Cuerpo a Cuerpo': ['Armas cuerpo a cuerpo', 'Pelea con armas'],
  'Trato con Animales': ['Trato con animales'],
})
// Los PNJ no pasan por el presupuesto de creación de PJ; su escala estructural es 0–10.
function normalizeScore(value) { return Math.max(0, Math.min(10, Math.round(value))) }
export function readNpcSkillScores(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  const preserved = Object.fromEntries(Object.entries(source).filter(([, score]) => typeof score === 'number' && Number.isFinite(score)).map(([name, score]) => [name, normalizeScore(score)]))
  for (const name of NPC_SKILLS) {
    const candidate = [name, ...(legacyNames[name] ?? [])].map(key => source[key]).find(score => typeof score === 'number' && Number.isFinite(score))
    if (candidate !== undefined) preserved[name] = normalizeScore(candidate)
  }
  return preserved
}
