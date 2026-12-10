import type {KeyboardEvent} from 'react'
import {useStructureUI} from '../structure-ui'
import {moduleColorStyle} from './MapBackgroundControl'
import type {ModuleFrame,ModuleRange} from '../module-layout'
import type {useModuleGesture} from './useModuleGesture'
import './module-controls.css'

export function ModuleControls({range,frame,zoom,color,active,enabled,onCollapse,handlers}:{range:ModuleRange;frame:ModuleFrame;zoom:number;color:string;active:boolean;enabled:boolean;onCollapse:()=>void;handlers:ReturnType<typeof useModuleGesture>['handlers']}){
 const scale=Math.max(.25,zoom),font=12/scale,hit=10/scale,{x,y,width,height}=frame
 const manage=()=>useStructureUI.getState().open(range.volumeId,range.id)
 const key=(action:()=>void)=>(e:KeyboardEvent<SVGElement>)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();action()}}
 const showSize=width*scale>=170,titleX=x+30/scale,titleWidth=Math.max(30/scale,width-(showSize?88:42)/scale),titleY=y+Math.max(32,22/scale),maxChars=Math.max(2,Math.floor(titleWidth/font)-4),title=range.title.length>maxChars?range.title.slice(0,maxChars)+'…':range.title
 return <g className={`module-controls ${active?'is-active':''}`} data-module-controls={range.id} style={moduleColorStyle(color)}>
  <text className="module-collapse" x={x+12/scale} y={titleY} fontSize={font} role={enabled?'button':undefined} tabIndex={enabled?0:undefined} aria-label={`${range.collapsed?'展开':'折叠'}模块：${range.title}`} onClick={e=>{e.stopPropagation();if(enabled)onCollapse()}} onKeyDown={enabled?key(onCollapse):undefined} style={!enabled?{pointerEvents:'none'}:undefined}>{range.collapsed?'▸':'▾'}</text>
  <g className={enabled?'module-grip':''} role={enabled?'button':undefined} tabIndex={enabled?0:undefined} aria-label={`移动模块：${range.title}`} {...(enabled?handlers(range,frame,'move'):{})} onDoubleClick={e=>{e.stopPropagation();if(enabled)manage()}} onKeyDown={enabled?key(manage):undefined}>
   <title>{range.title}{enabled?' · 拖标题左右移动，或拖左右边缘调整宽度。节点保留章节归属，邻接模块自动让位。':''}</title>
   <rect x={titleX} y={titleY-font-5/scale} width={titleWidth} height={font+14/scale} fill="transparent"/>
   <text x={titleX} y={titleY} fontSize={font} fill="var(--module-muted)">{title} · {range.count}</text>
  </g>
  {enabled&&<>
   <rect className="module-control-outline" x={x} y={y} width={width} height={height} rx="10"/>
   {showSize&&<text className="module-edit" role="button" tabIndex={0} aria-label={`设置模块大小：${range.title}`} x={x+width-42/scale} y={titleY} fontSize={11/scale} onClick={e=>{e.stopPropagation();manage()}} onKeyDown={key(manage)}>大小</text>}
   {(['left','right'] as const).map(side=>{const edgeX=side==='left'?x:x+width,hitX=edgeX+(side==='left'?hit/2:-hit/2);return <g key={side}>
    <line className="module-edge width" role="button" tabIndex={0} aria-label={`调整模块${side==='left'?'左':'右'}边缘：${range.title}`} x1={hitX} y1={y+8/scale} x2={hitX} y2={y+height-8/scale} strokeWidth={hit} {...handlers(range,frame,side)} onKeyDown={key(manage)}><title>拖动{side==='left'?'左':'右'}边缘，相邻模块保持间距</title></line>
    <line className="module-edge-hint" x1={edgeX} y1={y+Math.min(height/2,75/scale)} x2={edgeX} y2={y+Math.min(height/2,75/scale)+22/scale}/>
   </g>})}
   {active&&<text className="module-gesture-label" x={x+width-9/scale} y={titleY+25/scale} fontSize={11/scale} textAnchor="end">宽 {Math.round(width)} · 高度自动</text>}
  </>}
 </g>
}
