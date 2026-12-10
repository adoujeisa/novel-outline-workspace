import {useState} from 'react'
import {useAppStore} from '../store'
import {changeKind,changeKinds,eventMarkRecords,markValue,type EventMarkInput} from '../event-marks'
import {eventEvidence} from '../narrative'
import {EventOutcomeFields} from './EventSupplementFields'
import {KnowledgeEditor} from './EditorFields'
import type {StateChange,StoryEvent} from '../types'

type MarkType=EventMarkInput['kind']|'knowledge'|'death'|'climax'|'ending'|''
const empty:EventMarkInput={kind:'artifact',entityId:'',before:'',after:'',note:''}
export function EventMarkFields({event}:{event:StoryEvent}){
 const app=useAppStore(),[kind,setKind]=useState<MarkType>(''),[input,setInput]=useState<EventMarkInput>(empty),[editing,setEditing]=useState<string|undefined>(),[error,setError]=useState('')
 const records=eventMarkRecords(event),deaths=eventEvidence(event)?.deathOf??[],descriptor=changeKinds.find(item=>item.id===kind)
 const reset=()=>{setKind('');setEditing(undefined);setInput(empty);setError('')}
 const choose=(value:MarkType)=>{reset();setKind(value);if(changeKinds.some(item=>item.id===value))setInput({...empty,kind:value as EventMarkInput['kind']})}
 const beginEdit=(record:StateChange)=>{const type=changeKind(record);if(!type)return;setKind(type);setEditing(record.id);setInput({kind:type,entityId:record.entityId,before:typeof record.before==='string'?record.before:'',after:typeof record.after==='string'?record.after:'',note:record.causeSummary});setError('')}
 const people=app.project.entities.filter(entity=>entity.type==='Character')
 const personOptions=<><option value="">请选择人物</option>{people.map(entity=><option key={entity.id} value={entity.id}>{entity.name}</option>)}</>
 return <div className="event-mark-fields">
  <p className="section-help">记录本事件发生的变化，地图中心会显示对应标志。普通的设定关联不会生成变化标志。</p>
  {records.map(record=><article className="event-information-record" key={record.id}>
   <strong>{changeKinds.find(item=>item.id===changeKind(record))?.label}</strong>
   <button className="event-reference" onClick={()=>app.select({kind:'entity',id:record.entityId})}>{app.project.entities.find(entity=>entity.id===record.entityId)?.name??'原有关联'}</button>
   <p>{markValue(app.project,record,record.before)} → {markValue(app.project,record,record.after)}</p>{record.causeSummary&&<p>{record.causeSummary}</p>}
   <div className="event-mark-actions"><button onClick={()=>beginEdit(record)}>编辑记录</button><button aria-label={`移除${changeKinds.find(item=>item.id===changeKind(record))?.label}记录`} onClick={()=>{app.updateEvent(event.id,{stateChanges:event.stateChanges.filter(item=>item.id!==record.id)});if(editing===record.id)reset()}}>移除记录</button></div>
  </article>)}
  {(deaths.length>0||kind==='death')&&<EventOutcomeFields event={event}/>}
  {(event.knowledgeChanges.length>0||kind==='knowledge')&&<details className="event-record-form" open={kind==='knowledge'||undefined}><summary>? 获得信息 · {event.knowledgeChanges.length} 项记录</summary><KnowledgeEditor event={event}/></details>}
  <label>事件标志<select aria-label="事件标志类型" value={kind} disabled={!!editing} onChange={e=>choose(e.target.value as MarkType)}><option value="">选择要记录的事件标志</option>{changeKinds.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}<option value="knowledge">? 获得信息</option><option value="death">✕ 死亡</option><option value="climax">★ 剧情高潮</option><option value="ending">⊙ 卷终关键节点</option></select></label>
  {descriptor&&<div className="event-mark-form">
   <label>{kind==='artifact'?'器物':kind==='ability'?'能力':'人物'}<select aria-label="标志关联设定" value={input.entityId} onChange={e=>setInput({...input,entityId:e.target.value})}><option value="">请选择{kind==='artifact'?'器物':kind==='ability'?'能力':'人物'}</option>{app.project.entities.filter(entity=>entity.type===descriptor.type).map(entity=><option key={entity.id} value={entity.id}>{entity.name}</option>)}</select></label>
   {kind==='artifact'?<><label>原持有者（可选）<select aria-label="器物原持有者" value={input.before} onChange={e=>setInput({...input,before:e.target.value})}><option value="">未记录／首次获得</option>{people.map(entity=><option key={entity.id} value={entity.id}>{entity.name}</option>)}</select></label><label>获得者<select aria-label="器物获得者" value={input.after} onChange={e=>setInput({...input,after:e.target.value})}>{personOptions}</select></label></>:<><label>此前（可选）<textarea aria-label="标志变化前" rows={2} value={input.before} onChange={e=>setInput({...input,before:e.target.value})}/></label><label>{kind==='loss'?'失去了什么':'此后'}<textarea aria-label="标志变化后" rows={2} value={input.after} onChange={e=>setInput({...input,after:e.target.value})}/></label></>}
   <label>说明（可选）<textarea aria-label="标志记录说明" rows={2} value={input.note} onChange={e=>setInput({...input,note:e.target.value})}/></label>
   <div className="event-mark-actions"><button disabled={!input.entityId||!input.after.trim()} onClick={()=>{try{app.saveEventMark(event.id,input,editing);reset()}catch(cause){setError(cause instanceof Error?cause.message:String(cause))}}}>保存记录</button><button onClick={reset}>取消</button></div>
  </div>}
  {kind==='climax'&&<label>事件强度<select aria-label="标志事件强度" value={event.intensity} onChange={e=>app.updateEvent(event.id,{intensity:e.target.value as StoryEvent['intensity']})}>{[['minor','一般'],['medium','中等'],['major','重要'],['climax','高潮 ★']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>}
  {kind==='ending'&&<label className="event-record-checkbox"><input type="checkbox" checked={event.structuralRoles.includes('volumeEnding')} onChange={e=>app.updateEvent(event.id,{structuralRoles:e.target.checked?[...event.structuralRoles,'volumeEnding']:event.structuralRoles.filter(item=>item!=='volumeEnding')})}/>⊙ 标为卷终关键节点</label>}
  {error&&<p role="alert">{error}</p>}
  {kind&&!descriptor&&<button className="add-inline" onClick={reset}>完成</button>}
  {!!eventEvidence(event)?.badges?.length&&<small className="section-help">原有导入标志仍会保留；这里的记录与原有标志合并显示。</small>}
 </div>
}
