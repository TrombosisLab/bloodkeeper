// Read only the current narrator's linked resources, including paginated catalogs.
export async function readSceneResource(chronicleId, sceneId, resource, signal, request = fetch) {
  const url = '/api/chronicles/' + encodeURIComponent(chronicleId) + '/resources/scene/' + encodeURIComponent(sceneId) + '/' + encodeURIComponent(resource.id)
  const res = await request(url, { credentials: 'include', cache: 'no-store', signal })
  if (!res.ok) throw new Error(res.status === 403 || res.status === 401
    ? 'No tienes acceso a esta ficha como narrador.'
    : res.status === 404 ? 'Este recurso ya no está disponible en esta escena.' : 'No se pudo consultar la ficha.')
  const data = await res.json()
  if (data?.id !== resource.id || data?.kind !== resource.kind) throw new Error('La ficha no coincide con el vínculo de esta escena.')
  return data
}

const labels = { npcDossier:'Dossier del PNJ', alias:'Alias', role:'Papel', clan:'Clan', generation:'Generación', sire:'Sire',
  personality:'Personalidad', valuesPrinciples:'Valores y principios', knownInformation:'Información que conoce', falseBeliefs:'Creencias equivocadas', unknownInformation:'Información que desconoce', ambition:'Ambición', currentDesire:'Deseo actual', deeperMotivation:'Motivación profunda', internalConflict:'Conflicto interno', interests:'Intereses', hiddenInterests:'Intereses ocultos', fears:'Miedos', loyalties:'Lealtades', personalLimits:'Límites personales', vulnerabilities:'Vulnerabilidades', currentPlan:'Plan actual', nextMove:'Próximo movimiento', actionConditions:'Condiciones de actuación', threatResponse:'Reacción ante amenazas', speakingStyle:'Forma de hablar', mannerisms:'Gestos y hábitos', attitudeToPlayers:'Actitud hacia los personajes', canOffer:'Qué puede ofrecer', asksInReturn:'Qué pide a cambio',
  trueObjective:'Objetivo real', motivations:'Motivaciones', longTermAmbitions:'Ambiciones a largo plazo', currentPriorities:'Prioridades actuales', resourcesAndCapabilities:'Recursos y capacidades', operationsInProgress:'Operaciones en curso', perceivedThreats:'Amenazas percibidas', nextMoves:'Próximos movimientos', projectedConsequences:'Consecuencias previstas',
  trueHistory:'Historia real', atmosphere:'Atmósfera', sensoryDetails:'Detalles sensoriales', currentSituation:'Situación actual', inhabitants:'Habitantes', hiddenAreas:'Zonas ocultas', threats:'Amenazas', clues:'Pistas', security:'Seguridad',
  trueOrigin:'Origen real', activationConditions:'Condiciones de activación', costsAndRisks:'Costes y riesgos', limitations:'Limitaciones', hiddenProperties:'Propiedades ocultas', trueAuthor:'Autor real', authenticity:'Autenticidad', alterations:'Alteraciones', hiddenMeaning:'Significado oculto', revealedInformation:'Información revelada', whoKnows:'Quién lo sabe', risks:'Riesgos',
  sect:'Secta', title:'Título', territory:'Territorio', domain:'Dominio', faction:'Facción', influence:'Influencia',
  resources:'Recursos', traits:'Rasgos', disciplines:'Disciplinas', allies:'Aliados', rivals:'Rivales', history:'Historia',
  secret:'Secreto', attributes:'Atributos', skills:'Habilidades', description:'Descripción', content:'Contenido', text:'Texto',
  name:'Nombre', body:'Contenido', address:'Dirección', notes:'Notas', type:'Tipo', summary:'Resumen' }
export function detailRows(input) {
  const rows = []
  function visit(value, path) {
    if (value == null) return
    if (Array.isArray(value)) {
      if (value.every(v => typeof v === 'string')) visit(value.filter(v => v.trim()).join(' · '), path)
      else value.forEach((v,i) => visit(v, [...path, String(i+1)]))
    } else if (typeof value === 'object') {
      for (const [key, v] of Object.entries(value)) {
        if (/^(id|playerVisible|audienceUserIds|__proto__|constructor|prototype)$|(?:Id|Ids)$/.test(key)) continue
        const label = Object.hasOwn(labels,key) ? labels[key] : key.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' ')
        visit(v, [...path, label.charAt(0).toUpperCase()+label.slice(1)])
      }
    } else if (String(value).trim()) {
      rows.push([path.join(' › ') || 'Detalle', typeof value === 'boolean' ? (value ? 'Sí' : 'No') : String(value)])
    }
  }
  visit(input, [])
  return rows
}
