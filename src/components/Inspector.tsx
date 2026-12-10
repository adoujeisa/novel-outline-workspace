import { projectStorage } from '../local-workspace'
import {EventMarkFields} from './EventMarkFields'
import {SettingDocumentEditor} from './SettingDocumentEditor'
import {EventForeshadowFields,EventTruthRecords} from './EventInformationEditor'
import {EventPendingFields} from './EventPendingFields'
import {EventInformationFields} from './InformationPanel'
import {EventPlacement} from './EventPlacement'
import {useConnectionUI} from '../connection-ui'
import { cn } from '../author-view'
import { NarrativeEditor } from './NarrativeEditing'
import {EventCharacterMembership,EventRouteMembership} from './RouteMembershipEditor'
import {EventLegacyChanges,EventSettingReferences} from './EventSupplementFields'
import {EventDeleteConfirmation} from './EventDeleteConfirmation'
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { ArrowLeft, ChevronDown, ChevronRight, GripVertical, Link2, RotateCcw, Trash2, X } from 'lucide-react'
import { useAppStore } from '../store'
import { EVENT_SECTION_ORDER, moveEventSection, normalizeEventSectionOrder, type EventSectionId } from '../inspector-layout'
import {BufferedTextarea,KnowledgeEditor} from './EditorFields'
import type { Entity, RelationType, StoryEvent } from '../types'

const relationTypes: RelationType[] = ['memberOf', 'leaderOf', 'enemyOf', 'alliedWith', 'siblingOf', 'parentOf', 'teacherOf', 'studentOf', 'trusts', 'betrayed', 'protects', 'controls', 'holds', 'locatedIn', 'dependsOn', 'causedBy', 'knows', 'uses', 'setup', 'payoff']

type ReorderProps = { id: EventSectionId; dragging: boolean; onDragStart: (event: DragEvent<HTMLButtonElement>, id: EventSectionId) => void; onDragEnd: () => void; onDrop: (event: DragEvent<HTMLElement>, id: EventSectionId) => void; onKeyboardMove: (id: EventSectionId, offset: -1 | 1) => void }
function Section({ title, children, openByDefault = true, reorder }: { title: string; children: ReactNode; openByDefault?: boolean; reorder?: ReorderProps }) {
  const [open, setOpen] = useState(openByDefault)
  return <section className={`inspector-section ${reorder ? 'reorderable' : ''} ${reorder?.dragging ? 'dragging' : ''}`} onDragOver={reorder ? (event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'move' } : undefined} onDrop={reorder ? (event) => reorder.onDrop(event, reorder.id) : undefined}><div className="section-heading">{reorder && <button className="section-drag-handle" draggable aria-label={`拖动“${title}”调整顺序`} title="拖动调整顺序；聚焦后可用 Alt+↑/↓" onDragStart={(event) => reorder.onDragStart(event, reorder.id)} onDragEnd={reorder.onDragEnd} onKeyDown={(event) => { if (event.altKey && event.key === 'ArrowUp') { event.preventDefault(); reorder.onKeyboardMove(reorder.id, -1) } if (event.altKey && event.key === 'ArrowDown') { event.preventDefault(); reorder.onKeyboardMove(reorder.id, 1) } }}><GripVertical size={14}/></button>}<button className="section-toggle" onClick={() => setOpen(!open)}>{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}<span>{title}</span></button></div>{open && <div className="section-content">{children}</div>}</section>
}

const sectionOrderKey='wasteland-event-section-order-v1'
function savedSectionOrder(){try{return normalizeEventSectionOrder(JSON.parse(projectStorage.getItem(sectionOrderKey)??'[]'))}catch{return [...EVENT_SECTION_ORDER]}}
function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="field"><span>{label}</span>{children}</label> }
function ArrayField({ label, value, onChange }: { label: string; value: string[]; onChange: (value: string[]) => void }) { return <Field label={label}><BufferedTextarea aria-label={label} rows={2} value={value.join('\n')} onCommit={text=>onChange(text.split('\n').map(item=>item.trim()).filter(Boolean))} placeholder="每行一项" /></Field> }

