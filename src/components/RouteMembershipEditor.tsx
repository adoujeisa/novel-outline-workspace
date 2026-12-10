import {DismissibleBackdrop} from './DismissibleBackdrop'
import {useRef,useState,type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {useAppStore} from '../store'
import {eventBelongsToLine,lineKind,membershipChange} from '../line-membership'
import type {Entity,StoryEvent} from '../types'
import {narrativeEvidence,presenceFor,presenceNames,type PresenceMode} from '../narrative'
import {hasForeshadowing,informationKind,informationLabels} from '../information-model'
import {connectionKinds} from './ConnectionPickers'
import {EntityLineEvents} from './LineMembership'
import {useKeyboardScope} from './useKeyboardScope'
import './route-membership.css'

function MembershipGroup({title,options,children,onAdd}:{title:string;options:Entity[];children:ReactNode;onAdd:(id:string)=>void}){
 const [adding,setAdding]=useState(false),[value,setValue]=useState('')
 return <div className="event-route-group"><div className="event-route-group-heading"><strong>{title}</strong><button aria-label={`添加${title}`} aria-expanded={adding} onClick={()=>setAdding(!adding)}>＋ 添加</button></div><div className="event-route-chips">{children}</div>{adding&&<div className="event-compact-add"><select aria-label={`选择${title}`} value={value} onChange={event=>setValue(event.target.value)}><option value="">选择{title}</option>{options.map(entity=><option key={entity.id} value={entity.id}>{entity.name}</option>)}</select><button aria-label={`确认添加${title}`} disabled={!options.some(entity=>entity.id===value)} onClick={()=>{onAdd(value);setValue('');setAdding(false)}}>添加</button>{!options.length&&<small>暂无可添加的{title}，可先在设定集中创建。</small>}</div>}</div>
}
function RouteChip({entity,event,mode}:{entity:Entity;event:StoryEvent;mode?:PresenceMode}){
 const app=useAppStore(),physical=mode==='physical'
 return <span><button onClick={()=>app.select({kind:'entity',id:entity.id})}>{entity.type==='Secret'&&<small>{informationLabels[informationKind(entity)]}</small>}{entity.name}{mode&&mode!=='physical'&&mode!=='offstage'&&<small className="event-presence-detail">{presenceNames[mode]}</small>}</button>{mode&&<button className="event-move-person" aria-label={`将${entity.name}设为${physical?'暗线关联':'在场'}人物`} title={`移到${physical?'暗线关联':'在场'}人物`} onClick={()=>app.setEventLineMembership(event.id,entity.id,{kind:'character',enabled:true,presence:physical?'offstage':'physical'})}>↔</button>}<button aria-label={`将此事件移出线路：${entity.name}`} onClick={()=>app.setEventLineMembership(event.id,entity.id,membershipChange(entity,false))}>×</button></span>
}
export function EventCharacterMembership({event}:{event:StoryEvent}){
 const app=useAppStore(),presence=presenceFor(event),characters=app.project.entities.filter(entity=>entity.type==='Character'),options=characters.filter(entity=>!eventBelongsToLine(event,entity))
 return <div className="event-character-membership">{(['physical','offstage'] as const).map(mode=><MembershipGroup key={mode} title={mode==='physical'?'在场人物':'暗线关联人物'} options={options} onAdd={id=>app.setEventLineMembership(event.id,id,{kind:'character',enabled:true,presence:mode})}>{characters.filter(entity=>presence.some(item=>item.entityId===entity.id&&(mode==='physical'?item.mode==='physical':item.mode!=='physical'))).map(entity=><RouteChip key={entity.id} entity={entity} event={event} mode={presence.find(item=>item.entityId===entity.id)!.mode}/>)}</MembershipGroup>)}</div>
}
export function EventRouteMembership({event}:{event:StoryEvent}){
 const app=useAppStore(),lines=app.project.entities.filter(entity=>lineKind(entity)),plots=lines.filter(entity=>lineKind(entity)==='plot'),secrets=lines.filter(entity=>entity.type==='Secret'&&(informationKind(entity)!=='unclassified'||!hasForeshadowing(app.project,entity)||narrativeEvidence(app.project).relations.some(relation=>relation.routeId==='secret:'+entity.id&&relation.mapPresentation==='route')))
 const related=app.project.entities.filter(entity=>entity.type==='Thread'&&entity.threadType&&entity.threadType!=='plot'&&entity.threadType!=='world'&&eventBelongsToLine(event,entity))
 const group=(title:string,entities:Entity[])=> <MembershipGroup title={title} options={entities.filter(entity=>!eventBelongsToLine(event,entity)&&(entity.type!=='Secret'||informationKind(entity)!=='unclassified'||!hasForeshadowing(app.project,entity)))} onAdd={id=>{const entity=entities.find(item=>item.id===id);if(entity)app.setEventLineMembership(event.id,id,membershipChange(entity,true))}}>{entities.filter(entity=>eventBelongsToLine(event,entity)).map(entity=><RouteChip key={entity.id} entity={entity} event={event}/>)}</MembershipGroup>
 return <div className="event-route-membership">{group('故事线',plots)}<div className="event-route-category"><h4>人物线</h4><EventCharacterMembership event={event}/></div>{group('谜团与暗线',secrets)}{!!related.length&&<div className="event-route-group"><div className="event-route-group-heading"><strong>相关线索</strong></div><div className="event-route-chips">{related.map(entity=><RouteChip key={entity.id} entity={entity} event={event}/>)}</div></div>}</div>
}

export function RouteMembersDialog({entityId,onClose}:{entityId:string;onClose:()=>void}){
 const root=useRef<HTMLDivElement>(null),app=useAppStore(),entity=app.project.entities.find(e=>e.id===entityId)
 useKeyboardScope(root,{dialog:true,onCancel:onClose})
 if(!entity)return null
 return createPortal(<DismissibleBackdrop className="modal-backdrop route-members-backdrop" onClose={onClose}><div className="route-members-dialog" role="dialog" aria-label={`管理线路事件：${entity.name}`} aria-modal="true" ref={root} tabIndex={-1}><header><div><small>{connectionKinds[lineKind(entity)!]}线</small><h3>{entity.name}</h3><p>勾选即可加入，取消勾选即可移出。一个节点也能保存。</p></div><button aria-label="关闭线路事件管理" onClick={onClose}>×</button></header><EntityLineEvents entity={entity}/><footer><span>修改自动保存；连接前后顺序可使用“编排”。</span><div className="route-members-actions"><button disabled={!app.past.length} onClick={app.undo}>撤销</button><button disabled={!app.future.length} onClick={app.redo}>重做</button><button onClick={onClose}>完成</button></div></footer></div></DismissibleBackdrop>,document.body)
}
