import {useEffect,useRef,useState,type PointerEvent,type RefObject,type MouseEvent} from 'react'
import {flushSync} from 'react-dom'
import type {ProjectData} from '../types'
import type {TopologyGeometry,TopologyPreferences} from '../topology-layout'
import {prepareModuleResize,resizeModuleRow,resizedModule,type ModuleFrame,type ModuleHandle,type ModuleRange,type ModuleResizeContext} from '../module-layout'
import {useTopologyPreferences} from '../topology-preferences'

interface Gesture {
 id:string;handle:ModuleHandle;frame:ModuleFrame;geometry:TopologyGeometry;prefs:TopologyPreferences;project:ProjectData;zoom:number
 clientX:number;clientY:number;pointerId:number;element:SVGElement;changed:boolean;context:ModuleResizeContext|null
}
interface Preview {id:string;frames:Record<string,ModuleFrame>;geometry:TopologyGeometry;patch:Partial<TopologyPreferences>}
export function useModuleGesture({geometry,prefs,project,zoom,enabled,context,cache,onSaved}:{geometry:TopologyGeometry;prefs:TopologyPreferences;project:ProjectData;zoom:number;enabled:boolean;context:string;cache:RefObject<TopologyGeometry|null>;onSaved:(message:string)=>void}){
 const [preview,setPreview]=useState<Preview|null>(null),[selected,setSelected]=useState('')
 const active=useRef<Gesture|null>(null),raf=useRef(0),pending=useRef<number|null>(null)
 const cancel=()=>{cancelAnimationFrame(raf.current);raf.current=0;pending.current=null;const g=active.current;active.current=null;setPreview(null);if(g?.element.hasPointerCapture(g.pointerId))g.element.releasePointerCapture(g.pointerId)}
 useEffect(()=>{const escape=(e:KeyboardEvent)=>{if(active.current&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();cancel()}},blur=()=>{if(active.current)cancel()};window.addEventListener('keydown',escape,true);window.addEventListener('blur',blur);return()=>{window.removeEventListener('keydown',escape,true);window.removeEventListener('blur',blur);cancelAnimationFrame(raf.current)}},[])
 useEffect(()=>cancel(),[enabled,project.id,context])
 const calculate=(g:Gesture,x:number):Preview=>{
  g.context??=prepareModuleResize(g.project,g.geometry,g.prefs)
  return {id:g.id,...resizeModuleRow(g.context,g.id,resizedModule(g.frame,g.handle,(x-g.clientX)/g.zoom))}
 }
 const handlers=(range:ModuleRange,frame:ModuleFrame,handle:ModuleHandle)=>({
  onPointerDown:(e:PointerEvent<SVGElement>)=>{
   if(!enabled||e.button!==0)return;e.preventDefault();e.stopPropagation();e.currentTarget.focus();e.currentTarget.setPointerCapture(e.pointerId)
   active.current={id:range.id,handle,frame,geometry,prefs,project,zoom,clientX:e.clientX,clientY:e.clientY,pointerId:e.pointerId,element:e.currentTarget,changed:false,context:null};setSelected(range.id)
   setPreview({id:range.id,frames:{},geometry,patch:{annotations:prefs.annotations}})
  },
  onPointerMove:(e:PointerEvent<SVGElement>)=>{
   const g=active.current;if(!g)return;e.preventDefault();e.stopPropagation()
   if(!g.changed&&Math.abs(e.clientX-g.clientX)<4)return;g.changed=true
   pending.current=e.clientX
   if(!raf.current)raf.current=requestAnimationFrame(()=>{raf.current=0;const x=pending.current;pending.current=null;if(active.current!==g||x===null)return;const next=calculate(g,x);flushSync(()=>setPreview(next))})
  },
  onPointerUp:(e:PointerEvent<SVGElement>)=>{
   const g=active.current;if(!g)return;e.preventDefault();e.stopPropagation();cancelAnimationFrame(raf.current);raf.current=0
   if(g.changed){const value=calculate(g,e.clientX);cache.current=value.geometry;useTopologyPreferences.getState().commit(g.project.id,value.patch);onSaved(`模块宽度已保存：${Math.round(value.frames[g.id].width)}。相邻模块保持间距，高度自动对齐。`)}
   cancel()
  },
  onPointerCancel:cancel,onLostPointerCapture:()=>{if(active.current)cancel()},
  onClick:(e:MouseEvent<SVGElement>)=>e.stopPropagation(),
 })
 return {geometry:preview?.geometry??geometry,annotations:preview?.patch.annotations??prefs.annotations,preview,selected,active:!!preview,handlers,cancel,deselect:()=>setSelected('')}
}
