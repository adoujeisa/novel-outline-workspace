import type {ProjectData,StoryEvent} from './types.ts'
import {eventEvidence,isMacro,withEventEvidence} from './narrative.ts'
import {deleteEventsCascade} from './project-ops.ts'
import {chapterColumnId, pendingColumn} from './planning-board.ts'

export interface StoryStage {id:string;title:string;order:number;volumeId:string;anchorId?:string;legacyId?:string}
/** Read existing stage records, including imported groups that have no parent card. */
export function storyStages(project:ProjectData,volumeId:string):StoryStage[]{
 const groups=new Map<number,StoryEvent[]>()
 for(const event of project.events){if(event.volumeId!==volumeId)continue;const order=eventEvidence(event)?.stageOrder;if(order===undefined||!Number.isFinite(order)||order===99)continue;const group=groups.get(order)??[];group.push(event);groups.set(order,group)}
 return [...groups.keys()].sort((a,b)=>a-b).map(order=>{
  const group=groups.get(order)!
  const anchor=group.find(e=>isMacro(e)&&!group.some(p=>p.id===e.parentEventId))
  const legacyId=eventEvidence(anchor??group[0])?.stageId
  return {id:anchor?.id??`${volumeId}:stage:${legacyId??order}`,title:anchor?.title??(order===9?'尾声':`阶段 ${order}`),order,volumeId,anchorId:anchor?.id,legacyId}
 })
}
export function stageForEvent(project:ProjectData,event:StoryEvent){return storyStages(project,event.volumeId??'').find(s=>s.order===eventEvidence(event)?.stageOrder)}
export function stageEventIds(project:ProjectData,stage:StoryStage){return project.events.filter(e=>e.volumeId===stage.volumeId&&eventEvidence(e)?.stageOrder===stage.order).map(e=>e.id)}
export type StructureDeletionTarget={type:'removeVolume'|'removeStage';id:string}
/** The confirmation and the mutation use the same membership rules, including imported stages. */
export function structureDeletion(project:ProjectData,target:StructureDeletionTarget){
 const stage=target.type==='removeStage'?project.volumes.flatMap(v=>storyStages(project,v.id)).find(s=>s.id===target.id):undefined
 const volume=target.type==='removeVolume'?project.volumes.find(v=>v.id===target.id):undefined
 if(!stage&&!volume)throw Error('这个篇章或阶段已不存在。')
 const eventIds=stage?stageEventIds(project,stage):project.events.filter(e=>e.volumeId===target.id).map(e=>e.id),ids=new Set(eventIds)
 return {title:(stage??volume)!.title,eventIds,stageCount:volume?storyStages(project,volume.id).length:0,eventCount:project.events.filter(e=>ids.has(e.id)&&!isMacro(e)).length}
}
export function assignEventStage(project:ProjectData,eventId:string,stageId:string|null){
 const event=project.events.find(e=>e.id===eventId);if(!event)throw Error('未找到事件。')
 const stage=stageId?project.volumes.flatMap(v=>storyStages(project,v.id)).find(s=>s.id===stageId):undefined
 if(stageId&&!stage)throw Error('这个阶段已不存在，请重新选择。')
 if(stage?.anchorId===event.id)throw Error('不能把阶段放入自身。')
 for(const parent of project.events)parent.childEventIds=parent.childEventIds.filter(id=>id!==eventId)
 event.parentEventId=stage?.anchorId??null
 if(stage){event.volumeId=stage.volumeId;event.placementStatus='movable';const parent=project.events.find(e=>e.id===stage.anchorId);parent?.childEventIds.push(eventId)}
 event.legacyData=withEventEvidence(event,{stageOrder:stage?.order,stageId:stage?.legacyId??stage?.id,timeStatus:stage?'relative':eventEvidence(event)?.timeStatus??'unknown'})
}
export type StructureCommand=
 |{type:'addVolume';id:string;title:string;beforeId?:string}
 |{type:'renameVolume';id:string;title:string}
 |{type:'moveVolume';id:string;offset:-1|1}
 |{type:'placeVolume';id:string;beforeId?:string}
 |{type:'removeVolume';id:string;deleteContents?:boolean}
 |{type:'addStage';id:string;volumeId:string;title:string;beforeId?:string}
 |{type:'renameStage';id:string;title:string}
 |{type:'moveStage';id:string;offset:-1|1}
 |{type:'placeStage';id:string;beforeId?:string}
 |{type:'removeStage';id:string;deleteContents?:boolean}

