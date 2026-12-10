import type {ProjectData} from './types.ts'
import {canonicalNarrativeRelations,isMacro,validateNarrativeRelations,narrativeEvidence,withNarrativeEvidence,type NarrativeRelation} from './narrative.ts'
import {syncRouteMembership} from './authored-connections.ts'
import type {PresenceMode} from './narrative.ts'

export interface RouteSequence {routeId:string;eventIds:string[];original: NarrativeRelation[];newPresence?:PresenceMode}
export function routeSequenceRelations(project:ProjectData,routeId:string){return canonicalNarrativeRelations(narrativeEvidence(project).relations).filter(r=>r.routeId===routeId&&(r.type==='before'||r.mapPresentation==='association'))}
/** Maximal non-branching sections. Editing one section never replaces its siblings. */
export function routeSections(project:ProjectData,routeId:string){
 const relations=routeSequenceRelations(project,routeId),out=new Map<string,NarrativeRelation[]>(),incoming=new Map<string,number>(),used=new Set<string>()
 for(const r of relations){out.set(r.from,[...(out.get(r.from)??[]),r]);incoming.set(r.to,(incoming.get(r.to)??0)+1)}
 const sections:RouteSequence[]=[]
 const walk=(first:NarrativeRelation)=>{const original:NarrativeRelation[]=[],eventIds=[first.from];let r:NarrativeRelation|undefined=first
  while(r&&!used.has(r.id)){used.add(r.id);original.push(r);eventIds.push(r.to);const next=out.get(r.to);r=incoming.get(r.to)===1&&next?.length===1?next[0]:undefined}
  sections.push({routeId,eventIds,original})
 }
 for(const r of relations)if((incoming.get(r.from)??0)!==1||(out.get(r.from)?.length??0)!==1)walk(r)
 for(const r of relations)if(!used.has(r.id))walk(r)
 return sections
}
export function reorderSequence(ids:string[],from:number,to:number){if(from<0||to<0||from>=ids.length||to>=ids.length)return ids;const next=[...ids],[id]=next.splice(from,1);next.splice(to,0,id);return next}
export function applyRouteSequence(project:ProjectData,sequence:RouteSequence){
 const {routeId,eventIds,original}=sequence,separator=routeId.indexOf(':'),kind=routeId.slice(0,separator),entityId=routeId.slice(separator+1),entity=project.entities.find(e=>e.id===entityId)
 if(!entity||!({character:'Character',plot:'Thread',faction:'Faction',secret:'Secret'} as Record<string,string>)[kind]||({character:'Character',plot:'Thread',faction:'Faction',secret:'Secret'} as Record<string,string>)[kind]!==entity.type)throw Error('这条线路已不存在，请重新选择。')
 if(!eventIds.length)throw Error('请至少选择一个节点。')
 if(new Set(eventIds).size!==eventIds.length)throw Error('同一段线路不能重复加入同一节点。')
 const events=eventIds.map(id=>project.events.find(e=>e.id===id))
 if(events.some(e=>!e||isMacro(e)||e.existenceStatus==='rejected'))throw Error('有节点已删除或不再可用，请重新选择。')
 const meta=narrativeEvidence(project)
 for(const old of original){const current=meta.relations.find(r=>r.id===old.id);if(!current||current.routeId!==routeId||JSON.stringify(current)!==JSON.stringify(old))throw Error('这段线路已被修改，请重新载入后编排。')}
 const removing=new Set(original.map(r=>r.id)),pairs=eventIds.slice(1).map((to,i)=>({from:eventIds[i],to})),related=kind==='secret'
 const lost=original.filter(r=>!pairs.some(pair=>pair.from===r.from&&pair.to===r.to&&(related?r.mapPresentation==='association':r.type==='before')))
 if(lost.some(r=>r.informationRole||r.note?.trim()||r.sourceRefs?.length||r.status!=='confirmed'||(r.type!=='before'&&!(related&&r.type==='related'))||(r.displayStyle&&r.displayStyle!==(related?'hidden':'clear'))))throw Error('调整会移除带有备注、来源、特殊含义或待定状态的连线；请先逐条处理这些关系，避免丢失信息。')
 const relations=meta.relations.filter(r=>!removing.has(r.id))
 for(const {from,to} of pairs){
  const belongs=(r:NarrativeRelation)=>r.routeId===routeId&&r.from===from&&r.to===to&&(related?r.mapPresentation==='association':r.type==='before')
  if(relations.some(belongs))continue
  const previous=original.find(belongs)
  relations.push(previous??{id:'REL-'+crypto.randomUUID(),type:related?'related':'before',from,to,routeId,status:'confirmed',displayStyle:related?'hidden':'clear',mapCreated:true,mapPresentation:related?'association':'route',note:'',sourceRefs:[],editedAt:new Date().toISOString()})
 }
 const previousErrors=new Set(validateNarrativeRelations(project.events,meta.relations)),errors=validateNarrativeRelations(project.events,relations).filter(error=>!previousErrors.has(error))
 if(errors.length){const readable=errors.map(error=>{let message=error;for(const relation of relations)message=message.replace(relation.id,`${project.events.find(e=>e.id===relation.from)?.title} → ${project.events.find(e=>e.id===relation.to)?.title}`);for(const event of project.events)message=message.replace(event.id,event.title);return message});throw Error(readable.join('；'))}
 syncRouteMembership(project,routeId,eventIds,sequence.newPresence??'physical')
 project.legacyData=withNarrativeEvidence(project,{relations,routeBreaks:meta.routeBreaks?.filter(r=>r.routeId!==routeId||!pairs.some(pair=>pair.from===r.from&&pair.to===r.to||pair.from===r.to&&pair.to===r.from))})
}
