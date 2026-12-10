import type {ProjectData} from './types.ts'
import {presenceFor} from './narrative.ts'
import {topologyColor,type TopologyRoute,type TopologyStation,type TopologyTrack} from './topology-layout.ts'
import {topologyStationSymbols,topologySymbolLayout} from './topology-symbols.ts'

export interface StationRing {family:'character'|'story'|'clue';label:string;members:Array<{id:string;label:string;color:string}>}
export function stationRings(project:ProjectData,station:TopologyStation,routes:TopologyRoute[]):StationRing[]{
 const present=new Set(presenceFor(station.event).filter(p=>p.mode==='physical').map(p=>p.entityId))
 const characters=project.entities.filter(e=>e.type==='Character'&&present.has(e.id)).map(e=>({id:e.id,label:e.name,color:topologyColor(e.id,e.defaultColor)}))
 const at=routes.filter(r=>station.routeIds.includes(r.id)),member=(r:TopologyRoute)=>({id:r.id,label:r.label,color:r.color})
 const families:StationRing[]=[{family:'character',label:'现实在场人物',members:characters},{family:'story',label:'故事／势力线',members:at.filter(r=>['plot','faction'].includes(r.kind)).map(member)},{family:'clue',label:'伏笔／关联线索',members:at.filter(r=>['mystery','relationship','artifact'].includes(r.kind)).map(member)}]
 // Keep all three semantic layers, including unpainted empty slots. Large casts
 // keep their existing additional rings rather than tiny slivers.
 return families.flatMap(group=>Array.from({length:Math.max(1,Math.ceil(group.members.length/6))},(_,i)=>({...group,members:group.members.slice(i*6,i*6+6)})))
}
export function stationRingLayout(station:TopologyStation,rings:StationRing[],badges:boolean,overview=false){
 const symbols=topologySymbolLayout(topologyStationSymbols(station,badges),station.interchange,overview)
 const first=Math.max(symbols.radius,rings.some(ring=>ring.members.length)?11:9),gap=6
 const layers=rings.map((ring,i)=>({...ring,radius:first+i*gap}))
 // Trailing empty layers reserve their semantic slot without enlarging the node.
 return {...symbols,rings:layers,radius:layers.filter(ring=>ring.members.length).at(-1)?.radius??first}
}

/** Explicit certainty owns the stroke pattern. Visibility never makes a confirmed line dashed. */
export function trackAppearance(track:TopologyTrack,kind:TopologyRoute['kind'],zoom=1){
 const state=track.state??'clear',certainty=track.relationStatus??(state==='planned'?'draft':state==='conflict'?'conflict':'confirmed')
 const planned=certainty==='draft',conflict=certainty==='conflict',dormant=state==='dormant'
 const hidden=state==='hidden'||track.layer==='dark'||!track.state&&kind==='mystery'||track.relationType==='foreshadows',scale=Math.max(.001,zoom)
 return {certainty,planned,hidden,dormant,conflict,dash:planned?`${10/scale} ${7/scale}`:undefined,lineCap:'round' as const,opacity:dormant?.22:planned?.38:1,label:[planned?'待定':conflict?'有冲突':'已确定',hidden?'暗线／伏笔':'明线'].join(' · ')}
}
