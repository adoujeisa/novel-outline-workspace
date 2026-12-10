import {narrativeEvidence,withNarrativeEvidence,type NarrativeRelation} from './narrative.ts'
import type {ProjectData} from './types.ts'
import type {TopologyTrack} from './topology-layout.ts'

/** Freeze the existing drawn associations before disabling inference. No new pairs. */
export function materializeAssociations(project:ProjectData,tracks:TopologyTrack[]){
 const evidence=narrativeEvidence(project)
 if(evidence.explicitAssociations)return project
 const unique=[...new Map(tracks.filter(t=>t.semantics==='narrative-association'&&!t.relationId).map(t=>[t.id,t])).values()]
 const relations:NarrativeRelation[]=unique.map(t=>({id:'MAP-'+t.id,type:'related',from:t.from,to:t.to,routeId:t.routeId,status:'draft',mapCreated:true,mapPresentation:'association',mapTrackId:t.id,displayStyle:t.state==='conflict'?'planned':t.state??'clear',note:'',sourceRefs:[]}))
 return {...project,legacyData:withNarrativeEvidence(project,{explicitAssociations:true,relations:[...evidence.relations,...relations]})}
}