function reflowVolumes(project:ProjectData,previous:ProjectData['volumes'],bounds:ProjectData['volumeBoundaries']){
 const spans=new Map(previous.map((v,i)=>[v.id,{start:bounds[i]?.x??i*1400,width:(bounds[i+1]?.x??(i+1)*1400)-(bounds[i]?.x??i*1400),boundary:bounds[i]}]))
 let x=bounds[0]?.x??0
 if(project.volumes.length>previous.length&&project.volumes[0]?.id!==previous[0]?.id)x-=1400
 project.volumeBoundaries=project.volumes.map((v,index)=>{
  const old=spans.get(v.id),delta=old?x-old.start:0
  if(delta)for(const event of project.events.filter(e=>e.volumeId===v.id))event.timelinePosition+=delta
  const boundary={id:old?.boundary?.id??'BOUND-'+v.id,x,locked:index===0||!!old?.boundary?.locked,label:index===0?'全书起点':`${project.volumes[index-1].title}｜${v.title}`}
  x+=Math.max(100,old?.width??1400);return boundary
 })
 project.volumeBoundaries.push({id:bounds.at(-1)?.id??'BOUND-END',x,locked:false,label:'全书终点'})
}
function placed<T extends {id:string}>(items:T[],id:string,beforeId?:string){
 const item=items.find(item=>item.id===id);if(!item)throw Error('项目已不存在。')
 if(id===beforeId)return items
 const next=items.filter(item=>item.id!==id),at=beforeId?next.findIndex(item=>item.id===beforeId):next.length
 if(at<0)throw Error('目标位置已不存在。')
 next.splice(at,0,item);return next
}
export function applyStructureCommand(project:ProjectData,command:StructureCommand,makeEvent:(title:string)=>StoryEvent){
 if('title'in command&&!command.title.trim())throw Error('名称不能为空。')
 if(command.type.endsWith('Volume')){
  const before=[...project.volumes],bounds=[...project.volumeBoundaries],index=project.volumes.findIndex(v=>v.id===command.id)
  if(command.type==='addVolume'){
   if(index>=0)throw Error('卷编号重复。')
   const at=command.beforeId?project.volumes.findIndex(v=>v.id===command.beforeId):project.volumes.length
   if(at<0)throw Error('插入位置已不存在。')
   project.volumes.splice(at,0,{id:command.id,title:command.title.trim(),theme:'',color:'#8a9477'})
  }else if(index<0)throw Error('这卷已不存在。')
  else if(command.type==='renameVolume')project.volumes[index].title=command.title.trim()
  else if(command.type==='moveVolume'){const at=index+command.offset;if(at<0||at>=project.volumes.length)return;[project.volumes[index],project.volumes[at]]=[project.volumes[at],project.volumes[index]]}
  else if(command.type==='placeVolume')project.volumes=placed(project.volumes,command.id,command.beforeId)
  else if(command.type==='removeVolume'){
   const {eventIds}=structureDeletion(project,command)
   if(eventIds.length&&!command.deleteContents)throw Error('这卷还有阶段或事件，请先移动内容；这里只能删除空卷。')
   deleteEventsCascade(project,eventIds)
   project.volumes.splice(index,1)
   const columnId=chapterColumnId(command.id)
   for(const node of project.foreshadowBoard?.nodes??[]){
    if(node.placement?.columnId===columnId)node.placement.columnId=pendingColumn.id
   }
  }
  reflowVolumes(project,before,bounds);return
 }
 const all=project.volumes.flatMap(v=>storyStages(project,v.id))
 if(command.type==='addStage'){
  if(!project.volumes.some(v=>v.id===command.volumeId))throw Error('请先选择一卷。')
  if(project.events.some(e=>e.id===command.id))throw Error('阶段编号重复。')
  const stages=storyStages(project,command.volumeId),before=stages.find(s=>s.id===command.beforeId)
  if(command.beforeId&&!before)throw Error('插入位置已不存在。')
  const at=before?stages.indexOf(before):stages.length
  let order=before?(at?((stages[at-1].order+before.order)/2):before.order-1):(stages.at(-1)?.order??0)+1
  if(order===99)order+=.5
  const event=makeEvent(command.title.trim());Object.assign(event,{id:command.id,granularity:'arc',volumeId:command.volumeId,placementStatus:'movable',existenceStatus:'confirmed',structuralRoles:[],timelinePosition:project.volumeBoundaries[project.volumes.findIndex(v=>v.id===command.volumeId)]?.x??0})
  event.legacyData=withEventEvidence(event,{stageId:event.id,stageOrder:order,timeStatus:'relative'});project.events.push(event);return
 }
 const stage=all.find(s=>s.id===command.id);if(!stage)throw Error('这个阶段已不存在。')
 if(command.type==='removeStage'){
  const {eventIds}=structureDeletion(project,command)
  if(eventIds.some(id=>id!==stage.anchorId)&&!command.deleteContents)throw Error('这个阶段还有内容，请先移出事件；这里只能删除空阶段。')
  deleteEventsCascade(project,eventIds);return
 }
 if(command.type==='renameStage'){
  let anchor=project.events.find(e=>e.id===stage.anchorId)
  if(!anchor){anchor=makeEvent(command.title.trim());Object.assign(anchor,{granularity:'arc',volumeId:stage.volumeId,placementStatus:'movable',structuralRoles:[]});anchor.legacyData=withEventEvidence(anchor,{stageId:stage.legacyId??anchor.id,stageOrder:stage.order,timeStatus:'relative'});project.events.push(anchor)}
  anchor.title=command.title.trim();return
 }
 if(command.type==='placeStage'){
  const stages=storyStages(project,stage.volumeId),next=placed(stages,stage.id,command.beforeId)
  if(next.every((s,i)=>s.id===stages[i].id))return
  const groups=new Map(stages.map(s=>[s.id,new Set(stageEventIds(project,s))]))
  for(const [index,s] of next.entries()){
   const order=stages[index].order
   // Imported stages without a parent get a stable named record before moving.
   if(!s.anchorId){const anchor=makeEvent(s.title);Object.assign(anchor,{id:s.id,granularity:'arc',volumeId:s.volumeId,placementStatus:'movable',structuralRoles:[]});anchor.legacyData=withEventEvidence(anchor,{stageId:s.legacyId??s.id,stageOrder:order,timeStatus:'relative'});project.events.push(anchor)}
   for(const event of project.events)if(groups.get(s.id)!.has(event.id))event.legacyData=withEventEvidence(event,{stageOrder:order})
  }
  return
 }
 if(command.type==='moveStage'){
  const stages=storyStages(project,stage.volumeId),at=stages.findIndex(s=>s.id===stage.id),neighbor=stages[at+command.offset];if(!neighbor)return
  // Capture membership before swapping orders, so descendants move exactly once.
  const first=new Set(stageEventIds(project,stage)),second=new Set(stageEventIds(project,neighbor))
  for(const event of project.events)if(first.has(event.id)||second.has(event.id))event.legacyData=withEventEvidence(event,{stageOrder:first.has(event.id)?neighbor.order:stage.order})
 }
}