export function EventInspector({ event, only }: { event: StoryEvent; only?: EventSectionId[] }) {
  const { project, updateEvent } = useAppStore(); const update = (patch: Partial<StoryEvent>) => updateEvent(event.id, patch)
  const [deleting,setDeleting]=useState(false)
  const [sectionOrder,setSectionOrder]=useState<EventSectionId[]>(savedSectionOrder)
  const [draggedSection,setDraggedSection]=useState<EventSectionId|null>(null)
  const volume=project.volumes.find(v=>v.id===event.volumeId),parent=project.events.find(e=>e.id===event.parentEventId)
  const saveSectionOrder=(next:EventSectionId[])=>{const normalized=normalizeEventSectionOrder(next);setSectionOrder(normalized);try{projectStorage.setItem(sectionOrderKey,JSON.stringify(normalized))}catch{/* Layout remains usable for this session. */}}
  const dropSection=(dropEvent:DragEvent<HTMLElement>,target:EventSectionId)=>{dropEvent.preventDefault();const source=draggedSection??dropEvent.dataTransfer.getData('text/plain') as EventSectionId;if(!EVENT_SECTION_ORDER.includes(source))return;const box=dropEvent.currentTarget.getBoundingClientRect();saveSectionOrder(moveEventSection(sectionOrder,source,target,dropEvent.clientY>box.top+box.height/2));setDraggedSection(null)}
  const keyboardMove=(id:EventSectionId,offset:-1|1)=>{const index=sectionOrder.indexOf(id),target=sectionOrder[index+offset];if(target)saveSectionOrder(moveEventSection(sectionOrder,id,target,offset>0))}
  const sections:Record<EventSectionId,{title:string;open:boolean;content:ReactNode}>={
    time:{title:'归属与时间',open:true,content:<><EventPlacement event={event}/><EventInformationFields event={event}/></>},
    characters:{title:'人物线',open:false,content:<EventCharacterMembership key={event.id} event={event}/>},
    lines:{title:'关联线路',open:true,content:<EventRouteMembership key={event.id} event={event}/>},
    relations:{title:'先后、并行与关联',open:true,content:<NarrativeEditor key={event.id} event={event}/>},
    settings:{title:'关联设定',open:false,content:<EventSettingReferences key={event.id} event={event}/>},
    causes:{title:'为什么发生',open:false,content:<>{event.setupFrom.map(id=><p key={id}>{project.events.find(item=>item.id===id)?.title??'关联事件已不存在'}</p>)}<button className="add-inline" onClick={()=>useConnectionUI.getState().open({from:event.id})}>编辑事件连接与因果</button><p className="panel-copy">涉及规则：{event.rulesUsed.map((ref) => project.entities.find((entity) => entity.id === ref.entityId)?.name ?? '未命名规则').join('、') || '尚未关联'}。人物动机与势力目标可从对应设定卡查看。</p></>},
    changes:{title:'事件结果',open:false,content:<EventMarkFields key={event.id} event={event}/>},
    knowledge:{title:'知情变化',open:false,content:<KnowledgeEditor key={event.id} event={event}/>},
    truth:{title:'事实与各方理解',open:false,content:<>{!only&&<Field label="发生了什么"><BufferedTextarea rows={3} value={event.observableOutcome ?? ''} onCommit={value => update({ observableOutcome:value || null })} /></Field>}<Field label="这件事的真相"><BufferedTextarea aria-label="这件事的真相" rows={3} value={event.authorTruth ?? ''} onCommit={value => update({ authorTruth:value || null })} /></Field><ArrayField label="人物的理解或误解" value={event.publicInterpretations} onChange={(publicInterpretations) => update({ publicInterpretations })} /><EventTruthRecords event={event}/></>},
    foreshadow:{title:'伏笔与回收',open:false,content:<EventForeshadowFields event={event}/>},
    notes:{title:'备注',open:false,content:<><ArrayField label="事件备注" value={event.notes} onChange={(notes) => update({ notes })} /><ArrayField label="标签" value={event.tags} onChange={(tags) => update({ tags })} /><EventLegacyChanges event={event}/></>},
    pending:{title:'待定问题',open:false,content:<EventPendingFields event={event}/>},
    advanced:{title:'高级属性',open:false,content:<><div className="field-grid"><Field label="粒度"><select value={event.granularity} onChange={(e) => update({ granularity: e.target.value as StoryEvent['granularity'] })}>{['moment','scene','sequence','arc','volume'].map((item) => <option key={item} value={item}>{cn(item)}</option>)}</select></Field><Field label="事件强度"><select value={event.intensity} onChange={(e) => update({ intensity: e.target.value as StoryEvent['intensity'] })}>{['minor','medium','major','climax'].map((item) => <option key={item} value={item}>{cn(item)}</option>)}</select></Field><Field label="存在状态"><select value={event.existenceStatus} onChange={(e) => update({ existenceStatus: e.target.value as StoryEvent['existenceStatus'] })}>{['confirmed','candidate','speculative','rejected'].map((item) => <option key={item} value={item}>{cn(item)}</option>)}</select></Field><Field label="放置状态"><select value={event.placementStatus} onChange={(e) => update({ placementStatus: e.target.value as StoryEvent['placementStatus'] })}>{['fixed','movable','conflict','unplaced'].map((item) => <option key={item} value={item}>{cn(item)}</option>)}</select></Field><Field label="细节稳定度"><select value={event.detailStability} onChange={(e) => update({ detailStability: e.target.value as StoryEvent['detailStability'] })}>{['low','medium','high'].map((item) => <option key={item} value={item}>{cn(item)}</option>)}</select></Field></div><ArrayField label="结构角色（每行一个）" value={event.structuralRoles} onChange={(structuralRoles) => update({ structuralRoles })} /><ArrayField label="戏剧功能（每行一个）" value={event.dramaticFunctions} onChange={(dramaticFunctions) => update({ dramaticFunctions })} /><small className="technical-id">内部编号：{event.id}{event.legacyId?` · 旧编号 ${event.legacyId}`:''}</small></>},
  }
  if(only)return <>{only.map(id=><div key={id} className="inline-editor-group">{only.length>1&&<h4>{sections[id].title}</h4>}{sections[id].content}</div>)}</>
  return <>
    <div className="inspector-title"><span className="eyebrow">{cn(event.granularity)}{parent?` · ${parent.title}`:volume?` · ${volume.title}`:''}</span><input value={event.title} onChange={(e) => update({ title: e.target.value })} /></div>
    <div className="section-order-tools"><span><GripVertical size={13}/> 拖动左侧把手调整分区顺序</span><button onClick={()=>saveSectionOrder([...EVENT_SECTION_ORDER])}><RotateCcw size={13}/> 恢复默认</button></div>
    {sectionOrder.filter(id=>id!=='characters').map((id)=>{const section=sections[id];return <Section key={id} title={section.title} openByDefault={section.open} reorder={{id,dragging:draggedSection===id,onDragStart:(dragEvent,source)=>{dragEvent.dataTransfer.effectAllowed='move';dragEvent.dataTransfer.setData('text/plain',source);setDraggedSection(source)},onDragEnd:()=>setDraggedSection(null),onDrop:dropSection,onKeyboardMove:keyboardMove}}>{section.content}</Section>})}
    <button className="danger-button" onClick={() => setDeleting(true)}><Trash2 size={15} /> 删除事件</button>
    {deleting&&<EventDeleteConfirmation eventId={event.id} onClose={()=>setDeleting(false)}/>}
  </>
}

