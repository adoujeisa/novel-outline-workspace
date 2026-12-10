import {canonicalNarrativeRelations,narrativeEvidence,withNarrativeEvidence,type NarrativeRelation} from './narrative.ts'
import type {ProjectData} from './types.ts'
import type {TopologyGeometry,TopologyPreferences} from './topology-layout.ts'

/** One-time author-approved cleanup. Never infer new pairs from chronology. */
export function makeExplicitMap(project:ProjectData,prefs:TopologyPreferences,story:TopologyGeometry,reading:TopologyGeometry){
 const evidence=narrativeEvidence(project)
 if(evidence.mapConnections==='explicit')return {project,prefs,removed:[] as NarrativeRelation[],superseded:[] as NarrativeRelation[],converted:0}
 const visible=story.tracks.filter(track=>!prefs.hiddenTracks?.[track.id]),drawn=new Set(visible.flatMap(track=>track.relationId?[track.relationId]:[]))
 const retained=canonicalNarrativeRelations(evidence.relations).filter(relation=>drawn.has(relation.id)).map(relation=>({...relation,mapCreated:true,mapTrackId:visible.find(track=>track.relationId===relation.id)!.id}))
 const automatic=visible.filter(track=>!track.relationId&&(track.semantics==='experience-order'||track.semantics==='recorded-order'))
 const converted:NarrativeRelation[]=automatic.map(track=>{
  const source=evidence.relations.find(relation=>relation.type==='before'&&relation.from===track.from&&relation.to===track.to)
  return {id:'MAP-'+track.id,type:'before',from:track.from,to:track.to,routeId:track.routeId,mapCreated:true,mapPresentation:'route',mapTrackId:track.id,status:source?.status??'draft',displayStyle:track.state==='conflict'?'planned':track.state??'clear',note:source?.note??'',sourceRefs:source?.sourceRefs??[]}
 })
 const represented=(relation:NarrativeRelation)=>drawn.has(relation.id)||relation.type==='before'&&visible.some(track=>track.from===relation.from&&track.to===relation.to&&track.semantics!=='narrative-association')
 const removed=evidence.relations.filter(relation=>!represented(relation))
 const superseded=evidence.relations.filter(relation=>represented(relation)&&!retained.some(item=>item.id===relation.id))
 const positions={...prefs.positions}
 for(const [order,geometry]of [['story',story],['reading',reading]] as const)for(const station of geometry.stations)positions[order+':'+station.id]??={x:station.x,y:station.y}
 return {project:{...project,legacyData:withNarrativeEvidence(project,{mapConnections:'explicit',relations:[...retained,...converted]})},prefs:{...prefs,positions,darkBoundaryY:prefs.darkBoundaryY??story.darkBand?.y},removed,superseded,converted:converted.length}
}
