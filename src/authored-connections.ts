import type {ProjectData} from './types.ts'
import {narrativeEvidence,replaceNarrativeRelation,validateNarrativeRelations,withNarrativeEvidence,type NarrativeRelation,type PresenceMode} from './narrative.ts'
import {applyEventLineMembership,eventBelongsToLine} from './line-membership.ts'

/** An explicit author action adds membership; existing participation is never overwritten. */
export function syncRouteMembership(project:ProjectData,routeId:string|undefined,eventIds:string[],presence:PresenceMode='physical'){
 if(!routeId)return
 const split=routeId.indexOf(':'),kind=routeId.slice(0,split),entityId=routeId.slice(split+1),entity=project.entities.find(e=>e.id===entityId)
 if(!entity)return
 for(const id of new Set(eventIds)){
  const event=project.events.find(e=>e.id===id);if(!event||eventBelongsToLine(event,entity))continue
  if(kind==='character')applyEventLineMembership(project,id,entityId,{kind:'character',enabled:true,role:presence==='physical'?'actor':'unspecified',presence})
  else if(kind==='plot')applyEventLineMembership(project,id,entityId,{kind:'thread',enabled:true})
  else if(kind==='faction')applyEventLineMembership(project,id,entityId,{kind:'faction',enabled:true})
  else if(kind==='secret')applyEventLineMembership(project,id,entityId,{kind:'secret',stage:'developing'})
 }
}

export function applyAuthoredConnection(project:ProjectData,relation:NarrativeRelation,previousId?:string,presence:PresenceMode='physical'){
 const meta=narrativeEvidence(project),previous=meta.relations.find(r=>r.id===previousId)
 if(previousId&&!previous)throw Error('这条关系已被修改或删除，请重新打开。')
 const next={...relation,status:relation.displayStyle==='planned'&&relation.status!=='conflict'?'draft' as const:relation.status,displayStyle:relation.displayStyle==='planned'?'clear':relation.displayStyle}
 if(next.mapTrackId&&meta.relations.some(r=>r.id!==previousId&&r.mapTrackId===next.mapTrackId))delete next.mapTrackId
 const relations=replaceNarrativeRelation(meta.relations,next,previous)
 const errors=validateNarrativeRelations(project.events,relations)
 if(errors.length)throw Error(errors.join('；'))
 syncRouteMembership(project,next.routeId,[next.from,next.to],presence)
 project.legacyData=withNarrativeEvidence(project,{relations,routeBreaks:meta.routeBreaks?.filter(r=>!(r.from===next.from&&r.to===next.to||r.from===next.to&&r.to===next.from)||!!next.routeId&&r.routeId!==next.routeId)})
}

/** Deleting one owner's segment never removes parallel owners or participation. */
export function deleteAuthoredConnection(project:ProjectData,id:string){
 const meta=narrativeEvidence(project),target=meta.relations.find(r=>r.id===id)
 if(!target)throw Error('这段连线已经不存在。')
 const relations=meta.relations.filter(r=>{
  if(r.id===id)return false
  const pair=r.from===target.from&&r.to===target.to||target.type==='parallel'&&r.from===target.to&&r.to===target.from
  return !(pair&&r.type===target.type&&r.routeId===target.routeId&&r.mapPresentation===target.mapPresentation&&r.informationRole===target.informationRole)
 })
 const breaks=meta.routeBreaks??[]
 const routeBreaks=target.routeId&&!breaks.some(b=>b.routeId===target.routeId&&b.from===target.from&&b.to===target.to)?[...breaks,{id:'BREAK-'+crypto.randomUUID(),routeId:target.routeId,routeLabel:project.entities.find(e=>target.routeId?.endsWith(':'+e.id))?.name??'线路',from:target.from,to:target.to,createdAt:new Date().toISOString()}]:breaks
 project.legacyData=withNarrativeEvidence(project,{relations,routeBreaks})
}
