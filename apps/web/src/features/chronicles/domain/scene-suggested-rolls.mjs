const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const attributeKeys = new Set(['strength', 'dexterity', 'stamina', 'charisma', 'manipulation', 'composure', 'intelligence', 'wits', 'resolve'])
const skillKeys = new Set(['athletics', 'brawl', 'craft', 'drive', 'firearms', 'larceny', 'melee', 'stealth', 'survival', 'animalKen', 'etiquette', 'insight', 'intimidation', 'leadership', 'performance', 'persuasion', 'streetwise', 'subterfuge', 'academics', 'awareness', 'finance', 'investigation', 'medicine', 'occult', 'politics', 'science', 'technology'])
const common = ['title', 'difficulty', 'description', 'visibility']
const staticFields = new Set([...common, 'pool', 'hunger'])
const dynamicFields = new Set([...common, 'actorKind', 'actorId', 'attributeKey', 'skillKey', 'disciplineKey', 'specialty', 'modifier', 'reserveHint'])
function validText(value, max) { return value === undefined || (typeof value === 'string' && value.length <= max) }
function validCommon(item) {
  return typeof item.title === 'string' && !!item.title.trim() && item.title.length <= 100
    && (item.difficulty === undefined || (Number.isInteger(item.difficulty) && item.difficulty >= 1 && item.difficulty <= 10))
    && validText(item.description, 160)
    && (item.visibility === undefined || ['private', 'contextual'].includes(item.visibility))
}

/** Old numeric suggestions remain executable; new actor-linked suggestions are re-read when chosen. */
export function parseSceneSuggestedRolls(value) {
  if (typeof value !== 'string' || value.length > 2000) return []
  let parsed
  try { parsed = JSON.parse(value) } catch { return [] }
  if (!Array.isArray(parsed) || parsed.length > 8) return []
  const rolls = []
  for (const [index, item] of parsed.entries()) {
    if (!item || typeof item !== 'object' || Array.isArray(item) || !validCommon(item)) return []
    const dynamic = Object.hasOwn(item, 'actorKind') || Object.hasOwn(item, 'actorId') || Object.hasOwn(item, 'attributeKey')
    const allowed = dynamic ? dynamicFields : staticFields
    if (Object.keys(item).some(key => !allowed.has(key))) return []
    if (dynamic) {
      if (!['npc', 'character'].includes(item.actorKind) || typeof item.actorId !== 'string' || !UUID.test(item.actorId)
        || !attributeKeys.has(item.attributeKey)
        || (item.skillKey !== undefined && !skillKeys.has(item.skillKey))
        || (item.disciplineKey !== undefined && (typeof item.disciplineKey !== 'string' || !item.disciplineKey.trim() || item.disciplineKey.length > 160))
        || (item.skillKey !== undefined && item.disciplineKey !== undefined)
        || (item.specialty !== undefined && !validText(item.specialty, 160))
        || (item.modifier !== undefined && (!Number.isInteger(item.modifier) || item.modifier < -20 || item.modifier > 20))
        || (item.reserveHint !== undefined && (!Number.isInteger(item.reserveHint) || item.reserveHint < 1 || item.reserveHint > 30))) return []
      rolls.push({ id: `${index}-${item.title}`, mode: 'dynamic', title: item.title.trim(), actorKind: item.actorKind, actorId: item.actorId,
        attributeKey: item.attributeKey, ...(item.skillKey === undefined ? {} : { skillKey: item.skillKey }),
        ...(item.disciplineKey === undefined ? {} : { disciplineKey: item.disciplineKey }),
        ...(item.specialty === undefined ? {} : { specialty: item.specialty }), modifier: item.modifier ?? 0,
        ...(item.reserveHint === undefined ? {} : { reserveHint: item.reserveHint }),
        ...(item.difficulty === undefined ? {} : { difficulty: item.difficulty }),
        ...(item.description === undefined ? {} : { description: item.description }), visibility: item.visibility ?? 'private' })
      continue
    }
    if (!Number.isInteger(item.pool) || item.pool < 1 || item.pool > 30
      || !Number.isInteger(item.hunger) || item.hunger < 0 || item.hunger > 5 || item.hunger > item.pool) return []
    rolls.push({ id: `${index}-${item.title}`, mode: 'static', title: item.title.trim(), pool: item.pool, hunger: item.hunger,
      ...(item.difficulty === undefined ? {} : { difficulty: item.difficulty }),
      ...(item.description === undefined ? {} : { description: item.description }), visibility: item.visibility ?? 'private' })
  }
  return rolls
}
