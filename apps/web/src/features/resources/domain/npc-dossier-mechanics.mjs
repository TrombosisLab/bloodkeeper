const record = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const text = value => typeof value === 'string' ? value.trim() : ''

export const NPC_NATURES = Object.freeze([
  { key: 'human', label: 'Humano' },
  { key: 'ghoul', label: 'Ghoul' },
  { key: 'vampire', label: 'Vampiro' },
  { key: 'thin_blood', label: 'Sangre Débil' },
  { key: 'other', label: 'Otra naturaleza' },
])

export function readNpcDisciplineEntries(dossier) {
  const entries = []
  const byName = new Map()
  const normalizeLegacyLabel = (candidate, rawName) => {
    const match = rawName.match(/^(.*?)\s+(\d{1,2})$/)
    if (!match) return { name: rawName, rating: candidate.rating }
    const canonical = byName.get(match[1].trim().toLocaleLowerCase('es'))
    const legacyRating = Number(match[2])
    if (!canonical || (Number.isInteger(candidate.rating) && candidate.rating !== legacyRating)) {
      return { name: rawName, rating: candidate.rating }
    }
    return { name: canonical.name, rating: candidate.rating ?? legacyRating }
  }
  const add = candidate => {
    const rawName = text(candidate?.name)
    if (!rawName) return
    const normalized = normalizeLegacyLabel(candidate, rawName)
    const name = normalized.name
    const key = name.toLocaleLowerCase('es')
    const powers = Array.isArray(candidate.powers)
      ? candidate.powers.flatMap(power => {
          if (typeof power === 'string' && text(power)) return [{ name: text(power), custom: true }]
          if (record(power) && text(power.name)) return [{ ...(typeof power.key === 'string' ? { key: power.key } : {}), name: text(power.name), custom: power.custom === true, ...(typeof power.amalgam === 'string' ? { amalgam: power.amalgam } : {}) }]
          return []
        })
      : []
    const next = {
      ...(typeof candidate.key === 'string' ? { key: candidate.key } : {}),
      name,
      rating: Number.isInteger(normalized.rating) && normalized.rating >= 1 && normalized.rating <= 10 ? normalized.rating : null,
      custom: candidate.custom !== false,
      powers,
    }
    const existing = byName.get(key)
    if (!existing) { byName.set(key, next); entries.push(next); return }
    if (existing.rating === null && next.rating !== null) existing.rating = next.rating
    if (!existing.key && next.key) existing.key = next.key
    const seen = new Set(existing.powers.map(power => power.name.toLocaleLowerCase('es')))
    existing.powers.push(...next.powers.filter(power => !seen.has(power.name.toLocaleLowerCase('es'))))
    existing.custom = existing.custom && next.custom
  }
  if (Array.isArray(dossier?.disciplineEntries)) dossier.disciplineEntries.forEach(add)
  if (Array.isArray(dossier?.disciplineDetails)) dossier.disciplineDetails.forEach(add)
  if (Array.isArray(dossier?.disciplines)) dossier.disciplines.forEach(name => add({ name, rating: null, powers: [], custom: true }))
  return entries
}

export function readNpcDisciplineEditorEntries(dossier) {
  const source = record(dossier) && Array.isArray(dossier.disciplineEntries) ? dossier.disciplineEntries : []
  const drafts = source.filter(candidate => record(candidate) && !text(candidate.name)).map(candidate => ({
    ...(typeof candidate.key === 'string' && candidate.key ? { key: candidate.key } : {}),
    name: '',
    rating: Number.isInteger(candidate.rating) && candidate.rating >= 1 && candidate.rating <= 10 ? candidate.rating : null,
    custom: candidate.custom !== false,
    powers: Array.isArray(candidate.powers) ? candidate.powers.flatMap(power => {
      if (typeof power === 'string' && text(power)) return [{ name: text(power), custom: true }]
      if (record(power) && text(power.name)) return [{ ...(typeof power.key === 'string' ? { key: power.key } : {}), name: text(power.name), custom: power.custom === true }]
      return []
    }) : [],
  }))
  return [...readNpcDisciplineEntries(dossier), ...drafts]
}
export function serializeNpcDisciplineEntries(value) {
  const disciplineEntries = Array.isArray(value) ? value.filter(entry => record(entry) && text(entry.name)).map(entry => ({
    ...(typeof entry.key === 'string' && entry.key ? { key: entry.key } : {}),
    name: text(entry.name),
    rating: Number.isInteger(entry.rating) && entry.rating >= 1 && entry.rating <= 10 ? entry.rating : null,
    custom: entry.custom === true,
    powers: Array.isArray(entry.powers) ? entry.powers.filter(power => record(power) && text(power.name)).map(power => ({ ...(typeof power.key === 'string' && power.key ? { key: power.key } : {}), name: text(power.name), custom: power.custom === true, ...(typeof power.amalgam === 'string' && power.amalgam ? { amalgam: power.amalgam } : {}) })) : [],
  })) : []
  const disciplines = [...new Set(disciplineEntries.map(item => item.name))]
  const disciplineDetails = disciplineEntries.filter(item => item.rating !== null).map(item => ({
    name: item.name,
    rating: Math.min(10, item.rating),
    powers: item.powers.map(power => power.name),
  }))
  return { disciplineEntries, disciplines, disciplineDetails }
}

