import type {ProjectData} from './types.ts'
import {isMacro} from './narrative.ts'
import {storyStages,stageEventIds} from './story-structure.ts'
import {buildTopology,pathPoints,rerouteTopologyTracks,type TopologyGeometry,type TopologyPreferences} from './topology-layout.ts'
import {pointInsideModule,minimumModuleWidth,keepModulePointsInside} from './module-containment.ts'
import {moduleGap} from './map-spacing.ts'
export {moduleGap} from './map-spacing.ts'
export {pointInsideModule,minimumModuleWidth} from './module-containment.ts'

export interface ModuleFrame {x:number;y:number;width:number;height:number}
export type ModuleHandle='left'|'right'|'move'
export const moduleLimits={minWidth:200,minHeight:160,maxSize:100000}
export type ModuleRange=TopologyGeometry['ranges'][number]
export function validateModuleFrames(value:unknown){
 if(value===undefined)return
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('模块尺寸无效')
 for(const [id,item] of Object.entries(value)){
  const f=item as ModuleFrame
  if(!id||!f||!Number.isFinite(f.x)||!Number.isFinite(f.y)||Math.abs(f.x)>1e7||Math.abs(f.y)>1e6||!Number.isFinite(f.width)||!Number.isFinite(f.height)||f.width<moduleLimits.minWidth||f.height<moduleLimits.minHeight||f.width>moduleLimits.maxSize||f.height>moduleLimits.maxSize)throw Error('模块尺寸或位置超出范围')
 }
}
export function moduleFrame(range:ModuleRange,geometry:TopologyGeometry,prefs:Pick<TopologyPreferences,'moduleFrames'>):ModuleFrame {
 const saved=range.frame??prefs.moduleFrames?.[range.id]
 return {x:saved?.x??range.x,y:range.frame?.y??100,width:saved?.width??Math.max(moduleLimits.minWidth,range.width-25),height:range.frame?.height??Math.max(moduleLimits.minHeight,(geometry.darkBand?.y??geometry.height)-100-moduleGap)}
}
/** A resize keeps the opposite edge anchored. Height always belongs to the row. */
export function resizedModule(frame:ModuleFrame,handle:ModuleHandle,dx:number):ModuleFrame {
 if(handle==='move')return {...frame,x:frame.x+Math.round(dx)}
 const width=Math.min(moduleLimits.maxSize,Math.max(moduleLimits.minWidth,Math.round(frame.width+(handle==='left'?-dx:dx))))
 return {...frame,x:handle==='left'?frame.x+frame.width-width:frame.x,width}
}
export function flowModuleFrames(geometry:TopologyGeometry,prefs:TopologyPreferences,id:string,target:ModuleFrame){
 const ranges=geometry.ranges,at=ranges.findIndex(r=>r.id===id),frames=Object.fromEntries(ranges.map(r=>[r.id,moduleFrame(r,geometry,prefs)]))
 if(at<0)return frames
 frames[id]={...frames[id],x:target.x,width:target.width}
 // A book boundary retains a wider gutter; stages within each book use one fixed gap.
 const gap=(a:ModuleRange,b:ModuleRange)=>moduleGap+(a.volumeId===b.volumeId?0:100)
 for(let i=at+1;i<ranges.length;i++){const prev=frames[ranges[i-1].id],next=frames[ranges[i].id];next.x=prev.x+prev.width+gap(ranges[i-1],ranges[i])}
 for(let i=at-1;i>=0;i--){const prev=frames[ranges[i].id],next=frames[ranges[i+1].id];prev.x=next.x-prev.width-gap(ranges[i],ranges[i+1])}
 return frames
}
export function moduleEventIds(project:ProjectData,range:Pick<ModuleRange,'id'|'volumeId'>):Set<string>{
 const stage=storyStages(project,range.volumeId).find(s=>s.id===range.id)
 const ids=new Set(stage?stageEventIds(project,stage):[])
 return new Set(project.events.filter(e=>ids.has(e.id)&&!isMacro(e)&&e.existenceStatus!=='rejected').map(e=>e.id))
}
export function moduleContentPositions(project:ProjectData,range:ModuleRange,prefs:TopologyPreferences,geometry:TopologyGeometry){
 return prepareModuleResize(project,geometry,prefs).members.get(range.id)??new Map<string,{x:number;y:number}>()
}
export function fitModuleFrame(frame:ModuleFrame,points:Array<{x:number;y:number}>,annotations:Array<{x:number;y:number}>=[]):ModuleFrame {
 if(!points.length&&!annotations.length)return {...frame,width:moduleLimits.minWidth,height:moduleLimits.minHeight}
 const bounds=[...points.map(p=>({left:p.x-125,right:p.x+125,top:p.y-80,bottom:p.y+105})),...annotations.map(p=>({left:p.x-15,right:p.x+250,top:p.y-15,bottom:p.y+170}))]
 const x=Math.floor(Math.min(...bounds.map(b=>b.left))),y=Math.max(0,Math.floor(Math.min(...bounds.map(b=>b.top))-60))
 return {x,y,width:Math.min(moduleLimits.maxSize,Math.max(moduleLimits.minWidth,Math.ceil(Math.max(...bounds.map(b=>b.right))-x))),height:Math.min(moduleLimits.maxSize,Math.max(moduleLimits.minHeight,Math.ceil(Math.max(...bounds.map(b=>b.bottom))-y)))}
}
export interface ModuleResizeContext {geometry:TopologyGeometry;prefs:TopologyPreferences;members:Map<string,Map<string,{x:number;y:number}>>}
/** Resolve hidden members once per gesture, rather than rebuilding layout for every pointer move. */
export function prepareModuleResize(project:ProjectData,geometry:TopologyGeometry,prefs:TopologyPreferences):ModuleResizeContext {
 const ids=new Map(geometry.ranges.map(r=>[r.id,moduleEventIds(project,r)])),shown=new Map(geometry.stations.map(s=>[s.id,s]))
 const missing=[...ids.values()].some(set=>[...set].some(id=>!shown.has(id))),volumes=geometry.volumes.filter(v=>v.width>0)
 const full=missing?buildTopology({...project,collapsedEventIds:[]},project.events,prefs,{scope:volumes.length===1?volumes[0].id:'all',order:'story',perspective:'author',coreOnly:false,relationship:false,artifactId:'',legacyRelations:true}):geometry
 const all=new Map(full.stations.map(s=>[s.id,s])),members=new Map<string,Map<string,{x:number;y:number}>>()
 for(const [rangeId,events] of ids){const points=new Map<string,{x:number;y:number}>();for(const id of events){const p=shown.get(id)??all.get(id)??prefs.positions['story:'+id];if(p)points.set(id,{x:p.x,y:p.y})}members.set(rangeId,points)}
 return {geometry,prefs,members}
}
/** Parallel lines with the same displacement translate as one bundle. Only crossing links reroute. */
export function moveModuleGeometry(base:TopologyGeometry,offsets:ReadonlyMap<string,number>):TopologyGeometry {
 const stations=base.stations.map(s=>offsets.has(s.id)?{...s,x:s.x+offsets.get(s.id)!}:s)
 const darkNodes=base.darkNodes.map(n=>offsets.has(n.eventId)?{...n,x:n.x+offsets.get(n.eventId)!}:n),affected=new Set<string>()
 const tracks=base.tracks.map(track=>{
  const a=offsets.get(track.from)??0,b=offsets.get(track.to)??0
  if(!a&&!b)return track
  if(a!==b){affected.add(track.id);return track}
  return {...track,path:pathPoints(track.path).map((p,i)=>(i?'L':'M')+' '+(p.x+a)+' '+p.y).join(' '),routing:track.routing?{...track.routing,spine:track.routing.spine.map(p=>({x:p.x+a,y:p.y}))}:undefined}
 })
 return {...base,stations,darkNodes,tracks:rerouteTopologyTracks(tracks,stations,darkNodes,'all',affected,true,true)}
}
export function resizeModuleRow(context:ModuleResizeContext,id:string,target:ModuleFrame){
 const {geometry,prefs,members}=context,range=geometry.ranges.find(r=>r.id===id)!,old=moduleFrame(range,geometry,prefs),points=members.get(id)??new Map(),minimum=minimumModuleWidth(points)
 if(target.width<minimum){const anchoredRight=Math.abs(target.x+target.width-old.x-old.width)<.01;target={...target,x:anchoredRight?target.x+target.width-minimum:target.x,width:minimum}}
 const frames=flowModuleFrames(geometry,prefs,id,target),inside=keepModulePointsInside(points,frames[id]),offsets=new Map<string,number>()
 const positions={...prefs.positions},annotations={...prefs.annotations},darkNodePositions={...prefs.darkNodePositions}
 for(const range of geometry.ranges){const dx=range.id===id?0:frames[range.id].x-moduleFrame(range,geometry,prefs).x
  if(!dx&&range.id!==id)continue
  for(const [eventId,p] of members.get(range.id)??[]){
   const next=range.id===id?inside.get(eventId)!:{x:p.x+dx,y:p.y},actualDx=next.x-p.x
   positions['story:'+eventId]=next
   if(actualDx){offsets.set(eventId,actualDx);if(annotations[eventId])annotations[eventId]={...annotations[eventId],x:annotations[eventId].x+actualDx}}
  }
 }
 for(const node of geometry.darkNodes){const dx=offsets.get(node.eventId);if(dx&&darkNodePositions[node.id])darkNodePositions[node.id]={...darkNodePositions[node.id],x:darkNodePositions[node.id].x+dx}}
 const patch:Partial<TopologyPreferences>={positions,annotations,darkNodePositions,moduleFrames:{...prefs.moduleFrames,...frames}}
 return {frames,geometry:offsets.size?moveModuleGeometry(geometry,offsets):geometry,patch}
}

