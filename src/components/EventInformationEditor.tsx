import {useState} from 'react'
import {useAppStore} from '../store'
import {BufferedTextarea} from './EditorFields'
import {eventForeshadowRecords,eventInformationRecords,type InformationMilestone} from '../event-information'
import {echoKind,foreshadowStatus,informationKind,informationLabels,informationStageLabel,informationStatus,techniqueLabels} from '../information-model'
import {narrativeEvidence} from '../narrative'
import {secretStageAtEvent} from '../line-membership'
import {useRailUI} from '../rail-ui'
import type {Entity,StoryEvent} from '../types'

function AddInformationRecord({event,writing,initialTechnique}:{event:StoryEvent;writing:boolean;initialTechnique?:'foreshadow'|'payoff'}){
 const app=useAppStore(),[entityId,setEntityId]=useState(''),[name,setName]=useState(''),[create,setCreate]=useState(initialTechnique==='foreshadow'),[kind,setKind]=useState<'mystery'|'offstage'>('mystery'),[technique,setTechnique]=useState<NonNullable<InformationMilestone['technique']>>(initialTechnique??'foreshadow'),[from,setFrom]=useState(''),[error,setError]=useState('')
 const entity=app.project.entities.find(item=>item.id===entityId),offstage=event.narrativeExposure==='offstage'
 const seeds=entity?app.project.events.filter(item=>item.id!==event.id&&((entity.informationMilestones??[]).some(record=>record.eventId===item.id&&record.technique==='foreshadow')||item.hidesSecretIds.includes(entity.id))):[]
 const add=()=>{try{
  app.editInformation({type:'record',eventId:event.id,entityId:create?'secret-'+crypto.randomUUID():entityId,milestoneId:crypto.randomUUID(),...(writing?{technique}:{}),...(writing&&technique==='payoff'&&from?{fromEventId:from,relationId:'REL-'+crypto.randomUUID()}:{}),...(create?{newRecord:{name,...(writing?{}:{kind})}}:{})});setName('');setEntityId('');setFrom('');setError('')
 }catch(cause){setError((cause as Error).message)}}
 return <details className="event-record-form" open={initialTechnique?true:undefined}><summary>{writing?'＋ 记录一处铺垫或回收':'＋ 关联谜团或暗线'}</summary>
  {writing&&offstage?<p className="section-help">这件事尚未在正文呈现。请在正文事件中记录铺垫或回收；幕后行动可在“真相与知情”中关联暗线。</p>:<>
   <label className="event-record-checkbox"><input type="checkbox" aria-label={writing?'新建伏笔记录':'新建谜团或暗线'} checked={create} onChange={event=>{setCreate(event.target.checked);setFrom('')}}/>新建一份记录</label>
   {create?<><label>名称<input aria-label={writing?'新伏笔名称':'新档案名称'} value={name} placeholder={writing?'例如：银钥匙的用途':'例如：是谁打开了密室'} onChange={event=>setName(event.target.value)}/></label>{!writing&&<label>归属<select aria-label="新档案归属" value={kind} onChange={event=>setKind(event.target.value as typeof kind)}><option value="mystery">谜团</option><option value="offstage">暗线</option></select></label>}</>:<label>已有档案<select aria-label={writing?'选择铺垫回收档案':'选择谜团或暗线'} value={entityId} onChange={event=>{setEntityId(event.target.value);setFrom('')}}><option value="">选择名称…</option>{app.project.entities.filter(item=>item.type==='Secret').map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
   {writing&&<label>在这里的写法<select aria-label="在这里的写法" value={technique} onChange={event=>{setTechnique(event.target.value as typeof technique);setFrom('')}}>{Object.entries(techniqueLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>}
   {writing&&technique==='payoff'&&!create&&<label>回收哪次铺垫<select aria-label="回收哪次铺垫" value={from} onChange={event=>setFrom(event.target.value)}><option value="">暂不指定</option>{seeds.map(item=><option key={item.id} value={item.id}>{app.project.volumes.find(volume=>volume.id===item.volumeId)?.title??'未归卷'} · {item.title}</option>)}</select></label>}
   <button disabled={create?!name.trim():!entityId} onClick={add}>{create?'新建并记录':'添加这次记录'}</button>
  </>}{error&&<p role="alert">{error}</p>}
 </details>
}

function MilestoneFields({entity,milestone}:{entity:Entity;milestone:InformationMilestone}){
 const app=useAppStore(),[error,setError]=useState('')
 const update=(patch:Partial<Pick<InformationMilestone,'stage'|'summary'|'completion'>>)=>{try{app.editInformation({type:'update',entityId:entity.id,milestoneId:milestone.id,patch});setError('')}catch(cause){setError((cause as Error).message)}}
 return <div className="event-milestone" data-milestone-id={milestone.id}>
  <strong>{milestone.technique?techniqueLabels[milestone.technique]:'剧情进展'}</strong>
  {(milestone.technique==='payoff'||milestone.technique==='reveal')&&<label>推进程度<select aria-label={`${entity.name}回收程度`} value={milestone.stage} onChange={event=>update({stage:event.target.value as InformationMilestone['stage']})}><option value="introduced">开始安排</option><option value="progressed">继续推进</option><option value="partial">部分回收／揭晓</option><option value="resolved">全部回收／揭晓</option></select></label>}
  {milestone.technique&&<label>正文进度<select aria-label={`${entity.name}正文进度`} value={milestone.completion??'written'} onChange={event=>update({completion:event.target.value as 'planned'|'written'})}><option value="planned">计划写在这里</option><option value="written">已写入正文</option></select></label>}
  <BufferedTextarea aria-label={`${entity.name}这次记录`} rows={3} placeholder="在这处怎样铺垫、提示或回收？" value={milestone.summary} onCommit={summary=>update({summary})}/>
  <button className="event-record-remove" onClick={()=>{if(window.confirm('移除这次记录？可用撤销恢复，档案会保留。'))app.editInformation({type:'remove',entityId:entity.id,milestoneId:milestone.id})}}>移除这次记录</button>{error&&<p role="alert">{error}</p>}
 </div>
}

export function EventForeshadowFields({event}:{event:StoryEvent}){
 const app=useAppStore(),records=eventForeshadowRecords(app.project,event.id),[quick,setQuick]=useState<{technique:'foreshadow'|'payoff';key:number}|null>(null)
 const echoes=narrativeEvidence(app.project).relations.filter(relation=>echoKind(relation)==='setupPayoff'&&(relation.from===event.id||relation.to===event.id))
 const jump=(id:string)=>{const target=app.project.events.find(item=>item.id===id);if(!target)return;useRailUI.getState().change({scope:target.volumeId??'all'});if(app.activeView!=='metro')app.setView('metro');app.select({kind:'event',id});app.setInspectorOpen(false)}
 return <div className="event-information-editor"><div className="event-foreshadow-actions"><button onClick={()=>setQuick({technique:'foreshadow',key:(quick?.key??0)+1})}>＋ 埋伏笔</button><button onClick={()=>setQuick({technique:'payoff',key:(quick?.key??0)+1})}>＋ 回收伏笔</button></div>
  {records.map(entity=><article className="event-information-record" key={entity.id}><header><strong>{entity.name}</strong><small>{foreshadowStatus(app.project,entity)}</small></header>{(entity.informationMilestones??[]).filter(item=>item.eventId===event.id&&item.technique).map(milestone=><MilestoneFields key={milestone.id} entity={entity} milestone={milestone}/>)}<button className="event-reference" onClick={()=>app.select({kind:'entity',id:entity.id})}>打开档案 ↗</button></article>)}
  {echoes.map(relation=>{const other=relation.from===event.id?relation.to:relation.from;return <p className="event-echo" key={relation.id}><small>{relation.from===event.id?'在这里回收':'来自这处铺垫'} · {app.project.entities.find(entity=>relation.routeId==='secret:'+entity.id)?.name??'独立呼应'}</small><button className="event-reference" onClick={()=>jump(other)}>{app.project.events.find(item=>item.id===other)?.title??'事件已删除'} ↗</button></p>})}
  {!!event.payoffTo.length&&<div><small>原有回收安排</small>{event.payoffTo.map(id=><button key={id} className="event-reference" onClick={()=>jump(id)}>{app.project.events.find(item=>item.id===id)?.title??'事件已删除'}</button>)}</div>}
  <AddInformationRecord key={quick?.key??0} event={event} writing initialTechnique={quick?.technique}/>
 </div>
}

export function EventTruthRecords({event}:{event:StoryEvent}){
 const app=useAppStore(),records=eventInformationRecords(app.project,event.id)
 return <div className="event-information-editor"><p className="section-help">谜团记录问题与答案，暗线记录正文未呈现的行动。读者与人物各自知道什么，在下方单独填写。</p>
  {records.map(entity=>{const stage=secretStageAtEvent(event,entity);return <details className="event-information-record" key={entity.id}><summary>{entity.name}<small>{informationLabels[informationKind(entity)]} · {stage?informationStageLabel(entity,stage):'关联进展'} · {informationStatus(app.project,entity)}</small></summary>
   <label>归属<select aria-label={`${entity.name}档案归属`} value={informationKind(entity)} onChange={event=>app.updateEntity(entity.id,{informationKind:event.target.value==='unclassified'?undefined:event.target.value as Entity['informationKind'],...(entity.informationKind==='foreshadow'?{foreshadowing:true}:{})})}><option value="unclassified">独立记录</option><option value="mystery">谜团</option><option value="offstage">暗线</option></select></label>
   <label>作者掌握的答案<BufferedTextarea aria-label={`${entity.name}作者答案`} rows={4} value={entity.truthSummary??''} onCommit={truthSummary=>app.updateEntity(entity.id,{truthSummary:truthSummary||null})}/></label>
   {(entity.informationMilestones??[]).filter(item=>item.eventId===event.id&&!item.technique).map(milestone=><label key={milestone.id}>这次进展<BufferedTextarea rows={3} aria-label={`${entity.name}这次进展`} value={milestone.summary} onCommit={summary=>app.editInformation({type:'update',entityId:entity.id,milestoneId:milestone.id,patch:{summary}})}/></label>)}
   <button className="event-reference" onClick={()=>app.select({kind:'entity',id:entity.id})}>打开完整档案 ↗</button>
  </details>})}<AddInformationRecord event={event} writing={false}/>
 </div>
}
