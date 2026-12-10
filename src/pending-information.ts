import type {Entity,ProjectData,StoryEvent} from './types.ts'
import {eventEvidence,narrativeEvidence,validateNarrativeRelations,withEventEvidence,withNarrativeEvidence,type PendingInformationLink} from './narrative.ts'

export function pendingInformation(event:StoryEvent){const value=eventEvidence(event)?.pendingInformation;return Array.isArray(value)?value:[]}

/** Preserve author-written records before a mystery line is detached. */
export function detachSecretInformation(project:ProjectData,event:StoryEvent,entity:Entity){
 const routeId='secret:'+entity.id,meta=narrativeEvidence(project)
 const knowledgeChanges=event.knowledgeChanges.filter(item=>item.secretId===entity.id),milestones=(entity.informationMilestones??[]).filter(item=>item.eventId===event.id)
 const relations=meta.relations.filter(item=>item.routeId===routeId&&(item.from===event.id||item.to===event.id))
 const seeded=event.hidesSecretIds.includes(entity.id),revealed=event.revealsSecretIds.includes(entity.id),important=(entity.importantEventIds??[]).includes(event.id)
 const firstAppearance=entity.firstAppearanceEventId===event.id,onstageFrom=entity.onstageFromEventId===event.id
 const meaningful=knowledgeChanges.length||milestones.length||seeded||revealed||firstAppearance||onstageFrom||relations.some(item=>item.informationRole||item.note?.trim()||item.sourceRefs?.length||item.status!=='confirmed'||item.type!=='related')
 if(meaningful){
  const entry:PendingInformationLink={id:'PENDING-'+crypto.randomUUID(),entityId:entity.id,entityName:entity.name,knowledgeChanges:structuredClone(knowledgeChanges),milestones:structuredClone(milestones),relations:structuredClone(relations),seeded,revealed,important,firstAppearance,onstageFrom}
  event.legacyData=withEventEvidence(event,{pendingInformation:[...pendingInformation(event),entry]})
 }
 if(entity.informationMilestones)entity.informationMilestones=entity.informationMilestones.map(item=>item.eventId===event.id?{...item,eventId:null}:item)
 if(firstAppearance)entity.firstAppearanceEventId=null
 if(onstageFrom)entity.onstageFromEventId=null
}

/** Restore the complete saved record, refusing to overwrite later edits. */
export function restorePendingInformation(project:ProjectData,eventId:string,pendingId:string,entityId:string){
 const event=project.events.find(item=>item.id===eventId),entity=project.entities.find(item=>item.id===entityId)
 if(!event||!entity||entity.type!=='Secret')throw Error('事件或目标档案不存在，请重新选择。')
 const entry=pendingInformation(event).find(item=>item.id===pendingId)
 if(!entry)throw Error('这条待归属记录已变化，请重新打开。')
 const meta=narrativeEvidence(project),same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
 if(entry.firstAppearance&&entity.firstAppearanceEventId&&entity.firstAppearanceEventId!==eventId||entry.onstageFrom&&entity.onstageFromEventId&&entity.onstageFromEventId!==eventId)throw Error('目标档案的事件位置已变化，请先核对；待归属内容仍保留。')
 const milestones=entry.milestones.map(item=>({...structuredClone(item),eventId}))
 if(event.narrativeExposure==='offstage'&&milestones.some(item=>item.technique&&item.completion!=='planned'))throw Error('原记录已写入正文，请先将事件移入明线；待归属内容仍保留。')
 const original=project.entities.find(item=>item.id===entry.entityId)
 for(const item of milestones){
  const previous=original?.informationMilestones?.find(row=>row.id===item.id)
  if(previous&&!same(previous,{...item,eventId:null})&&!same(previous,item))throw Error('原档案中的记录已修改，请先核对；待归属内容仍保留。')
  const existing=entity.informationMilestones?.find(row=>row.id===item.id)
  if(existing&&!same(existing,item)&&!(entity.id===entry.entityId&&same(existing,{...item,eventId:null})))throw Error('目标档案中已有不同的同编号记录，请先核对；待归属内容仍保留。')
 }
 const restored=entry.relations.map(item=>({...structuredClone(item),routeId:'secret:'+entityId}))
 for(const item of restored){
  if(!project.events.some(e=>e.id===item.from)||!project.events.some(e=>e.id===item.to))throw Error('原连接的另一事件已不存在，待归属内容仍保留。')
  const existing=meta.relations.find(row=>row.id===item.id);if(existing&&!same(existing,item))throw Error('原连接已被修改，请先核对；待归属内容仍保留。')
  if(meta.relations.some(row=>row.id!==item.id&&row.routeId===item.routeId&&row.from===item.from&&row.to===item.to&&row.type===item.type&&row.informationRole===item.informationRole&&row.mapPresentation===item.mapPresentation))throw Error('目标档案已有同类型连接，请先核对；待归属内容仍保留。')
 }
 const relations=[...meta.relations,...restored.filter(item=>!meta.relations.some(row=>row.id===item.id))]
 const previous=new Set(validateNarrativeRelations(project.events,meta.relations)),problems=validateNarrativeRelations(project.events,relations).filter(item=>!previous.has(item))
 if(problems.length)throw Error('恢复连接会与现有关系冲突；待归属内容仍保留。')
 const knowledge=entry.knowledgeChanges.map(item=>({...structuredClone(item),secretId:entityId}))
 if(knowledge.some(item=>!['AUTHOR','READER'].includes(item.subjectId)&&!project.entities.some(e=>e.id===item.subjectId)))throw Error('原知情人物已不存在；待归属内容仍保留。')
 for(const item of knowledge)if(!event.knowledgeChanges.some(row=>same(row,item)))event.knowledgeChanges.push(item)
 if(entry.seeded&&!event.hidesSecretIds.includes(entityId))event.hidesSecretIds.push(entityId)
 if(entry.revealed&&!event.revealsSecretIds.includes(entityId))event.revealsSecretIds.push(entityId)
 if(entry.important||milestones.length||knowledge.length||restored.length)entity.importantEventIds=[...new Set([...(entity.importantEventIds??[]),eventId,...restored.flatMap(item=>[item.from,item.to])])]
 if(milestones.some(item=>item.technique==='foreshadow'||item.technique==='payoff')||restored.some(item=>item.informationRole==='setupPayoff'||item.type==='foreshadows'||item.type==='paysOff'))entity.foreshadowing=true
 if(entry.firstAppearance)entity.firstAppearanceEventId=eventId
 if(entry.onstageFrom)entity.onstageFromEventId=eventId
 if(original&&original.id!==entity.id&&original.informationMilestones)original.informationMilestones=original.informationMilestones.filter(item=>!milestones.some(row=>row.id===item.id))
 entity.informationMilestones=[...(entity.informationMilestones??[]).filter(item=>!milestones.some(row=>row.id===item.id)),...milestones]
 event.legacyData=withEventEvidence(event,{pendingInformation:pendingInformation(event).filter(item=>item.id!==pendingId)})
 project.legacyData=withNarrativeEvidence(project,{relations,routeBreaks:meta.routeBreaks?.filter(item=>item.routeId!=='secret:'+entityId||!restored.some(r=>r.from===item.from&&r.to===item.to))})
}
