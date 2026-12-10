import {useRef} from 'react'
import type {Node} from '@xyflow/react'

function sameValue(a:unknown,b:unknown):boolean{
 return a===b||Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((value,i)=>value===b[i])
}
/** React Flow receives the same object for every unchanged station. */
export function useStableMapNodes(nodes:Node[],draggingId=''){
 const previous=useRef(new Map<string,Node>())
 const next=new Map<string,Node>()
 const result=nodes.map(input=>{
  const node={...input,dragging:input.id===draggingId}
  const old=previous.current.get(node.id)
  const equal=old&&old.type===node.type&&old.position.x===node.position.x&&old.position.y===node.position.y&&old.dragging===node.dragging&&old.draggable===node.draggable&&old.dragHandle===node.dragHandle&&old.zIndex===node.zIndex&&Object.keys(node.data).length===Object.keys(old.data).length&&Object.entries(node.data).every(([key,value])=>sameValue(value,old.data[key]))
  const value=equal?old:node;next.set(node.id,value);return value
 })
 previous.current=next
 return result
}
