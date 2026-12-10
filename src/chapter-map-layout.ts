import type {ProjectData} from './types.ts'
import type {TopologyGeometry,TopologyPreferences} from './topology-layout.ts'
import {storyStages,stageEventIds} from './story-structure.ts'
import {keepModulePointsInside,minimumModuleWidth,pointInsideModule} from './module-containment.ts'
import {moduleGap} from './map-spacing.ts'

/** Resolve real stage frames and their members together, before routing any lines. */
export function alignChapterModules(project:ProjectData,geometry:Pick<TopologyGeometry,'stations'|'ranges'>,prefs:TopologyPreferences,darkY:number){
 const stages=new Map(project.volumes.flatMap(v=>storyStages(project,v.id)).map(s=>[s.id,s]))
 const membership=new Map(geometry.ranges.map(range=>[range.id,new Set(stages.has(range.id)?stageEventIds(project,stages.get(range.id)!):[])]))
 const looseFrameIds=new Set(geometry.ranges.filter(r=>!prefs.moduleFrames?.[r.id]).flatMap(r=>[...membership.get(r.id)!]))
 const top=Math.min(100,darkY-160-moduleGap,...geometry.stations.filter(s=>looseFrameIds.has(s.id)&&s.y<darkY).map(s=>s.y-60))
 let previous:TopologyGeometry['ranges'][number]|undefined
 for(const range of geometry.ranges){
  const stage=stages.get(range.id);if(!stage)continue
  const ids=membership.get(range.id)!,members=geometry.stations.filter(s=>ids.has(s.id)),saved=prefs.moduleFrames?.[range.id]
  const requested=saved??{x:range.x,width:Math.max(200,range.width-25)}
  const points=new Map(members.map(s=>[s.id,{x:s.x,y:s.y}]))
  if(!saved){
   // With no authored frame, the frame follows authored node positions. Never
   // override a free node move merely because the automatic outline is smaller.
   const x=Math.min(requested.x,...members.map(s=>s.x-60)),right=Math.max(requested.x+requested.width,...members.map(s=>s.x+60))
   range.frame={x,y:top,width:Math.max(200,right-x),height:darkY-top-moduleGap};previous=range;continue
  }
  const width=Math.max(requested.width,minimumModuleWidth(points)),gap=previous?.volumeId===range.volumeId?25:125
  const x=previous?.frame?Math.max(requested.x,previous.frame.x+previous.frame.width+gap):requested.x
  const frame={x,y:top,width,height:darkY-top-moduleGap},dx=x-requested.x
  if(dx)for(const point of points.values())point.x+=dx
  const needsContainment=[...points.values()].some(p=>p.x<frame.x+60||p.x>frame.x+frame.width-60)
  const contained=needsContainment?keepModulePointsInside(points,frame):points
  for(const member of members){
   member.x=contained.get(member.id)!.x
   // Dark placement remains independent of chapter membership.
   if(member.y<darkY)member.y=pointInsideModule(member,{...frame,height:frame.height+moduleGap}).y
  }
  range.frame=frame;previous=range
 }
}

/** Chapter headings follow the visible content, including loose background nodes. */
export function alignChapterHeadings(geometry:Pick<TopologyGeometry,'stations'|'ranges'|'volumes'>){
 const occupied=new Set<string>()
 for(const volume of geometry.volumes){
  const frames=geometry.ranges.filter(r=>r.volumeId===volume.id).map(r=>r.frame??{x:r.x,y:100,width:Math.max(200,r.width-25)})
  const nodes=geometry.stations.filter(s=>s.event.volumeId===volume.id)
  if(!frames.length&&!nodes.length)continue
  const left=Math.min(...frames.map(f=>f.x),...nodes.map(s=>s.x-80)),right=Math.max(...frames.map(f=>f.x+f.width),...nodes.map(s=>s.x+120))
  volume.x=left;volume.width=Math.max(700,right-left)
  volume.y=frames.length?Math.min(...frames.map(f=>f.y))-60:Math.min(...nodes.map(s=>s.y))-150
  occupied.add(volume.id)
 }
 for(let i=0;i<geometry.volumes.length;i++){
  const volume=geometry.volumes[i];if(occupied.has(volume.id))continue
  const next=geometry.volumes.findIndex((v,j)=>j>i&&occupied.has(v.id)),previous=geometry.volumes[i-1]
  volume.x=next>=0?geometry.volumes[next].x-(next-i)*800:previous?previous.x+previous.width+100:160
  volume.width=700;volume.y=40
 }
}
