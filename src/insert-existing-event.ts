import type {ProjectData} from './types.ts'
import {canonicalNarrativeRelations,eventEvidence,narrativeEvidence,validateNarrativeRelations,withNarrativeEvidence,type NarrativeRelation} from './narrative.ts'
import {syncRouteMembership} from './authored-connections.ts'
import {assignEventStage} from './story-structure.ts'
import {applyMapRegions,type MapRegion} from './map-region.ts'
import {applyEventLineMembership,eventBelongsToLine,lineKind,membershipChange} from './line-membership.ts'
import {buildTopology,defaultTopologyPreferences} from './topology-layout.ts'

export interface RouteSegment {from:string;to:string;routeId:string;relationId?:string;trackId:string}
export interface ExistingInsertion {eventId:string;target:RouteSegment;segments:RouteSegment[];region:MapRegion;stage?:{stageId:string|null;volumeId:string};afterEventId?:string;sourceRouteId?:string}
const samePair=(a:{from:string;to:string},b:{from:string;to:string})=>a.from===b.from&&a.to===b.to
const ordinary=(r:NarrativeRelation,secret:boolean)=>!r.informationRole&&(secret?r.type==='related'&&r.mapPresentation==='association':r.type==='before')
const rich=(r:NarrativeRelation)=>!!r.note?.trim()||!!r.sourceRefs?.length

