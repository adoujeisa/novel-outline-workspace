import {useCallback,useEffect,useRef,type PointerEvent as ReactPointerEvent} from 'react'

export type MapPress=(event:ReactPointerEvent,action:()=>void)=>void

/** ReactFlow owns dragging; pointer capture distinguishes a click before d3 suppresses it. */
export function useMapPress():MapPress {
  const pressed=useRef<{id:number;x:number;y:number;moved:boolean;source:Element;action:()=>void}|null>(null)
  const completed=useRef<{time:number;x:number;y:number}|null>(null)
  useEffect(()=>{
    const move=(event:PointerEvent)=>{const start=pressed.current;if(start&&start.id===event.pointerId&&Math.hypot(event.clientX-start.x,event.clientY-start.y)>4)start.moved=true}
    const release=(event:PointerEvent)=>{const start=pressed.current;if(!start||start.id!==event.pointerId)return;pressed.current=null;if(!start.moved&&Math.hypot(event.clientX-start.x,event.clientY-start.y)<=4){
      // Saving a blurred field can move the node before pointerup. Its click must
      // still select that node, instead of falling through to the empty canvas.
      if(event.target instanceof Node&&!start.source.contains(event.target))completed.current={time:event.timeStamp,x:event.clientX,y:event.clientY}
      start.action()
    }}
    const click=(event:MouseEvent)=>{const previous=completed.current;completed.current=null;if(previous&&event.timeStamp-previous.time<250&&Math.hypot(event.clientX-previous.x,event.clientY-previous.y)<=4)event.stopPropagation()}
    const cancel=()=>{pressed.current=null}
    window.addEventListener('pointermove',move,true);window.addEventListener('pointerup',release,true);window.addEventListener('pointercancel',cancel,true);window.addEventListener('click',click,true)
    return()=>{window.removeEventListener('pointermove',move,true);window.removeEventListener('pointerup',release,true);window.removeEventListener('pointercancel',cancel,true);window.removeEventListener('click',click,true)}
  },[])
  return useCallback((event,action)=>{if(event.button===0)pressed.current={id:event.pointerId,x:event.clientX,y:event.clientY,moved:false,source:event.currentTarget,action}},[])
}
