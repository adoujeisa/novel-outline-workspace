import {useRef,type ReactNode} from 'react'

/** Close on a completed background click, never on a drag that started in a panel. */
export function DismissibleBackdrop({className,onClose,children}:{className:string;onClose:()=>void;children:ReactNode}){
 const press=useRef<{x:number;y:number}|null>(null)
 return <div className={className}
  onPointerDownCapture={event=>{press.current=event.target===event.currentTarget&&event.button===0?{x:event.clientX,y:event.clientY}:null}}
  onPointerDown={event=>event.stopPropagation()}
  onPointerMoveCapture={event=>{if(press.current&&Math.hypot(event.clientX-press.current.x,event.clientY-press.current.y)>6)press.current=null}}
  onPointerUp={event=>event.stopPropagation()}
  onPointerCancel={()=>{press.current=null}}
  onClick={event=>{
   const start=press.current;press.current=null;event.stopPropagation()
   if(event.target===event.currentTarget&&event.button===0&&start&&Math.hypot(event.clientX-start.x,event.clientY-start.y)<=6)onClose()
  }}
  onDoubleClick={event=>event.stopPropagation()}
  onWheel={event=>event.stopPropagation()}
 >{children}</div>
}
