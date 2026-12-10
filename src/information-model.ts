import type {Entity,ProjectData,StoryEvent} from './types.ts'
import {narrativeEvidence,withNarrativeEvidence,type NarrativeRelation} from './narrative.ts'
import {pendingInformation} from './pending-information.ts'

export type InformationKind='mystery'|'foreshadow'|'offstage'
export type EchoKind='setupPayoff'|'questionReveal'|'offstageOnstage'
export const informationLabels:Record<InformationKind|string,string>={mystery:'谜团',foreshadow:'伏笔与回收',offstage:'暗线',unclassified:'待归属／独立铺垫'}
export const informationHelp:Record<InformationKind,string>={mystery:'人物与读者共同探索、尚未知道答案的问题。',foreshadow:'伏笔是一种写法，可以服务于谜团或暗线，也可以独立存在。这里汇总明确标记的铺垫及其回收，不改变档案归属。',offstage:'正文未描写、却在故事时间线上实际发生的行动；以后可以进入明线。'}
export const echoLabels:Record<EchoKind,string>={setupPayoff:'铺垫 → 回收',questionReveal:'疑问 → 揭晓',offstageOnstage:'暗线 → 明线'}
export function informationKind(entity:Entity){return entity.informationKind==='foreshadow'?'unclassified':entity.informationKind??'unclassified'}
export const techniqueLabels={foreshadow:'伏笔／铺垫',clue:'线索／提示',reinforce:'强化',misdirect:'误导',turn:'转折',converge:'汇流',reveal:'揭晓',payoff:'呼应／回收'}
export function hasForeshadowing(project:ProjectData,entity:Entity){return !!entity.foreshadowing||entity.informationKind==='foreshadow'||(entity.informationMilestones??[]).some(m=>m.technique==='foreshadow')||narrativeEvidence(project).relations.some(r=>r.routeId==='secret:'+entity.id&&echoKind(r)==='setupPayoff')}
export function informationMatches(project:ProjectData,entity:Entity,kind:string){return kind==='foreshadow'?hasForeshadowing(project,entity):informationKind(entity)===kind}
export function echoKind(relation:Pick<NarrativeRelation,'type'|'informationRole'>):EchoKind|undefined {
 return relation.informationRole??(['foreshadows','paysOff'].includes(relation.type)?'setupPayoff':undefined)
}
export function informationEvents(project:ProjectData,entity:Entity){
 return project.events.filter(e=>(entity.importantEventIds??[]).includes(e.id)||(entity.informationMilestones??[]).some(item=>item.eventId===e.id)||e.hidesSecretIds.includes(entity.id)||e.revealsSecretIds.includes(entity.id)||e.knowledgeChanges.some(k=>k.secretId===entity.id))
}
/** Linking a later on-page scene preserves all earlier offstage actions. */
export function addEcho(project:ProjectData,input:{from:string;to:string;kind:EchoKind;entityId?:string;id:string}){
 const from=project.events.find(e=>e.id===input.from),to=project.events.find(e=>e.id===input.to)
 if(!from||!to||from===to)throw Error('请选择两个不同且存在的事件。')
 const entity=input.entityId?project.entities.find(e=>e.id===input.entityId):undefined
 if(input.entityId&&entity?.type!=='Secret')throw Error('关联记录已不存在。')
 const meta=narrativeEvidence(project),routeId=entity?'secret:'+entity.id:undefined
 if(meta.relations.some(r=>r.from===input.from&&r.to===input.to&&r.informationRole===input.kind&&r.routeId===routeId))return
 const relation:NarrativeRelation={id:input.id,from:input.from,to:input.to,type:input.kind==='setupPayoff'?'foreshadows':'related',informationRole:input.kind,routeId,note:'',status:'confirmed',displayStyle:'hidden',mapCreated:true,mapPresentation:'association',sourceRefs:[]}
 project.legacyData=withNarrativeEvidence(project,{relations:[...meta.relations,relation]})
 if(entity){
  entity.importantEventIds=[...new Set([...(entity.importantEventIds??[]),from.id,to.id])]
  if(input.kind==='offstageOnstage')entity.onstageFromEventId=to.id
 }
}
/** An unseen action cannot teach the reader; knowledge must be disclosed on-page. */
export function readerEvent(event:StoryEvent){return event.narrativeExposure!=='offstage'}
export function informationStatus(project:ProjectData,entity:Entity){
 const ids=new Set(informationEvents(project,entity).map(e=>e.id)),kind=informationKind(entity)
 const echoes=narrativeEvidence(project).relations.filter(r=>r.status!=='conflict'&&(r.routeId==='secret:'+entity.id||!r.routeId&&ids.has(r.from))&&echoKind(r))
 if(kind==='offstage')return echoes.some(r=>echoKind(r)==='offstageOnstage'&&r.status==='confirmed')?'已安排进入明线':'幕后推进中'
 const pending=new Set(project.events.flatMap(event=>pendingInformation(event).filter(item=>item.entityId===entity.id).flatMap(item=>item.milestones.map(m=>m.id))))
 const milestones=(entity.informationMilestones??[]).filter(item=>!pending.has(item.id)&&(kind!=='mystery'||item.technique!=='foreshadow'&&item.technique!=='payoff'))
 if(milestones.some(m=>m.stage==='resolved'&&m.completion!=='planned'))return kind==='mystery'?'已完整揭晓':hasForeshadowing(project,entity)?'已全部回收':'已收束'
 if(milestones.some(m=>m.stage==='resolved'&&m.completion==='planned'))return kind==='mystery'?'已安排完整揭晓':hasForeshadowing(project,entity)?'已安排全部回收':'已安排收束'
 const partial=milestones.some(m=>m.stage==='partial'&&m.completion!=='planned')
 if(partial)return kind==='mystery'?'已局部揭晓 · 继续推进':hasForeshadowing(project,entity)?'已部分回收 · 继续推进':'继续推进'
 if(milestones.some(m=>m.stage==='partial'&&m.completion==='planned'))return kind==='mystery'?'已安排局部揭晓':hasForeshadowing(project,entity)?'已安排部分回收':'已安排推进'
 const expected=kind==='mystery'?'questionReveal':hasForeshadowing(project,entity)?'setupPayoff':undefined
 return expected?echoes.some(r=>echoKind(r)===expected&&r.status==='confirmed')?(kind==='mystery'?'已安排揭晓':'已安排回收'):(kind==='mystery'?'待揭晓':'待回收'):'请按叙事用途分类'
}

