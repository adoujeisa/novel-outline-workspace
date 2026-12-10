import {echoKind,echoLabels,type EchoKind} from '../information-model'
import {useMemo,useRef,useState} from 'react'
import {useAppStore} from '../store'
import {useConnectionUI,type ConnectionRequest} from '../connection-ui'
import {useAuthorUI} from '../author-ui'
import {canonicalNarrativeRelations,narrativeEvidence,relationNames,type NarrativeRelation,type PresenceMode} from '../narrative'
import {eventBelongsToLine} from '../line-membership'
import {useKeyboardScope} from './useKeyboardScope'
import {NewCharacterPresence} from './NewCharacterPresence'
import {EventPicker,RoutePicker,useConnectionRoutes} from './ConnectionPickers'
import {useTopologyPreferences} from '../topology-preferences'
import {defaultTopologyPreferences} from '../topology-layout'
import {mapLayoutEffects} from '../map-layout-effects'
import './connection-workflow.css'

const samePair=(r:NarrativeRelation,from:string,to:string)=>r.from===from&&r.to===to||r.type==='parallel'&&r.from===to&&r.to===from
function ConnectionForm({request}:{request:ConnectionRequest&{to:string}}){
 const app=useAppStore(),ui=useConnectionUI(),routes=useConnectionRoutes(),root=useRef<HTMLElement>(null),layout=useTopologyPreferences()
 const relations=narrativeEvidence(app.project).relations,original=relations.find(r=>r.id===request.relationId)
 const [draft,setDraft]=useState<NarrativeRelation>(()=>{
  if(original)return {...structuredClone(original),status:original.displayStyle==='planned'?'draft':original.status,displayStyle:original.displayStyle==='planned'?'clear':original.displayStyle??'clear'}
  const common=routes.filter(r=>{const entity=app.project.entities.find(e=>e.id===r.entityId)!;return [request.from,request.to].every(id=>{const e=app.project.events.find(e=>e.id===id);return e&&eventBelongsToLine(e,entity)})})
  const active=useAuthorUI.getState().routeIds.filter(id=>routes.some(r=>r.id===id)),routeId=request.routeId??(active.length===1?active[0]:common.length===1?common[0].id:undefined)
  return {id:'REL-'+crypto.randomUUID(),from:request.from,to:request.to,type:routeId?.startsWith('secret:')?'related':'before',routeId,status:'confirmed',displayStyle:routeId?.startsWith('secret:')?'hidden':'clear',note:'',sourceRefs:[],mapCreated:true}
 })
 const [error,setError]=useState(''),[deleting,setDeleting]=useState(false),[inserting,setInserting]=useState(false),[pickingExisting,setPickingExisting]=useState(false),[insertTitle,setInsertTitle]=useState(''),[presence,setPresence]=useState<PresenceMode>('physical')
 const title=(id:string)=>app.project.events.find(e=>e.id===id)?.title??'事件已删除'
 const entity=app.project.entities.find(e=>draft.routeId?.endsWith(':'+e.id)),missing=entity?.type==='Character'?[draft.from,draft.to].filter(id=>{const e=app.project.events.find(e=>e.id===id);return e&&!eventBelongsToLine(e,entity)}):[]
 const duplicate=canonicalNarrativeRelations(relations).find(r=>r.id!==original?.id&&samePair(r,draft.from,draft.to)&&r.type===draft.type&&r.routeId===draft.routeId&&r.informationRole===draft.informationRole)
 const target=original??duplicate
 const save=()=>{try{
  if(request.relationId&&!original)throw Error('这段连线已被删除，请关闭后重新连接。')
  if(original&&duplicate)throw Error('这条线路已有同类型连接。请编辑已有连接，避免覆盖。')
  const next={...draft,id:target?.id??draft.id,mapCreated:true,editedAt:new Date().toISOString()}
  app.saveNarrativeRelation(next,target?.id,presence)
  const hidden=layout.entries[app.project.id]?.current.hiddenTracks??{}
  if(Object.keys(hidden).length)layout.commit(app.project.id,{hiddenTracks:Object.fromEntries(Object.entries(hidden).filter(([id])=>id!==next.mapTrackId&&id!=='relation:'+next.id))})
  ui.close()
 }catch(e){setError(e instanceof Error?e.message:String(e))}}
 const remove=()=>{if(!target)return;if(!deleting){setDeleting(true);return}try{app.deleteNarrativeRelation(target.id);ui.close()}catch(e){setError(String(e))}}
 const insert=()=>{try{
  if(!request.mapPoint||!request.trackId)throw Error('请从地图上点击要插入的连线。')
  const point=request.mapPoint,trackId=request.trackId,region=request.region??'light',prefs=layout.entries[app.project.id]?.current??defaultTopologyPreferences()
  const hiddenTracks={...prefs.hiddenTracks,[trackId]:true as const,...(original?{['relation:'+original.id]:true as const,...(original.mapTrackId?{[original.mapTrackId]:true as const}:{})}:{})}
  app.insertConnectionEvent({...request,region},insertTitle,id=>mapLayoutEffects(app.project.id,prefs,{positions:{...prefs.positions,[(request.mapOrder??'story')+':'+id]:point},...(request.cardPoint?{cardPositions:{...prefs.cardPositions,[id]:request.cardPoint}}:{}),eventRegions:{...prefs.eventRegions,[id]:region},hiddenTracks}))
  ui.close()
 }catch(e){setError(e instanceof Error?e.message:String(e))}}
 const insertExisting=(id:string)=>{try{if(!request.insertExisting)throw Error('请从地图上选择线路。');request.insertExisting(id);ui.close()}catch(e){setError(e instanceof Error?e.message:String(e))}}
 useKeyboardScope(root,{dialog:true,onConfirm:pickingExisting?undefined:inserting?insert:deleting?remove:save,onCancel:()=>pickingExisting?setPickingExisting(false):inserting?setInserting(false):deleting?setDeleting(false):ui.close(),onDelete:target&&!inserting&&!pickingExisting?()=>setDeleting(true):undefined})
 return <section ref={root} tabIndex={-1} className="connection-panel" role="dialog" aria-label={request.relationId?'编辑连线':'确认连接'}>
  <header><div><small>{request.relationId?'当前选中的一段':'连接两个事件'}</small><h3>{pickingExisting?'选择已有事件':inserting?'插入事件':request.relationId?'编辑连线':'确认连接'}</h3></div><button aria-label="关闭连线面板" onClick={ui.close}>×</button></header>
  <div className="connection-endpoints"><strong>{title(draft.from)}</strong><span>{draft.type==='parallel'||draft.type==='related'?'—':'↓'}</span><strong>{title(draft.to)}</strong></div>
  {pickingExisting?<><p className="connection-help">选择已有事件，插入当前线段。该事件在其他线路中的归属与连接保留。</p><EventPicker exclude={[request.from,request.to]} onPick={insertExisting}/><button onClick={()=>{setPickingExisting(false);setError('')}}>取消</button></>:request.trackId&&<div className="connection-insert">{inserting?<><label>新事件名称<input aria-label="插入的新事件名称" value={insertTitle} onChange={e=>setInsertTitle(e.target.value)} autoFocus placeholder="输入新事件名称"/></label><p className="connection-help">新事件加入选中线路；原有关系和其他线路保留。</p><div className="connection-insert-actions"><button className="primary-button" onClick={insert}>创建并插入</button><button onClick={()=>{setInserting(false);setError('')}}>取消</button></div></>:<div className="connection-insert-actions"><button onClick={()=>{setInserting(true);setDeleting(false);setError('')}}>＋ 在线上插入事件</button>{request.insertExisting&&<button onClick={()=>{setPickingExisting(true);setDeleting(false);setError('')}}>选择已有事件</button>}</div>}</div>}
  {!inserting&&!pickingExisting&&<>
  <button className="connection-swap" onClick={()=>setDraft({...draft,from:draft.to,to:draft.from,
   ...(draft.timelineCells?{timelineCells:{fromLineId:draft.timelineCells.toLineId,toLineId:draft.timelineCells.fromLineId}}:{}),
   ...(draft.flowPorts?{flowPorts:{from:draft.flowPorts.to,to:draft.flowPorts.from}}:{})})}>交换起点与终点</button>
  <RoutePicker value={draft.routeId} onChange={routeId=>setDraft({...draft,routeId,displayStyle:routeId?.startsWith('secret:')?'hidden':draft.displayStyle})}/>
  <label>连接含义<select aria-label="连接含义" value={draft.type} onChange={e=>setDraft({...draft,type:e.target.value as NarrativeRelation['type']})}>{Object.entries(relationNames).map(([id,label])=><option key={id} value={id}>{id==='before'?'先后发展':label}</option>)}</select></label>
  <label>后续呼应<select aria-label="后续呼应类型" value={draft.informationRole??''} onChange={e=>setDraft({...draft,informationRole:(e.target.value||undefined) as EchoKind|undefined,type:e.target.value==='setupPayoff'?'foreshadows':e.target.value?'related':draft.type})}><option value="">普通连接</option>{Object.entries(echoLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
  <div className="connection-fields"><label>是否确定<select aria-label="连线是否确定" value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value as NarrativeRelation['status']})}><option value="confirmed">已确定</option><option value="draft">待定</option>{draft.status==='conflict'&&<option value="conflict">有冲突 · 待处理</option>}</select></label><label>明暗<select aria-label="连线明暗" value={draft.displayStyle??'clear'} onChange={e=>setDraft({...draft,displayStyle:e.target.value as NarrativeRelation['displayStyle']})}><option value="clear">明线</option><option value="hidden">暗线</option>{draft.displayStyle==='dormant'&&<option value="dormant">休眠</option>}</select></label></div>
  {missing.length>0&&<details className="connection-new-person"><summary>将 {entity!.name} 加入 {missing.length} 个事件 · {presence==='physical'?'现实在场':'其他参与方式'}</summary><p>{missing.map(title).join('、')}</p><NewCharacterPresence value={presence} onChange={setPresence}/></details>}
  <details><summary>备注与更多设置{draft.note?' · 已有备注':''}</summary><textarea aria-label="连线备注" rows={3} value={draft.note} placeholder="备注（可选）" onChange={e=>setDraft({...draft,note:e.target.value})}/><label className="connection-check"><input type="checkbox" checked={draft.displayStyle==='dormant'} onChange={e=>setDraft({...draft,displayStyle:e.target.checked?'dormant':'clear'})}/>暂时休眠</label></details>
  {!original&&duplicate&&<p className="connection-help">已有这条连接，保存会更新它，不重复创建。</p>}
  </>}
  {error&&<p role="alert" className="inline-error">{error}</p>}
  {!inserting&&!pickingExisting&&(deleting?<div className="connection-confirm" role="status"><p>只删除这一段连线。事件、人物和其他并列线保留；不会自动补接。</p><button onClick={()=>setDeleting(false)}>取消</button><button className="danger-button" onClick={remove}>确认删除连线</button></div>:<footer><button className="primary-button" onClick={save}>{original?'保存':'确认连接'}</button>{target&&<button className="connection-delete" onClick={remove}>删除这段连线</button>}</footer>)}
 </section>
}
export function ConnectionOverlay(){
 const ui=useConnectionUI(),project=useAppStore(s=>s.project),root=useRef<HTMLElement>(null),request=ui.request
 useKeyboardScope(root,{enabled:!!request&&!request.to,onCancel:ui.close})
 if(!request)return null
 if(request.to)return <ConnectionForm key={`${request.relationId??'new'}:${request.from}:${request.to}`} request={request as ConnectionRequest&{to:string}}/>
 return <section ref={root} tabIndex={-1} className="connection-panel connection-picking" aria-label="选择要连接的事件"><header><h3>连接其他事件</h3><button aria-label="取消连线" onClick={ui.close}>×</button></header><p>从 <strong>{project.events.find(e=>e.id===request.from)?.title}</strong> 出发。</p><p className="connection-help">直接点击地图上的另一事件，或在下方搜索。</p><EventPicker exclude={[request.from]} onPick={ui.pick}/><footer><button onClick={ui.close}>取消连接</button></footer></section>
}
export function EventConnections({eventId}:{eventId:string}){
 const app=useAppStore(),ui=useConnectionUI(),routes=useConnectionRoutes()
 const related=useMemo(()=>canonicalNarrativeRelations(narrativeEvidence(app.project).relations).filter(r=>r.from===eventId||r.to===eventId),[app.project,eventId])
 const open=(request:ConnectionRequest)=>{app.setInspectorOpen(false);ui.open(request)}
 return <div className="event-connections"><button className="add-inline" onClick={()=>open({from:eventId})}>＋ 连接其他事件</button>{(['before','after','other'] as const).map(group=>{
  const items=related.filter(r=>group==='other'?!['before','causes'].includes(r.type):['before','causes'].includes(r.type)&&(group==='before'?r.to===eventId:r.from===eventId))
  if(!items.length)return null
  return <div key={group}><h4>{group==='before'?'前面的事件':group==='after'?'后面的事件':'其他关联'}</h4>{items.map(r=><button className="event-connection-row" key={r.id} onClick={()=>open({from:r.from,to:r.to,relationId:r.id,routeId:r.routeId})}><span>{app.project.events.find(e=>e.id===(r.from===eventId?r.to:r.from))?.title??'事件已删除'}</span><small>{routes.find(route=>route.id===r.routeId)?.label??'独立关系'} · {echoKind(r)?echoLabels[echoKind(r)!]:relationNames[r.type]} · {r.status==='confirmed'?'已确定':r.status==='draft'?'待定':'有冲突'}</small></button>)}</div>
 })}{!related.length&&<p className="connection-help">还没有连接。可点击上方按钮开始。</p>}</div>
}
