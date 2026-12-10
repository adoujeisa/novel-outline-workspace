import {eventBadges} from './story-symbols.ts'
import type {ModuleFrame} from './module-layout.ts'
import {storyStages} from './story-structure.ts'
import {alignChapterModules,alignChapterHeadings} from './chapter-map-layout.ts'
import type { ProjectData,StoryEvent } from './types.ts'
import type { Perspective,LineKind } from './author-view.ts'
import { canonicalNarrativeRelations,coPresentFor,envelope,eventEvidence,isMacro,makeNarrativeGraph,narrativeEvidence,narrativeRouteBreaks,presenceFor,readingOrder,relationNames } from './narrative.ts'
import { isCoreCharacter } from './core-characters.ts'
import {secretStageAtEvent,eventBelongsToLine,lineKind} from './line-membership.ts'
import {mysteryCategoryFor,type MysteryCategory} from './mystery-categories.ts'
import {octilinearMetroPath,routeMetroConnections,previewMetroConnections,type MetroRailPlan} from './metro-routing.ts'

export interface TopologyPreferences {moduleFrames?:Record<string,ModuleFrame>;backgroundColor?:string;chapterBackgrounds?:Record<string,string>;stageBackgrounds?:Record<string,string>;spacing:number;positions:Record<string,{x:number;y:number}>;cardPositions?:Record<string,{x:number;y:number}>;darkNodePositions?:Record<string,{x:number;y:number}>;darkBoundaryY?:number;darkAreaX?:number;darkAreaSize?:{width:number;height:number};darkIndexFrame?:{x:number;y:number;width:number;height:number};eventRegions?:Record<string,'light'|'dark'>;annotations:Record<string,{x:number;y:number;locked:boolean}>;routeOrder:string[];boundaryPositions?:Record<string,{x:number;sourceTime:number}>;hiddenTracks?:Record<string,true>;foreshadowFlow?:FlowLayout}
export const defaultTopologyPreferences=():TopologyPreferences=>({spacing:240,positions:{},darkNodePositions:{},annotations:{},routeOrder:[],hiddenTracks:{}})
export interface TopologyRoute {id:string;label:string;kind:LineKind|'relationship'|'artifact'|'narrative';color:string;eventIds:string[];entityId:string;mysteryCategory?:MysteryCategory}
export interface TopologyStation {id:string;event:StoryEvent;x:number;y:number;routeIds:string[];interchange:boolean;unknown:boolean;badges:string[];important:boolean;death:boolean}
export type TopologyTrackState='clear'|'hidden'|'planned'|'dormant'|'conflict'
export interface TopologyTrack {id:string;routeId:string;from:string;to:string;path:string;routing?:MetroRailPlan;dormant:boolean;longSpan?:boolean;state?:TopologyTrackState;layer?:'light'|'dark';projected?:boolean;semantics:'experience-order'|'narrative-association'|'recorded-order'|'explicit-relation';relationId?:string;relationType?:string;relationStatus?:string;mapCreated?:boolean}
const colors:Record<string,string>={'LEGACY-PERSON-A':'#258ca6','LEGACY-PERSON-B':'#bd5778','LEGACY-PERSON-C':'#52885f','LEGACY-PERSON-D':'#c79837','LEGACY-PERSON-E':'#d36e42','LEGACY-PERSON-F':'#657da5','LEGACY-PERSON-G':'#cf743e','LEGACY-PERSON-H':'#9166ac','LEGACY-PERSON-I':'#656377','LEGACY-PERSON-J':'#8a9b4c','LEGACY-PERSON-K':'#969a57'}
export function normalizeTopologyColor(input:string|undefined){
 if(!input)return null
 const value=input.trim().toLowerCase(),short=value.match(/^#([0-9a-f]{3})$/),full=value.match(/^#([0-9a-f]{6})$/)
 if(short)return '#'+[...short[1]].map(char=>char+char).join('')
 if(full)return '#'+full[1]
 const rgb=value.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/)
 if(!rgb)return null
 const channels=rgb.slice(1).map(Number)
 if(channels.some(channel=>channel>255))return null
 return '#'+channels.map(channel=>channel.toString(16).padStart(2,'0')).join('')
}
export function topologyColor(id:string,custom?:string){let h=0;for(const c of id)h=(h*31+c.charCodeAt(0))|0;return normalizeTopologyColor(custom)??colors[id]??['#a770a0','#678c7b','#5b82b2','#a48764','#7f91a0'][Math.abs(h)%5]}
function travellers(event:StoryEvent){
 if(isMacro(event)||event.placementStatus==='unplaced')return []
 const cp=coPresentFor(event),present=presenceFor(event).filter(p=>['physical','experience'].includes(p.mode))
 // Several unrelated presences do not become a shared station. Leave the scene isolated.
 return cp.length?[...new Set(cp.flat())]:present.length===1?[present[0].entityId]:[]
}
export function topologyRoutes(project:ProjectData,visible:StoryEvent[],perspective:Perspective,relationship=false,artifactId=''):TopologyRoute[]{
 const ids=new Set(visible.map(e=>e.id)),raw=project.events.filter(e=>ids.has(e.id)&&!isMacro(e)),out:TopologyRoute[]=[]
 for(const entity of project.entities){
  if(entity.type==='Character'){
   const eventIds=raw.filter(e=>perspective==='author'?eventBelongsToLine(e,entity):travellers(e).includes(entity.id)).map(e=>e.id)
   if(eventIds.length)out.push({id:'character:'+entity.id,entityId:entity.id,label:entity.name,kind:'character',color:topologyColor(entity.id,entity.defaultColor),eventIds})
  }
  if(entity.type==='Secret'){
   const meta=envelope(entity.legacyData).narrativeEvidenceV1 as {readerLabelBeforeReveal?:string;readerLabelAfterReveal?:string}|undefined
   const seen=visible.filter(e=>e.knowledgeChanges.some(k=>k.secretId===entity.id&&k.subjectId==='READER'&&k.after!=='unknown'))
   if(perspective!=='author'&&!seen.length)continue
   const eventIds=raw.filter(e=>eventBelongsToLine(e,entity)).map(e=>e.id)
   if(!eventIds.length)continue
   const revealed=seen.some(e=>e.knowledgeChanges.some(k=>k.secretId===entity.id&&k.after==='knowsConfirmed'))
   const label=perspective==='author'?entity.name:perspective==='reread'&&revealed?(meta?.readerLabelAfterReveal??'已揭晓线索'):(meta?.readerLabelBeforeReveal??'已见线索')
   out.push({id:'secret:'+entity.id,entityId:entity.id,label,kind:'mystery',color:normalizeTopologyColor(entity.defaultColor)??'#9574ae',mysteryCategory:mysteryCategoryFor(entity),eventIds:perspective==='author'?eventIds:seen.map(e=>e.id)})
  }
  if(perspective==='author'&&entity.type==='Faction'){
   const eventIds=raw.filter(e=>eventBelongsToLine(e,entity)).map(e=>e.id)
   if(eventIds.length)out.push({id:'faction:'+entity.id,entityId:entity.id,label:entity.name,kind:'faction',color:topologyColor(entity.id,entity.defaultColor),eventIds})
  }
  if(perspective==='author'&&lineKind(entity)==='plot'){
   const eventIds=raw.filter(e=>e.threads.some(t=>t.threadId===entity.id)).map(e=>e.id)
   if(eventIds.length)out.push({id:'plot:'+entity.id,entityId:entity.id,label:entity.name,kind:'plot',color:normalizeTopologyColor(entity.defaultColor)??'#b1914c',eventIds})
  }
 }
 if(perspective==='author'&&relationship)for(const edge of project.edges.filter(e=>e.validFromEventId||e.validToEventId)){
  const eventIds=[edge.validFromEventId,edge.validToEventId].filter((id):id is string=>!!id&&ids.has(id));if(eventIds.length)out.push({id:'relationship:'+edge.id,entityId:edge.id,label:edge.label,kind:'relationship',color:'#b18292',eventIds})
 }
 if(perspective==='author'&&artifactId){const eventIds=raw.filter(e=>e.artifactsUsed.some(r=>r.entityId===artifactId)||e.stateChanges.some(r=>r.entityId===artifactId)).map(e=>e.id);if(eventIds.length)out.push({id:'artifact:'+artifactId,entityId:artifactId,label:project.entities.find(e=>e.id===artifactId)?.name??'器物去向',kind:'artifact',color:'#ae8b50',eventIds})}
 return out
}
export function octilinearPath(a:{x:number;y:number},b:{x:number;y:number},_offset=0){
 if(a.y===b.y)return `M ${a.x} ${a.y} H ${b.x}`
 return octilinearMetroPath(a,b)
}
export function pathPoints(path:string){
 const tokens=path.match(/[MLHV]|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)??[],points:Array<{x:number;y:number}>=[];let x=0,y=0
 for(let i=0;i<tokens.length;){const c=tokens[i++];if(c==='M'||c==='L'){x=Number(tokens[i++]);y=Number(tokens[i++])}else if(c==='H')x=Number(tokens[i++]);else if(c==='V')y=Number(tokens[i++]);points.push({x,y})}return points
}
export function directionOnPath(path:string,zoom:number){
 const points=pathPoints(path),scale=Math.max(.18,zoom),clearance=30/scale
 const segments=points.slice(1).map((to,index)=>{const from=points[index],length=Math.hypot(to.x-from.x,to.y-from.y);return {from,to,length}}).filter(segment=>segment.length>0)
 const total=segments.reduce((sum,segment)=>sum+segment.length,0)
 if(total<=clearance*2)return null
 let travelled=0
 const eligible=segments.map(segment=>{const middle=travelled+segment.length/2;travelled+=segment.length;return {...segment,middle}}).filter(segment=>segment.middle>clearance&&total-segment.middle>clearance)
 const segment=eligible.sort((a,b)=>b.length-a.length)[0]
 if(!segment)return null
 return {x:(segment.from.x+segment.to.x)/2,y:(segment.from.y+segment.to.y)/2,angle:Math.atan2(segment.to.y-segment.from.y,segment.to.x-segment.from.x)*180/Math.PI}
}
export function pathTouches(path:string,p:{x:number;y:number},radius=30){const ps=pathPoints(path);return ps.slice(1).some((b,i)=>{const a=ps[i],dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)<radius})}
function avoidUnrelatedStops(a:TopologyStation,b:TopologyStation,all:TopologyStation[],offset:number){
 const obstacles=all.filter(s=>s.id!==a.id&&s.id!==b.id),clear=(path:string)=>obstacles.every(s=>!pathTouches(path,s))
 const first=octilinearPath(a,b,offset);if(clear(first))return first
 const sx=Math.sign(b.x-a.x)||1
 for(const lift of [-80,80,-160,160,-260,260,-400,400,-600,600,-900,900]){
  const y=Math.min(a.y,b.y)+lift+offset,x1=a.x+48*sx,x2=b.x-48*sx
  const candidate=`M ${a.x} ${a.y} L ${x1} ${a.y+offset} V ${y} H ${x2} V ${b.y+offset} L ${b.x} ${b.y}`
  if(clear(candidate))return candidate
 }
 // A break is safer than visually routing through a scene the person never experienced.
 return ''
}
export interface TopologyDarkNode {id:string;routeId:string;eventId:string;x:number;y:number;label:string;eventTitle:string;color:string}
export interface TopologyGeometry {stations:TopologyStation[];routes:TopologyRoute[];tracks:TopologyTrack[];darkNodes:TopologyDarkNode[];ranges:Array<{id:string;volumeId:string;title:string;x:number;width:number;count:number;collapsed:boolean;frame?:ModuleFrame}>;volumes:Array<{id:string;title:string;x:number;y?:number;width:number;sourceStart:number;sourceEnd:number;index:number}>;darkBand?:{y:number;height:number;lanes:Array<{routeId:string;y:number}>};width:number;height:number;errors:string[]}
/** Both drag feedback and saved layouts use this same anchor and routing pass. */
export function rerouteTopologyTracks(tracks:TopologyTrack[],stations:TopologyStation[],darkNodes:TopologyDarkNode[],part:'all'|'stations'|'projections'='all',onlyIds?:ReadonlySet<string>,stable=false,preview=false){
 const router=preview?previewMetroConnections:routeMetroConnections
 const routed=part==='projections'?[]:router(tracks.filter(track=>!track.projected),stations,{onlyIds,stable})
 const projected=part==='stations'?[]:router(tracks.filter(track=>track.projected).map(track=>({...track,from:`${track.routeId}:${track.from}`,to:`${track.routeId}:${track.to}`})),darkNodes,{onlyIds,stable})
 const paths=new Map([...routed,...projected].map(track=>[track.id,track]))
 return tracks.map(track=>{const next=paths.get(track.id);return next&&(next.path!==track.path||next.routing!==track.routing)?{...track,path:next.path,routing:next.routing}:track})
}
export interface TopologyOptions {realDarkEvents?:boolean;scope:string;order:'story'|'reading';perspective:Perspective;coreOnly:boolean;relationship?:boolean;artifactId?:string;legacyRelations?:boolean;locateEventId?:string}
export function buildTopology(project:ProjectData,visible:StoryEvent[],prefs:TopologyPreferences,options:TopologyOptions,previous?:TopologyGeometry):TopologyGeometry {
 const graph=makeNarrativeGraph(project),raw=new Map(project.events.map(e=>[e.id,e])),shown=new Map(visible.map(e=>[e.id,e]))
 const routeBreaks=narrativeRouteBreaks(project),isBroken=(routeId:string,from:string,to:string)=>routeBreaks.some(item=>item.routeId===routeId&&(item.from===from&&item.to===to||item.from===to&&item.to===from))
 const scope=options.scope==='first'?project.volumes[0]?.id:options.scope
 const collapsed=new Set(project.collapsedEventIds),hidden=(event:StoryEvent)=>{if(options.perspective==='author'&&event.id===options.locateEventId)return false;let p=event.parentEventId;const seen=new Set<string>();while(p&&!seen.has(p)){if(collapsed.has(p))return true;seen.add(p);p=raw.get(p)?.parentEventId??null}return false}
 const layoutScenes=visible.filter(e=>!isMacro(e)&&e.existenceStatus!=='rejected')
 const scenes=layoutScenes.filter(e=>(scope==='all'||e.volumeId===scope)&&!hidden(raw.get(e.id)!))
 let routes=topologyRoutes(project,scenes,options.perspective,options.relationship,options.artifactId)
 if(options.coreOnly)routes=routes.filter(r=>r.kind!=='character'||isCoreCharacter(project,r.entityId))
 routes.sort((a,b)=>{const rank=(route:TopologyRoute)=>{const manual=prefs.routeOrder.indexOf(route.id);if(manual>=0)return manual;const tier=route.kind==='character'?0:1;return prefs.routeOrder.length+tier*project.entities.length+project.entities.findIndex(entity=>entity.id===route.entityId)};return rank(a)-rank(b)})
 const stations:TopologyStation[]=[],ranges:TopologyGeometry['ranges']=[],volumes:TopologyGeometry['volumes']=[]
 const reading=readingOrder(project),readRank=new Map(reading.map((e,i)=>[e.id,i]));let origin=160
 const preferred=(id:string)=>{const manual=prefs.routeOrder.indexOf('character:'+id);if(manual>=0)return 260+manual*125;return ({'LEGACY-PERSON-A':370,'LEGACY-PERSON-B':660,'LEGACY-PERSON-C':820,'LEGACY-PERSON-D':220,'LEGACY-PERSON-J':590,'LEGACY-PERSON-I':1050} as Record<string,number>)[id]??(260+Math.abs([...id].reduce((n,c)=>n+c.charCodeAt(0),0)%7)*100)}
 const boundaries=[...project.volumeBoundaries].sort((a,b)=>a.x-b.x)
 for(const [vi,volume]of project.volumes.entries()){
  const local=layoutScenes.filter(e=>e.volumeId===volume.id),vStart=origin
  const stages=storyStages(project,volume.id)
  const sections=options.order==='reading'?[0]:[...new Set([...local.map(e=>eventEvidence(raw.get(e.id)!)?.stageOrder??99),...(options.perspective==='author'?stages.map(s=>s.order):[])])].sort((a,b)=>a===99?1:b===99?-1:a-b)
  const regularStart=origin,prehistory=options.order==='story'?sections.filter(sec=>sec<1):[]
  if(prehistory.length)origin-=prehistory.reduce((sum,sec)=>sum+(Math.max(1,local.filter(e=>eventEvidence(raw.get(e.id)!)?.stageOrder===sec).length)+1)*prefs.spacing+200,0)
  let enteredRegular=false
  for(const sec of sections){
   if(prehistory.length&&sec>=1&&!enteredRegular){origin=regularStart;enteredRegular=true}
   const section=local.filter(e=>options.order==='reading'||(eventEvidence(raw.get(e.id)!)?.stageOrder??99)===sec)
   const ordered=options.order==='reading'?[...section].sort((a,b)=>(readRank.get(a.id)??0)-(readRank.get(b.id)??0)):[...section].sort((a,b)=>a.timelinePosition-b.timelinePosition||a.id.localeCompare(b.id))
   const ids=new Set(ordered.map(e=>e.id)),level=new Map<string,number>()
   if(options.order==='reading')ordered.forEach((e,i)=>level.set(e.id,i))
   else{
    const parent=new Map(ordered.map(e=>[e.id,e.id]));const find=(id:string):string=>parent.get(id)===id?id:find(parent.get(id)!)
    for(const r of graph.relations.filter(r=>r.type==='parallel'&&ids.has(r.from)&&ids.has(r.to)&&r.status!=='conflict'))parent.set(find(r.to),find(r.from))
    const groups=[...new Set([...ids].map(find))],ranks=new Map(groups.map(id=>[id,0]));
    const links=graph.relations.filter(r=>r.type==='before'&&ids.has(r.from)&&ids.has(r.to)&&r.status!=='conflict')
    for(let n=0;n<groups.length;n++){let changed=false;for(const r of links){const a=find(r.from),b=find(r.to);if(a!==b&&(ranks.get(b)??0)<(ranks.get(a)??0)+1){ranks.set(b,(ranks.get(a)??0)+1);changed=true}}if(!changed)break}
    for(const e of ordered)level.set(e.id,ranks.get(find(e.id))??0)
   }
   const secStart=origin,columns=new Map<number,TopologyStation[]>(),maxLevel=Math.max(1,...level.values()),stage=stages.find(s=>s.order===sec)
   for(const e of ordered){
    const source=raw.get(e.id)!,meta=eventEvidence(source),unknown=source.placementStatus==='unplaced'||meta?.timeStatus==='unknown'||meta?.timeStatus==='conflict',people=travellers(source)
    let x=origin+80+(level.get(e.id)??0)*prefs.spacing,y=people.length?people.reduce((n,id)=>n+preferred(id),0)/people.length:1180
    if(unknown)y=1360
    else if(people.length)y+=((sec<99?sec:vi)%3-1)*80
    const column=columns.get(level.get(e.id)??0)??[];while(column.some(s=>Math.abs(s.y-y)<82))y+=100
    const custom=options.perspective==='author'?prefs.positions[options.order+':'+e.id]:undefined
    const modulePosition=options.perspective==='author'&&options.order==='story'&&stage?prefs.moduleFrames?.[stage.id]:undefined
    if(modulePosition&&!custom)x+=modulePosition.x-secStart
    // Author coordinates are display choices, never chronology constraints.
    if(custom){x=custom.x;y=custom.y}
    const station:TopologyStation={id:e.id,event:e,x,y,unknown,routeIds:routes.filter(r=>r.eventIds.includes(e.id)).map(r=>r.id),interchange:coPresentFor(source).some(g=>g.filter(id=>routes.some(r=>r.kind==='character'&&r.entityId===id)).length>=2),badges:options.perspective==='author'?[...new Set([...(meta?.badges??[]),...eventBadges(source,project)])]:[],death:options.perspective==='author'&&!!meta?.deathOf?.length,important:options.perspective==='author'&&(e.intensity==='climax'||e.structuralRoles.includes('volumeEnding')||!!meta?.deathOf?.length)}
    stations.push(station);column.push(station);columns.set(level.get(e.id)??0,column)
   }
   const width=(maxLevel+1)*prefs.spacing+200
   if(options.order==='story'&&stage)ranges.push({volumeId:volume.id,id:stage.id,title:stage.title,x:secStart,width,count:ordered.length,collapsed:collapsed.has(stage.id)})
   origin+=width
  }
  // Collapsed sections remain operable range headers, never substitute station dots.
  const width=Math.max(700,origin-vStart);volumes.push({id:volume.id,title:options.perspective==='author'?volume.title:`第 ${vi+1} 卷`,index:vi,x:vStart,width,sourceStart:boundaries[vi]?.x??vi*1400,sourceEnd:boundaries[vi+1]?.x??(vi+1)*1400});origin=vStart+width+100
 }
 // Events without a chapter still exist on the free canvas; they are not a fake chapter.
 for(const [i,e] of layoutScenes.filter(e=>!project.volumes.some(v=>v.id===e.volumeId)).entries()){
  const source=raw.get(e.id)!,meta=eventEvidence(source),custom=options.perspective==='author'?prefs.positions[options.order+':'+e.id]:undefined
  stations.push({id:e.id,event:e,x:custom?.x??origin+80+i*prefs.spacing,y:custom?.y??1360,unknown:source.placementStatus==='unplaced'||meta?.timeStatus==='unknown'||meta?.timeStatus==='conflict',routeIds:routes.filter(r=>r.eventIds.includes(e.id)).map(r=>r.id),interchange:coPresentFor(source).some(g=>g.filter(id=>routes.some(r=>r.kind==='character'&&r.entityId===id)).length>=2),badges:options.perspective==='author'?[...new Set([...(meta?.badges??[]),...eventBadges(source,project)])]:[],death:options.perspective==='author'&&!!meta?.deathOf?.length,important:options.perspective==='author'&&(e.intensity==='climax'||e.structuralRoles.includes('volumeEnding')||!!meta?.deathOf?.length)})
 }
 const darkBoundaryY=prefs.darkBoundaryY??Math.max(1180,...stations.map(station=>station.y+170))
 if(options.perspective==='author')for(const station of stations){const region=prefs.eventRegions?.[station.id]??(options.realDarkEvents&&station.event.narrativeExposure==='offstage'?'dark':undefined);if(region==='dark'&&station.y<darkBoundaryY)station.y=darkBoundaryY+95;if(region==='light'&&station.y>=darkBoundaryY)station.y=darkBoundaryY-85}
 if(options.order==='story'&&options.perspective==='author')alignChapterModules(project,{stations,ranges},prefs,darkBoundaryY)
 alignChapterHeadings({stations,ranges,volumes})
 // Filtering is a view operation: switching between a chapter and the whole book
 // must not change the coordinates used by saved node and module positions.
 stations.splice(0,stations.length,...stations.filter(s=>(scope==='all'||s.event.volumeId===scope)&&!hidden(raw.get(s.id)!)))
 ranges.splice(0,ranges.length,...ranges.filter(r=>scope==='all'||r.volumeId===scope))
 for(const volume of volumes)if(scope!=='all'&&volume.id!==scope)volume.width=0
 const stationMap=new Map(stations.map(s=>[s.id,s]))
 const tracks:TopologyTrack[]=[]
 for(const route of routes){
  // Membership is visible even for a single mention or remote participant. Legacy
  // automatic travel paths still require the original physical/action evidence.
  const members=stations.filter(s=>route.eventIds.includes(s.id)&&!s.unknown&&(route.kind==='character'?travellers(s.event).includes(route.entityId):route.kind==='faction'?s.event.factions.some(f=>f.entityId===route.entityId&&['actor','instigator','opponent','target'].includes(f.role)):true))
  if((route.kind==='mystery'||route.kind==='relationship'||route.kind==='artifact')&&!narrativeEvidence(project).explicitAssociations){
   const ordered=[...members].sort((a,b)=>(readRank.get(a.id)??0)-(readRank.get(b.id)??0))
   for(let i=1;i<ordered.length;i++){const a=ordered[i-1],b=ordered[i];if(isBroken(route.id,a.id,b.id))continue;const path=avoidUnrelatedStops(a,b,stations,-55),longSpan=Math.abs(b.x-a.x)>prefs.spacing*3
    let state:TopologyTrackState='clear'
    if(route.kind==='mystery'){
     const secret=project.entities.find(entity=>entity.id===route.entityId),stage=secret?secretStageAtEvent(b.event,secret):null
     state=a.event.writingStatus==='unwritten'||b.event.writingStatus==='unwritten'?'planned':stage==='revealed'?'clear':'hidden'
    }
    tracks.push({id:route.id+':'+a.id+':'+b.id,routeId:route.id,from:a.id,to:b.id,path,dormant:false,longSpan,state,semantics:'narrative-association'})}
  }else if(!['mystery','relationship','artifact'].includes(route.kind)&&narrativeEvidence(project).mapConnections!=='explicit'){
   for(const a of members)for(const b of members){
    const precedes=(x:string,y:string)=>graph.before(x,y)
    if(!precedes(a.id,b.id)||members.some(c=>c.id!==a.id&&c.id!==b.id&&precedes(a.id,c.id)&&precedes(c.id,b.id)))continue
    if(route.kind==='character'&&!graph.canConnect(route.entityId,a.id,b.id))continue
    if(isBroken(route.id,a.id,b.id))continue
    // Reading-order display may go backwards spatially; the factual direction remains explicit.
    const shared=routes.filter(r=>r.kind!=='mystery'&&r.eventIds.includes(a.id)&&r.eventIds.includes(b.id)),offset=(shared.findIndex(r=>r.id===route.id)-(shared.length-1)/2)*7
    const threadRef=route.kind==='plot'?b.event.threads.find(item=>item.threadId===route.entityId):undefined
    const state:TopologyTrackState=a.event.writingStatus==='unwritten'||b.event.writingStatus==='unwritten'?'planned':threadRef?.prominence==='dormant'||threadRef?.lifecycleStage==='sleeping'?'dormant':threadRef?.prominence==='background'||threadRef?.lifecycleStage==='seeded'?'hidden':'clear'
    tracks.push({id:route.id+':'+a.id+':'+b.id,routeId:route.id,from:a.id,to:b.id,path:avoidUnrelatedStops(a,b,stations,offset),dormant:state==='dormant',state,semantics:route.kind==='character'?'experience-order':'recorded-order'})
   }
  }
 }
 const relationColors={before:'#b3814d',parallel:'#6e91a8',causes:'#b55f4e',foreshadows:'#8b6ba5',paysOff:'#9a7b3f',related:'#9574ae'}
 const assignedKinds:Record<string,TopologyRoute['kind']>={character:'character',faction:'faction',plot:'plot',secret:'mystery',artifact:'artifact',relationship:'relationship'}
 for(const relation of canonicalNarrativeRelations(graph.relations).filter(r=>r.mapCreated||options.legacyRelations)){
  if(relation.mapPresentation==='route'&&options.coreOnly&&relation.routeId?.startsWith('character:')&&!isCoreCharacter(project,relation.routeId.slice(10)))continue
  if(relation.routeId?.startsWith('artifact:')&&relation.routeId!=='artifact:'+options.artifactId)continue
  if(relation.routeId?.startsWith('relationship:')&&!options.relationship)continue
  if(options.perspective!=='author'&&relation.routeId&&!routes.some(r=>r.id===relation.routeId))continue
  const a=stationMap.get(relation.from),b=stationMap.get(relation.to);if(!a||!b)continue
  if(relation.routeId?.startsWith('character:')&&relation.mapPresentation!=='association'&&relation.type==='before'){
   const person=relation.routeId.slice(10),physical=[a,b].every(station=>presenceFor(station.event).some(item=>item.entityId===person&&item.mode==='physical'))
   if(physical&&!graph.canConnect(person,a.id,b.id))continue
  }
  const indirect=relation.routeId?.startsWith('character:')&&[a,b].some(station=>presenceFor(station.event).some(item=>item.entityId===relation.routeId!.slice(10)&&item.mode!=='physical'))
  const recordedState:TopologyTrackState=relation.status==='conflict'?'conflict':relation.displayStyle??(relation.status==='draft'?'planned':'clear')
  const state:TopologyTrackState=indirect&&recordedState==='clear'?'hidden':recordedState,label=`${relation.status==='draft'?'待定 · ':relation.status==='conflict'?'冲突 · ':''}${relationNames[relation.type]}`
  let assigned=relation.routeId?routes.find(route=>route.id===relation.routeId):undefined
  if(!assigned&&relation.routeId){
   const divider=relation.routeId.indexOf(':'),prefix=relation.routeId.slice(0,divider),entityId=relation.routeId.slice(divider+1),entity=project.entities.find(item=>item.id===entityId)??project.edges.filter(item=>item.id===entityId).map(item=>({id:item.id,name:item.label,defaultColor:'#b18292'}))[0],kind=assignedKinds[prefix]
   if(entity&&kind){assigned={id:relation.routeId,entityId,label:entity.name,kind,color:kind==='mystery'?(normalizeTopologyColor(entity.defaultColor)??'#9574ae'):kind==='plot'?(normalizeTopologyColor(entity.defaultColor)??'#b1914c'):topologyColor(entity.id,entity.defaultColor),eventIds:[]};routes.push(assigned)}
  }
  if(assigned){assigned.eventIds=[...new Set([...assigned.eventIds,a.id,b.id])];a.routeIds=[...new Set([...a.routeIds,assigned.id])];b.routeIds=[...new Set([...b.routeIds,assigned.id])]}
  const existing=assigned?tracks.find(t=>((t.from===a.id&&t.to===b.id)||(relation.type==='parallel'&&t.from===b.id&&t.to===a.id))&&t.routeId===assigned.id):undefined
  if(existing&&!existing.relationId){Object.assign(existing,{relationId:relation.id,relationType:relation.type,relationStatus:relation.status,mapCreated:!!relation.mapCreated,state,semantics:'explicit-relation' as const});continue}
  const routeId=assigned?.id??'narrative:'+relation.id
  if(!assigned)routes.push({id:routeId,entityId:relation.id,label,kind:'narrative',color:relationColors[relation.type],eventIds:[a.id,b.id]})
  const trackId=relation.mapTrackId&&!tracks.some(t=>t.id===relation.mapTrackId)?relation.mapTrackId:'relation:'+relation.id
  tracks.push({id:trackId,routeId,from:a.id,to:b.id,path:avoidUnrelatedStops(a,b,stations,-35)||octilinearPath(a,b,-35),longSpan:relation.mapPresentation==='association'?Math.abs(b.x-a.x)>prefs.spacing*3:undefined,dormant:state==='dormant',state,semantics:relation.mapPresentation==='association'?'narrative-association':relation.mapPresentation==='route'?(assigned?.kind==='character'?'experience-order':'recorded-order'):'explicit-relation',relationId:relation.id,relationType:relation.type,relationStatus:relation.status,mapCreated:!!relation.mapCreated})
 }
 const spatialDarkTracks=new Set<string>()
 for(const track of tracks){const a=stationMap.get(track.from),b=stationMap.get(track.to);if(a&&b&&(a.y>=darkBoundaryY||b.y>=darkBoundaryY)){if(!['planned','conflict','dormant'].includes(track.state??'')&&!track.relationId)track.state='hidden';track.layer='dark';spatialDarkTracks.add(track.id)}}
  const projectedHidden=options.realDarkEvents?[]:tracks.filter(track=>track.state==='hidden'&&!spatialDarkTracks.has(track.id))
  const proxyRouteIds=options.realDarkEvents?[]:[...new Set([...projectedHidden.map(track=>track.routeId),...routes.filter(route=>route.kind==='mystery'&&route.eventIds.some(id=>!tracks.some(t=>t.routeId===route.id&&(t.from===id||t.to===id)))).map(route=>route.id)])]
  const darkRouteIds=[...new Set([...proxyRouteIds,...tracks.filter(track=>spatialDarkTracks.has(track.id)).map(track=>track.routeId)])]
 let darkBand:TopologyGeometry['darkBand']
 const darkNodes:TopologyDarkNode[]=[]
  if(darkRouteIds.length||options.perspective==='author'){
   const y=darkBoundaryY,lanes=darkRouteIds.map((routeId,index)=>({routeId,y:y+78+index*58}))
  const laneMap=new Map(lanes.map(lane=>[lane.routeId,lane.y])),stationById=new Map(stations.map(station=>[station.id,station])),darkPosition=prefs.darkNodePositions??{}
   for(const routeId of proxyRouteIds){
   const route=routes.find(item=>item.id===routeId),laneY=laneMap.get(routeId)
   if(!route||laneY===undefined)continue
   const ids=new Set(route.eventIds)
   for(const track of projectedHidden.filter(item=>item.routeId===routeId)){ids.add(track.from);ids.add(track.to)}
   for(const eventId of ids){
    const station=stationById.get(eventId);if(!station)continue
    const id=`${routeId}:${eventId}`,saved=darkPosition[id]
    darkNodes.push({id,routeId,eventId,x:saved?.x??station.x,y:saved?.y??laneY,label:route.label,eventTitle:station.event.title,color:route.color})
   }
  }
  const darkNodeMap=new Map(darkNodes.map(node=>[node.id,node]))
  for(const track of projectedHidden){
   const a=darkNodeMap.get(`${track.routeId}:${track.from}`),b=darkNodeMap.get(`${track.routeId}:${track.to}`)
   if(!a||!b)continue
   track.path=octilinearPath(a,b)
   track.projected=true
   track.layer='dark'
  }
   darkBand={y,height:Math.max(prefs.darkAreaSize?.height??320,116+darkRouteIds.length*58,...stations.filter(station=>station.y>=y).map(station=>station.y-y+130),...darkNodes.map(node=>node.y-y+130)),lanes}
 }
 const previousTracks=new Map(previous?.tracks.map(track=>[track.id,track]))
 const routedTracks=rerouteTopologyTracks(tracks.map(track=>{const old=previousTracks.get(track.id);return old&&old.from===track.from&&old.to===track.to&&old.projected===track.projected?{...track,path:old.path,routing:old.routing}:track}),stations,darkNodes,'all',undefined,!!previous)
 const height=Math.max(1250,...stations.map(s=>s.y+180),darkBand?darkBand.y+darkBand.height+90:0)
 return {stations,routes,tracks:routedTracks,darkNodes,ranges,volumes,darkBand,width:Math.max(origin,...stations.map(s=>s.x+200),...darkNodes.map(node=>node.x+200)),height,errors:graph.errors}
}
import type {FlowLayout} from './foreshadowing-flow.ts'
