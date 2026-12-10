import {useState} from 'react'
import {useAppStore} from '../store'
import {BufferedTextarea} from './EditorFields'
import {pendingInformation} from '../pending-information'
import {relationNames,type PendingInformationLink} from '../narrative'
import {echoLabels,techniqueLabels} from '../information-model'
import {cn} from '../author-view'
import type {StoryEvent} from '../types'

function PendingAssociation({eventId,entry}:{eventId:string;entry:PendingInformationLink}){
 const app=useAppStore(),[entityId,setEntityId]=useState(entry.entityId),[error,setError]=useState('')
 const restore=()=>{try{app.restorePendingInformation(eventId,entry.id,entityId);setError('')}catch(cause){setError(cause instanceof Error?cause.message:String(cause))}}
 return <div className="event-question"><strong>待归属 · 原关联：{entry.entityName}</strong>
  {entry.seeded&&<p>原记录：铺垫／隐藏关联</p>}{entry.revealed&&<p>原记录：揭晓／回收关联</p>}
  {entry.firstAppearance&&<p>原记录：首次出现</p>}{entry.onstageFrom&&<p>原记录：进入明线</p>}
  {entry.knowledgeChanges.map((item,index)=><p key={'knowledge'+index}>知情记录 · {app.project.entities.find(entity=>entity.id===item.subjectId)?.name??item.subjectId} · {cn(item.before)} → {cn(item.after)}：{item.evidence||'未填写说明'}{(item.sourceRefs??[]).map(ref=>` · ${ref.file}${ref.anchor?' / '+ref.anchor:''}${ref.note?'：'+ref.note:''}`).join('')}</p>)}
  {entry.milestones.map(item=><p key={item.id}>{item.technique?techniqueLabels[item.technique]:'剧情进展'}：{item.summary||'未填写说明'}</p>)}
  {entry.relations.map(item=><p key={item.id}>原连接 · {item.informationRole?echoLabels[item.informationRole]:relationNames[item.type]}：{app.project.events.find(event=>event.id===item.from)?.title??item.from} → {app.project.events.find(event=>event.id===item.to)?.title??item.to}{item.note?' · '+item.note:''}{(item.sourceRefs??[]).map(ref=>` · ${ref.file}${ref.anchor?' / '+ref.anchor:''}${ref.note?'：'+ref.note:''}`).join('')}</p>)}
  <label>重新关联到<select aria-label={`待归属记录的目标档案：${entry.entityName}`} value={entityId} onChange={event=>setEntityId(event.target.value)}><option value="">请选择档案</option>{app.project.entities.filter(entity=>entity.type==='Secret').map(entity=><option value={entity.id} key={entity.id}>{entity.name}</option>)}</select></label>
  <button disabled={!app.project.entities.some(entity=>entity.type==='Secret'&&entity.id===entityId)} onClick={restore}>恢复关联</button>{error&&<p role="alert">{error}</p>}
 </div>
}
export function EventPendingFields({event}:{event:StoryEvent}){
 const app=useAppStore(),[text,setText]=useState('')
 const add=()=>{if(text.trim()){app.editPendingQuestion({type:'add',eventId:event.id,text});setText('')}}
 const row=(question:string,index:number,resolved=false)=><div className={`event-question ${resolved?'resolved':''}`} key={index}>
  <input type="checkbox" aria-label={`${resolved?'重新打开':'解决'}问题：${question}`} checked={resolved} onChange={()=>app.editPendingQuestion({type:resolved?'reopen':'resolve',eventId:event.id,index})}/>
  <BufferedTextarea aria-label={`${resolved?'已解决':'待定'}问题 ${index+1}`} rows={2} value={question} onCommit={text=>app.editPendingQuestion({type:'update',eventId:event.id,index,resolved,text})}/>
  <button aria-label={`删除问题：${question}`} onClick={()=>{if(window.confirm('删除这条问题？可用撤销恢复。'))app.editPendingQuestion({type:'remove',eventId:event.id,index,resolved})}}>×</button>
 </div>
 return <div className="event-pending-fields"><p className="section-help">留给作者决定或补写的事。解决后保留记录，可以重新打开。</p>
  {pendingInformation(event).map(entry=><PendingAssociation key={entry.id} eventId={event.id} entry={entry}/>)}
  {event.unresolvedQuestions.map((question,index)=>row(question,index))}
  <div className="event-record-add"><input aria-label="新待定问题" placeholder="还有什么需要决定？" value={text} onChange={event=>setText(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'&&!event.nativeEvent.isComposing){event.preventDefault();add()}}}/><button disabled={!text.trim()} onClick={add}>添加问题</button></div>
  {!!event.resolvedQuestions?.length&&<details className="event-resolved"><summary>已解决 · {event.resolvedQuestions.length}</summary>{event.resolvedQuestions.map((question,index)=>row(question,index,true))}</details>}
 </div>
}
