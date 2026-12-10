import type {Entity,ProjectData} from './types.ts'
import {addEcho,informationEvents,hasForeshadowing,echoKind} from './information-model.ts'
import {narrativeEvidence} from './narrative.ts'
import {pendingInformation} from './pending-information.ts'

export type InformationMilestone=NonNullable<Entity['informationMilestones']>[number]
export type InformationCommand=
 | {type:'record';eventId:string;entityId:string;milestoneId:string;technique?:InformationMilestone['technique'];stage?:InformationMilestone['stage'];fromEventId?:string;relationId?:string;newRecord?:{name:string;kind?:'mystery'|'offstage'}}
 | {type:'update';entityId:string;milestoneId:string;patch:Partial<Pick<InformationMilestone,'stage'|'summary'|'completion'>>}
 | {type:'remove';entityId:string;milestoneId:string}

export function eventInformationRecords(project:ProjectData,eventId:string){
 return project.entities.filter(entity=>entity.type==='Secret'&&informationEvents(project,entity).some(event=>event.id===eventId))
}
export function eventForeshadowRecords(project:ProjectData,eventId:string){
 const echoes=narrativeEvidence(project).relations.filter(relation=>(relation.from===eventId||relation.to===eventId)&&echoKind(relation)==='setupPayoff')
 return project.entities.filter(entity=>entity.type==='Secret'&&(
  (entity.informationMilestones??[]).some(item=>item.eventId===eventId&&item.technique)||
  hasForeshadowing(project,entity)&&informationEvents(project,entity).some(event=>event.id===eventId)||
  echoes.some(relation=>relation.routeId==='secret:'+entity.id)))
}
/** Explicit setup/payoff locations, including older owner-linked echo records. */
export function foreshadowLocations(project:ProjectData,entity:Entity){
 const pending=new Map(project.events.flatMap(event=>pendingInformation(event).filter(item=>item.entityId===entity.id).flatMap(item=>item.milestones.map(m=>[m.id,event.id] as const))))
 const rows:(Array<{id:string;eventId:string|null;technique:'foreshadow'|'payoff';summary:string;completion?:'planned'|'written';pending?:boolean}>)=(entity.informationMilestones??[]).flatMap(item=>item.technique==='foreshadow'||item.technique==='payoff'?[{id:item.id,eventId:pending.get(item.id)??item.eventId,technique:item.technique,summary:item.summary,completion:item.completion,...(pending.has(item.id)?{pending:true}:{})}]:[])
 for(const relation of narrativeEvidence(project).relations.filter(item=>item.status!=='conflict'&&item.routeId==='secret:'+entity.id&&echoKind(item)==='setupPayoff')){
  for(const [eventId,technique] of [[relation.from,'foreshadow'],[relation.to,'payoff']] as const){
   if(!rows.some(item=>item.eventId===eventId&&item.technique===technique))rows.push({id:relation.id+':'+technique,eventId,technique,summary:'',completion:'planned'})
  }
 }
 return {setups:rows.filter(item=>item.technique==='foreshadow'),payoffs:rows.filter(item=>item.technique==='payoff')}
}
/** A single undoable edit links a dossier, its event record and an optional payoff. */
export function applyInformationCommand(project:ProjectData,command:InformationCommand){
 let entity=project.entities.find(item=>item.id===command.entityId)
 if(command.type!=='record'){
  if(!entity||entity.type!=='Secret')throw Error('档案已不存在，请重新打开。')
  const milestone=entity.informationMilestones?.find(item=>item.id===command.milestoneId)
  if(!milestone)throw Error('记录已变化，请重新打开。')
  if(command.type==='remove'){entity.informationMilestones=entity.informationMilestones!.filter(item=>item.id!==milestone.id);return}
  const event=project.events.find(item=>item.id===milestone.eventId)
  if(command.patch.completion==='written'&&(!event||event.narrativeExposure==='offstage'))throw Error('请在正文呈现的事件中记录已写入正文的内容。')
  Object.assign(milestone,command.patch);return
 }
 const event=project.events.find(item=>item.id===command.eventId)
 if(!event)throw Error('事件已不存在，请重新打开。')
 if(command.technique&&event.narrativeExposure==='offstage')throw Error('这件事尚未在正文呈现，请在正文事件中记录铺垫或回收。')
 if(command.newRecord&&entity)throw Error('档案编号已存在，请重新创建。')
 if(!command.newRecord&&(!entity||entity.type!=='Secret'))throw Error('请选择已有档案。')
 if(command.newRecord&&!command.newRecord.name.trim())throw Error('请为这条记录起一个名字。')
 if(command.fromEventId&&(!project.events.some(item=>item.id===command.fromEventId)||command.fromEventId===event.id||!command.relationId||command.technique!=='payoff'))throw Error('请选择另一个仍存在的铺垫事件。')
 if(entity?.informationMilestones?.some(item=>item.id===command.milestoneId))return
 if(command.newRecord){
  entity={id:command.entityId,type:'Secret',name:command.newRecord.name.trim(),aliases:[],canonStatus:'draft',description:null,stableTraits:[],sourceRefs:[],tags:[],notes:[],...(command.newRecord.kind?{informationKind:command.newRecord.kind}:{})}
  project.entities.push(entity)
 }
 if(!entity)return
 const writing=command.technique==='foreshadow'||command.technique==='payoff'
 if(writing)entity.foreshadowing=true
 entity.importantEventIds=[...new Set([...(entity.importantEventIds??[]),event.id])]
 entity.informationMilestones=[...(entity.informationMilestones??[]),{id:command.milestoneId,eventId:event.id,stage:command.stage??(command.technique==='foreshadow'?'introduced':command.technique==='payoff'||command.technique==='reveal'?'partial':'progressed'),...(command.technique?{technique:command.technique}:{}),summary:'',completion:'planned'}]
 if(command.fromEventId)addEcho(project,{id:command.relationId!,from:command.fromEventId,to:event.id,kind:'setupPayoff',entityId:entity.id})
}
