import {useEffect,useRef,useState,type KeyboardEvent,type MouseEvent,type PointerEvent} from 'react'
import {flushSync} from 'react-dom'
import {resizeDarkArea,type DarkAreaBounds,type DarkAreaEdge,type DarkAreaFrame} from '../dark-area-frame'

type Gesture={edge:DarkAreaEdge;frame:DarkAreaFrame;bounds:DarkAreaBounds;x:number;y:number;zoom:number;pointerId:number;element:SVGElement;changed:boolean}

/** Same pointer capture and frame-synchronised preview as chapter edges. */
export function useDarkAreaEdges(frame:DarkAreaFrame,bounds:DarkAreaBounds,zoom:number,enabled:boolean,context:string,onSave:(value:DarkAreaFrame)=>void){
 const [preview,setPreview]=useState<DarkAreaFrame|null>(null),active=useRef<Gesture|null>(null),raf=useRef(0),pending=useRef<{x:number;y:number}|null>(null)
 const cancel=()=>{cancelAnimationFrame(raf.current);raf.current=0;pending.current=null;const g=active.current;active.current=null;setPreview(null);if(g?.element.hasPointerCapture(g.pointerId))g.element.releasePointerCapture(g.pointerId)}
 useEffect(()=>{const escape=(event:globalThis.KeyboardEvent)=>{if(active.current&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();cancel()}},blur=()=>{if(active.current)cancel()};window.addEventListener('keydown',escape,true);window.addEventListener('blur',blur);return()=>{window.removeEventListener('keydown',escape,true);window.removeEventListener('blur',blur);cancelAnimationFrame(raf.current)}},[])
 useEffect(()=>cancel(),[enabled,context])
 const calculate=(g:Gesture,x:number,y:number)=>resizeDarkArea(g.frame,g.edge,(x-g.x)/g.zoom,(y-g.y)/g.zoom,g.bounds)
 const handlers=(edge:DarkAreaEdge)=>({
  onPointerDown:(event:PointerEvent<SVGElement>)=>{if(!enabled||event.button!==0)return;event.preventDefault();event.stopPropagation();event.currentTarget.focus();event.currentTarget.setPointerCapture(event.pointerId);active.current={edge,frame,bounds,x:event.clientX,y:event.clientY,zoom,pointerId:event.pointerId,element:event.currentTarget,changed:false}},
  onPointerMove:(event:PointerEvent<SVGElement>)=>{const g=active.current;if(!g)return;event.preventDefault();event.stopPropagation();if(!g.changed&&Math.hypot(event.clientX-g.x,event.clientY-g.y)<4)return;g.changed=true;pending.current={x:event.clientX,y:event.clientY};if(!raf.current)raf.current=requestAnimationFrame(()=>{raf.current=0;const p=pending.current;pending.current=null;if(active.current!==g||!p)return;flushSync(()=>setPreview(calculate(g,p.x,p.y)))})},
  onPointerUp:(event:PointerEvent<SVGElement>)=>{const g=active.current;if(!g)return;event.preventDefault();event.stopPropagation();cancelAnimationFrame(raf.current);raf.current=0;if(g.changed)onSave(calculate(g,event.clientX,event.clientY));cancel()},
  onPointerCancel:cancel,onLostPointerCapture:()=>{if(active.current)cancel()},onClick:(event:MouseEvent<SVGElement>)=>event.stopPropagation(),
  onKeyDown:(event:KeyboardEvent<SVGElement>)=>{const step=event.shiftKey?50:10,dx=event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0,dy=event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0;if((edge==='bottom'?!dy:!dx))return;event.preventDefault();event.stopPropagation();onSave(resizeDarkArea(frame,edge,dx,dy,bounds))},
 })
 return {frame:preview??frame,active:!!preview,handlers}
}

export function DarkAreaControls({frame,zoom,active,handlers}:{frame:DarkAreaFrame;zoom:number;active:boolean;handlers:ReturnType<typeof useDarkAreaEdges>['handlers']}){
 const scale=Math.max(.25,zoom),hit=10/scale,{x,y,width,height}=frame
 return <g className={`module-controls dark-area-controls ${active?'is-active':''}`}>
  <rect className="module-control-outline" x={x} y={y} width={width} height={height} rx="10"/>
  {(['left','right'] as const).map(edge=>{const edgeX=edge==='left'?x:x+width,hitX=edgeX+(edge==='left'?hit/2:-hit/2);return <g key={edge}><line className="module-edge width" role="slider" tabIndex={0} aria-label={`调整暗线区${edge==='left'?'左':'右'}边缘`} aria-valuemin={-1e7} aria-valuemax={2e7} aria-valuenow={Math.round(edgeX)} aria-valuetext={`宽 ${Math.round(width)}`} x1={hitX} y1={y+8/scale} x2={hitX} y2={y+height-8/scale} strokeWidth={hit} {...handlers(edge)}><title>拖动{edge==='left'?'左':'右'}边缘调整宽度</title></line><line className="module-edge-hint" x1={edgeX} y1={y+Math.min(height/2,75/scale)} x2={edgeX} y2={y+Math.min(height/2,75/scale)+22/scale}/></g>})}
  <line className="module-edge dark-bottom-edge" role="slider" tabIndex={0} aria-label="调整暗线区下边缘" aria-valuemin={0} aria-valuemax={2e6} aria-valuenow={Math.round(y+height)} aria-valuetext={`高 ${Math.round(height)}`} x1={x+8/scale} y1={y+height-hit/2} x2={x+width-8/scale} y2={y+height-hit/2} strokeWidth={hit} {...handlers('bottom')}><title>拖动下边缘调整高度</title></line>
  <line className="module-edge-hint" x1={x+width/2-11/scale} y1={y+height} x2={x+width/2+11/scale} y2={y+height}/>
 </g>
}