const npcBackgroundCompatibilityFields = Object.freeze([
  ['influence', 'Influencia', 'Instancia heredada; completa su ámbito si hace falta.'],
  ['resources', 'Recursos', 'Instancia heredada.'],
])

function normalizedBackgroundRating(value) {
  return Number.isInteger(value) ? Math.min(10, Math.max(0, value)) : 0
}

/** Keep legacy scalar fields and structured Background advantages coherent.
 * `merge` preserves both representations; `advantages` treats the list as the
 * edited canonical source; `legacy` applies explicitly edited scalar fields
 * only when their matching structured instance is unambiguous.
 */
export function synchronizeNpcBackgroundCompatibility(dossier, mode = 'merge', legacyFields = []) {
  if (!record(dossier)) return {}
  const result = { ...dossier }
  const hadAdvantages = Array.isArray(dossier.advantages)
  const advantages = hadAdvantages ? dossier.advantages.filter(record).map(item => ({ ...item })) : []

  for (const [field, name, details] of npcBackgroundCompatibilityFields) {
    const requested = normalizedBackgroundRating(dossier[field])
    const hasLegacyValue = Number.isInteger(dossier[field]) && dossier[field] >= 0 && dossier[field] <= 10
    let matches = advantages.filter(item => item.definitionKey === field)
    let maximum = matches.reduce((value, item) => Math.max(value, normalizedBackgroundRating(item.rating)), 0)

    if (mode === 'advantages') {
      result[field] = maximum
      continue
    }

    if (mode === 'legacy' && legacyFields.includes(field)) {
      if (matches.length > 1 && requested !== maximum) {
        throw new Error(`npcDossier.${field} tiene varias instancias; actualízalas mediante npcDossier.advantages.`)
      }
      if (matches.length === 1) {
        const index = advantages.findIndex(item => item.definitionKey === field)
        advantages[index] = { ...advantages[index], rating: requested }
        matches = [advantages[index]]
        maximum = requested
      } else if (requested > 0) {
        advantages.push({ definitionKey: field, category: 'background', name, rating: requested, details })
        matches = [advantages[advantages.length - 1]]
        maximum = requested
      }
    } else if (requested > maximum) {
      advantages.push({ definitionKey: field, category: 'background', name, rating: requested, details })
      maximum = requested
    }

    if (hasLegacyValue || matches.length || maximum > 0) result[field] = Math.max(requested, maximum)
  }

  if (hadAdvantages || advantages.length) result.advantages = advantages
  return result
}

export function deriveNpcTracks(dossier) {
  const attributes = record(dossier?.attributes) ? dossier.attributes : {}
  const state = record(dossier?.vampiricState) ? dossier.vampiricState : {}
  const health = record(state.health) ? state.health : {}
  const willpower = record(state.willpower) ? state.willpower : {}
  const hasStamina = Number.isInteger(attributes.Resistencia)
  const hasResolve = Number.isInteger(attributes.Resolución)
  const hasComposure = Number.isInteger(attributes.Compostura)
  const healthMaximum = Number.isInteger(health.maximumOverride)
    ? health.maximumOverride
    : hasStamina ? attributes.Resistencia + 3 : null
  const willpowerMaximum = Number.isInteger(willpower.maximumOverride)
    ? willpower.maximumOverride
    : hasResolve && hasComposure ? attributes.Resolución + attributes.Compostura : null
  const healthDamage = (health.superficialDamage ?? 0) + (health.aggravatedDamage ?? 0)
  const willpowerDamage = (willpower.superficialDamage ?? 0) + (willpower.aggravatedDamage ?? 0)
  return {
    health: { maximum: healthMaximum, superficialDamage: health.superficialDamage ?? 0, aggravatedDamage: health.aggravatedDamage ?? 0, current: healthMaximum === null ? null : Math.max(0, healthMaximum - healthDamage) },
    willpower: { maximum: willpowerMaximum, superficialDamage: willpower.superficialDamage ?? 0, aggravatedDamage: willpower.aggravatedDamage ?? 0, current: willpowerMaximum === null ? null : Math.max(0, willpowerMaximum - willpowerDamage) },
  }
}

export function deriveNpcDicePool(attributes, skills, attributeKey, skillKey, modifier = 0) {
  const attribute = record(attributes) && Number.isInteger(attributes[attributeKey]) && attributes[attributeKey] >= 0 && attributes[attributeKey] <= 10 ? attributes[attributeKey] : null
  if (attribute === null) return null
  const skill = skillKey ? record(skills) && Number.isInteger(skills[skillKey]) && skills[skillKey] >= 0 && skills[skillKey] <= 10 ? skills[skillKey] : null : 0
  if (skill === null) return null
  const adjustment = Number.isInteger(modifier) ? modifier : 0
  return Math.max(1, Math.min(30, attribute + skill + adjustment))
}