/** Only a direct node drop changes chapter membership; resizing never calls this. */
export function moduleDropTarget(project:ProjectData,geometry:TopologyGeometry,prefs:TopologyPreferences,eventId:string,point:{x:number;y:number}){
 const event=project.events.find(e=>e.id===eventId),current=geometry.ranges.find(r=>moduleEventIds(project,r).has(eventId))
 if(!event)return {point,target:null,blocked:false}
 if(geometry.darkBand&&point.y>=geometry.darkBand.y){
  // The dark band shares the horizontal chapter layout, but remains free vertically.
  const range=[...geometry.ranges].reverse().find(r=>{const f=moduleFrame(r,geometry,prefs);return point.x>=f.x&&point.x<=f.x+f.width})
  const volume=range?geometry.volumes.find(v=>v.id===range.volumeId&&v.width>0):geometry.volumes.find(v=>v.width>0&&point.x>=v.x&&point.x<=v.x+v.width)
  if(!volume||volume.id===event.volumeId)return {point,target:null,blocked:false}
  if(event.volumeLocked){const old=geometry.volumes.find(v=>v.id===event.volumeId&&v.width>0);return {point:old?{...point,x:Math.max(old.x+20,Math.min(point.x,old.x+old.width-20))}:point,target:null,blocked:true}}
  const stage=range&&storyStages(project,volume.id).find(s=>s.id===range.id)
  return {point,target:{stageId:stage?.id??null,volumeId:volume.id,title:stage?.title??volume.title},blocked:false}
 }
 const target=[...geometry.ranges].reverse().find(r=>{const f=moduleFrame(r,geometry,prefs);return point.x>=f.x&&point.x<=f.x+f.width&&point.y>=f.y&&point.y<=f.y+f.height})
 const blocked=!!(target&&event.volumeLocked&&target.volumeId!==event.volumeId),range=blocked?current:target??current
 if(!range)return {point,target:null,blocked}
 const next=pointInsideModule(point,moduleFrame(range,geometry,prefs))
 if(!target||blocked||current?.id===target.id)return {point:next,target:null,blocked}
 const stage=storyStages(project,target.volumeId).find(s=>s.id===target.id)
 return {point:next,target:{stageId:stage?.id??null,volumeId:target.volumeId,title:target.title},blocked:false}
}

/** Pin the visible row while membership changes, preventing auto-layout from shifting other chapters. */
export function moduleDropLayout(context:ModuleResizeContext,eventId:string,point:{x:number;y:number}){
 const {geometry,prefs,members}=context,positions={...prefs.positions},frames={...prefs.moduleFrames}
 for(const range of geometry.ranges){frames[range.id]=moduleFrame(range,geometry,prefs);for(const [id,p] of members.get(range.id)??[])positions['story:'+id]=p}
 positions['story:'+eventId]=point
 return {positions,moduleFrames:frames}
}
