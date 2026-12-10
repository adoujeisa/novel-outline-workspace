import type { Entity, KnowledgeChange, ProjectData, StoryEvent, SourceRef } from './types.ts'

// Optional evidence in the existing legacyData envelope: no schema/DB migration.
// Geometry is deliberately absent from this module.
export const NARRATIVE_KEY = 'narrativeEvidenceV1'
export type PresenceMode = 'physical'|'experience'|'remote'|'memory'|'remains'|'mentioned'|'uncertain'|'offstage'
export type NarrativeRelationType = 'before'|'parallel'|'causes'|'foreshadows'|'paysOff'|'related'
export type NarrativeDisplayStyle='clear'|'hidden'|'planned'|'dormant'
export type FlowPort='top'|'right'|'bottom'|'left'
export interface NarrativeRelation { informationRole?:'setupPayoff'|'questionReveal'|'offstageOnstage'; id:string; type:NarrativeRelationType; from:string; to:string; note:string; sourceRefs:SourceRef[]; status:'confirmed'|'draft'|'conflict'; mapCreated?:boolean; routeId?:string; displayStyle?:NarrativeDisplayStyle;editedAt?:string; mapPresentation?:'route'|'association'; mapTrackId?:string; timelineCells?:{fromLineId?:string;toLineId?:string}; flowPorts?:{from?:FlowPort;to?:FlowPort} }
export interface NarrativeRouteBreak { id:string; routeId:string; routeLabel:string; from:string; to:string; createdAt:string }
export interface PendingInformationLink {id:string;entityId:string;entityName:string;knowledgeChanges:KnowledgeChange[];milestones:NonNullable<Entity['informationMilestones']>;relations:NarrativeRelation[];seeded:boolean;revealed:boolean;important:boolean;firstAppearance?:boolean;onstageFrom?:boolean}
export interface EventEvidence {
 reviewId?:string; stageId?:string; stageOrder?:number; readingOrder?:number;
 timeStatus:'relative'|'unknown'|'conflict'; presence:Array<{entityId:string;mode:PresenceMode}>;
 coPresent:string[][]; deathOf?:string[]; badges?:string[]; readerTitle?:string;
 sourceRefs:SourceRef[]; evidenceNote?:string;
 pendingInformation?:PendingInformationLink[];
}
export interface NarrativeEvidence { relations:NarrativeRelation[]; mapConnections?:'explicit'; explicitAssociations?:boolean; characterTagsVersion?:1; routeBreaks?:NarrativeRouteBreak[]; appliedPackages:string[]; mergeReport?:unknown; importedIdeas?:Array<{id:string;title:string;text:string;group:string;createdAt:string}> }
export function envelope(value:unknown):Record<string,unknown> { return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:value===undefined?{}:{preservedLegacyValue:value} }
export function eventEvidence(event:StoryEvent):EventEvidence|undefined { return envelope(event.legacyData)[NARRATIVE_KEY] as EventEvidence|undefined }
export function narrativeEvidence(project:ProjectData):NarrativeEvidence { return (envelope(project.legacyData)[NARRATIVE_KEY] as NarrativeEvidence|undefined)??{relations:[],appliedPackages:[]} }
/** Keep raw source records intact, but draw one authoritative relation per owner and pair. */
export function canonicalNarrativeRelations(relations:NarrativeRelation[]):NarrativeRelation[]{
 const groups=new Map<string,NarrativeRelation[]>()
 for(const relation of relations){const pair=relation.type==='parallel'?[relation.from,relation.to].sort():[relation.from,relation.to],key=JSON.stringify([relation.type,...pair,relation.mapPresentation??'relation',relation.informationRole??'']);groups.set(key,[...(groups.get(key)??[]),relation])}
 const result:NarrativeRelation[]=[]
 const rank=(relation:NarrativeRelation)=>(relation.mapCreated?1e15:0)+(Date.parse(relation.editedAt??'')||0)+(relation.status==='confirmed'?2:relation.status==='draft'?1:0)
 for(const group of groups.values()){
  const manual=group.filter(relation=>relation.mapCreated),owners=new Map<string,NarrativeRelation>()
  for(const relation of group){if(!relation.mapCreated&&manual.length&&(!relation.routeId||manual.some(item=>!item.routeId||item.routeId===relation.routeId)))continue;const owner=relation.routeId??'',current=owners.get(owner);if(!current||rank(relation)>=rank(current))owners.set(owner,relation)}
  for(const relation of owners.values()){if(!relation.routeId&&manual.some(item=>!!item.routeId&&rank(item)>=rank(relation)))continue;result.push(relation)}
 }
 return result
}
/** Explicit edits/deletes also replace the obsolete records represented by the visible relation. */
export function removeNarrativeRelation(relations:NarrativeRelation[],target:NarrativeRelation):NarrativeRelation[]{
 return relations.filter(relation=>{
  if(relation.id===target.id)return false
  const pair=relation.from===target.from&&relation.to===target.to||target.type==='parallel'&&relation.from===target.to&&relation.to===target.from
  if(!pair||relation.type!==target.type||relation.informationRole!==target.informationRole)return true
  return !((relation.routeId??'')===(target.routeId??'')||target.mapCreated&&(!relation.routeId||!target.routeId&&!relation.mapCreated))
 })
}
export function replaceNarrativeRelation(relations:NarrativeRelation[],next:NarrativeRelation,previous?:NarrativeRelation):NarrativeRelation[]{
 return [...(previous?removeNarrativeRelation(relations,previous):relations),next]
}
export function narrativeRouteBreaks(project:ProjectData):NarrativeRouteBreak[] {
 const value=narrativeEvidence(project).routeBreaks
 return Array.isArray(value)?value.filter(item=>!!item&&typeof item.id==='string'&&typeof item.routeId==='string'&&typeof item.from==='string'&&typeof item.to==='string'):[]
}
export function withEventEvidence(event:StoryEvent,patch:Partial<EventEvidence>):unknown {
 return {...envelope(event.legacyData),[NARRATIVE_KEY]:{timeStatus:'unknown',presence:[],coPresent:[],sourceRefs:[],...eventEvidence(event),...patch}}
}
export function withNarrativeEvidence(project:ProjectData,patch:Partial<NarrativeEvidence>):unknown {return {...envelope(project.legacyData),[NARRATIVE_KEY]:{...narrativeEvidence(project),...patch}}}
export function isMacro(event:StoryEvent){return ['arc','sequence','volume'].includes(event.granularity)}
export function readingOrder(project:ProjectData):StoryEvent[] {
 const volumes=new Map(project.volumes.map((v,i)=>[v.id,i]))
 return [...project.events].sort((a,b)=>(volumes.get(a.volumeId??'')??99)-(volumes.get(b.volumeId??'')??99)||
  (eventEvidence(a)?.readingOrder??a.orderInVolume??a.timelinePosition)-(eventEvidence(b)?.readingOrder??b.orderInVolume??b.timelinePosition)||a.id.localeCompare(b.id))
}
export function presenceFor(event:StoryEvent){
 const meta=eventEvidence(event)
 return event.participants.map(p=>{
  const explicit=meta?.presence.find(x=>x.entityId===p.entityId)?.mode
  const mode:PresenceMode=explicit??(p.role==='mentioned'?'mentioned':p.role==='remains'?'remains':p.role==='memory'?'memory':(['actor','pov','helper','target','victim','opponent'].includes(p.role)?'physical':'uncertain'))
  return {entityId:p.entityId,mode}
 })
}
export function coPresentFor(event:StoryEvent):string[][] {
 if(isMacro(event))return []
 const physical=new Set(presenceFor(event).filter(p=>p.mode==='physical').map(p=>p.entityId))
 const explicit=(eventEvidence(event)?.coPresent??[]).map(g=>g.filter(id=>physical.has(id))).filter(g=>g.length>=2)
 // A concrete scene is one place by default. Authors can use remote/experience modes,
 // or split a multi-location passage into separate scenes, instead of confirming the
 // same meeting a second time in a hidden panel.
 if(explicit.length)return explicit
 const inferred=[...physical]
 return ['scene','moment'].includes(event.granularity)&&inferred.length>=2?[inferred]:[]
}
export function validateNarrativeRelations(events:StoryEvent[],relations:NarrativeRelation[]):string[] {
 const ids=new Set(events.map(e=>e.id)),issues:string[]=[],adj=new Map<string,string[]>()
 for(const r of relations){if(!ids.has(r.from)||!ids.has(r.to)){issues.push(`关系端点不存在：${r.id}`);continue}if(r.from===r.to)issues.push(`关系不能指向自身：${r.id}`);if(r.type==='before'&&r.status!=='conflict')adj.set(r.from,[...(adj.get(r.from)??[]),r.to])}
 for(const r of relations.filter(r=>r.status!=='conflict'&&['before','parallel'].includes(r.type))){const a=events.find(e=>e.id===r.from),b=events.find(e=>e.id===r.to);if(!a||!b)continue;const am=eventEvidence(a),bm=eventEvidence(b);if(a.volumeId===b.volumeId&&am?.timeStatus==='relative'&&bm?.timeStatus==='relative'&&am.stageOrder!==undefined&&bm.stageOrder!==undefined&&((r.type==='before'&&am.stageOrder>bm.stageOrder)||(r.type==='parallel'&&am.stageOrder!==bm.stageOrder)))issues.push(`关系与已录入阶段顺序冲突：${r.id}`)}
 const reach=(a:string,b:string,seen=new Set<string>()):boolean=>{if(seen.has(a))return false;seen.add(a);return (adj.get(a)??[]).some(x=>x===b||reach(x,b,seen))}
 for(const id of ids)if(reach(id,id))issues.push(`先后关系形成循环：${id}`)
 for(const r of relations.filter(r=>r.type==='parallel'&&r.status!=='conflict'))if(reach(r.from,r.to)||reach(r.to,r.from))issues.push(`并行与先后冲突：${r.id}`)
 return [...new Set(issues)]
}
export function makeNarrativeGraph(project:ProjectData){
 const events=project.events,byId=new Map(events.map(e=>[e.id,e]))
 const relations=narrativeEvidence(project).relations.filter(r=>byId.has(r.from)&&byId.has(r.to))
 const errors=validateNarrativeRelations(events,relations)
  // Quarantine the invalid component instead of disabling unrelated character lines.
  const candidates=relations.filter(relation=>{
   if(relation.from===relation.to||relation.status==='conflict')return false
   const a=byId.get(relation.from)!,b=byId.get(relation.to)!,am=eventEvidence(a),bm=eventEvidence(b)
   return !(a.volumeId===b.volumeId&&am?.timeStatus==='relative'&&bm?.timeStatus==='relative'&&am.stageOrder!==undefined&&bm.stageOrder!==undefined&&((relation.type==='before'&&am.stageOrder>bm.stageOrder)||(relation.type==='parallel'&&am.stageOrder!==bm.stageOrder)))
  })
  const rawAdjacency=new Map<string,string[]>()
  for(const relation of candidates.filter(item=>item.type==='before'))rawAdjacency.set(relation.from,[...(rawAdjacency.get(relation.from)??[]),relation.to])
  const reaches=(from:string,to:string)=>{const queue=[from],seen=new Set<string>();while(queue.length){const id=queue.pop()!;if(seen.has(id))continue;seen.add(id);for(const next of rawAdjacency.get(id)??[]){if(next===to)return true;queue.push(next)}}return false}
  const usable=candidates.filter(relation=>relation.type!=='before'||!reaches(relation.to,relation.from))
 const adjacency=new Map<string,string[]>()
  for(const r of usable.filter(r=>r.type==='before'))adjacency.set(r.from,[...(adjacency.get(r.from)??[]),r.to])
 const cache=new Map<string,boolean>()
 const before=(from:string,to:string):boolean=>{
   if(from===to)return false
  const key=from+'>'+to;if(cache.has(key))return cache.get(key)!
  const a=byId.get(from),b=byId.get(to);if(!a||!b)return false
  const am=eventEvidence(a),bm=eventEvidence(b)
  // Approved internal sections are a partial chronology; unplaced fragments never inherit it.
  if(a.volumeId===b.volumeId&&am?.timeStatus==='relative'&&bm?.timeStatus==='relative'&&am.stageOrder!==undefined&&bm.stageOrder!==undefined&&am.stageOrder<bm.stageOrder){cache.set(key,true);return true}
  const seen=new Set<string>(),queue=[from];let found=false
  while(queue.length&&!found){const id=queue.pop()!;if(seen.has(id))continue;seen.add(id);for(const next of adjacency.get(id)??[])if(next===to){found=true;break}else queue.push(next)}
  cache.set(key,found);return found
 }
 const deaths=new Map<string,string[]>();for(const e of events)for(const id of eventEvidence(e)?.deathOf??[])deaths.set(id,[...(deaths.get(id)??[]),e.id])
 const canConnect=(person:string,a:string,b:string)=>before(a,b)&&!(deaths.get(person)??[]).some(d=>a===d||before(d,a)||before(d,b)&&b!==d)
 return {events,byId,relations,errors,before,deaths,canConnect}
}

export const relationNames:Record<NarrativeRelationType,string>={before:'先于',parallel:'并行（不同场景）',causes:'直接因果',foreshadows:'伏笔关联',paysOff:'回收',related:'关联（不表示先后）'}
export const presenceNames:Record<PresenceMode,string>={offstage:'暗线关联',physical:'现实在场',experience:'亲历意识／梦境',remote:'远程联系',memory:'被回忆／影像人物',remains:'遗骸／残留',mentioned:'仅被提及',uncertain:'参与方式待核'}
