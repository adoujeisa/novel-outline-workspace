import type { ProjectData, StoryEvent } from './types.ts'
import { buildRoutes, eventsThrough, subjectEventsThrough, fixedColor, knowledgeAt, orderedEvents, type LineKind, type Perspective, type Route } from './author-view.ts'
import { isSeedEvent, isRevealEvent, readerSummary } from './story-symbols.ts'
export { isSeedEvent, isRevealEvent } from './story-symbols.ts'

export type LineFamily = 'mainEvent' | 'character' | 'faction' | 'foreshadow'
export const familyLabels:Record<LineFamily,string>={mainEvent:'故事线',character:'人物线',faction:'势力线',foreshadow:'谜团线'}
const familyKind:Record<LineFamily,LineKind>={mainEvent:'plot',character:'character',faction:'faction',foreshadow:'mystery'}
export interface DisplayLineGroup {
  groupId:string; family:LineFamily; canonicalKey:string; authorLabel:string;
  readerLabelBeforeReveal:string; readerLabelAfterReveal:string;
  sourceThreadIds:string[]; sourceSecretIds:string[]; sourceCharacterId:string|null; sourceFactionId:string|null;
  families:LineFamily[]; sourceEventIds:string[]; eventIds:string[]; mergeReason:string;
}
const normalize=(name:string)=>name.normalize('NFKC').replace(/[\s／/—–\-·、]/g,'').toLocaleLowerCase()
const shortKey=(key:string)=>{let h=0;for(const c of key)h=(h*31+c.charCodeAt(0))>>>0;return h.toString(36).slice(-4).toUpperCase()}
const familyOf=(type:string|undefined):LineFamily|null=>type==='plot'?'mainEvent':type==='characterArc'?'character':type==='faction'?'faction':type==='mystery'?'foreshadow':null
const unique=<T,>(items:T[])=>[...new Set(items)]

export function buildDisplayLineGroups(project:ProjectData):DisplayLineGroup[] {
  const groups=new Map<string,DisplayLineGroup>(),ordered=orderedEvents(project)
  for(const entity of project.entities){
    let family:LineFamily|null=entity.type==='Character'?'character':entity.type==='Faction'?'faction':entity.type==='Secret'?'foreshadow':entity.type==='Thread'?familyOf(entity.threadType):null
    if(entity.type==='Thread'&&!family&&entity.threadType!=='relationship')family=entity.secondaryTypes?.map(familyOf).find(Boolean)??null
    if(!family)continue
    const families=unique([family,...(entity.type==='Thread'?entity.secondaryTypes?.map(familyOf).filter((f):f is LineFamily=>!!f)??[]:[])])
    const key=(entity.type==='Character'?`character:${entity.id}`:entity.type==='Faction'?`faction:${entity.id}`:`concept:${normalize(entity.name)}`)
    const mapKey=`${family}:${key}`,code=shortKey(mapKey)
    let group=groups.get(mapKey)
    if(!group){group={groupId:`display:${mapKey}`,family,canonicalKey:key,authorLabel:(entity.type==='Character'?`${entity.name}经历`:entity.type==='Faction'?`${entity.name}行动`:entity.name),readerLabelBeforeReveal:`${(family==='foreshadow'?'未知线索':family==='character'?'人物经历':family==='faction'?'势力行动':'故事线索')} · ${code}`,readerLabelAfterReveal:`已揭晓线索 · ${code}`,sourceThreadIds:[],sourceSecretIds:[],sourceCharacterId:null,sourceFactionId:null,families:[],sourceEventIds:[],eventIds:[],mergeReason:'同分类、规范名称或同一人物／势力的显示投影'};groups.set(mapKey,group)}
    group.families=unique([...group.families,family,...families])
    if(entity.type==='Thread')group.sourceThreadIds.push(entity.id)
    if(entity.type==='Secret')group.sourceSecretIds.push(entity.id)
    if(entity.type==='Character')group.sourceCharacterId=entity.id
    if(entity.type==='Faction')group.sourceFactionId=entity.id
  }
  for(const group of groups.values()){
    group.sourceThreadIds=unique(group.sourceThreadIds).sort();group.sourceSecretIds=unique(group.sourceSecretIds).sort()
    group.eventIds=ordered.filter(event=>event.threads.some(t=>group.sourceThreadIds.includes(t.threadId))||[...event.revealsSecretIds,...event.hidesSecretIds,...event.knowledgeChanges.map(k=>k.secretId)].some(id=>group.sourceSecretIds.includes(id))||project.entities.some(entity=>entity.type==='Secret'&&group.sourceSecretIds.includes(entity.id)&&(entity.importantEventIds??[]).includes(event.id))||!!group.sourceCharacterId&&(event.participants.some(p=>p.entityId===group.sourceCharacterId&&!['mentioned','remains'].includes(p.role))||event.stateChanges.some(s=>s.entityId===group.sourceCharacterId))||!!group.sourceFactionId&&(event.factions.some(f=>f.entityId===group.sourceFactionId&&(f.significance==='primary'||['actor','instigator','opponent','target'].includes(f.role)))||event.stateChanges.some(s=>s.entityId===group.sourceFactionId)||project.edges.some(e=>[e.sourceId,e.targetId].includes(group.sourceFactionId!)&&[e.validFromEventId,e.validToEventId].includes(event.id)))).map(e=>e.id)
  }
  return [...groups.values()]
}

