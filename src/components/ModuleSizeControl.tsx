import {useEffect,useState} from 'react'
import {useAppStore} from '../store'
import {useTopologyPreferences} from '../topology-preferences'
import {defaultTopologyPreferences} from '../topology-layout'
import {fitModuleFrame,moduleFrame,moduleLimits,prepareModuleResize,resizeModuleRow,type ModuleFrame} from '../module-layout'
import {useTopologyModel} from './useTopologyModel'
import './module-controls.css'

export function ModuleSizeControl({stageId,volumeId}:{stageId:string;volumeId:string}){
 const project=useAppStore(s=>s.project),layout=useTopologyPreferences(),prefs=layout.entries[project.id]?.current??defaultTopologyPreferences()
 const geometry=useTopologyModel(project,project.events,prefs,{scope:'all',order:'story',perspective:'author',coreOnly:false,relationship:false,artifactId:'',legacyRelations:true})
 const range=geometry.ranges.find(r=>r.id===stageId&&r.volumeId===volumeId),frame=range?moduleFrame(range,geometry,prefs):null
 const [width,setWidth]=useState(frame?String(Math.round(frame.width)):''),[error,setError]=useState(''),[message,setMessage]=useState('')
 useEffect(()=>{if(frame)setWidth(String(Math.round(frame.width)))},[frame?.width])
 if(!range||!frame)return <p>这个模块暂时未显示在地图上。</p>
 const commit=(target:ModuleFrame,message:string)=>{const context=prepareModuleResize(project,geometry,prefs);layout.commit(project.id,resizeModuleRow(context,stageId,target).patch);setError('');setMessage(message)}
 const apply=()=>{
  const w=Number(width)
  if(!width.trim()||!Number.isInteger(w)||w<moduleLimits.minWidth||w>moduleLimits.maxSize){setError(`宽度范围为 ${moduleLimits.minWidth}～${moduleLimits.maxSize}。`);return}
  commit({...frame,width:w},'宽度已保存，相邻模块已保持间距')
 }
 const fit=()=>{
  const context=prepareModuleResize(project,geometry,prefs),points=context.members.get(stageId)??new Map(),annotations=[...points.keys()].flatMap(id=>prefs.annotations[id]?[prefs.annotations[id]]:[])
  const fitted=fitModuleFrame(frame,[...points.values()],annotations)
  layout.commit(project.id,resizeModuleRow(context,stageId,{...frame,x:fitted.x,width:fitted.width}).patch);setError('');setMessage(points.size?'已按内容调整宽度，相邻模块已让位':'空模块已收紧，相邻模块已跟随')
 }
 const reset=()=>commit({...frame,width:Math.max(moduleLimits.minWidth,range.width-25)},'已恢复默认宽度，相邻模块已跟随')
 return <section className="module-size-control" aria-label={`模块大小：${range.title}`}><strong>模块大小</strong><p>左右边缘都能拖动；相邻模块及内部节点一起移动，保持固定间距。</p>
  <div className="module-dimensions"><label>宽度<input aria-label="模块宽度" type="number" min={moduleLimits.minWidth} max={moduleLimits.maxSize} step="1" value={width} onChange={e=>setWidth(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();apply()}}}/></label><button onClick={apply}>应用宽度</button></div>
  <p className="module-auto-height">高度自动对齐 · 全部模块共用上下边界</p>
  <div className="module-size-actions"><button onClick={fit}>宽度适应内容</button><button onClick={reset}>恢复默认宽度</button><button disabled={!layout.past[project.id]?.length} onClick={()=>{layout.undo(project.id);setMessage('已撤销整次模块调整')}}>撤销布局</button><button disabled={!layout.future[project.id]?.length} onClick={()=>{layout.redo(project.id);setMessage('已重做整次模块调整')}}>重做布局</button></div>
  {error?<small role="alert">{error}</small>:message?<small role="status">{message}</small>:<small>边缘碰到节点时，节点向内避让并保留章节归属。直接拖节点到另一模块才会改归属。</small>}
 </section>
}
