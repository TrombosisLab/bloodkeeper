import { useState } from 'react'
import { createPortal } from 'react-dom'
import './global-narrative-resource-dossier.css'

const definitions = {
  location: { title: 'LOCALIZACIÓN', key: 'locationDossier', public: [['knownHistory','Historia conocida'],['notableFeatures','Rasgos destacados'],['knownAccess','Accesos conocidos'],['publicReputation','Reputación pública']], private: [['trueHistory','Historia real'],['atmosphere','Atmósfera'],['sensoryDetails','Detalles sensoriales'],['currentSituation','Situación actual'],['inhabitants','Habitantes'],['hiddenAreas','Zonas ocultas'],['threats','Amenazas'],['clues','Pistas'],['security','Seguridad'],['nextMoves','Próximos movimientos']] },
  artifact: { title: 'ARTEFACTO', key: 'artifactDossier', public: [['knownAppearance','Aspecto conocido'],['knownOrigin','Origen conocido'],['knownProperties','Propiedades conocidas'],['currentCustody','Custodia actual']], private: [['trueOrigin','Origen real'],['history','Historia'],['powers','Poderes'],['activationConditions','Condiciones de activación'],['costsAndRisks','Costes y riesgos'],['limitations','Limitaciones'],['hiddenProperties','Propiedades ocultas'],['nextMoves','Próximos movimientos']] },
  document: { title: 'DOCUMENTO', key: 'documentDossier', public: [['documentType','Tipo de documento'],['attributedAuthor','Autor atribuido'],['dateOrPeriod','Fecha o periodo'],['provenance','Procedencia'],['apparentReliability','Fiabilidad aparente']], private: [['trueAuthor','Autor real'],['authenticity','Autenticidad'],['alterations','Alteraciones'],['hiddenMeaning','Significado oculto'],['revealedInformation','Información que revela'],['whoKnows','Quién lo conoce'],['risks','Riesgos'],['nextMoves','Próximos movimientos']] },
} as const

type Kind=keyof typeof definitions
type Profile={publicProfile:Record<string,string>;narrative:Record<string,string>;sharedFields:string[]}
type Resource={id:string;kind:Kind;name:string;metadata?:Record<string,unknown>|null}

function readProfile(resource:Resource):Profile {
  const definition=definitions[resource.kind]
  const raw=resource.metadata?.[definition.key]
  const dossier=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw as Record<string,unknown>:{ }
  const readSection=(value:unknown,keys:readonly (readonly [string,string])[])=>{
    const source=value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{ }
    return Object.fromEntries(keys.map(([key])=>[key,typeof source[key]==='string'?source[key]: '']))
  }
  return { publicProfile:readSection(dossier.publicProfile,definition.public), narrative:readSection(dossier.narrative,definition.private), sharedFields:Array.isArray(dossier.sharedFields)?dossier.sharedFields.filter((field):field is string=>definition.public.some(([key])=>key===field)):[] }
}

export function GlobalNarrativeResourceDossier({resource,onClose,onSave}:{readonly resource:Resource;readonly onClose:()=>void;readonly onSave:(profile:Profile)=>Promise<void>}) {
  const definition=definitions[resource.kind]
  const [profile,setProfile]=useState(()=>readProfile(resource))
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function save(){if(busy)return;setBusy(true);setError('');try{await onSave(profile);onClose()}catch{setError('No se pudo guardar la ficha narrativa.')}finally{setBusy(false)}}
  const fields=(section:'publicProfile'|'narrative',items:readonly (readonly [string,string])[])=>items.map(([key,label])=><label key={key}><span>{label}</span><textarea rows={3} maxLength={5000} value={profile[section][key]??''} onChange={event=>setProfile(current=>({...current,[section]:{...current[section],[key]:event.target.value}}))}/>{section==='publicProfile'?<span className="global-narrative-resource-dossier__share"><input type="checkbox" checked={profile.sharedFields.includes(key)} onChange={event=>setProfile(current=>({...current,sharedFields:event.target.checked?[...current.sharedFields,key]:current.sharedFields.filter(field=>field!==key)}))}/> Compartir este campo con los jugadores</span>:null}</label>)
  return createPortal(<div className="global-narrative-resource-dossier__backdrop"><section className="global-narrative-resource-dossier" role="dialog" aria-modal="true" aria-labelledby="global-narrative-resource-dossier-title">
    <header><div><small>DOSSIER NARRATIVO · {definition.title}</small><h2 id="global-narrative-resource-dossier-title">{resource.name}</h2><p>Los campos son opcionales. La información del Narrador es privada.</p></div><button type="button" aria-label="Cerrar" onClick={onClose}>×</button></header>
    <details open className="global-narrative-resource-dossier__public"><summary>Información pública <span>Solo se comparte lo que marques expresamente.</span></summary><div className="global-narrative-resource-dossier__fields">{fields('publicProfile',definition.public)}</div></details>
    <details className="global-narrative-resource-dossier__private"><summary>Información privada del Narrador <span>Solo aparece en la ficha y exportación privadas.</span></summary><div className="global-narrative-resource-dossier__fields">{fields('narrative',definition.private)}</div></details>
    {error?<p role="alert">{error}</p>:null}<footer><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button type="button" disabled={busy} onClick={()=>void save()}>{busy?'Guardando…':'Guardar ficha'}</button></footer>
  </section></div>,document.body)
}
