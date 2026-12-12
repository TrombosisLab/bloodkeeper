const attributes = Object.freeze({
  strength: 'Fuerza', dexterity: 'Destreza', stamina: 'Resistencia', charisma: 'Carisma',
  manipulation: 'Manipulación', composure: 'Compostura', intelligence: 'Inteligencia', wits: 'Astucia', resolve: 'Resolución',
})
const skills = Object.freeze({
  athletics: 'Atletismo', brawl: 'Pelea', craft: 'Artesanía', drive: 'Conducir', firearms: 'Armas de Fuego', larceny: 'Latrocinio',
  melee: 'Armas Cuerpo a Cuerpo', stealth: 'Sigilo', survival: 'Supervivencia', animalKen: 'Trato con Animales', etiquette: 'Etiqueta',
  insight: 'Perspicacia', intimidation: 'Intimidación', leadership: 'Liderazgo', performance: 'Interpretación', persuasion: 'Persuasión',
  streetwise: 'Callejeo', subterfuge: 'Subterfugio', academics: 'Academicismo', awareness: 'Consciencia', finance: 'Finanzas',
  investigation: 'Investigación', medicine: 'Medicina', occult: 'Ocultismo', politics: 'Política', science: 'Ciencia', technology: 'Tecnología',
})
const skillAliases = Object.freeze({ firearms: ['Armas de fuego'], melee: ['Armas cuerpo a cuerpo', 'Pelea con armas'], animalKen: ['Trato con animales'] })
const object = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
function finiteScore(container, key, label, aliases = []) {
  if (!object(container)) throw new Error(`Falta la puntuación actual de ${label}.`)
  const found = [key, ...aliases].find(candidate => Number.isInteger(container[candidate]) && container[candidate] >= 0)
  if (!found) throw new Error(`Falta la puntuación actual de ${label}; no se ha supuesto que sea cero.`)
  return container[found]
}
function disciplineScore(dossier, key) {
  const entries = Array.isArray(dossier.disciplineEntries) ? dossier.disciplineEntries : []
  const legacy = Array.isArray(dossier.disciplineDetails) ? dossier.disciplineDetails : []
  const found = [...entries, ...legacy].find(entry => object(entry) && (entry.key === key || entry.name.toLocaleLowerCase('es') === key.toLocaleLowerCase('es')))
  if (!found || !Number.isInteger(found.rating) || found.rating < 0) throw new Error(`No se encontró nivel actual para la disciplina «${key}».`)
  return found.rating
}
function actorDetails(suggestion, actor) {
  if (!object(actor)) throw new Error('No se pudo leer la ficha actual del personaje sugerido.')
  if (suggestion.actorKind === 'npc') {
    if (actor.id !== suggestion.actorId || actor.kind !== 'npc') throw new Error('El PNJ consultado no coincide con la sugerencia.')
    const dossier = object(actor.metadata?.npcDossier) ? actor.metadata.npcDossier : {}
    return { nature: dossier.nature, attributes: dossier.attributes, skills: dossier.skills, disciplines: dossier, hunger: dossier.vampiricState?.hunger }
  }
  if (actor.characterId !== suggestion.actorId) throw new Error('El personaje consultado no coincide con la sugerencia.')
  return { nature: actor.nature, attributes: actor.attributes, skills: actor.skills, disciplines: actor.disciplines, hunger: actor.blood?.hunger }
}

/** Derive fresh values at execution time. Missing source ratings never silently become zero. */
export function resolveSceneDynamicRoll(suggestion, actor) {
  const current = actorDetails(suggestion, actor)
  const attributeLabel = attributes[suggestion.attributeKey]
  if (!attributeLabel) throw new Error('El atributo de la sugerencia no está soportado.')
  const attributeContainer = suggestion.actorKind === 'npc' ? current.attributes : current.attributes
  const attributeValue = suggestion.actorKind === 'npc'
    ? finiteScore(attributeContainer, attributeLabel, attributeLabel)
    : finiteScore(attributeContainer, suggestion.attributeKey, attributeLabel)
  let secondValue = 0
  let secondLabel = ''
  if (suggestion.skillKey) {
    const skillLabel = skills[suggestion.skillKey]
    if (!skillLabel) throw new Error('La habilidad de la sugerencia no está soportada.')
    secondValue = suggestion.actorKind === 'npc'
      ? finiteScore(current.skills, skillLabel, skillLabel, skillAliases[suggestion.skillKey] ?? [])
      : finiteScore(current.skills, suggestion.skillKey, skillLabel)
    secondLabel = skillLabel
  } else if (suggestion.disciplineKey) {
    secondValue = suggestion.actorKind === 'npc' ? disciplineScore(current.disciplines, suggestion.disciplineKey)
      : disciplineScore({ disciplineEntries: current.disciplines?.map(item => ({ key: item.disciplineKey, rating: item.rating })) }, suggestion.disciplineKey)
    secondLabel = suggestion.disciplineKey
  }
  const pool = Math.max(1, Math.min(30, attributeValue + secondValue + suggestion.modifier))
  let hunger = 0
  if (current.nature === 'vampire' || current.nature === 'thin_blood') {
    if (!Number.isInteger(current.hunger) || current.hunger < 0 || current.hunger > 5) throw new Error('La ficha no contiene un valor actual válido de Hambre.')
    hunger = current.hunger
  } else if (!['human', 'ghoul', 'other'].includes(current.nature)) {
    throw new Error('La naturaleza del personaje no está definida; no se puede inferir si usa dados de Hambre.')
  }
  const labels = [attributeLabel, secondLabel, suggestion.specialty ? `Especialidad ${suggestion.specialty} (sin bonificador automático)` : '', suggestion.modifier ? `Ajuste ${suggestion.modifier > 0 ? '+' : ''}${suggestion.modifier}` : ''].filter(Boolean)
  return { pool, hunger, ...(suggestion.difficulty === undefined ? {} : { difficulty: suggestion.difficulty }),
    description: [suggestion.description || suggestion.title, labels.join(' + ')].filter(Boolean).join(' · '), visibility: suggestion.visibility }
}
