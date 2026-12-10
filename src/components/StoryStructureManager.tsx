import {DismissibleBackdrop} from './DismissibleBackdrop'
import {ModuleSizeControl} from './ModuleSizeControl'
import {useEffect,useRef,useState,type KeyboardEvent} from 'react'
import {MapBackgroundControl,useModuleColors} from './MapBackgroundControl'
import {Plus,Trash2,X} from 'lucide-react'
import {useAppStore} from '../store'
import {useStructureUI} from '../structure-ui'
import {useRailUI} from '../rail-ui'
import {isMacro} from '../narrative'
import {storyStages,stageEventIds,stageForEvent,type StructureCommand,type StructureDeletionTarget} from '../story-structure'
import {StructureDeleteConfirmation} from './StructureDeleteConfirmation'
import {EventPicker} from './ConnectionPickers'
import {InlineName,StructureGrip,useStructureReorder} from './InlineStructure'
import {useKeyboardScope} from './useKeyboardScope'
import './story-structure.css'

function StructureContents(){
 const colors=useModuleColors(),[colorScope,setColorScope]=useState<string|null>(null)
 const app=useAppStore(),ui=useStructureUI(),rail=useRailUI(),root=useRef<HTMLDivElement>(null),eventSection=useRef<HTMLDivElement>(null)
 const [volumeId,setVolumeId]=useState(ui.volumeId??app.project.volumes[0]?.id??''),[stageId,setStageId]=useState('')
 const [sizeStage,setSizeStage]=useState<string|null>(ui.sizeStageId??null)
 const [deleting,setDeleting]=useState<StructureDeletionTarget|null>(null)
 const [addingVolume,setAddingVolume]=useState<{beforeId?:string}|null>(null),[addingStage,setAddingStage]=useState<{beforeId?:string}|null>(ui.addStage?{}:null)
 const [eventTitle,setEventTitle]=useState(''),[error,setError]=useState(''),[message,setMessage]=useState('')
 const stages=storyStages(app.project,volumeId),stage=stages.find(s=>s.id===stageId),volume=app.project.volumes.find(v=>v.id===volumeId),ids=stage?stageEventIds(app.project,stage):[]
 const loose=app.project.events.filter(e=>e.volumeId===volumeId&&!isMacro(e)&&e.existenceStatus!=='rejected'&&!stageForEvent(app.project,e))
 const run=(command:StructureCommand)=>{try{app.editStoryStructure(command);setError('');setMessage('已保存');return true}catch(e){setError(e instanceof Error?e.message:String(e));return false}}
 const chapters=useStructureReorder(app.project.volumes.map(v=>v.id),(id,beforeId)=>run({type:'placeVolume',id,beforeId}))
 const sections=useStructureReorder(stages.map(s=>s.id),(id,beforeId)=>run({type:'placeStage',id,beforeId}))
 const choose=(id:string)=>{setVolumeId(id);setStageId('');setColorScope(null);setSizeStage(null);setAddingStage(null);setError('')}
 useEffect(()=>{if(!app.project.volumes.some(v=>v.id===volumeId))choose(app.project.volumes[0]?.id??'')},[app.project.volumes,volumeId])
 useEffect(()=>{if(stageId)eventSection.current?.scrollIntoView({block:'nearest',behavior:'smooth'})},[stageId])
 useKeyboardScope(root,{dialog:true,onCancel:()=>{if(addingVolume||addingStage){setAddingVolume(null);setAddingStage(null)}else ui.close()}})
 const go=(id?:string)=>{rail.change({scope:volumeId,focusStage:id??'',focusRequest:rail.focusRequest+1});ui.close();app.setView('metro')}
 const newEvent=()=>{if(!stage||!eventTitle.trim())return;try{const sameScope=rail.scope===volumeId||rail.scope==='first'&&app.project.volumes[0]?.id===volumeId;app.setView('metro');app.addStageEvent(eventTitle.trim(),stage.id);if(!sameScope||rail.focusStage!==stage.id)rail.change({scope:volumeId,focusStage:stage.id,focusRequest:rail.focusRequest+1});ui.close()}catch(e){setError(String(e))}}
 const addChapter=(title:string)=>{const id='VOL-'+crypto.randomUUID();if(!run({type:'addVolume',id,title,beforeId:addingVolume?.beforeId}))return false;choose(id);setAddingVolume(null);return true}
 const addStage=(title:string)=>{const id='STAGE-'+crypto.randomUUID();if(!run({type:'addStage',id,volumeId,title,beforeId:addingStage?.beforeId}))return false;setStageId(id);setAddingStage(null);return true}
 const stageInput=<InlineName label="新阶段名称" onSave={addStage} onCancel={()=>setAddingStage(null)}/>
 const undo=()=>{app.undo();setError('');setMessage('已撤销')},redo=()=>{app.redo();setError('');setMessage('已重做')}
 const historyKey=(event:KeyboardEvent<HTMLDivElement>)=>{
  if(deleting||event.defaultPrevented||event.nativeEvent.isComposing||event.nativeEvent.keyCode===229||!(event.ctrlKey||event.metaKey)||event.altKey)return
  if(event.target instanceof Element&&event.target.closest('input,textarea,select,[contenteditable="true"]'))return
  const key=event.key.toLowerCase();if(key!=='z'&&key!=='y')return
  event.preventDefault();event.stopPropagation();key==='y'||event.shiftKey?redo():undo()
 }
 const afterDelete=()=>{
  const project=useAppStore.getState().project,currentRail=useRailUI.getState()
  const remaining=project.volumes.flatMap(v=>storyStages(project,v.id))
  const scope=currentRail.scope==='all'||currentRail.scope==='first'||project.volumes.some(v=>v.id===currentRail.scope)?currentRail.scope:project.volumes[0]?.id??'all'
  if(scope!==currentRail.scope||currentRail.focusStage&&!remaining.some(s=>s.id===currentRail.focusStage))currentRail.change({scope,focusStage:''})
  if(stageId&&!remaining.some(s=>s.id===stageId))setStageId('')
  if(sizeStage&&!remaining.some(s=>s.id===sizeStage))setSizeStage(null)
  setDeleting(null);setError('');setMessage('已删除，可用 Ctrl＋Z 整体撤销');root.current?.focus({preventScroll:true})
 }
 return <DismissibleBackdrop className="modal-backdrop structure-backdrop" onClose={ui.close}><div className="structure-manager" ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="篇章管理" onKeyDown={historyKey}>
  <header><div><h2>篇章管理</h2><p>点名称改名，拖动手柄排序。用加号继续往下写。</p></div><button aria-label="关闭篇章管理" onClick={ui.close}><X size={20}/></button></header>
  <div className="structure-columns">
   <section className="structure-volumes"><h3>篇章 <small>{app.project.volumes.length}</small></h3><div className="structure-list" ref={chapters.root}>
    {app.project.volumes.map(v=><div key={v.id} className="structure-stage-slot">{addingVolume?.beforeId===v.id?<div className="structure-stage-insert"><InlineName label="新篇章名称" onSave={addChapter} onCancel={()=>setAddingVolume(null)}/></div>:<button className="structure-insert-plus" aria-label={`在「${v.title}」之前添加篇章`} title="在此插入篇章" onClick={()=>setAddingVolume({beforeId:v.id})}><Plus size={13}/></button>}<div data-sort-id={v.id} className={`structure-list-row ${v.id===volumeId?'active':''} ${chapters.className(v.id)}`}><StructureGrip props={chapters.grip(v.id,v.title)}/><span className="structure-color-dot" style={{background:colors.color(v.id)}}/><button className="structure-select" aria-label={`管理篇章：${v.title}`} aria-pressed={v.id===volumeId} onClick={()=>choose(v.id)}>{v.title}</button><button className="structure-delete" aria-label={`删除篇章：${v.title}`} title="删除篇章" onClick={()=>setDeleting({type:'removeVolume',id:v.id})}><Trash2 size={15}/></button></div></div>)}
   </div>{addingVolume&&!addingVolume.beforeId?<InlineName label="新篇章名称" onSave={addChapter} onCancel={()=>setAddingVolume(null)}/>:<button className="structure-add-inline" onClick={()=>setAddingVolume({})}><Plus size={16}/>新篇章</button>}</section>
   <section className="structure-stages">{volume?<>
    <div className="structure-volume-title"><input key={volume.id+volume.title} aria-label="当前篇章名称" defaultValue={volume.title} onBlur={e=>{if(e.target.value.trim()!==volume.title&&!run({type:'renameVolume',id:volume.id,title:e.target.value}))e.target.value=volume.title}} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)e.currentTarget.blur()}}/><button className="structure-color-button" aria-expanded={colorScope===volumeId} onClick={()=>setColorScope(colorScope===volumeId?null:volumeId)}><span style={{background:colors.color(volumeId)}}/>篇章色块</button><button onClick={()=>go()}>查看地图</button></div>
    {colorScope===volumeId&&<div className="structure-color-editor"><MapBackgroundControl key={volumeId} volumeId={volumeId} title="篇章色块"/></div>}
    <div className="structure-section-heading"><h3>阶段</h3><small>悬停两行之间的 ＋ 可插入</small></div>
    <div className="structure-list" ref={sections.root}>
     {stages.map(s=><div className="structure-stage-slot" key={s.id}>
      {addingStage?.beforeId===s.id?<div className="structure-stage-insert">{stageInput}</div>:<button className="structure-insert-plus" aria-label={`在「${s.title}」之前添加阶段`} title="在此插入阶段" onClick={()=>setAddingStage({beforeId:s.id})}><Plus size={13}/></button>}
      <div data-sort-id={s.id} className={`structure-list-row ${s.id===stageId?'active':''} ${sections.className(s.id)}`}>
       <StructureGrip props={sections.grip(s.id,s.title)}/><div className="structure-stage-name"><input key={s.id+s.title} aria-label={`阶段名称：${s.title}`} defaultValue={s.title} onBlur={e=>{if(e.target.value.trim()!==s.title&&!run({type:'renameStage',id:s.id,title:e.target.value}))e.target.value=s.title}} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)e.currentTarget.blur()}}/><small>{stageEventIds(app.project,s).filter(id=>!isMacro(app.project.events.find(e=>e.id===id)!)).length} 个事件</small></div>
       <div className="structure-row-actions"><button className="structure-color-button" aria-label={`阶段颜色：${s.title}`} title="设置这个阶段的 RGB 颜色" aria-expanded={colorScope===s.id} onClick={()=>setColorScope(colorScope===s.id?null:s.id)}><span style={{background:colors.color(volumeId,s.id)}}/>颜色</button><button aria-label={`模块尺寸：${s.title}`} aria-expanded={sizeStage===s.id} onClick={()=>setSizeStage(sizeStage===s.id?null:s.id)}>大小</button><button aria-label={`管理阶段事件：${s.title}`} onClick={()=>{setStageId(s.id);setEventTitle('')}}>事件</button><button aria-label={`查看阶段：${s.title}`} onClick={()=>go(s.id)}>查看</button><button className="structure-delete" aria-label={`删除阶段：${s.title}`} title="删除阶段" onClick={()=>setDeleting({type:'removeStage',id:s.id})}><Trash2 size={15}/></button></div>
      </div>
      {sizeStage===s.id&&<div className="structure-size-editor"><ModuleSizeControl key={s.id} stageId={s.id} volumeId={volumeId}/></div>}
      {colorScope===s.id&&<div className="structure-color-editor"><MapBackgroundControl key={s.id} volumeId={volumeId} stageId={s.id} title="阶段色块"/></div>}
     </div>)}
    </div>{addingStage&&!addingStage.beforeId?stageInput:<button className="structure-add-inline" onClick={()=>setAddingStage({})}><Plus size={16}/>新阶段</button>}
    {!!loose.length&&<details className="structure-background-events"><summary>{loose.length} 个事件未分阶段 · 显示在地图背景上</summary><ul>{loose.map(e=><li key={e.id}><span>{e.title}</span><button onClick={()=>{app.select({kind:'event',id:e.id});app.setInspectorOpen(true);ui.close()}}>编辑归属</button></li>)}</ul></details>}
    {stage&&<div ref={eventSection} className="structure-events"><h3>{stage.title} · 事件</h3><div className="structure-new-event"><input aria-label="阶段内新事件名称" value={eventTitle} onChange={e=>setEventTitle(e.target.value)} placeholder="输入事件名称"/><button disabled={!eventTitle.trim()} onClick={newEvent}>＋ 事件</button></div><details><summary>移入已有事件</summary><EventPicker exclude={ids} onPick={id=>{try{app.assignEventStage(id,stage.id);setError('');setMessage('事件已移入')}catch(e){setError(String(e))}}}/></details><ul>{app.project.events.filter(e=>ids.includes(e.id)&&!isMacro(e)).map(e=><li key={e.id}><span>{e.title}</span><button onClick={()=>{app.select({kind:'event',id:e.id});app.setInspectorOpen(true);ui.close()}}>编辑</button></li>)}</ul></div>}

   </>:<button className="structure-add-inline" onClick={()=>setAddingVolume({})}><Plus size={16}/>新篇章</button>}</section>
  </div><footer>{error?<p role="alert" className="inline-error">{error}</p>:<p role="status">{message||'自动保存 · 内容修改可撤销，尺寸与配色用撤销布局'}</p>}<div className="structure-footer-actions"><button disabled={!app.past.length} aria-label="撤销篇章管理中的内容修改" title="Ctrl＋Z" onClick={undo}>撤销</button><button disabled={!app.future.length} aria-label="重做篇章管理中的内容修改" title="Ctrl＋Y" onClick={redo}>重做</button><button onClick={ui.close}>完成</button></div></footer>
 </div>{deleting&&<StructureDeleteConfirmation target={deleting} onClose={()=>setDeleting(null)} onDeleted={afterDelete}/>}</DismissibleBackdrop>
}
export function StoryStructureManager(){const visible=useStructureUI(s=>s.visible);return visible?<StructureContents/>:null}
