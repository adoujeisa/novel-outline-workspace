import { projectStorage } from '../local-workspace'
import {EventMarkFields} from './EventMarkFields'
import {useEffect,useRef,useState,type ReactNode} from 'react'
import {ChevronDown,ChevronRight,RotateCcw} from 'lucide-react'
import {useAppStore} from '../store'
import {useConnectionUI} from '../connection-ui'
import {useRouteEdit} from '../route-edit-ui'
import {useAuthorUI} from '../author-ui'
import {EventRouteMembership} from './RouteMembershipEditor'
import {EventConnections} from './TopologyLinkEditor'
import {RoutePicker} from './ConnectionPickers'
import {stageForEvent} from '../story-structure'
import {DEFAULT_OPEN_EVENT_SECTIONS,EVENT_PANEL_SECTIONS,panelSectionOrder,eventPanelPreview,type EventPanelSection} from '../event-panel'
import {EventInspector} from './Inspector'
import {EventSettingReferences} from './EventSupplementFields'
import {BufferedTextarea} from './EditorFields'
import {StructureGrip,useStructureReorder} from './InlineStructure'
import type {EventSectionId} from '../inspector-layout'
import './event-panel.css'

const orderKey='wasteland-event-panel-order-v2'
function stored(key:string){try{return JSON.parse(projectStorage.getItem(key)??'null')}catch{return null}}
function persist(key:string,value:unknown){try{projectStorage.setItem(key,JSON.stringify(value))}catch{/* Current session remains editable. */}}
const titles:Record<EventPanelSection,string>={content:'事件内容',connections:'关联线路',time:'时间与归属',settings:'关联设定',foreshadow:'伏笔与回收',truth:'真相与知情',notes:'备注',pending:'待定问题',outcome:'事件结果'}
const inlineSections:Partial<Record<EventPanelSection,EventSectionId[]>>={time:['time'],foreshadow:['foreshadow'],truth:['truth','knowledge'],notes:['notes'],pending:['pending']}

