import type {TopologyStation,TopologyTrack} from './topology-layout.ts'
import {metroLaneGap} from './metro-routing.ts'

/** One legend for the current metro view, its tooltips and its in-circle marks. */
export const topologySymbolLegend=[
 {symbol:'★',label:'剧情高潮'},
 {symbol:'⊙',label:'卷终关键节点'},
 {symbol:'▲',label:'能力变化'},
 {symbol:'◇',label:'身份／自我认知变化'},
 {symbol:'?',label:'获得信息'},
 {symbol:'⇄',label:'阵营／人物关系变化'},
 {symbol:'✕',label:'死亡／重大失去'},
 {symbol:'▣',label:'器物获得／转移'},
] as const
export interface TopologySymbol {symbol:string;label:string}
type SymbolSource=Pick<TopologyStation,'event'|'badges'|'death'>

/** Screen-pixel sizing stays independent of saved node positions and rail paths. */
export const topologyReadability={
 nodeScale:1.3,nodeStroke:2.8,sharedStroke:3.2,nodeHitSize:40,
 lineWidth:6,plotLineWidth:7,selectedLineWidth:8,lineCasing:8.5,selectedLineCasing:10.5,
 lineHitSize:18,
 captionFontSize:14,captionWidth:132,
} as const

/** Match the router's actual shared anchors, not merely coincident positions. */
export function topologySharedTrackIds(tracks:readonly Pick<TopologyTrack,'id'|'from'|'to'|'layer'|'projected'>[]){
 const groups=new Map<string,string[]>()
 for(const track of tracks){
  if(track.projected)continue
  const key=JSON.stringify([track.layer??'light',...[track.from,track.to].sort()]),ids=groups.get(key)??[]
  ids.push(track.id);groups.set(key,ids)
 }
 return new Set([...groups.values()].filter(ids=>ids.length>1).flat())
}

/** Keep colored neighbors and their click targets separate when zoomed out. */
export function topologyTrackSizing(zoom:number,plot=false,selected=false,shared=false){
 const stroke=selected?topologyReadability.selectedLineWidth:plot?topologyReadability.plotLineWidth:topologyReadability.lineWidth
 const casing=selected?topologyReadability.selectedLineCasing:topologyReadability.lineCasing
 if(!shared)return {stroke,casing,hit:topologyReadability.lineHitSize}
 const pitch=metroLaneGap*Math.max(.001,zoom)
 return {stroke:Math.min(stroke,pitch*(selected?.88:.78)),casing:Math.min(casing,pitch*.96),hit:Math.min(topologyReadability.lineHitSize,pitch*.98)}
}

type CaptionSegment={a:{x:number;y:number};b:{x:number;y:number}}
/** Length of rails covered by a label, in screen pixels. Prefer open space without
 * moving any station or rerouting a story connection just to make text fit. */
export function topologyCaptionRailPenalty(box:{x:number;y:number;width:number;height:number},segments:readonly CaptionSegment[]){
 const minX=box.x-3,maxX=box.x+box.width+3,minY=box.y-3,maxY=box.y+box.height+3
 let covered=0
 for(const {a,b}of segments){
  if(Math.max(a.x,b.x)<minX||Math.min(a.x,b.x)>maxX||Math.max(a.y,b.y)<minY||Math.min(a.y,b.y)>maxY)continue
  let enter=0,leave=1,intersects=true
  for(const [start,delta,min,max]of [[a.x,b.x-a.x,minX,maxX],[a.y,b.y-a.y,minY,maxY]]){
   if(Math.abs(delta)<.0001){if(start<min||start>max){intersects=false;break}continue}
   const first=(min-start)/delta,last=(max-start)/delta
   enter=Math.max(enter,Math.min(first,last));leave=Math.min(leave,Math.max(first,last))
   if(enter>leave){intersects=false;break}
  }
  if(intersects)covered+=(leave-enter)*Math.hypot(b.x-a.x,b.y-a.y)
 }
 return covered
}

/** Display only recorded metadata. Never infer a death from a title or a route color. */
export function topologyStationSymbols(station:SymbolSource,visible=true):TopologySymbol[]{
 if(!visible)return []
 const recorded=new Set<string>(),custom=new Map<string,TopologySymbol>()
 if(station.event.intensity==='climax')recorded.add('★')
 if(station.event.structuralRoles.includes('volumeEnding'))recorded.add('⊙')
 for(const badge of station.badges){
  const raw=badge.trim();if(!raw)continue
  // Read older labeled badges without rewriting the author's saved values.
  const prefix=raw.split(/\s+/)[0],symbol=prefix==='◆'&&/身份/.test(raw)?'◇':prefix==='◇'&&/器物/.test(raw)?'▣':prefix
  if(topologySymbolLegend.some(item=>item.symbol===symbol))recorded.add(symbol)
  else custom.set(raw,{symbol:raw,label:raw})
 }
 if(station.death)recorded.add('✕')
 return [...topologySymbolLegend.filter(item=>recorded.has(item.symbol)),...custom.values()]
}

/** Screen-pixel layout; only the circle size changes, never its stored center.
 * At overview scale, hide tiny glyphs instead of putting them outside the circle. */
export function topologySymbolLayout(symbols:readonly TopologySymbol[],interchange=false,overview=false){
 if(overview||!symbols.length)return {radius:overview?(interchange?9:6):(interchange?12:9),marks:[] as Array<TopologySymbol&{x:number;y:number;fontSize:number}>}
 const count=symbols.length,columns=count<=4?Math.min(2,count):Math.ceil(Math.sqrt(count)),rows=Math.ceil(count/columns)
 const size=topologyReadability.nodeScale,fontSize=(count===1?11:count<=4?9:8.5)*size,cell=count<=4?10:9,step=cell*size
 const radius=(count===1?10:count===2?12:count<=4?15:count<=6?18:Math.max(21,Math.hypot(columns*cell/2,rows*cell/2)+2))*size
 const marks=symbols.map((symbol,index)=>{
  const row=Math.floor(index/columns),inRow=Math.min(columns,count-row*columns),column=index%columns
  // Center the final partial row too. Custom text is retained and fitted, not discarded.
  return {...symbol,x:(column-(inRow-1)/2)*step,y:(row-(rows-1)/2)*step,fontSize:Math.min(fontSize,(count===1?11:9)*size/Math.max(1,[...symbol.symbol].length))}
 })
 return {radius,marks}
}
