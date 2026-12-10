import type { ProjectData, StoryEvent } from './types.ts'
import { orderedEvents, type Route } from './author-view.ts'
import { buildAuxiliaryRoutes, buildDisplayRoutes, type DisplayRoute } from './display-lines.ts'
import { eventBadges, isSeedEvent } from './story-symbols.ts'
import type { Perspective } from './author-view.ts'
import { isCoreCharacter } from './core-characters.ts'

export type RailRoute = Route & { group?: DisplayRoute['group']; basis?: string }
export interface AnnotationPosition { x:number; y:number; locked:boolean; frameBottom?:number }
export interface RailPreferences { spacing:number; laneGap:number; laneOrder:string[]; annotations:Record<string,AnnotationPosition>; manual:boolean }
export const defaultRailPreferences = ():RailPreferences => ({spacing:220,laneGap:84,laneOrder:[],annotations:{},manual:false})
export const MAIN_RAIL_ID='rail:story-order'
export const CORE_RAIL_IDS=[MAIN_RAIL_ID,'display:character:character:LEGACY-PERSON-A','display:character:character:LEGACY-PERSON-B','display:character:character:LEGACY-PERSON-C','display:foreshadow:concept:legacyworldthread']
const coreCharacterColors:Record<string,string>={'LEGACY-PERSON-A':'#258ca6','LEGACY-PERSON-B':'#b95a76','LEGACY-PERSON-C':'#55895f'}
export function railColor(route:RailRoute) { return route.id===MAIN_RAIL_ID?'#a07837':coreCharacterColors[route.group?.sourceCharacterId??'']??(route.group?.sourceThreadIds.includes('LEGACY-THREAD-A')?'#8d6db0':route.color) }
/** This order spine is computed from events, not a new Thread or an inferred causal edge. */
export function makeRailRoutes(project:ProjectData,events:StoryEvent[],perspective:Perspective,cursorId:string,characterId:string,relationship=false,artifactId=''):RailRoute[]{
  const ids=new Set(events.map(e=>e.id))
  const spine:RailRoute={id:MAIN_RAIL_ID,label:perspective==='author'?'故事线 · 事件顺序':'可见事件顺序',kind:'plot',eventIds:orderedEvents(project).filter(e=>ids.has(e.id)).map(e=>e.id),color:'#a07837',dashed:false,basis:'reading-order'}
  return [spine,...buildDisplayRoutes(project,['plot','character','faction','mystery'],perspective,cursorId,characterId).filter(r=>r.basis!=='basic-reader'),...(perspective==='author'?buildAuxiliaryRoutes(project,relationship,artifactId):[])].map(r=>({...r,eventIds:r.eventIds.filter(id=>ids.has(id))})).filter(r=>r.eventIds.length)
}
export const isCoreRail=(r:RailRoute,projectOrIndex?:ProjectData|number)=>{const project=typeof projectOrIndex==='object'&&Array.isArray(projectOrIndex.entities)?projectOrIndex:null;return r.id===MAIN_RAIL_ID||!!r.group?.sourceCharacterId&&(project?isCoreCharacter(project,r.group.sourceCharacterId):['LEGACY-PERSON-A','LEGACY-PERSON-B','LEGACY-PERSON-C'].includes(r.group.sourceCharacterId))||!!r.group?.sourceThreadIds.includes('LEGACY-THREAD-A')||r.kind==='relationship'||r.kind==='artifact'}
export interface RailVolume { id:string; index:number; x:number; width:number; start:number; end:number; eventIds:string[] }
export interface RailStation { id:string; event:StoryEvent; x:number; y:number; bottom:number; stops:Array<{routeId:string;y:number;color:string}>; symbols:string[]; badges:string[]; important:boolean; foreshadow:boolean }
export interface RailGeometry { routes:RailRoute[]; lanes:Map<string,number>; stations:RailStation[]; volumes:RailVolume[]; width:number; height:number; railTop:number; railBottom:number }
export function stationProperties(event:StoryEvent,count:number,project:ProjectData,author=true){
  const transfer=count>1,climax=event.intensity==='climax'||event.dramaticFunctions.includes('climax'),milestone=event.structuralRoles.some(r=>['anchor','orphanAnchor','volumeEnding','锚点','卷终'].includes(r))
  const symbols=[...(transfer?['◆']:[]),...(climax?['★']:[]),...(milestone?['⊙']:[])];if(!symbols.length)symbols.push('○')
  const badges=author?eventBadges(event,project).map(b=>b.replace('◆ 身份','◇ 身份').replace('◇ 器物','▣ 器物')):event.knowledgeChanges.some(k=>k.after!=='unknown'&&k.before!==k.after)?['? 获得信息']:[]
  return {symbols,badges,important:climax||milestone||badges.some(b=>b.startsWith('✕')),foreshadow:isSeedEvent(event)}
}
export function buildRailGeometry(project:ProjectData,events:StoryEvent[],inputRoutes:RailRoute[],prefs:RailPreferences,scope:string,author=true,drag?:{id:string;x:number}):RailGeometry {
  const ordered=orderedEvents(project).filter(e=>events.some(v=>v.id===e.id)),visibleById=new Map(events.map(e=>[e.id,e]))
  let x=260
  const boundaries=[...project.volumeBoundaries].sort((a,b)=>a.x-b.x)
  const volumes=project.volumes.map((v,i)=>{
    const ids=ordered.filter(e=>e.volumeId===v.id).map(e=>e.id),start=boundaries[i]?.x??i*1400,end=boundaries[i+1]?.x??(i+1)*1400
    const width=Math.max(900,(ids.length+1)*prefs.spacing)*Math.max(.4,(end-start)/1400)
    const volume={id:v.id,index:i,x,width,start,end,eventIds:ids};x+=width;return volume
  })
  const included=new Set(ordered.filter(e=>scope==='all'||e.volumeId===scope).map(e=>e.id))
  const routes=inputRoutes.filter(r=>r.eventIds.some(id=>included.has(id))).sort((a,b)=>{
    const rank=(id:string)=>{const manual=prefs.laneOrder.indexOf(id);if(manual>=0)return manual;const route=inputRoutes.find(r=>r.id===id),characterId=route?.group?.sourceCharacterId;if(id===MAIN_RAIL_ID)return prefs.laneOrder.length;if(characterId&&isCoreCharacter(project,characterId))return prefs.laneOrder.length+1+project.entities.findIndex(entity=>entity.id===characterId);const legacy=CORE_RAIL_IDS.indexOf(id);return prefs.laneOrder.length+project.entities.length+(legacy>=0?legacy:CORE_RAIL_IDS.length+inputRoutes.findIndex(r=>r.id===id))}
    return rank(a.id)-rank(b.id)
  })
  // The book panorama has a taller display frame, keeping parallel tracks readable at overview zoom.
  const gap=prefs.laneGap*(scope==='all'?4:1)
  const lanes=new Map(routes.map((r,i)=>[r.id,160+i*gap])),railBottom=160+Math.max(0,routes.length-1)*gap
  const stations:RailStation[]=[]
  for(const vol of volumes) for(const [index,id] of vol.eventIds.entries()){
    if(!included.has(id))continue
    const event=visibleById.get(id)!,stops=routes.filter(r=>r.eventIds.includes(id)).map(r=>({routeId:r.id,y:lanes.get(r.id)!,color:railColor(r)}))
    // An unassigned child can still be opened; no membership in a rail is invented.
    const y=stops[0]?.y??railBottom+prefs.laneGap,bottom=stops.at(-1)?.y??y
    const times=vol.eventIds.map(id=>visibleById.get(id)!.timelinePosition),consistent=times.every((t,i)=>t>=vol.start&&t<=vol.end&&(!i||t>times[i-1]))
    const fraction=consistent?(event.timelinePosition-vol.start)/(vol.end-vol.start):(index+1)/(vol.eventIds.length+1)
    stations.push({id,event,x:drag?.id===id?drag.x:vol.x+fraction*vol.width,y,bottom,stops,...stationProperties(event,stops.length,project,author)})
  }
  return {routes,lanes,stations,volumes,width:x+100,height:railBottom+280,railTop:160,railBottom}
}
export function sourceTimeAtX(geometry:RailGeometry,x:number){
  const volume=geometry.volumes.find(v=>x>=v.x&&x<v.x+v.width)??(x<geometry.volumes[0]?.x?geometry.volumes[0]:geometry.volumes.at(-1))
  if(!volume)return 0
  const points=[{x:volume.x,time:volume.start},...geometry.stations.filter(s=>s.event.volumeId===volume.id).map(s=>({x:s.x,time:s.event.timelinePosition})),{x:volume.x+volume.width,time:volume.end}].sort((a,b)=>a.x-b.x)
  const right=points.findIndex(p=>p.x>=x),i=right<=0?1:right,a=points[i-1],b=points[i]??points.at(-1)!
  return Math.max(volume.start+1,Math.min(volume.end-1,a.time+(x-a.x)/Math.max(1,b.x-a.x)*(b.time-a.time)))
}
export function eventTimePatch(project:ProjectData,id:string,time:number):Partial<StoryEvent>|null {
  const event=project.events.find(e=>e.id===id);if(!event||!Number.isFinite(time))return null
  const b=[...project.volumeBoundaries].sort((a,b)=>a.x-b.x),vi=b.findIndex((v,i)=>i<b.length-1&&time>=v.x&&time<b[i+1].x),volumeId=project.volumes[vi]?.id??null
  if(event.volumeLocked&&volumeId!==event.volumeId)return null
  const peers=project.events.filter(e=>e.id!==id&&e.volumeId===volumeId).sort((a,b)=>a.timelinePosition-b.timelinePosition)
  const next=peers.find(e=>e.timelinePosition>time),previous=peers.filter(e=>e.timelinePosition<=time).at(-1)
  const low=previous?.orderInVolume??(next?.orderInVolume??10)-20,high=next?.orderInVolume??low+20
  const fraction=previous&&next?(time-previous.timelinePosition)/Math.max(.001,next.timelinePosition-previous.timelinePosition):.5
  return {timelinePosition:time,volumeId,orderInVolume:low+(high-low)*fraction,placementStatus:volumeId?(event.placementStatus==='unplaced'?'movable':event.placementStatus):'unplaced'}
}
export interface RailSegment {from:RailStation;to:RailStation;dormant:boolean}
export function railSegments(route:RailRoute,g:RailGeometry):RailSegment[]{
  const stops=g.stations.filter(s=>route.eventIds.includes(s.id)).sort((a,b)=>a.x-b.x)
  return stops.slice(1).map((to,i)=>{const from=stops[i],a=g.volumes.findIndex(v=>v.id===from.event.volumeId),b=g.volumes.findIndex(v=>v.id===to.event.volumeId)
    return {from,to,dormant:b-a>1||from.event.threads.some(t=>route.group?.sourceThreadIds.includes(t.threadId)&&(t.prominence==='dormant'||t.lifecycleStage==='sleeping'))}
  })
}
export interface AnnotationBox extends AnnotationPosition { id:string; width:number; height:number; auto:boolean; collision:boolean }
const intersects=(a:AnnotationBox,b:AnnotationBox)=>a.x<b.x+b.width+16&&a.x+a.width+16>b.x&&a.y<b.y+b.height+16&&a.y+a.height+16>b.y
export function placeAnnotations(stations:RailStation[],g:RailGeometry,prefs:RailPreferences):AnnotationBox[]{
  const boxes:AnnotationBox[]=[],ordered=[...stations].sort((a,b)=>Number(!!prefs.annotations[b.id])-Number(!!prefs.annotations[a.id]))
  for(const [index,s] of ordered.entries()){
    const saved=prefs.annotations[s.id],savedY=saved?.frameBottom!==undefined&&saved.y>saved.frameBottom?saved.y+g.railBottom-saved.frameBottom:saved?.y
    const box:AnnotationBox={id:s.id,x:saved?.x??s.x-112,y:savedY??(index%2?g.railBottom+100:-60),width:224,height:96,locked:!!saved?.locked,auto:!saved,collision:false}
    if(!saved){for(let tries=0;tries<30&&boxes.some(other=>intersects(box,other));tries++)box.y+=box.y<g.railTop?-120:120}
    box.collision=boxes.some(other=>intersects(box,other));boxes.push(box)
  }
  return boxes
}
export function railDetailLevel(zoom:number):'overview'|'volume'|'detail'{return zoom<.28?'overview':zoom<1.05?'volume':'detail'}
export function annotationLeader(s:RailStation,b:AnnotationBox){
  const above=b.y+b.height<s.y,sy=above?s.y:s.bottom,tx=Math.max(b.x+12,Math.min(b.x+b.width-12,s.x+58)),ty=above?b.y+b.height:b.y
  return `M ${s.x+10} ${sy} H ${s.x+58} V ${above?ty+16:ty-16} H ${tx} V ${ty}`
}
