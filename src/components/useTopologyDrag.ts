import {useCallback,useEffect,useMemo,useRef,useState,type RefObject} from 'react'
import {flushSync} from 'react-dom'
import type {TopologyGeometry} from '../topology-layout'
import {moveTopologyNode} from '../topology-model'
import {latestFrame} from '../latest-frame'

export type DragPosition={id:string;x:number;y:number}
const center=(drag:DragPosition)=>({x:drag.x+(drag.id.startsWith('dark:')?10:18),y:drag.y+(drag.id.startsWith('dark:')?10:18)})

const same=(a:DragPosition|null,b:DragPosition)=>a?.id===b.id&&a.x===b.x&&a.y===b.y

/** Node and rails are published together before paint. Full routing runs after the drop. */
export function useTopologyDrag(geometry:TopologyGeometry,cache:RefObject<TopologyGeometry|null>){
 const base=useRef(geometry);base.current=geometry
 const current=useRef(geometry),active=useRef<DragPosition|null>(null),start=useRef<DragPosition|null>(null),painted=useRef<DragPosition|null>(null)
 const [state,setState]=useState<{drag:DragPosition;geometry:TopologyGeometry}|null>(null)
 const frames=useMemo(()=>latestFrame<DragPosition>(next=>{
  if(!active.current||same(painted.current,next))return
  // Keep the existing preview router and lane order; don't replace it with a
  // second asynchronous solution while the pointer is still held down.
  current.current=moveTopologyNode(current.current,next.id,center(next),{stable:true,preview:true})
  painted.current=next
  // React Flow updates its node store in an effect. Flush that effect with our
  // SVG update so a frame cannot show new rails with the previous node position.
  flushSync(()=>setState({drag:next,geometry:current.current}))
 },requestAnimationFrame,cancelAnimationFrame),[])
 useEffect(()=>()=>frames.cancel(),[frames])
 const update=useCallback((drag:DragPosition)=>{
  if(!active.current){start.current=drag;painted.current=null;current.current=base.current}
  active.current=drag;frames.push(drag)
 },[frames])
 const finish=useCallback((drag:DragPosition)=>{
  const moved=!!start.current&&Math.hypot(drag.x-start.current.x,drag.y-start.current.y)>.01
  frames.cancel()
  cache.current=same(painted.current,drag)?current.current:moveTopologyNode(current.current,drag.id,center(drag),{stable:true,preview:true})
  active.current=null;start.current=null;painted.current=null;setState(null)
  return moved
 },[cache,frames])
 return {drag:state?.drag??null,geometry:state?.geometry??geometry,update,finish,active}
}