/** Reorder only one ordinary route, preserving every other relation and event field. */
export function insertExistingEvent(project:ProjectData,input:ExistingInsertion){
 const {eventId,target,region,afterEventId}=input,routeId=target.routeId,split=routeId.indexOf(':'),kind=routeId.slice(0,split),entityId=routeId.slice(split+1),entity=project.entities.find(e=>e.id===entityId)
 const expected:Record<string,string>={character:'Character',plot:'Thread',faction:'Faction',secret:'Secret'}
 if(!entity||entity.type!==expected[kind])throw Error('请把事件拖到人物线、故事线、势力线或线索线上。')
 if(afterEventId?eventId===afterEventId:eventId===target.from||eventId===target.to)throw Error('这个事件已经在线段端点。')
 const node=project.events.find(e=>e.id===eventId),from=project.events.find(e=>e.id===target.from),to=project.events.find(e=>e.id===target.to)
 if(!node||!from||!to)throw Error('事件或线路已变化，请重新操作。')
 if(input.segments.some(s=>s.routeId!==routeId&&s.routeId!==input.sourceRouteId&&!s.relationId&&samePair(s,target)&&project.entities.some(e=>lineKind(e)+':'+e.id===s.routeId&&eventBelongsToLine(node,e))))throw Error('这里有另一条自动生成的重叠线路，无法安全调整；请先在线路编排中处理。')
 if(afterEventId&&(!project.events.some(e=>e.id===afterEventId)||target.from!==afterEventId&&target.to!==afterEventId))throw Error('目标事件或线路已变化，请重新操作。')
 if(input.stage&&node.volumeLocked&&input.stage.volumeId!==node.volumeId)throw Error('此事件已锁定篇章，不能跨篇章插入。')
 const meta=narrativeEvidence(project),previousIssues=new Set(validateNarrativeRelations(project.events,meta.relations)),secret=kind==='secret',records=canonicalNarrativeRelations(meta.relations).filter(r=>r.routeId===routeId&&ordinary(r,secret))
 const sourceId=input.sourceRouteId&&input.sourceRouteId!==routeId?input.sourceRouteId:undefined
 const source=sourceId?project.entities.find(e=>lineKind(e)+':'+e.id===sourceId):undefined
 if(sourceId&&(!source||!eventBelongsToLine(node,source)))throw Error('原线路归属已变化，请重新选择。')
 if(source){
  const special=meta.relations.filter(r=>r.routeId===sourceId&&(r.from===eventId||r.to===eventId)).some(r=>r.informationRole||rich(r)||r.status!=='confirmed'||r.displayStyle==='dormant'||r.displayStyle==='planned'||!ordinary(r,source.type==='Secret'))
  const detail=source.type==='Character'&&(!!eventEvidence(node)?.deathOf?.includes(source.id)||!!node.participants.find(item=>item.entityId===source.id)?.note?.trim())||source.type==='Faction'&&!!node.factions.find(item=>item.entityId===source.id)?.note?.trim()||source.type==='Thread'&&!!node.threads.find(item=>item.threadId===source.id)?.note?.trim()
  if(source.type!=='Secret'&&(special||detail))throw Error('原线路含死亡记录、备注或特殊关系，请先处理这些内容，避免丢失。')
 }
 const sourceSegments=sourceId?[...input.segments.filter(s=>s.routeId===sourceId),...meta.relations.filter(r=>r.routeId===sourceId&&ordinary(r,source?.type==='Secret')).map(r=>({from:r.from,to:r.to,routeId:sourceId,trackId:'relation:'+r.id}))]:[]
 const original=target.relationId?meta.relations.find(r=>r.id===target.relationId):undefined
 if(target.relationId&&(!original||original.routeId!==routeId||!samePair(original,target)))throw Error('目标连线已变化，请重新操作。')
 if(original&&!ordinary(original,secret))throw Error('这段线包含因果、伏笔或其他特殊关系，请先保留原关系并手动连接。')
 if(meta.relations.some(r=>r.routeId===routeId&&(r.from===eventId||r.to===eventId)&&!ordinary(r,secret)))throw Error('事件在这条线上有因果、伏笔或其他特殊关系，请先处理这些关系，避免丢失信息。')
 const allSegments=[...input.segments.filter(s=>s.routeId===routeId),...records.map(r=>({from:r.from,to:r.to,routeId,relationId:r.id,trackId:'relation:'+r.id}))]
 const unique=(items:RouteSegment[])=>[...new Map(items.map(s=>[s.from+'\0'+s.to,s])).values()]
 const incoming=unique(allSegments.filter(s=>s.to===eventId)),outgoing=unique(allSegments.filter(s=>s.from===eventId))
 if(afterEventId&&allSegments.some(s=>s.from===afterEventId&&s.to!==eventId))throw Error('该事件后面还有其他事件，请选择要插入的那段连线。')
 const removed=unique([...(afterEventId?[]:[target]),...incoming,...outgoing]),matches=meta.relations.filter(r=>r.routeId===routeId&&ordinary(r,secret)&&removed.some(s=>samePair(s,r)))
 if(matches.some(rich))throw Error('需要调整的连线有备注或来源，请先在线路编排中处理，以免丢失信息。')
 const affected=new Set(matches.map(r=>r.id)),relations=meta.relations.filter(r=>!affected.has(r.id)),pairs=afterEventId?[{from:afterEventId,to:eventId}]:[{from:target.from,to:eventId},{from:eventId,to:target.to}]
 if(input.stage){assignEventStage(project,eventId,input.stage.stageId);if(!input.stage.stageId){node.volumeId=input.stage.volumeId;node.placementStatus='movable'}}
 applyMapRegions(project,{[eventId]:region})
 const template=original??matches[0],make=(pair:{from:string;to:string}):NarrativeRelation=>({id:'REL-'+crypto.randomUUID(),...pair,routeId,type:secret?'related':'before',status:template?.status??'confirmed',displayStyle:template?.displayStyle??(region==='dark'?'hidden':'clear'),mapCreated:true,mapPresentation:secret?'association':'route',note:'',sourceRefs:[]})
 for(const pair of pairs)if(!relations.some(r=>r.routeId===routeId&&ordinary(r,secret)&&samePair(r,pair)))relations.push(make(pair))
 const issues=validateNarrativeRelations(project.events,relations).filter(issue=>!previousIssues.has(issue))
 if(issues.length)throw Error('插入会与已有先后关系冲突，未作任何修改。')
 syncRouteMembership(project,routeId,[eventId],region==='dark'?'offstage':'physical')
 let routeBreaks=(meta.routeBreaks??[]).filter(b=>b.routeId!==routeId||!pairs.some(p=>samePair(p,b)))
 for(const s of removed)if(!pairs.some(p=>samePair(p,s))&&!routeBreaks.some(b=>b.routeId===routeId&&samePair(b,s)))routeBreaks=[...routeBreaks,{id:'BREAK-'+crypto.randomUUID(),routeId,routeLabel:entity.name,from:s.from,to:s.to,createdAt:new Date().toISOString()}]
 for(const before of incoming)for(const after of outgoing)if(before.from!==after.to){const gap={from:before.from,to:after.to};if(!pairs.some(p=>samePair(p,gap))&&!routeBreaks.some(b=>b.routeId===routeId&&samePair(b,gap)))routeBreaks=[...routeBreaks,{id:'BREAK-'+crypto.randomUUID(),routeId,routeLabel:entity.name,...gap,createdAt:new Date().toISOString()}]}
 // New chronology on one line must not manufacture connections on a different line.
 for(const other of project.entities){const otherKind=lineKind(other);if(!otherKind)continue;const otherId=otherKind+':'+other.id;if(otherId===routeId)continue
  for(const pair of pairs){const left=project.events.find(e=>e.id===pair.from),right=project.events.find(e=>e.id===pair.to);if(!left||!right||!eventBelongsToLine(left,other)||!eventBelongsToLine(right,other))continue
   const existed=input.segments.some(s=>s.routeId===otherId&&samePair(s,pair))||meta.relations.some(r=>r.routeId===otherId&&samePair(r,pair))
   if(!existed&&!routeBreaks.some(b=>b.routeId===otherId&&samePair(b,pair)))routeBreaks=[...routeBreaks,{id:'BREAK-'+crypto.randomUUID(),routeId:otherId,routeLabel:other.name,...pair,createdAt:new Date().toISOString()}]
  }
 }
 project.legacyData=withNarrativeEvidence(project,{relations,routeBreaks})
 if(source&&sourceId){
  applyEventLineMembership(project,eventId,source.id,membershipChange(source,false))
  const updated=narrativeEvidence(project),breaks=[...(updated.routeBreaks??[])]
  for(const before of sourceSegments.filter(s=>s.to===eventId))for(const after of sourceSegments.filter(s=>s.from===eventId))if(before.from!==after.to&&!breaks.some(b=>b.routeId===sourceId&&b.from===before.from&&b.to===after.to))breaks.push({id:'BREAK-'+crypto.randomUUID(),routeId:sourceId,routeLabel:source.name,from:before.from,to:after.to,createdAt:new Date().toISOString()})
  project.legacyData=withNarrativeEvidence(project,{routeBreaks:breaks})
 }
}

