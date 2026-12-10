import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {useAppStore} from '../store'
import {isMacro} from '../narrative'
import './map-context-menu.css'

export interface MapContextPoint {x:number;y:number;point:{x:number;y:number}}
export function MapContextMenu({location,onCreate,onPlace,onClose}:{location:MapContextPoint;onCreate:()=>void;onPlace:(id:string)=>void;onClose:()=>void}){
 const root=useRef<HTMLDivElement>(null),project=useAppStore(state=>state.project),[mode,setMode]=useState<'menu'|'pick'>('menu'),[query,setQuery]=useState(''),[error,setError]=useState('')
 const events=project.events.filter(event=>!isMacro(event)&&event.existenceStatus!=='rejected'&&(event.existenceStatus==='candidate'||event.existenceStatus==='speculative'||event.placementStatus==='unplaced'||!event.volumeId)&&(!query.trim()||event.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())))
 useLayoutEffect(()=>{const node=root.current,parent=node?.parentElement;if(!node||!parent)return;const bounds=parent.getBoundingClientRect(),menu=node.getBoundingClientRect();node.style.left=Math.max(8,Math.min(location.x,bounds.width-menu.width-8))+'px';node.style.top=Math.max(8,Math.min(location.y,bounds.height-menu.height-8))+'px'},[location,mode])
 useEffect(()=>{const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!root.current?.contains(event.target))onClose()},key=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!event.isComposing&&event.keyCode!==229){event.preventDefault();event.stopPropagation();onClose()}};document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',key,true);return()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',key,true)}},[onClose])
 const run=(action:()=>void)=>{try{action();onClose()}catch(cause){setError(cause instanceof Error?cause.message:String(cause))}}
 return <div ref={root} role="dialog" aria-label="地图快捷菜单" className="map-context-menu" style={{left:location.x,top:location.y}} onPointerDown={event=>event.stopPropagation()} onContextMenu={event=>event.preventDefault()}>
  {mode==='menu'?<div role="menu" aria-label="地图操作"><button role="menuitem" autoFocus onClick={()=>run(onCreate)}>＋ 在此新建事件</button><button role="menuitem" onClick={()=>setMode('pick')}>↳ 放置已有待定事件</button></div>:<><div className="map-context-heading"><strong>放置已有待定事件</strong><button aria-label="返回快捷菜单" onClick={()=>{setMode('menu');setError('')}}>←</button></div><input autoFocus aria-label="搜索待放置事件" placeholder="搜索事件名称" value={query} onChange={event=>setQuery(event.target.value)}/><div className="map-context-list">{events.slice(0,60).map(event=><button key={event.id} onClick={()=>run(()=>onPlace(event.id))}><span>{event.title}</span><small>{project.volumes.find(volume=>volume.id===event.volumeId)?.title??'未定篇章'}</small></button>)}{!events.length&&<p>没有匹配的待定事件。</p>}{events.length>60&&<p>输入名称可缩小范围。</p>}</div></>}
  {error&&<p role="alert">{error}</p>}
 </div>
}
