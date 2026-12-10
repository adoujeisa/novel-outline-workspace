/** Close only after a completed left click outside; moving the pointer cancels it. */
export function watchOutsideClick(outside:(target:EventTarget|null)=>boolean,onClose:()=>void){
 let press:{x:number;y:number}|null=null
 const down=(event:PointerEvent)=>{press=event.button===0&&outside(event.target)?{x:event.clientX,y:event.clientY}:null}
 const move=(event:PointerEvent)=>{if(press&&Math.hypot(event.clientX-press.x,event.clientY-press.y)>6)press=null}
 const cancel=()=>{press=null}
 const click=(event:MouseEvent)=>{const start=press;press=null;if(start&&event.button===0&&outside(event.target)&&Math.hypot(event.clientX-start.x,event.clientY-start.y)<=6){event.preventDefault();event.stopPropagation();onClose()}}
 document.addEventListener('pointerdown',down,true);document.addEventListener('pointermove',move,true);document.addEventListener('pointercancel',cancel,true);document.addEventListener('click',click,true)
 return()=>{document.removeEventListener('pointerdown',down,true);document.removeEventListener('pointermove',move,true);document.removeEventListener('pointercancel',cancel,true);document.removeEventListener('click',click,true)}
}