/** Compare all routes, including collapsed and off-screen events, before committing. */
export function insertExistingSafely(project:ProjectData,input:ExistingInsertion){
 const tracks=()=>{const expanded={...project,collapsedEventIds:[]},geometry=buildTopology(expanded,expanded.events,defaultTopologyPreferences(),{scope:'all',order:'story',perspective:'author',coreOnly:false,realDarkEvents:true,legacyRelations:true});return geometry.tracks.filter(t=>!t.projected&&/^(character|plot|faction|secret):/.test(t.routeId))}
 const unrelated=(t:{routeId:string})=>t.routeId!==input.target.routeId&&t.routeId!==input.sourceRouteId
 const key=(t:{routeId:string;from:string;to:string})=>JSON.stringify([t.routeId,t.from,t.to]),initial=tracks(),before=initial.filter(unrelated),old=new Set(before.map(key))
 const sourceSegments=initial.filter(t=>t.routeId===input.sourceRouteId).map(t=>({from:t.from,to:t.to,routeId:t.routeId,relationId:t.relationId,trackId:t.id}))
 insertExistingEvent(project,{...input,segments:[...input.segments,...sourceSegments]})
 const after=tracks().filter(unrelated),current=new Set(after.map(key))
 if(before.some(t=>!t.relationId&&!current.has(key(t))))throw Error('移动会改变另一条自动线路，已取消；请先在那条线路中明确安排连接。')
 const meta=narrativeEvidence(project),breaks=[...(meta.routeBreaks??[])]
 for(const track of after){if(track.relationId||old.has(key(track))||breaks.some(b=>b.routeId===track.routeId&&b.from===track.from&&b.to===track.to))continue
  const entity=project.entities.find(e=>track.routeId.endsWith(':'+e.id));breaks.push({id:'BREAK-'+crypto.randomUUID(),routeId:track.routeId,routeLabel:entity?.name??'线路',from:track.from,to:track.to,createdAt:new Date().toISOString()})
 }
 project.legacyData=withNarrativeEvidence(project,{routeBreaks:breaks})
}
