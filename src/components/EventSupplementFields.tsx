import {useState} from 'react'
import {useAppStore} from '../store'
import {eventEvidence,isMacro,presenceFor,withEventEvidence} from '../narrative'
import {changeLabel,readableState} from '../event-panel'
import {isHistorySetting} from '../setting-categories'
import type {StoryEvent} from '../types'

const referenceGroups=[['locations','Location','地点'],['factions','Faction','势力'],['rulesUsed','WorldRule','规则'],['abilitiesUsed','Ability','能力'],['artifactsUsed','Artifact','器物']] as const
export function EventSettingReferences({event}:{event:StoryEvent}){
 const app=useAppStore(),[adding,setAdding]=useState(false),[value,setValue]=useState('')
 const refs=referenceGroups.flatMap(([field,type,label])=>event[field].map(ref=>({field,type,label,ref})))
 const histories=app.project.entities.filter(isHistorySetting)
 const linkedHistories=histories.filter(entity=>event.threads.some(ref=>ref.threadId===entity.id))
 const candidates=app.project.entities.filter(entity=>referenceGroups.some(([field,type])=>entity.type===type&&!event[field].some(ref=>ref.entityId===entity.id))||histories.some(item=>item.id===entity.id)&&!event.threads.some(ref=>ref.threadId===entity.id))
 const add=()=>{
  const entity=candidates.find(item=>item.id===value);if(!entity)return
  if(isHistorySetting(entity))app.setEventLineMembership(event.id,entity.id,{kind:'thread',enabled:true})
  else{const group=referenceGroups.find(([,type])=>type===entity.type);if(!group)return;const [field]=group;app.updateEvent(event.id,{[field]:[...event[field],{entityId:entity.id,role:field==='factions'?'actor':'involved',significance:'secondary'}]})}
  setValue('');setAdding(false)
 }
 return <div className="event-setting-references">
  <p className="section-help">关联本事件涉及的设定；关联历史背景不会改变事件的发生时间或所属篇章。</p>
  <div className="event-chip-list">
   {refs.map(({field,label,ref})=><span className="event-reference-chip" key={field+ref.entityId}><button onClick={()=>app.select({kind:'entity',id:ref.entityId})}><small>{label}</small>{app.project.entities.find(entity=>entity.id===ref.entityId)?.name??'原有设定'}</button><button aria-label={`移除${label}关联：${app.project.entities.find(entity=>entity.id===ref.entityId)?.name??ref.entityId}`} onClick={()=>app.updateEvent(event.id,{[field]:event[field].filter(item=>item.entityId!==ref.entityId)})}>×</button></span>)}
   {linkedHistories.map(entity=><span className="event-reference-chip" key={'history:'+entity.id}><button onClick={()=>app.select({kind:'entity',id:entity.id})}><small>历史与时代</small>{entity.name}</button><button aria-label={`移除历史关联：${entity.name}`} onClick={()=>app.setEventLineMembership(event.id,entity.id,{kind:'thread',enabled:false})}>×</button></span>)}
  </div>
  <button className="add-inline" aria-expanded={adding} onClick={()=>setAdding(!adding)}>＋ 关联设定</button>
  {adding&&<div className="event-compact-add"><select aria-label="选择关联设定" value={value} onChange={e=>setValue(e.target.value)}><option value="">选择关联设定</option>{candidates.map(entity=><option key={entity.id} value={entity.id}>{entity.type==='Thread'?'历史与时代':referenceGroups.find(([,type])=>type===entity.type)?.[2]} · {entity.name}</option>)}</select><button disabled={!candidates.some(entity=>entity.id===value)} onClick={add}>添加</button>{!candidates.length&&<small>暂无可添加的设定，可先在设定集中创建。</small>}</div>}
 </div>
}

export function EventOutcomeFields({event}:{event:StoryEvent}){
 const app=useAppStore(),[value,setValue]=useState(''),deaths=eventEvidence(event)?.deathOf??[]
 const present=new Set(presenceFor(event).filter(item=>item.mode==='physical').map(item=>item.entityId))
 const candidates=app.project.entities.filter(entity=>entity.type==='Character'&&present.has(entity.id)&&!deaths.includes(entity.id))
 const update=(deathOf:string[])=>app.updateEvent(event.id,{legacyData:withEventEvidence(event,{deathOf})})
 if(isMacro(event))return <p className="section-help">请在具体的死亡事件中记录死亡人物。</p>
 return <div className="event-outcome-fields"><p className="section-help">只记录发生在本事件中的死亡。人物线在该节点结束。</p><div className="event-chip-list">{deaths.map(id=><span className="event-reference-chip" key={id}><span>{app.project.entities.find(entity=>entity.id===id)?.name??'原有死亡人物'} · 在此死亡</span><button aria-label={`移除死亡记录：${app.project.entities.find(entity=>entity.id===id)?.name??id}`} onClick={()=>update(deaths.filter(item=>item!==id))}>×</button></span>)}</div><div className="event-compact-add"><select aria-label="本事件死亡人物" value={value} onChange={e=>setValue(e.target.value)}><option value="">选择在此死亡的在场人物</option>{candidates.map(entity=><option key={entity.id} value={entity.id}>{entity.name}</option>)}</select><button disabled={!candidates.some(entity=>entity.id===value)} onClick={()=>{update([...deaths,value]);setValue('')}}>记录死亡</button></div>{!candidates.length&&!deaths.length&&<small>先在人物线中添加本事件的在场人物。</small>}</div>
}

export function EventLegacyChanges({event}:{event:StoryEvent}){
 const project=useAppStore(s=>s.project)
 if(!event.changesSummary.length&&!event.stateChanges.length)return null
 return <details className="event-legacy-changes"><summary>原有变化记录</summary>{event.changesSummary.map((text,index)=><p key={index}>{text}</p>)}{event.stateChanges.map((change,index)=><p key={index}>{project.entities.find(entity=>entity.id===change.entityId)?.name??'原有关联'} · {changeLabel(change.fieldPath)}：{readableState(change.before)} → {readableState(change.after)}{change.causeSummary?`（${change.causeSummary}）`:''}</p>)}</details>
}