export function isGroupRevealed(project:ProjectData,group:DisplayLineGroup,cursorId:string,subject='READER'){
  const prefix=subjectEventsThrough(project,cursorId,subject),known=knowledgeAt(project,cursorId,subject)
  if(group.sourceSecretIds.length)return group.sourceSecretIds.every(id=>known.get(id)?.state==='knowsConfirmed'||subject==='READER'&&prefix.some(e=>e.revealsSecretIds.includes(id)&&isRevealEvent(e)))
  return subject==='READER'&&group.sourceThreadIds.length>0&&group.sourceThreadIds.every(id=>prefix.some(e=>isRevealEvent(e)&&e.threads.some(t=>t.threadId===id&&t.lifecycleStage==='paidOff')))
}
function visibleClue(event:StoryEvent,group:DisplayLineGroup,subject:string){
  return event.knowledgeChanges.some(k=>k.subjectId===subject&&k.after!=='unknown'&&group.sourceSecretIds.includes(k.secretId)) || subject==='READER'&&(event.threads.some(t=>group.sourceThreadIds.includes(t.threadId)&&(t.lifecycleStage==='seeded'||isSeedEvent(event)||isRevealEvent(event)))||isRevealEvent(event)&&event.revealsSecretIds.some(id=>group.sourceSecretIds.includes(id)))
}
export interface DisplayRoute extends Route { group:DisplayLineGroup; revealed:boolean; basis:'recorded'|'basic-reader' }
export function buildDisplayRoutes(project:ProjectData,kinds:LineKind[],perspective:Perspective,cursorId:string,characterId:string):DisplayRoute[]{
  const groups=buildDisplayLineGroups(project),subject=perspective==='character'?characterId:'READER',prefix=subjectEventsThrough(project,cursorId,subject)
  const result:DisplayRoute[]=[]
  for(const group of groups){
    if(!group.families.some(f=>kinds.includes(familyKind[f])))continue
    const revealed=perspective==='author'||isGroupRevealed(project,group,cursorId,subject)
    let eventIds=group.eventIds
    if(perspective!=='author')eventIds=prefix.filter(e=>visibleClue(e,group,subject)||!!group.sourceCharacterId&&e.participants.some(p=>p.entityId===group.sourceCharacterId&&!['mentioned','remains','unspecified'].includes(p.role))&&(perspective!=='character'||group.sourceCharacterId===characterId)||perspective!=='character'&&!!group.sourceFactionId&&!!readerSummary(e)&&e.factions.some(f=>f.entityId===group.sourceFactionId&&['actor','instigator','opponent','target'].includes(f.role))||(perspective==='reread'&&revealed&&e.revealsSecretIds.some(id=>group.sourceSecretIds.includes(id)))).map(e=>e.id)
    if(!eventIds.length)continue
    const kind=kinds.includes(familyKind[group.family])?familyKind[group.family]:familyKind[group.families.find(f=>kinds.includes(familyKind[f]))!]
    const label=perspective==='author'?group.authorLabel:revealed?group.readerLabelAfterReveal:group.readerLabelBeforeReveal
    result.push({id:group.groupId,label:label+(perspective==='reread'&&revealed?'（揭晓后回看）':''),kind,eventIds,color:kind==='plot'?'#8c887e':fixedColor(group.sourceCharacterId??group.sourceFactionId??group.canonicalKey),dashed:kind==='faction'||kind==='mystery',group,revealed,basis:'recorded'})
  }
  // Reading-order skeleton, explicitly not an inferred causal chain or fabricated knowledge.
  if((perspective==='reader'||perspective==='reread')&&kinds.includes('plot'))for(const volume of project.volumes){
    const events=prefix.filter(e=>e.volumeId===volume.id&&e.existenceStatus!=='rejected');if(!events.length)continue
    const group:DisplayLineGroup={groupId:`display:reader-order:${volume.id}`,family:'mainEvent',canonicalKey:`reader-order:${volume.id}`,authorLabel:'可见事件顺序',readerLabelBeforeReveal:`第 ${project.volumes.indexOf(volume)+1} 卷 · 可见事件`,readerLabelAfterReveal:'可见事件顺序',sourceThreadIds:[],sourceSecretIds:[],sourceCharacterId:null,sourceFactionId:null,families:['mainEvent'],sourceEventIds:events.map(e=>e.id),eventIds:events.map(e=>e.id),mergeReason:'基础首读：阅读顺序辅助线，不代表因果或知情推断'}
    result.push({id:group.groupId,label:group.readerLabelBeforeReveal,kind:'plot',eventIds:group.eventIds,color:'#8c887e',dashed:false,group,revealed:false,basis:'basic-reader'})
  }
  return result
}
/** Auxiliary relations and artifact tracking never enter the four-family left list. */
export function buildAuxiliaryRoutes(project:ProjectData,relationship:boolean,artifactId:string):Route[]{return buildRoutes(project,relationship?['relationship']:[],'author','','',artifactId)}
