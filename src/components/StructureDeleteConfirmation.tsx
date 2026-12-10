import {useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {useAppStore} from '../store'
import {structureDeletion,type StructureDeletionTarget} from '../story-structure'
import {isMacro} from '../narrative'
import {useKeyboardScope} from './useKeyboardScope'
import './keyboard-shortcuts.css'

export function StructureDeleteConfirmation({target,onClose,onDeleted}:{target:StructureDeletionTarget;onClose:()=>void;onDeleted:()=>void}){
 const project=useAppStore(state=>state.project),root=useRef<HTMLDivElement>(null),[error,setError]=useState('')
 const kind=target.type==='removeVolume'?'篇章':'阶段'
 let plan:ReturnType<typeof structureDeletion>|null=null
 try{plan=structureDeletion(project,target)}catch{/* Removed by another edit while the dialog was open. */}
 const confirm=()=>{
  try{
   const before=useAppStore.getState().project
   useAppStore.getState().editStoryStructure({...target,deleteContents:true})
   if(useAppStore.getState().project===before)throw Error('当前修改暂时无法保存，请检查页面的保存状态后重试。')
   onDeleted()
  }
  catch(e){setError(e instanceof Error?e.message:String(e))}
 }
 useKeyboardScope(root,{dialog:true,onConfirm:confirm,onCancel:onClose})
 const ids=new Set(plan?.eventIds),scenes=project.events.filter(e=>ids.has(e.id)&&!isMacro(e))
 return createPortal(<div className="keyboard-confirm-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <div ref={root} className="keyboard-confirm" role="alertdialog" aria-modal="true" aria-labelledby="structure-delete-title" aria-describedby="structure-delete-description" tabIndex={-1}>
   <h3 id="structure-delete-title">删除这个{kind}？</h3>
   {plan?<>
    <p className="keyboard-confirm-name">{plan.title}</p>
    <p id="structure-delete-description">{target.type==='removeVolume'?`篇章及其中的 ${plan.stageCount} 个阶段、${plan.eventCount} 个事件将一起删除。`:`阶段及其中的 ${plan.eventCount} 个事件将一起删除。`}相关连线也会删除，人物等设定卡保留。可用 Ctrl＋Z 整体撤销。</p>
    {!!scenes.length&&<ul className="structure-delete-preview">{scenes.slice(0,4).map(e=><li key={e.id}>{e.title}</li>)}{scenes.length>4&&<li>另有 {scenes.length-4} 个事件</li>}</ul>}
   </>:<p id="structure-delete-description">这个{kind}已不存在，请关闭后重新选择。</p>}
   {error&&<p role="alert">{error}</p>}
   <footer><button onClick={onClose}>取消 <kbd>Esc</kbd></button><button className="danger-button" disabled={!plan} onClick={confirm}>确认删除{kind}</button></footer>
  </div>
 </div>,document.body)
}