export function EventActionPanel({eventId}:{eventId:string}){
 const panel=useRef<HTMLElement>(null)
 useEffect(()=>{const element=panel.current,canvas=element?.closest('.main-canvas');if(!element||!canvas)return;const place=()=>element.style.setProperty('--event-panel-top',Math.max(12,canvas.getBoundingClientRect().top+12)+'px');place();const observer=new ResizeObserver(place);observer.observe(canvas);window.addEventListener('resize',place);return()=>{observer.disconnect();window.removeEventListener('resize',place)}},[])
 const app=useAppStore(),event=app.project.events.find(event=>event.id===eventId)
 const [sequence,setSequence]=useState(false),[route,setRoute]=useState<string|undefined>(()=>{const ids=useAuthorUI.getState().routeIds;return ids.length===1?ids[0]:undefined})
 const [order,setOrder]=useState(()=>panelSectionOrder(stored(orderKey)))
 const [details,setDetails]=useState<{eventId:string;opened:Partial<Record<EventPanelSection,boolean>>;added:EventPanelSection[];adding:boolean}>({eventId,opened:{},added:[],adding:false})
 const current=details.eventId===eventId?details:{eventId,opened:{},added:[],adding:false},opened=current.opened
 const toggle=(id:EventPanelSection,isOpen:boolean)=>setDetails({...current,opened:{...opened,[id]:isOpen}})
 const sort=useStructureReorder(order,(id,beforeId)=>{const next=order.filter(item=>item!==id);next.splice(beforeId?next.indexOf(beforeId as EventPanelSection):next.length,0,id as EventPanelSection);setOrder(next);persist(orderKey,next)})
 if(!event)return null
 const update=(patch:Parameters<typeof app.updateEvent>[1])=>app.updateEvent(eventId,patch)
 const locked=!app.hydrated||!!app.loadError||app.operationBusy||app.saveState==='error'
 const volume=app.project.volumes.find(volume=>volume.id===event.volumeId),stage=stageForEvent(app.project,event)
 const begin=()=>{if(!route)return;const edit=useRouteEdit.getState();edit.start(route);edit.append(eventId);app.setInspectorOpen(false)}
 const connections:ReactNode=<><EventRouteMembership key={eventId} event={event}/><details className="event-connection-tools"><summary>事件连接与编排</summary><div className="event-primary-actions"><button onClick={()=>useConnectionUI.getState().open({from:eventId})}>连接其他事件</button><button aria-expanded={sequence} onClick={()=>setSequence(!sequence)}>连续接线</button></div>{sequence&&<div className="event-sequence-start"><RoutePicker value={route} onChange={setRoute} allowIndependent={false}/><button className="primary-button" disabled={!route} onClick={begin}>从此事件开始接线</button></div>}<EventConnections eventId={eventId}/></details></>
 const previews=new Map(order.map(id=>[id,eventPanelPreview(event,id,app.project)]))
 const visible=order.filter(id=>DEFAULT_OPEN_EVENT_SECTIONS.includes(id)||id==='foreshadow'||current.added.includes(id)||!!previews.get(id))
 const available=order.filter(id=>!visible.includes(id))
 const editor=(id:EventPanelSection)=>id==='settings'?<EventSettingReferences key={eventId} event={event}/>:id==='outcome'?<EventMarkFields key={eventId} event={event}/>:<EventInspector event={event} only={inlineSections[id]}/>
 return <section ref={panel} className="event-action-panel event-detail-panel" aria-label="事件详情" onPointerDown={event=>event.stopPropagation()} onWheel={event=>event.stopPropagation()}>
  <header><div><small>{[volume?.title,stage?.title].filter(Boolean).join(' · ')||'尚未归入篇章'}</small><label className="event-title-field"><span className="event-field-caption">事件名称</span><BufferedTextarea autoResize disabled={locked} aria-label="事件名称" rows={1} value={event.title} onCommit={title=>{if(title.trim())update({title:title.trim()})}}/></label><div className="event-certainty-toggle" role="group" aria-label="事件确定状态"><button disabled={locked} aria-pressed={event.existenceStatus==='candidate'||event.existenceStatus==='speculative'} title="保留所属线路与场景内容，之后再决定位置和细节" onClick={()=>update({existenceStatus:'candidate'})}>待定</button><button disabled={locked} aria-pressed={event.existenceStatus==='confirmed'} onClick={()=>update({existenceStatus:'confirmed'})}>已确定</button></div>{event.timeLabel&&<div className="event-status-tags"><span>{event.timeLabel}</span></div>}</div><button aria-label="关闭事件详情" onClick={()=>app.select(null)}>×</button></header>
  <div className="event-detail-scroll"><fieldset disabled={locked} className="event-direct-fields">
   <div className="event-panel-sections" ref={sort.root}>{visible.map(id=>{const isOpen=opened[id]??DEFAULT_OPEN_EVENT_SECTIONS.includes(id),preview=previews.get(id)||(id==='foreshadow'?'尚未记录 · 点击埋伏笔或安排回收':id==='outcome'?'点击添加事件标志与记录':'');return <section data-sort-id={id} key={id} className={`event-detail-section ${sort.className(id)}`}>
    <div className="event-detail-heading"><StructureGrip props={sort.grip(id,titles[id])}/><button className="event-section-toggle" aria-expanded={isOpen} onClick={()=>toggle(id,!isOpen)}>{isOpen?<ChevronDown size={14}/>:<ChevronRight size={14}/>}<strong>{titles[id]}</strong></button></div>
    {!isOpen&&preview&&<button className="event-section-preview" onClick={()=>toggle(id,true)}>{preview}</button>}
    {isOpen&&<div className="event-detail-body">{id==='connections'?connections:<div className="event-inline-editor">{id==='content'?<label className="field"><span className="event-field-caption">这件事发生了什么</span><BufferedTextarea autoResize aria-label="事件内容" rows={3} placeholder="写下发生的事…" value={event.observableOutcome??''} onCommit={value=>update({observableOutcome:value||null})}/></label>:editor(id)}</div>}</div>}
   </section>})}</div>
   {!!available.length&&<div className="event-add-supplement">{!visible.includes('outcome')&&<button className="event-add-content" onClick={()=>setDetails({...current,adding:false,added:[...current.added,'outcome'],opened:{...opened,outcome:true}})}>＋ 记录事件标志</button>}<button className="event-add-content" aria-expanded={current.adding} onClick={()=>setDetails({...current,adding:!current.adding})}>＋ 添加补充信息</button>{current.adding&&<div className="event-supplement-options" role="group" aria-label="可添加的补充信息">{available.map(id=><button key={id} onClick={()=>setDetails({...current,adding:false,added:[...current.added,id],opened:{...opened,[id]:true}})}>{titles[id]}</button>)}</div>}</div>}
  </fieldset><footer><button onClick={()=>app.setInspectorOpen(true)}>更多属性</button><button title="恢复分区的默认顺序与展开状态" aria-label="恢复节点面板布局" onClick={()=>{setOrder([...EVENT_PANEL_SECTIONS]);setDetails({eventId,opened:{},added:[],adding:false});persist(orderKey,EVENT_PANEL_SECTIONS)}}><RotateCcw size={13}/>布局</button><small>点文字即可修改 · 自动保存</small></footer></div>
 </section>
}
