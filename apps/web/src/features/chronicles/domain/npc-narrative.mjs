function record(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
}

export function readNpcNarrative(metadata) {
  const dossier = record(record(metadata).npcDossier)
  return record(dossier.narrative)
}

export function mergeNpcDossier(metadata, narrative) {
  const root = record(metadata)
  const dossier = record(root.npcDossier)
  return { ...root, npcDossier: { ...dossier, narrative: record(narrative) } }
}
