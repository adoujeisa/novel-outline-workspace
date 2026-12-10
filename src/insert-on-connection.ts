import type {ProjectData,StoryEvent} from './types.ts'
import {narrativeEvidence,validateNarrativeRelations,withNarrativeEvidence,type NarrativeRelation} from './narrative.ts'
import {syncRouteMembership} from './authored-connections.ts'
import {assignEventStage} from './story-structure.ts'

/** Keep same-side connections in their area; for cross-area connections use the clicked side. */
export function insertionMapPoint(a:{x:number;y:number},b:{x:number;y:number},clicked:{x:number;y:number},darkY:number|undefined){
 if(darkY===undefined)return {point:clicked,region:'light' as const}
 const aDark=a.y>=darkY,bDark=b.y>=darkY,region:'dark'|'light'=aDark===bDark?(aDark?'dark':'light'):(clicked.y>=darkY?'dark':'light')
 const y=region==='dark'?Math.max(clicked.y,darkY+1):Math.min(clicked.y,darkY-1)
 return {point:{...clicked,y},region}
}

/** Add a pending scene without changing the original relationship or parallel lines. */
export function insertOnConnection(project:ProjectData,request:{from:string;to:string;relationId?:string;routeId?:string;volumeId?:string|null;stageId?:string|null;region:'light'|'dark'},event:StoryEvent){
 const meta=narrativeEvidence(project),original=request.relationId?meta.relations.find(r=>r.id===request.relationId):undefined
 if(request.relationId&&(!original||original.from!==request.from||original.to!==request.to))throw Error('原连线已发生变化，请重新选择。')
 const from=project.events.find(e=>e.id===request.from),to=project.events.find(e=>e.id===request.to)
 if(!from||!to)throw Error('连线端点已不存在，请重新选择。')
 if(project.events.some(e=>e.id===event.id))throw Error('事件编号重复，请重试。')
 event.volumeId=request.volumeId??null;event.placementStatus=event.volumeId?'movable':'unplaced';event.narrativeExposure=request.region==='dark'?'offstage':'onstage'
 if(from.volumeId&&from.volumeId===to.volumeId&&event.volumeId===from.volumeId)event.timelinePosition=(from.timelinePosition+to.timelinePosition)/2
 project.events.push(event)
 if(request.stageId)assignEventStage(project,event.id,request.stageId)
 const routeId=request.routeId?.startsWith('narrative:')?undefined:request.routeId
 const type=original?.type==='before'||!original&&!routeId?.startsWith('secret:')?'before':'related'
 const base={type,routeId,status:original?.status??'confirmed',displayStyle:original?.displayStyle??(request.region==='dark'?'hidden':'clear'),mapCreated:true,mapPresentation:routeId?.startsWith('secret:')?'association':'route',note:'',sourceRefs:[] as NarrativeRelation['sourceRefs']} as const
 const additions:NarrativeRelation[]=[{...base,id:'REL-'+crypto.randomUUID(),from:request.from,to:event.id},{...base,id:'REL-'+crypto.randomUUID(),from:event.id,to:request.to}]
 const ordinary=original&&!original.informationRole&&!original.note?.trim()&&!original.sourceRefs?.length&&(original.type==='before'||original.type==='related'&&original.mapPresentation==='association')
 const relations=[...meta.relations.filter(r=>!ordinary||r.id!==original.id),...additions],oldIssues=new Set(validateNarrativeRelations(project.events,meta.relations)),issues=validateNarrativeRelations(project.events,relations).filter(issue=>!oldIssues.has(issue))
 if(issues.length)throw Error('新连接与现有先后关系冲突，未创建事件。')
 syncRouteMembership(project,routeId,[event.id],request.region==='dark'?'offstage':'physical')
 const routeBreaks=routeId&&(ordinary||!original)&&!(meta.routeBreaks??[]).some(b=>b.routeId===routeId&&b.from===request.from&&b.to===request.to)?[...(meta.routeBreaks??[]),{id:'BREAK-'+crypto.randomUUID(),routeId,routeLabel:project.entities.find(e=>routeId.endsWith(':'+e.id))?.name??'线路',from:request.from,to:request.to,createdAt:new Date().toISOString()}]:meta.routeBreaks
 project.legacyData=withNarrativeEvidence(project,{relations,routeBreaks})
}