/** A writing technique has its own progress even when its dossier is a mystery. */
export function foreshadowStatus(project:ProjectData,entity:Entity){
 const pending=new Set(project.events.flatMap(event=>pendingInformation(event).filter(item=>item.entityId===entity.id).flatMap(item=>item.milestones.map(m=>m.id))))
 const milestones=(entity.informationMilestones??[]).filter(item=>!pending.has(item.id)&&(item.technique==='payoff'||!item.technique&&informationKind(entity)==='unclassified'))
 if(milestones.some(item=>item.stage==='resolved'&&item.completion!=='planned'))return '已全部回收'
 if(milestones.some(item=>item.stage==='partial'&&item.completion!=='planned'))return '已部分回收'
 if(milestones.some(item=>item.stage==='resolved'))return '已安排全部回收'
 if(milestones.some(item=>item.stage==='partial'))return '已安排部分回收'
 const echoes=narrativeEvidence(project).relations.some(relation=>relation.routeId==='secret:'+entity.id&&echoKind(relation)==='setupPayoff'&&relation.status==='confirmed')
 return echoes?'已安排回收':'待回收'
}

export function informationStageLabel(entity:Entity,stage:'seeded'|'developing'|'revealed'){
 const labels=informationKind(entity)==='mystery'?{seeded:'提出疑问',developing:'推进调查',revealed:'揭晓答案'}:informationKind(entity)==='offstage'?{seeded:'开始行动',developing:'幕后推进',revealed:'行动显露'}:{seeded:'起点',developing:'继续推进',revealed:'收束'}
 return labels[stage]
}
