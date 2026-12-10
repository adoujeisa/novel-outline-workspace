import type {ProjectData,StateChange,StoryEvent} from './types.ts'

export const changeKinds=[{id:'artifact',label:'▣ 器物获得／转移',field:'holderId',type:'Artifact'},{id:'ability',label:'▲ 能力变化',field:'ability',type:'Ability'},{id:'identity',label:'◇ 身份／自我认知变化',field:'identity',type:'Character'},{id:'relation',label:'⇄ 阵营／人物关系变化',field:'relationships',type:'Character'},{id:'loss',label:'✕ 重大失去',field:'majorLoss',type:'Character'}] as const
export type ChangeKind=typeof changeKinds[number]['id']
export interface EventMarkInput {kind:ChangeKind;entityId:string;before:string;after:string;note:string}
export function changeKind(change:StateChange):ChangeKind|undefined{return changeKinds.find(kind=>kind.field===change.fieldPath)?.id}
/** Holder references describe this event, never a timeless ownership override. */
export function changeEntityIds(change:StateChange):string[]{
 return [...new Set([change.entityId,...(change.id&&change.fieldPath==='holderId'?[change.before,change.after].filter((id):id is string=>typeof id==='string'&&!!id):[])])]
}
export function markValue(project:ProjectData,change:StateChange,value:unknown):string {
 if(value===null||value===undefined||value==='')return '未记录'
 if(change.fieldPath==='holderId'&&typeof value==='string')return project.entities.find(entity=>entity.id===value)?.name??'原持有者已移除'
 if(typeof value==='string')return value
 return JSON.stringify(value)
}
export function saveEventMark(project:ProjectData,eventId:string,input:EventMarkInput,id?:string):void {
 const event=project.events.find(item=>item.id===eventId),kind=changeKinds.find(item=>item.id===input.kind)
 if(!event||!kind)throw Error('事件或记录类型已不存在。')
 const entity=project.entities.find(item=>item.id===input.entityId&&item.type===kind.type)
 if(!entity)throw Error('请选择对应的设定。')
 const previous=id?event.stateChanges.find(item=>item.id===id):undefined
 if(id&&!previous)throw Error('这条记录已变化，请重新打开。')
 const after=input.after.trim(),before=input.before.trim()
 if(!after)throw Error(input.kind==='artifact'?'请选择获得者。':'请填写变化后的情况。')
 if(input.kind==='artifact'){
  if(!project.entities.some(item=>item.id===after&&item.type==='Character')||before&&!project.entities.some(item=>item.id===before&&item.type==='Character'))throw Error('持有者已不存在，请重新选择。')
  if(after===before)throw Error('前后持有者相同，不能记录为获得或转移。')
 }
 const record:StateChange={...previous,id:previous?.id??'MARK-'+crypto.randomUUID(),entityId:entity.id,fieldPath:kind.field,before:before||null,after,certainty:previous?.certainty??'confirmed',causeSummary:input.note.trim(),sourceRefs:previous?.sourceRefs??[]}
 if(event.stateChanges.some(item=>(!id||item.id!==id)&&item.entityId===record.entityId&&item.fieldPath===record.fieldPath&&item.before===record.before&&item.after===record.after))throw Error('已经有相同的记录。')
 event.stateChanges=id?event.stateChanges.map(item=>item.id===id?record:item):[...event.stateChanges,record]
}
export function eventMarkRecords(event:StoryEvent){return event.stateChanges.filter(change=>!!change.id&&!!changeKind(change))}