function EntityInspector({ entity }: { entity: Entity }) {
  return <SettingDocumentEditor key={entity.id} entity={entity} compact/>
}

export function Inspector() {
  const { project, selection, selectionHistory, backSelection, inspectorOpen, setInspectorOpen, updateEdge, deleteEdge, updateConflict, deleteConflict } = useAppStore()
  const root=useRef<HTMLElement>(null)
  useEffect(()=>{
    if(!inspectorOpen||!selectionHistory.length)return
    let press:{x:number;y:number}|null=null
    const outside=(target:EventTarget|null)=>target instanceof Element&&!root.current?.contains(target)&&!target.closest('[role="dialog"],.modal-backdrop')
    const down=(event:PointerEvent)=>{press=event.button===0&&outside(event.target)?{x:event.clientX,y:event.clientY}:null}
    const move=(event:PointerEvent)=>{if(press&&Math.hypot(event.clientX-press.x,event.clientY-press.y)>6)press=null}
    const click=(event:MouseEvent)=>{if(press&&outside(event.target)&&Math.hypot(event.clientX-press.x,event.clientY-press.y)<=6){event.preventDefault();event.stopPropagation();backSelection()}press=null}
    const key=(event:globalThis.KeyboardEvent)=>{if(event.key==='Escape'&&!event.isComposing&&event.keyCode!==229&&!document.querySelector('[role="dialog"]')){event.preventDefault();event.stopPropagation();backSelection()}}
    document.addEventListener('pointerdown',down,true);document.addEventListener('pointermove',move,true);document.addEventListener('click',click,true);document.addEventListener('keydown',key,true)
    return()=>{document.removeEventListener('pointerdown',down,true);document.removeEventListener('pointermove',move,true);document.removeEventListener('click',click,true);document.removeEventListener('keydown',key,true)}
  },[inspectorOpen,selectionHistory.length,backSelection])
  if(!inspectorOpen)return null
  const event = selection?.kind === 'event' ? project.events.find((item) => item.id === selection.id) : undefined; const entity = selection?.kind === 'entity' ? project.entities.find((item) => item.id === selection.id) : undefined; const edge = selection?.kind === 'edge' ? project.edges.find((item) => item.id === selection.id) : undefined; const conflict = selection?.kind === 'conflict' ? project.conflicts.find((item) => item.id === selection.id) : undefined
  return <aside ref={root} className="inspector"><div className="inspector-toolbar">{selectionHistory.length>0&&<button aria-label="返回上一级" title="返回上一级 · Esc" onClick={backSelection}><ArrowLeft size={17}/></button>}<span>详情与编辑</span><button aria-label="关闭详情" onClick={() => selectionHistory.length?backSelection():setInspectorOpen(false)}><X size={17} /></button></div><div className="inspector-scroll">{!selection && <div className="inspector-empty"><Link2 size={22} /><h3>选择一个节点</h3><p>点击事件、设定、待定事项或关系边，在这里编辑同一份事实数据。</p></div>}{event && <EventInspector key={event.id} event={event} />}{entity && <EntityInspector key={entity.id} entity={entity} />}{edge && <><div className="inspector-title"><span className="eyebrow">关系 · {edge.id}</span><h3>{edge.label || '未命名关系'}</h3></div><Section title="关系与时间有效期"><Field label="关系类型"><select value={edge.relationType} onChange={(e) => updateEdge(edge.id, { relationType: e.target.value as RelationType })}>{relationTypes.map((type) => <option key={type} value={type}>{cn(type)}</option>)}</select></Field><Field label="显示标签"><input value={edge.label} onChange={(e) => updateEdge(edge.id, { label: e.target.value })} /></Field><Field label="起始事件"><select value={edge.validFromEventId ?? ''} onChange={(e) => updateEdge(edge.id, { validFromEventId: e.target.value || null })}><option value="">未定</option>{project.events.map((item) => <option key={item.id} value={item.id}>{item.id} · {item.title}</option>)}</select></Field><Field label="结束事件"><select value={edge.validToEventId ?? ''} onChange={(e) => updateEdge(edge.id, { validToEventId: e.target.value || null })}><option value="">持续有效</option>{project.events.map((item) => <option key={item.id} value={item.id}>{item.id} · {item.title}</option>)}</select></Field></Section><button className="danger-button" onClick={() => deleteEdge(edge.id)}><Trash2 size={15} /> 删除关系</button></>}{conflict && <><div className="inspector-title"><span className="eyebrow">待定事项 · {conflict.id}</span><input value={conflict.title} onChange={(e) => updateConflict(conflict.id, { title: e.target.value })} /></div><Section title="关联与决策"><ArrayField label="关联设定编号" value={conflict.relatedEntityIds} onChange={(relatedEntityIds) => updateConflict(conflict.id, { relatedEntityIds })} /><ArrayField label="关联事件 ID" value={conflict.relatedEventIds} onChange={(relatedEventIds) => updateConflict(conflict.id, { relatedEventIds })} /><Field label="当前倾向"><textarea value={conflict.currentLeaning ?? ''} onChange={(e) => updateConflict(conflict.id, { currentLeaning: e.target.value || null })} /></Field><Field label="状态"><select value={conflict.resolved ? 'yes' : 'no'} onChange={(e) => updateConflict(conflict.id, { resolved: e.target.value === 'yes' })}><option value="no">待决策</option><option value="yes">已解决</option></select></Field></Section><button className="danger-button" onClick={() => deleteConflict(conflict.id)}><Trash2 size={15} /> 删除冲突</button></>}</div></aside>
}
