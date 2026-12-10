import {useRef,useState,type KeyboardEvent,type PointerEvent} from 'react'
import {Check,GripVertical,X} from 'lucide-react'

export function InlineName({label,initial='',onSave,onCancel}:{label:string;initial?:string;onSave:(name:string)=>boolean;onCancel:()=>void}){
 const [name,setName]=useState(initial),saved=useRef(false)
 const save=()=>{if(saved.current)return;if(!name.trim()){onCancel();return}if(onSave(name.trim()))saved.current=true}
 return <div className="structure-inline-name" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))save()}}>
  <input aria-label={label} placeholder={label} autoFocus value={name} onFocus={e=>e.target.select()} onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229)return;if(e.key==='Enter'){e.preventDefault();e.stopPropagation();save()}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();saved.current=true;onCancel()}}}/>
  <button aria-label="确认名称" title="确认 · Enter" onPointerDown={e=>e.preventDefault()} onClick={save}><Check size={15}/></button>
  <button aria-label="取消命名" title="取消 · Esc" onPointerDown={e=>e.preventDefault()} onClick={()=>{saved.current=true;onCancel()}}><X size={15}/></button>
 </div>
}

/** Only the grip starts a drag. The project changes once, on release. */
export function useStructureReorder(ids:string[],onPlace:(id:string,beforeId?:string)=>void,axis:'x'|'y'='y'){
 const root=useRef<HTMLDivElement>(null),gesture=useRef<{id:string;x:number;y:number;active:boolean;target?:string;after?:boolean}|null>(null)
 const [dragging,setDragging]=useState(''),[drop,setDrop]=useState<{id:string;after:boolean}|null>(null)
 const cancel=()=>{gesture.current=null;setDragging('');setDrop(null)}
 const before=(id:string,target:string,after:boolean)=>{const remaining=ids.filter(item=>item!==id),index=remaining.indexOf(target);return after?remaining[index+1]:target}
 const grip=(id:string,label:string)=>({
  'aria-label':`拖动排序：${label}`,title:'拖动排序；也可按 Alt＋方向键',
  onPointerDown:(e:PointerEvent<HTMLButtonElement>)=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();e.currentTarget.focus({preventScroll:true});e.currentTarget.setPointerCapture(e.pointerId);gesture.current={id,x:e.clientX,y:e.clientY,active:false}},
  onPointerMove:(e:PointerEvent<HTMLButtonElement>)=>{const g=gesture.current;if(!g)return;if(!g.active&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<5)return;g.active=true;setDragging(g.id);const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-sort-id]');if(!hit||!root.current?.contains(hit)||hit.dataset.sortId===g.id){g.target=undefined;setDrop(null);return;}const rect=hit.getBoundingClientRect(),after=axis==='x'?e.clientX>(rect.left+rect.right)/2:e.clientY>(rect.top+rect.bottom)/2;g.target=hit.dataset.sortId;g.after=after;setDrop({id:g.target!,after});const bounds=root.current.getBoundingClientRect();if(axis==='x'){if(e.clientX>bounds.right-28)root.current.scrollBy({left:24});else if(e.clientX<bounds.left+28)root.current.scrollBy({left:-24})}},
  onPointerUp:(e:PointerEvent<HTMLButtonElement>)=>{const g=gesture.current;try{if(g?.active&&g.target)onPlace(g.id,before(g.id,g.target,!!g.after))}finally{cancel();if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)}},
  onPointerCancel:cancel,onLostPointerCapture:cancel,
  onKeyDown:(e:KeyboardEvent<HTMLButtonElement>)=>{if(e.key==='Escape'){e.preventDefault();cancel();return}if(!e.altKey)return;const delta=['ArrowLeft','ArrowUp'].includes(e.key)?-1:['ArrowRight','ArrowDown'].includes(e.key)?1:0,at=ids.indexOf(id),next=at+delta;if(!delta||next<0||next>=ids.length)return;e.preventDefault();e.stopPropagation();onPlace(id,delta<0?ids[next]:ids[next+1])},
 })
 const className=(id:string)=>[id===dragging?'is-dragging':'',drop?.id===id?(drop.after?'drop-after':'drop-before'):''].filter(Boolean).join(' ')
 return {root,grip,className}
}
export function StructureGrip({props}:{props:ReturnType<ReturnType<typeof useStructureReorder>['grip']>}){return <button className="structure-grip" {...props}><GripVertical size={15}/></button>}
