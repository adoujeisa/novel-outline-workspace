import {memo,useRef,type CSSProperties} from 'react'
import {useStore,type Node,type NodeProps} from '@xyflow/react'
import {normalizeTopologyColor,pathPoints,type TopologyStation,type TopologyTrack} from '../topology-layout'
import {stationRingLayout,type StationRing} from '../topology-appearance'
import {topologyStationSymbols,topologyReadability,topologyCaptionRailPenalty} from '../topology-symbols'
import {moduleColorStyle} from './MapBackgroundControl'
import type {MapPress} from './useMapPress'

type Caption={left:number;top:number;width:number}
export function lowLuma(color:string){const value=normalizeTopologyColor(color);return !!value&&parseInt(value.slice(1,3),16)*.2126+parseInt(value.slice(3,5),16)*.7152+parseInt(value.slice(5,7),16)*.0722<55}
type StationData={s:TopologyStation;colors:string[];rings:StationRing[];selected:boolean;dim:boolean;dark:boolean;inModule:boolean;moduleColor?:string;badges:boolean;author:boolean;caption?:Caption;open:(id:string,connect?:boolean)=>void;hover:(id:string)=>void;press:MapPress}
export function placeCaptions(stations:TopologyStation[],tracks:TopologyTrack[],zoom:number,selected:string,showSymbols:boolean,rings:Map<string,StationRing[]>){
 const output=new Map<string,Caption>(),taken:Array<{x:number;y:number;width:number;height:number}>=[]
 if(zoom<.23)return output
 const segments=tracks.flatMap(track=>{const points=pathPoints(track.path).map(p=>({x:p.x*zoom,y:p.y*zoom}));return points.slice(1).map((b,i)=>({a:points[i],b}))})
 const radii=new Map(stations.map(s=>[s.id,stationRingLayout(s,rings.get(s.id)??[],showSymbols).radius]))
 const order=[...stations].sort((a,b)=>Number(b.id===selected)-Number(a.id===selected)||Number(b.important)-Number(a.important)||Number(b.interchange)-Number(a.interchange))
 for(const s of order){const x=s.x*zoom,y=s.y*zoom,width=topologyReadability.captionWidth,fontSize=topologyReadability.captionFontSize
  const title=s.event.title.length>18?s.event.title.slice(0,18)+'…':s.event.title,textWidth=[...title].reduce((sum,c)=>sum+fontSize*(c.charCodeAt(0)>127?1:.55),0)
  const height=Math.ceil(Math.max(1,Math.ceil(textWidth/width))*fontSize*1.4+(s.unknown?fontSize*1.2:0))+2
  const radius=radii.get(s.id)!,offset=Math.max(17,radius+7)
  const choices=[{x:x-width/2,y:y+offset},{x:x-width/2,y:y-height-offset},{x:x+offset+1,y:y-height/2},{x:x-width-offset-1,y:y-height/2},
   {x:x-width-offset,y:y-height-radius},{x:x+offset,y:y-height-radius},{x:x-width-offset,y:y+radius},{x:x+offset,y:y+radius}]
  const open=choices.filter(c=>!taken.some(b=>c.x<b.x+b.width+6&&c.x+width+6>b.x&&c.y<b.y+b.height+5&&c.y+height+5>b.y)&&!stations.some(p=>{const r=radii.get(p.id)!+3;return p.id!==s.id&&p.x*zoom>c.x-r&&p.x*zoom<c.x+width+r&&p.y*zoom>c.y-r&&p.y*zoom<c.y+height+r}))
  const box=open.map((candidate,index)=>({candidate,cost:topologyCaptionRailPenalty({...candidate,width,height},segments),index})).sort((a,b)=>a.cost-b.cost||a.index-b.index)[0]?.candidate
  if(box){taken.push({...box,width,height});output.set(s.id,{left:18+(box.x-x)/zoom,top:18+(box.y-y)/zoom,width:width/zoom})}
 }return output
}
export const Station=memo(function Station({data:d}:NodeProps<Node<StationData,'station'>>){
 const clicked=useRef(false),zoom=useStore(state=>state.transform[2]),s=d.s,small=zoom<.23,size=36,scale=Math.max(.15,zoom)
 const symbols=topologyStationSymbols(s,d.badges),{radius,marks,rings}=stationRingLayout(s,d.rings,d.badges,small&&!d.selected),r=radius/scale,hitSize=Math.max(topologyReadability.nodeHitSize,(radius+5)*2)
 const meanings=[...(s.interchange?['多个人物共同在场']:[]),...d.rings.map(ring=>ring.label+'：'+(ring.members.map(m=>m.label).join('、')||'未关联')),...symbols.map(item=>item.symbol+' '+item.label)].join('；')
 const help=[s.event.title,meanings,d.author?'按住整个圆点即可拖动；轻点打开详情。':s.event.observableOutcome??''].filter(Boolean).join('\n')
 return <div className={`network-station ${d.author?'author-draggable':''} ${d.dark?'in-dark-region':''} ${d.inModule?'in-module-region':''} ${d.dim?'network-dim':''} ${d.selected?'selected':''}`} style={d.moduleColor?moduleColorStyle(d.moduleColor):undefined} data-event-id={s.id} data-dark-ink={d.colors.some(lowLuma)} data-interchange={s.interchange} data-region={d.dark?'dark':'light'}>
  <svg width={size} height={size} style={{overflow:'visible'}} aria-hidden="true"><circle className="station-body" cx="18" cy="18" r={r} fill="var(--panel)" stroke={rings.some(ring=>ring.members.length)?'none':'#999'} strokeWidth={topologyReadability.nodeStroke/zoom}/>
   {rings.map((ring,layer)=>{const rr=ring.radius/scale,circumference=2*Math.PI*rr;return <g className="station-ring-layer" key={ring.family+layer} data-ring-family={ring.family} data-ring-empty={!ring.members.length} data-ring-radius={ring.radius}>{!!ring.members.length&&<circle cx="18" cy="18" r={rr} fill="none" stroke="var(--panel)" strokeWidth={5/scale}/>}{ring.members.map((member,i)=><circle className="station-shared-ring" key={member.id} data-ring-member={member.id} cx="18" cy="18" r={rr} fill="none" stroke={member.color} strokeWidth={topologyReadability.sharedStroke/scale} strokeDasharray={ring.members.length>1?`${circumference/ring.members.length-1/scale} ${circumference*(ring.members.length-1)/ring.members.length+1/scale}`:undefined} transform={`rotate(${i*360/ring.members.length-90} 18 18)`}/>)}</g>})}
   <g className="station-symbols" fill="var(--text)" textAnchor="middle" dominantBaseline="central" fontFamily="'Segoe UI Symbol', sans-serif" fontWeight="600">{marks.map(mark=><text key={mark.symbol} data-station-symbol={mark.symbol} data-symbol-label={mark.label} x={18+mark.x/scale} y={18+mark.y/scale} fontSize={mark.fontSize/scale}>{mark.symbol}</text>)}</g>
  </svg>
  <button className={d.author?'station-hit':'station-hit nodrag nopan'} style={{width:hitSize/zoom,height:hitSize/zoom,left:18-hitSize/zoom/2,top:18-hitSize/zoom/2,right:'auto',bottom:'auto','--station-focus-inset':`${(hitSize/2-radius-3)/zoom}px`} as CSSProperties} aria-label={s.event.title} aria-description={meanings||undefined} aria-pressed={d.selected} onPointerDown={event=>{clicked.current=false;const connect=event.ctrlKey||event.metaKey;d.press(event,()=>{clicked.current=true;d.open(s.id,connect)})}} onClick={event=>{event.stopPropagation();if(!clicked.current||event.detail===0)d.open(s.id,event.ctrlKey||event.metaKey);clicked.current=true}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();d.open(s.id,e.ctrlKey||e.metaKey)}}} onMouseEnter={()=>d.hover(s.id)} onMouseLeave={()=>d.hover('')} title={help}/>
  {d.author&&<span className="station-drag-handle" title="整颗站点都可拖动"/>}
  {d.caption&&<div className="network-caption" style={{fontSize:topologyReadability.captionFontSize/Math.max(.2,zoom),...d.caption,textAlign:'center'}}>{s.event.title.length>18?s.event.title.slice(0,18)+'…':s.event.title}{s.unknown&&<small>时间待定</small>}</div>}
 </div>
})
