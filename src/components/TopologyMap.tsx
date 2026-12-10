import {roundedMetroPath} from '../metro-path-display'
import {useRememberedMapView} from './useRememberedMapView'
import {DarkEventCreator} from './InformationPanel'
import {echoKind,echoLabels,informationStatus,informationEvents} from '../information-model'
import {moduleFrame,moduleDropTarget,moduleDropLayout,prepareModuleResize} from '../module-layout'
import {moveTopologyNode} from '../topology-model'
import {ModuleControls} from './ModuleControls'
import {MapChapterHeaders} from './MapChapterHeaders'
import {alignChapterHeadings} from '../chapter-map-layout'
import {useModuleGesture} from './useModuleGesture'
import {stationRings,trackAppearance} from '../topology-appearance'
import {useCallback,useEffect,useMemo,useRef,useState,type CSSProperties,type ReactNode} from 'react'
import {ReactFlow,ReactFlowProvider,ViewportPortal,Background,useReactFlow,useStore,type Node,type NodeProps} from '@xyflow/react'
import {useAppStore} from '../store'
import {useAuthorUI} from '../author-ui'
import {useRailUI} from '../rail-ui'
import {visibleEvents,linkedEvents} from '../author-view'
import {defaultTopologyPreferences,octilinearPath,topologyColor,type TopologyStation,type TopologyTrack} from '../topology-layout'
import {useTopologyPreferences} from '../topology-preferences'
import {eventEvidence,isMacro,narrativeEvidence} from '../narrative'
import './topology.css'
import '../rail.css'
import {useModuleColors,moduleColorStyle} from './MapBackgroundControl'
import {EventActionPanel} from './EventActionPanel'
import {useConnectionUI} from '../connection-ui'
import {stageForEvent,storyStages,stageEventIds} from '../story-structure'
import {useTopologyModel} from './useTopologyModel'
import type {TopologyGeometry} from '../topology-layout'
import {useTopologyDrag} from './useTopologyDrag'
import {useRouteEdit} from '../route-edit-ui'
import {RouteSequenceEditor} from './RouteSequenceEditor'
import {useStableMapNodes} from './useStableMapNodes'
import {useShallow} from 'zustand/react/shallow'
import {useMapPress,type MapPress} from './useMapPress'
import {useKeyboardScope} from './useKeyboardScope'
import {EventDeleteConfirmation} from './EventDeleteConfirmation'
import {topologyStationSymbols,topologyReadability,topologySharedTrackIds,topologyTrackSizing} from '../topology-symbols'
import {MapSymbolGuide} from './MapSymbolGuide'
import {Station,lowLuma,placeCaptions} from './TopologyStation'
import {DarkAreaControls,useDarkAreaEdges} from './DarkAreaControls'
import {mapLayoutEffects} from '../map-layout-effects'
import type {MapRegion} from '../map-region'
import {insertionMapPoint} from '../insert-on-connection'
import {tracksAtDrop} from '../track-drop'
import {MapContextMenu,type MapContextPoint} from './MapContextMenu'
import {pointInsideModule} from '../module-containment'
import {eventBelongsToLine,lineKind} from '../line-membership'

type DarkStationData={label:string;eventTitle:string;color:string;selected:boolean;author:boolean;showCaption:boolean;open:()=>void;press:MapPress}
function DarkStation({data:d}:NodeProps<Node<DarkStationData,'darkStation'>>){
 const clicked=useRef(false),zoom=useStore(state=>state.transform[2]),scale=Math.max(.25,zoom)
 return <div className={`network-dark-station ${d.selected?'selected':''}`}>
   <button className={d.author?'dark-station-hit':'dark-station-hit nodrag nopan'} aria-label={`暗线节点：${d.label}`} onPointerDown={event=>{clicked.current=false;d.press(event,()=>{clicked.current=true;d.open()})}} onClick={event=>{event.stopPropagation();if(!clicked.current||event.detail===0)d.open();clicked.current=true}} title={`${d.label}\n锚定事件：${d.eventTitle}\n${d.author?'按住圆点拖动；点击编辑设定。':'作者暗线'}`} style={{width:topologyReadability.nodeHitSize/zoom,height:topologyReadability.nodeHitSize/zoom,left:10-topologyReadability.nodeHitSize/zoom/2,top:10-topologyReadability.nodeHitSize/zoom/2,border:0,background:'transparent'}}><span className="dark-station-dot" style={{width:18/zoom,height:18/zoom,borderWidth:topologyReadability.nodeStroke/zoom,borderColor:d.color}}/></button>
  {d.showCaption&&<div className="network-dark-caption" style={{fontSize:13/scale,left:10+18/zoom}}><strong>{d.label}</strong><small>{d.eventTitle}</small></div>}
 </div>
}
type Box={id:string;x:number;y:number;locked:boolean}
type DropItem={track:TopologyTrack;point:{x:number;y:number;distance:number};afterEventId?:string}
type SourceChoice={eventId:string;item:DropItem;routes:Array<{id:string;label:string}>}
function SourceLineChoice({choice,onChoose,onClose}:{choice:SourceChoice;onChoose:(id:string)=>void;onClose:()=>void}){
 const root=useRef<HTMLElement>(null);useKeyboardScope(root,{dialog:true,onCancel:onClose})
 return <section ref={root} tabIndex={-1} className="connection-panel route-drop-choice" role="dialog" aria-label="选择要移出的旧线"><header><h3>选择要移出的旧线</h3><button aria-label="取消转移" onClick={onClose}>×</button></header><p className="connection-help">此事件属于多条线，请选择要移出的旧线；其他线路保留。</p>{choice.routes.map(route=><button className="connection-owner" key={route.id} onClick={()=>onChoose(route.id)}>{route.label}<span>{({character:'人物线',plot:'故事线',faction:'势力线',secret:'谜团与暗线'} as Record<string,string>)[route.id.split(':')[0]]}{route.id===choice.item.track.routeId?' · 只调整顺序':''}</span></button>)}</section>
}
function Annotation({data:d}:NodeProps<Node<{s:TopologyStation;box:Box;author:boolean;open:()=>void;lock:()=>void},'annotation'>>){return <article className="network-annotation" data-annotation-event={d.s.id}><div className="annotation-grip">外挂说明{d.author&&<button className="nodrag" onClick={d.lock}>{d.box.locked?'解锁':'固定'}</button>}</div><button className="nodrag" onClick={d.open}>{d.s.event.title}</button><p>{d.s.event.observableOutcome||'内容待补；点击站点编辑。'}</p><small>{d.s.interchange?'有原文依据的共同场景':'独立场景／参与方式见详情'}</small></article>}
function Boundary({data:d}:NodeProps<Node<{label:string;height:number;locked:boolean;toggle:()=>void;author:boolean},'boundary'>>){return <div className="network-boundary" style={{height:d.height}}><div className="boundary-grip">↔ {d.label}</div>{d.author&&<button className="nodrag" onClick={d.toggle}>{d.locked?'解锁':'锁定'}</button>}</div>}
function ViewportY({children}:{children:(y:number)=>ReactNode}){return children(useStore(state=>state.transform[1]))}
const nodeTypes={station:Station,darkStation:DarkStation,annotation:Annotation,boundary:Boundary}
function trackMeaning(kind:string,semantics:string){
 if(semantics==='explicit-relation')return '明确关系'
 if(kind==='plot')return '故事推进'
 if(kind==='character')return '人物经历'
 if(kind==='faction')return '势力行动'
 if(kind==='mystery')return '线索推进'
 if(kind==='relationship')return '人物关系变化'
 if(kind==='artifact')return '器物轨迹'
 return '待定关系'
}
function BoundaryConfirmation({onApply,onCancel}:{onApply:(reassign:boolean)=>void;onCancel:()=>void}){
 const root=useRef<HTMLDivElement>(null)
 useKeyboardScope(root,{dialog:true,onConfirm:()=>onApply(false),onCancel})
 return <div ref={root} tabIndex={-1} role="dialog" aria-label="移动卷界线" className="rail-boundary-confirm"><strong>移动卷界线</strong><p>仅移动界线不会改变事件卷属；重新归卷按记录中的时间位置执行，ID 保持不变。</p><button onClick={()=>onApply(false)}>只移动界线 <kbd>Space</kbd></button><button onClick={()=>onApply(true)}>应用并调整卷归属</button><button onClick={onCancel}>取消 <kbd>Esc</kbd></button></div>
}

export {TopologyFilter} from './RouteFilter'
export {TopologyToolbar} from './MapToolbar'
function Canvas({onOpenInformation}:{onOpenInformation:(kind:'unclassified'|'foreshadow')=>void}){
 const app=useAppStore(useShallow(state=>({project:state.project,selection:state.selection,inspectorOpen:state.inspectorOpen,search:state.search,select:state.select,setInspectorOpen:state.setInspectorOpen,updateVolumeBoundary:state.updateVolumeBoundary,moveVolumeBoundary:state.moveVolumeBoundary,toggleEventCollapsed:state.toggleEventCollapsed}))),ui=useAuthorUI(),rail=useRailUI(),layout=useTopologyPreferences(),flow=useReactFlow(),zoom=useStore(state=>state.transform[2]),author=ui.perspective==='author'
 const connectionUI=useConnectionUI(),edit=useRouteEdit(),composing=author?edit.draft:null
 const finishSequence=()=>{if(!composing)return;try{useAppStore.getState().saveRouteSequence(composing);edit.close();setNotice('线路编排已保存，可用 Ctrl＋Z 整体撤销。');canvas.current?.focus({preventScroll:true})}catch(error){useRouteEdit.setState({message:error instanceof Error?error.message:String(error)})}}
 const cancelSequence=()=>{edit.close();canvas.current?.focus({preventScroll:true})}
 const prefs=layout.entries[app.project.id]?.current??defaultTopologyPreferences(),canvas=useRef<HTMLDivElement>(null),directSelection=useRef('')
 const darkResizeRef=useRef<{startClientY:number;startY:number;y:number}|null>(null),ctrlDrag=useRef(false)
 const beginPress=useMapPress()
 const [deleteEventId,setDeleteEventId]=useState('')
 const [hover,setHover]=useState(''),[pending,setPending]=useState<{id:string;time:number;x:number}|null>(null),[notice,setNotice]=useState(''),[selectedTrackId,setSelectedTrackId]=useState(''),[darkCreate,setDarkCreate]=useState(false),[darkResize,setDarkResize]=useState<{startClientY:number;startY:number;y:number}|null>(null),[dropHighlights,setDropHighlights]=useState<string[]>([]),[dropChoice,setDropChoice]=useState<{eventId:string;items:DropItem[]}|null>(null)
 const [mapMenu,setMapMenu]=useState<MapContextPoint|null>(null)
 const [sourceChoice,setSourceChoice]=useState<SourceChoice|null>(null)
 useEffect(()=>{if(!connectionUI.request)setSelectedTrackId('')},[connectionUI.request])
 const visible=useMemo(()=>visibleEvents(app.project,ui.perspective,ui.cursorId,ui.characterId),[app.project,ui.perspective,ui.cursorId,ui.characterId])
 const routeCache=useRef<TopologyGeometry|null>(null)
 const geometry=useTopologyModel(app.project,visible,prefs,{realDarkEvents:true,scope:rail.scope,order:rail.order,perspective:ui.perspective,coreOnly:rail.coreOnly,relationship:ui.relationship,artifactId:ui.artifactId,legacyRelations:author&&rail.legacyRelations,locateEventId:app.selection?.id===rail.locateEventId?rail.locateEventId:undefined},routeCache)
 const dragControl=useTopologyDrag(geometry,routeCache),{drag}=dragControl
 const moduleControl=useModuleGesture({geometry:dragControl.geometry,prefs,project:app.project,zoom,enabled:author&&rail.order==='story'&&!composing&&!drag,context:rail.scope+':'+rail.order,cache:routeCache,onSaved:setNotice})
 const g=moduleControl.geometry,framePrefs=author&&rail.order==='story'?prefs:{},frames=new Map(g.ranges.map(range=>[range.id,moduleControl.preview?.frames[range.id]??moduleFrame(range,g,framePrefs)]))
 const openTrack=(track:TopologyTrack,point:{x:number;y:number})=>{
  const a=g.stations.find(s=>s.id===track.from),b=g.stations.find(s=>s.id===track.to);if(!a||!b)return
  const placement=insertionMapPoint(a,b,point,g.darkBand?.y);point=placement.point
  const nearest=Math.abs(point.x-a.x)<=Math.abs(point.x-b.x)?a:b,range=rail.order==='story'?[...g.ranges].reverse().find(r=>{const f=frames.get(r.id)!;return point.x>=f.x&&point.x<=f.x+f.width&&(point.y>=f.y&&point.y<=f.y+f.height||!!g.darkBand&&point.y>=g.darkBand.y)}):undefined
  const stage=range?storyStages(app.project,range.volumeId).find(s=>s.id===range.id):undefined,sharedStage=stageForEvent(app.project,a.event),otherStage=stageForEvent(app.project,b.event)
  useConnectionUI.getState().open({from:track.from,to:track.to,relationId:track.relationId,routeId:track.routeId,trackId:track.id,mapPoint:point,mapOrder:rail.order,region:placement.region,volumeId:stage?.volumeId??nearest.event.volumeId,stageId:stage?.id??(sharedStage?.id===otherStage?.id?sharedStage?.id:null),insertExisting:id=>performExisting(id,track,point)})
  setSelectedTrackId(track.id);app.select(null);app.setInspectorOpen(false)
 }
 const headingGeometry={stations:g.stations,ranges:g.ranges.map(r=>({...r,frame:frames.get(r.id)})),volumes:g.volumes.filter(v=>v.width>0).map(v=>({...v}))}
 if(moduleControl.active)alignChapterHeadings(headingGeometry)
 const selected=app.selection?.kind==='event'?app.selection.id:'',selectedEntity=app.selection?.kind==='entity'?app.selection.id:'',overview=zoom<.23,linked=new Set(ui.highlightId?linkedEvents(app.project,ui.highlightId).map(e=>e.id):[])
 const hoverStation=useCallback((id:string)=>{if(!dragControl.active.current&&!moduleControl.active)setHover(id)},[dragControl.active,moduleControl.active])
 const active=useMemo(()=>new Set(g.routes.filter(r=>(r.kind==='narrative'?(!ui.routeIds.length||ui.routeIds.includes(r.id)):(r.kind==='relationship'?ui.relationship:r.kind==='artifact'?!!ui.artifactId:ui.lines.includes(r.kind))&&(!ui.routeIds.length||ui.routeIds.includes(r.id)))).map(r=>r.id)),[g.routes,ui.lines,ui.routeIds,ui.relationship,ui.artifactId])
 const echoRelations=new Map(narrativeEvidence(app.project).relations.filter(r=>echoKind(r)).map(r=>[r.id,r]))
 const visibleTracks=g.tracks.filter(track=>!(prefs.hiddenTracks??{})[track.id]&&(!author||!track.relationId||!echoRelations.has(track.relationId)||track.from===selected||track.to===selected||track.id===selectedTrackId))
 function performExisting(eventId:string,track:TopologyTrack,point:{x:number;y:number},afterEventId?:string,sourceRouteId?:string){
  const anchor=afterEventId?g.stations.find(s=>s.id===afterEventId):undefined,anchorStage=anchor?stageForEvent(app.project,anchor.event):undefined
  const drop=afterEventId&&anchor?{point,target:anchor.event.volumeId?{stageId:anchorStage?.id??null,volumeId:anchor.event.volumeId,title:anchorStage?.title??'篇章'}:null,blocked:!!app.project.events.find(e=>e.id===eventId)?.volumeLocked&&anchor.event.volumeId!==app.project.events.find(e=>e.id===eventId)?.volumeId}:rail.order==='story'?moduleDropTarget(app.project,g,prefs,eventId,point):{point,target:null,blocked:false}
  if(drop.blocked)throw Error('此事件已锁定篇章，不能拖入其他篇章。')
  const center=drop.point,region:MapRegion=g.darkBand&&center.y>=g.darkBand.y?'dark':'light',pinned=drop.target?moduleDropLayout(prepareModuleResize(app.project,g,prefs),eventId,center):{positions:{...prefs.positions,[rail.order+':'+eventId]:center}},effects=mapLayoutEffects(app.project.id,prefs,{...pinned,eventRegions:{...prefs.eventRegions,[eventId]:region}})
  const segment=(t:TopologyTrack)=>({from:t.from,to:t.to,routeId:t.routeId,relationId:t.relationId,trackId:t.id})
  useAppStore.getState().insertExistingOnMap({eventId,target:segment(track),segments:visibleTracks.map(segment),region,...(afterEventId?{afterEventId}:{}),...(sourceRouteId?{sourceRouteId}:{}),...(drop.target?{stage:{stageId:drop.target.stageId,volumeId:drop.target.volumeId}}:{})},effects)
  setDropChoice(null);setSourceChoice(null);setNotice(sourceRouteId&&sourceRouteId!==track.routeId?'已转移线路并更新关联，Ctrl＋Z 可一起撤销。':'已插入线路，前后连接与线路归属已更新。Ctrl＋Z 可一起撤销。')
 }
 function chooseDraggedTarget(eventId:string,item:DropItem){
  const event=app.project.events.find(e=>e.id===eventId);if(!event)throw Error('事件已不存在，请重新操作。')
  const routes=app.project.entities.flatMap(entity=>{const kind=lineKind(entity);return kind&&eventBelongsToLine(event,entity)?[{id:kind+':'+entity.id,label:entity.name}]:[]})
  setDropChoice(null)
  if(routes.length>1){setSourceChoice({eventId,item,routes});return}
  performExisting(eventId,item.track,item.point,item.afterEventId,routes[0]?.id)
 }
 function dropCandidates(eventId:string,point:{x:number;y:number}):DropItem[]{
  const candidates=visibleTracks.filter(t=>active.has(t.routeId)&&/^(character|plot|faction|secret):/.test(t.routeId)),anchor=g.stations.filter(s=>s.id!==eventId).map(s=>({s,d:Math.hypot(s.x-point.x,s.y-point.y)})).sort((a,b)=>a.d-b.d)[0]
  if(anchor&&anchor.d<=18/Math.max(.018,zoom)){
   const incident=candidates.filter(t=>t.from===anchor.s.id||t.to===anchor.s.id),routes=[...new Set([...incident.map(t=>t.routeId),...anchor.s.routeIds.filter(id=>active.has(id)&&/^(character|plot|faction|secret):/.test(id))])],items:DropItem[]=[]
   for(const route of routes){const outgoing=incident.filter(t=>t.routeId===route&&t.from===anchor.s.id&&t.to!==eventId);if(outgoing.length){for(const track of outgoing)items.push({track,point:{x:anchor.s.x+50/zoom,y:anchor.s.y,distance:anchor.d}})}else{const track=incident.find(t=>t.routeId===route&&t.to===anchor.s.id)??{id:'endpoint:'+route+':'+anchor.s.id,routeId:route,from:anchor.s.id,to:anchor.s.id,path:'',dormant:false,semantics:'recorded-order' as const};items.push({track,point:{x:anchor.s.x+70/zoom,y:anchor.s.y,distance:anchor.d},afterEventId:anchor.s.id})}}
   if(items.length)return items
  }
  return tracksAtDrop(candidates,eventId,point,zoom)
 }
 const sharedTracks=useMemo(()=>topologySharedTrackIds(g.tracks.filter(track=>!(prefs.hiddenTracks??{})[track.id])),[g.tracks,prefs.hiddenTracks])
 const dim=(s:TopologyStation)=>s.routeIds.length>0&&!s.routeIds.some(id=>active.has(id))||!!ui.highlightId&&!linked.has(s.id)||!!app.search&&!s.event.title.includes(app.search)
 // Place notes against committed geometry once. During a gesture they follow
 // their module without repeatedly jumping between collision-avoidance slots.
 const restingBoxes=useMemo(()=>{
  const boxes:Box[]=[]
  if(!overview&&rail.annotations!=='none')for(const s of geometry.stations.filter(s=>s.id===selected||s.id===hover||rail.annotations==='all'||s.important||prefs.annotations[s.id]?.locked)){
   const saved=author?prefs.annotations[s.id]:undefined,box:Box={id:s.id,x:s.x-100,y:s.y-200,locked:false,...saved}
   if(!saved){while(boxes.some(b=>Math.abs(box.x-b.x)<235&&Math.abs(box.y-b.y)<140)||geometry.stations.some(p=>p.x>box.x-30&&p.x<box.x+245&&p.y>box.y-30&&p.y<box.y+150))box.y-=155}
   boxes.push(box)
  }
  return boxes
 },[geometry,overview,rail.annotations,selected,hover,author,prefs.annotations])
 const boxes=restingBoxes.map(box=>{
  if(drag?.id==='annotation:'+box.id)return {...box,x:drag.x,y:drag.y}
  if(!moduleControl.active)return box
  const saved=author?moduleControl.annotations[box.id]:undefined
  if(saved)return {...box,...saved}
  const before=geometry.stations.find(s=>s.id===box.id)!,after=g.stations.find(s=>s.id===box.id)!
  return {...box,x:box.x+after.x-before.x,y:box.y+after.y-before.y}
 })
 const open=useCallback((id:string,connect=false)=>{
  if(author&&useRouteEdit.getState().draft){useRouteEdit.getState().append(id);canvas.current?.focus({preventScroll:true});return}
  const pending=useConnectionUI.getState().request
  if(author&&pending&&!pending.to){useConnectionUI.getState().pick(id);return}
  if(author&&connect&&selected&&selected!==id){useConnectionUI.getState().open({from:selected,to:id});setSelectedTrackId('');app.setInspectorOpen(false);return}
  setSelectedTrackId('');directSelection.current=id;app.select({kind:'event',id});app.setInspectorOpen(false);canvas.current?.focus({preventScroll:true})
 },[author,selected,app.select,app.setInspectorOpen]),bounds=[...app.project.volumeBoundaries].sort((a,b)=>a.x-b.x)
 const ringIndex=useMemo(()=>new Map(geometry.stations.map(station=>[station.id,stationRings(app.project,station,geometry.routes)])),[app.project.entities,geometry.stations,geometry.routes])
 const captions=useMemo(()=>placeCaptions(geometry.stations,geometry.tracks.filter(track=>!(prefs.hiddenTracks??{})[track.id]),zoom,selected,ui.growth,ringIndex),[geometry.stations,geometry.tracks,prefs.hiddenTracks,zoom,selected,ui.growth,ringIndex])
 const moduleColors=useModuleColors()
 const stageMembership=useMemo(()=>new Map(app.project.volumes.flatMap(v=>storyStages(app.project,v.id)).flatMap(stage=>stageEventIds(app.project,stage).map(id=>[id,stage.id] as const))),[app.project])
 const rangeById=new Map(g.ranges.map(r=>[r.id,r]))
 const menuTarget=(point:{x:number;y:number})=>{const dark=!!g.darkBand&&point.y>=g.darkBand.y,range=rail.order==='story'?[...g.ranges].reverse().find(item=>{const f=frames.get(item.id)!;return point.x>=f.x&&point.x<=f.x+f.width&&(dark||point.y>=f.y&&point.y<=f.y+f.height)}):undefined,volume=range?.volumeId??g.volumes.find(item=>item.width>0&&point.x>=item.x&&point.x<=item.x+item.width)?.id??(rail.scope==='first'?app.project.volumes[0]?.id:rail.scope==='all'?null:rail.scope)??null;return {volumeId:volume,stageId:range?.id??null,region:dark?'dark' as const:'light' as const}}
 const menuEffects=(id:string,point:{x:number;y:number},region:MapRegion)=>mapLayoutEffects(app.project.id,prefs,{positions:{...prefs.positions,[rail.order+':'+id]:point},eventRegions:{...prefs.eventRegions,[id]:region},...(region==='dark'&&prefs.darkBoundaryY===undefined&&g.darkBand?{darkBoundaryY:g.darkBand.y}:{})})
 const createFromMenu=()=>{if(!mapMenu)return;const point=mapMenu.point,target=menuTarget(point);useAppStore.getState().createMapEvent(target,id=>menuEffects(id,point,target.region))}
 const placeFromMenu=(id:string)=>{if(!mapMenu)return;const event=app.project.events.find(item=>item.id===id);if(!event)throw Error('事件已不存在。');const clicked=menuTarget(mapMenu.point),crossVolume=!!clicked.volumeId&&clicked.volumeId!==event.volumeId;if(crossVolume&&event.volumeLocked)throw Error('此事件已锁定篇章，不能移入其他篇章。');const drop=rail.order==='story'?moduleDropTarget(app.project,g,prefs,id,mapMenu.point):{point:mapMenu.point,target:null,blocked:false};if(drop.blocked)throw Error('此事件已锁定篇章，不能移入其他篇章。');const point=crossVolume&&!drop.target?mapMenu.point:drop.point,target={volumeId:drop.target?.volumeId??clicked.volumeId??event.volumeId,stageId:drop.target?.stageId??(crossVolume?clicked.stageId:null),region:clicked.region};useAppStore.getState().placePendingEvent(id,target,menuEffects(id,point,target.region))}
 const moduleAt=(s:TopologyStation)=>{const range=s.y<(g.darkBand?.y??g.height)?rangeById.get(stageMembership.get(s.id)??''):undefined;return range?moduleColors.color(range.volumeId,range.id):undefined}
 const nodes:Node[]=[...g.stations.map(s=>({id:s.id,type:'station',position:drag?.id===s.id?{x:drag.x,y:drag.y}:{x:s.x-18,y:s.y-18},data:{s,rings:ringIndex.get(s.id)??[],colors:s.routeIds.map(id=>g.routes.find(r=>r.id===id)?.color??'#999'),selected:composing?composing.eventIds.includes(s.id):s.id===selected,dim:composing?false:dim(s),dark:!!g.darkBand&&s.y>=g.darkBand.y,inModule:!!moduleAt(s),moduleColor:moduleAt(s),badges:ui.growth,author,caption:captions.get(s.id),open,hover:hoverStation,press:beginPress},draggable:author,dragHandle:author?'.station-hit':undefined,selectable:false,deletable:false,zIndex:3})),...g.darkNodes.map(node=>({id:'dark:'+node.id,type:'darkStation',position:drag?.id==='dark:'+node.id?{x:drag.x,y:drag.y}:{x:node.x-10,y:node.y-10},data:{press:beginPress,label:node.label,eventTitle:node.eventTitle,color:node.color,selected:selectedEntity===g.routes.find(route=>route.id===node.routeId)?.entityId,author,showCaption:zoom>=.55||selectedEntity===g.routes.find(route=>route.id===node.routeId)?.entityId,open:()=>{const route=g.routes.find(item=>item.id===node.routeId);if(route){app.select({kind:'entity',id:route.entityId});app.setInspectorOpen(true)}}},draggable:author,dragHandle:author?'.dark-station-hit':undefined,selectable:false,deletable:false,zIndex:3})),...boxes.map(box=>({id:'annotation:'+box.id,type:'annotation',position:{x:box.x,y:box.y},data:{s:g.stations.find(s=>s.id===box.id)!,box,author,open:()=>open(box.id),lock:()=>layout.commit(app.project.id,{annotations:{...prefs.annotations,[box.id]:{x:box.x,y:box.y,locked:!box.locked}}})},draggable:author&&!box.locked,dragHandle:'.annotation-grip',selectable:false,deletable:false,zIndex:4}))]
 const displayed=g.volumes.filter(v=>v.width>0)
 for(const v of displayed){const i=v.index+1,b=bounds[i];if(!b)continue;const custom=prefs.boundaryPositions?.[b.id],x=author&&custom?.sourceTime===b.x?custom.x:v.x+v.width;nodes.push({id:'boundary:'+b.id,type:'boundary',position:drag?.id==='boundary:'+b.id?{x:drag.x,y:80}:{x,y:80},data:{label:author?b.label:'卷界线',height:g.height,locked:b.locked,author,toggle:()=>app.updateVolumeBoundary(b.id,{locked:!b.locked})},draggable:author&&!b.locked,dragHandle:'.boundary-grip',selectable:false,deletable:false,zIndex:1})}
 const fit=()=>{
  const located=author&&selected===rail.locateEventId?g.stations.find(s=>s.id===selected):undefined
  if(located)return flow.setCenter(located.x,located.y,{zoom:Math.max(.65,zoom),duration:220})
  const focusedFrame=rail.order==='story'?frames.get(rail.focusStage):undefined
  if(focusedFrame)return flow.fitBounds(focusedFrame,{padding:.15,duration:220})
  const targets=rail.focusStage&&rail.order==='story'?g.stations.filter(s=>stageForEvent(app.project,app.project.events.find(e=>e.id===s.id)!)?.id===rail.focusStage):g.stations
  if(!targets.length){const frame=frames.get(rail.focusStage),volumes=headingGeometry.volumes;if(frame)void flow.fitBounds(frame,{padding:.15,duration:180});else if(volumes.length){const x=Math.min(...volumes.map(v=>v.x)),right=Math.max(...volumes.map(v=>v.x+v.width));void flow.fitBounds({x,y:-80,width:right-x,height:520},{padding:.15,duration:180})}return}
  const headings=rail.focusStage?[]:headingGeometry.volumes,includeDark=!!g.darkBand&&!rail.focusStage,x=Math.min(...targets.map(s=>s.x),...headings.map(v=>v.x),...(includeDark?[darkFrame.x]:[]))-130,y=Math.min(...targets.map(s=>s.y),...headings.map(v=>(v.y??40)-60))-130,w=Math.max(...targets.map(s=>s.x),...headings.map(v=>v.x+v.width),...(includeDark?[darkFrame.x+darkFrame.width]:[]))-x+190,bottom=rail.focusStage?Math.max(...targets.map(s=>s.y))+100:g.darkBand?g.darkBand.y+darkFrame.height:Math.max(...targets.map(s=>s.y))+40,h=bottom-y+70
  return flow.fitBounds({x,y,width:w,height:h},{padding:.12,duration:220})
 }
 const fitRef=useRef(fit);fitRef.current=fit
 const rememberViewport=useRememberedMapView(JSON.stringify([app.project.id,'rail',rail.scope,rail.order,rail.focusStage,rail.focusMode,ui.perspective,ui.cursorId]),g.stations.length>0,rail.focusRequest,()=>fitRef.current(),author&&!!rail.locateEventId&&selected===rail.locateEventId)
 const placedCreation=useRef('')
 useEffect(()=>{
  const state=useAppStore.getState(),station=g.stations.find(item=>item.id===selected),element=canvas.current
  if(!author||state.selectionOrigin!=='new'||!station||!element||placedCreation.current===selected)return
  placedCreation.current=selected
  const rect=element.getBoundingClientRect(),center=flow.screenToFlowPosition({x:rect.left+rect.width*.5,y:rect.top+rect.height*.5})
  const stage=rail.order==='story'?stageForEvent(app.project,station.event):undefined,frame=stage&&frames.get(stage.id),dark=station.event.narrativeExposure==='offstage',boundary=g.darkBand?.y
  let point=frame?pointInsideModule(center,frame,!dark):center
  if(boundary!==undefined)point={...point,y:dark?Math.max(point.y,boundary+95):Math.min(point.y,boundary-85)}
  const minDistance=60/Math.max(zoom,.018),others=g.stations.filter(item=>item.id!==selected)
  for(const offset of [0,1,-1,2,-2,3,-3]){const candidate={x:point.x+offset*minDistance,y:point.y},next=frame?pointInsideModule(candidate,frame,!dark):candidate;if(others.every(item=>Math.hypot(item.x-next.x,item.y-next.y)>=minDistance)){point=next;break}}
  state.placeNewEvent(selected,mapLayoutEffects(app.project.id,prefs,{positions:{...prefs.positions,[rail.order+':'+selected]:point}}))
 },[selected,g,author,flow,zoom,rail.order,app.project,prefs])
 const prevSelection=useRef('')
 useEffect(()=>{if(selected&&selected!==prevSelection.current){if(directSelection.current===selected)directSelection.current='';else if(useAppStore.getState().selectionOrigin==='direct'&&selected!==rail.locateEventId){const s=g.stations.find(e=>e.id===selected);if(s)void flow.setCenter(s.x,s.y,{zoom:Math.max(.65,zoom),duration:220})}else if(useAppStore.getState().selectionOrigin==='new-positioned')useAppStore.setState({selectionOrigin:'back'})}prevSelection.current=selected},[selected,g,flow,zoom,rail.locateEventId])
 const causal=author&&rail.causal?narrativeEvidence(app.project).relations.filter(r=>r.type==='causes'&&!r.mapCreated&&r.status!=='conflict'):[]
 const hovered=g.stations.find(s=>s.id===hover)
 const darkPoints=g.darkBand?[...g.stations.filter(station=>station.y>=g.darkBand!.y),...g.darkNodes]:[]
 const visibleFrames=[...frames.values()],autoLeft=[...visibleFrames.map(frame=>frame.x),...darkPoints.map(point=>point.x-60)],autoX=autoLeft.length?Math.min(...autoLeft):80
 const defaultRight=Math.max(autoX+700,...visibleFrames.map(frame=>frame.x+frame.width),...darkPoints.map(point=>point.x+120))
 const savedX=prefs.darkAreaX??(prefs.darkAreaSize?80:autoX),savedRight=savedX+(prefs.darkAreaSize?.width??defaultRight-savedX)
 const darkX=Math.min(savedX,...darkPoints.map(point=>point.x-60)),darkRight=Math.max(savedRight,darkX+200,...darkPoints.map(point=>point.x+60))
 const darkY=g.darkBand?.y??180,darkHeight=g.darkBand?.height??320
 const darkBounds={left:Math.min(darkRight-200,...darkPoints.map(point=>point.x-60)),right:Math.max(darkX+200,...darkPoints.map(point=>point.x+60)),bottom:Math.max(darkY+160,darkY+116+(g.darkBand?.lanes.length??0)*58,...darkPoints.map(point=>point.y+130))}
 const darkEdges=useDarkAreaEdges({x:darkX,y:darkY,width:darkRight-darkX,height:darkHeight},darkBounds,zoom,author&&!drag&&!moduleControl.active&&!darkResize&&!composing,`${app.project.id}:${rail.scope}:${rail.order}`,frame=>{layout.commit(app.project.id,{darkAreaX:frame.x,darkAreaSize:{width:frame.width,height:frame.height}});setNotice('暗区边缘已调整；点位、事件及连线保持原样。')})
 const darkFrame=darkEdges.frame
 const applyBoundary=(reassign:boolean)=>{if(!pending)return;layout.commit(app.project.id,{boundaryPositions:{...prefs.boundaryPositions,[pending.id]:{x:pending.x,sourceTime:pending.time}}});app.moveVolumeBoundary(pending.id,pending.time,reassign);setPending(null)}
 const stableNodes=useStableMapNodes(nodes,drag?.id)
 useKeyboardScope(canvas,{
  enabled:!drag&&!darkResize&&!darkEdges.active&&!pending&&!moduleControl.active,
  onDelete:composing?edit.back:author&&selected&&g.stations.some(station=>station.id===selected)?()=>setDeleteEventId(selected):undefined,
  onConfirm:composing?finishSequence:undefined,
  onCancel:composing?cancelSequence:()=>{if(sourceChoice){setSourceChoice(null);return}if(dropChoice){setDropChoice(null);return}useConnectionUI.getState().close();app.setInspectorOpen(false);app.select(null);setSelectedTrackId('');setNotice('')},
  onPan:offset=>{const viewport=flow.getViewport();void flow.setViewport({...viewport,x:viewport.x+offset.x,y:viewport.y+offset.y},{duration:0})},
 })
 return <div ref={canvas} tabIndex={0} aria-label="故事地图画布" className="graph-shell topology-map" data-composing={!!composing} data-dragging={!!drag||moduleControl.active} data-detail-level={overview?'overview':zoom<.65?'volume':'detail'}>
 <ReactFlow onMoveEnd={rememberViewport} nodes={stableNodes} edges={[]} nodeTypes={nodeTypes} minZoom={.018} maxZoom={2.5} nodesConnectable={false} deleteKeyCode={null} panActivationKeyCode={null} panOnDrag={!moduleControl.active} zoomOnScroll={!moduleControl.active} zoomOnPinch={!moduleControl.active} nodeDragThreshold={3} zoomOnDoubleClick={false} onPaneContextMenu={event=>{if(!author||composing||moduleControl.active||connectionUI.request||!canvas.current)return;event.preventDefault();const rect=canvas.current.getBoundingClientRect();setMapMenu({x:event.clientX-rect.left,y:event.clientY-rect.top,point:flow.screenToFlowPosition({x:event.clientX,y:event.clientY})})}} onPaneClick={()=>{const state=useAppStore.getState();if(state.selection?.kind==='entity'&&state.selectionHistory.length){state.backSelection();return}moduleControl.deselect();if(useConnectionUI.getState().request&&!useConnectionUI.getState().request?.to)return;app.select(null);app.setInspectorOpen(false);setSelectedTrackId('');setNotice('');canvas.current?.focus({preventScroll:true})}}
 onNodesChange={changes=>{for(const change of changes)if(change.type==='position'&&change.dragging&&change.position)dragControl.update({id:change.id,...change.position})}}
 onNodeDragStart={(event,n)=>{ctrlDrag.current='ctrlKey'in event&&event.ctrlKey;dragControl.update({id:n.id,...n.position})}} onNodeDrag={(event,n)=>{if(n.type!=='station'||!ctrlDrag.current||!('ctrlKey'in event&&event.ctrlKey)){setDropHighlights(old=>old.length?[]:old);return}const point='clientX'in event?flow.screenToFlowPosition({x:event.clientX,y:event.clientY}):{x:n.position.x+18,y:n.position.y+18},ids=dropCandidates(n.id,point).map(x=>x.track.id);setDropHighlights(old=>old.join('\0')===ids.join('\0')?old:ids)}} onNodeDragStop={(event,n)=>{
  const moved=dragControl.finish({id:n.id,...n.position});if(!author||!moved)return
  if(n.type==='annotation'){const id=n.id.slice(11);layout.commit(app.project.id,{annotations:{...prefs.annotations,[id]:{...n.position,locked:false}}})}
  else if(n.type==='station'){
   const startedWithCtrl=ctrlDrag.current,inserting=startedWithCtrl&&'ctrlKey'in event&&event.ctrlKey,point='clientX'in event?flow.screenToFlowPosition({x:event.clientX,y:event.clientY}):{x:n.position.x+18,y:n.position.y+18},candidates=inserting?dropCandidates(n.id,point):[];ctrlDrag.current=false;setDropHighlights([])
   if(candidates.length){routeCache.current=null;if(candidates.length>1){setDropChoice({eventId:n.id,items:candidates});return}try{chooseDraggedTarget(n.id,candidates[0])}catch(error){setNotice(error instanceof Error?error.message:String(error))}return}
   if(startedWithCtrl){routeCache.current=null;setNotice(inserting?'没有找到目标线路，已取消插入，原位置和关系保持不变。':'已取消插入，原位置和关系保持不变。');return}
   const rawCenter={x:n.position.x+18,y:n.position.y+18},drop=rail.order==='story'?moduleDropTarget(app.project,g,prefs,n.id,rawCenter):{point:rawCenter,target:null,blocked:false},center=drop.point,dark=!!g.darkBand&&center.y>=g.darkBand.y
   const pinned=drop.target?moduleDropLayout(prepareModuleResize(app.project,g,prefs),n.id,center):{positions:{...prefs.positions,[rail.order+':'+n.id]:center}}
   if(routeCache.current)routeCache.current=moveTopologyNode(routeCache.current,n.id,center,{stable:true,preview:true})
   const patch={...pinned,eventRegions:{...prefs.eventRegions,[n.id]:dark?'dark' as const:'light' as const}}
   const effects=mapLayoutEffects(app.project.id,prefs,patch),region=dark?'dark':'light'
   if(drop.target){
    useAppStore.getState().moveEventToStageOnMap(n.id,drop.target.stageId,drop.target.volumeId,{apply:()=>effects.apply(true),undo:effects.undo,redo:effects.redo},region)
    setNotice(`已移入「${drop.target.title}」，章节归属和明暗状态已同步更新。Ctrl＋Z 可一起撤销。`)
   }else{useAppStore.getState().setEventMapRegions({[n.id]:region},effects);setNotice(drop.blocked?'此事件已锁定所属篇章，已留在原章节。':dark?'已放入暗线区并标为暗线；章节归属保留。':'已放入明线区并标为明线；章节归属保留。')}
  }else if(n.type==='darkStation'){
   const id=n.id.slice(5);layout.commit(app.project.id,{darkNodePositions:{...prefs.darkNodePositions,[id]:{x:n.position.x+10,y:n.position.y+10}}});setNotice('暗线节点位置已保存。')
  }else if(n.type==='boundary'){
   const b=bounds.find(b=>'boundary:'+b.id===n.id),v=g.volumes.find(v=>v.index+1===bounds.indexOf(b!))
   if(b&&v){const old=prefs.boundaryPositions?.[b.id],startX=old?.sourceTime===b.x?old.x:v.x+v.width,time=b.x+(n.position.x-startX)/v.width*(v.sourceEnd-v.sourceStart),i=bounds.indexOf(b);if(time>(bounds[i-1]?.x??-Infinity)+20&&time<(bounds[i+1]?.x??Infinity)-20)setPending({id:b.id,time,x:n.position.x});else setNotice('卷界线不能跨过相邻界线。')}
  }
 }}>
  <ViewportPortal><svg className="network-svg" width={Math.max(g.width+1000,darkFrame.x+darkFrame.width+250)} height={Math.max(g.height+1000,darkFrame.y+darkFrame.height+250)} aria-label="时间约束地铁网络">
   <MapChapterHeaders volumes={headingGeometry.volumes} zoom={zoom} author={author}/>
   {g.ranges.map(r=>{const f=frames.get(r.id)!;return <g key={r.id} data-stage-id={r.id} style={moduleColorStyle(moduleColors.color(r.volumeId,r.id))}><rect className="network-module-background" x={f.x} y={f.y} width={f.width} height={f.height} rx="10" /></g>})}
   {g.darkBand&&<g className="network-dark-band" transform={`translate(0 ${Math.max(180,darkResize?.y??g.darkBand.y)-g.darkBand.y})`}><rect x={darkFrame.x} y={g.darkBand.y} width={darkFrame.width} height={darkFrame.height} rx="10"/><line className="network-dark-resize-line" x1={darkFrame.x} y1={g.darkBand.y} x2={darkFrame.x+darkFrame.width} y2={g.darkBand.y}/><line x1={darkFrame.x+20} y1={g.darkBand.y+45} x2={darkFrame.x+darkFrame.width-40} y2={g.darkBand.y+45}/><text className="network-dark-band-title" x={darkFrame.x+40} y={g.darkBand.y+30} fontSize={15/Math.max(.45,zoom)}>暗线区 · 真实发生，正文尚未描写</text>{g.darkBand.lanes.map(lane=>{const route=g.routes.find(item=>item.id===lane.routeId);return route?<text className="network-dark-lane-label" key={lane.routeId} x={darkFrame.x+40} y={lane.y-9} fontSize={11/Math.max(.45,zoom)}>{route.label}</text>:null})}</g>}

   {visibleTracks.filter(t=>t.longSpan).map(t=><path className="network-long-bridge" key={'bridge:'+t.id} d={roundedMetroPath(t.path)} fill="none" stroke="#777" strokeWidth={7/zoom} strokeLinecap="round" opacity={t.id===selectedTrackId?.18:.05}/>)}
   {visibleTracks.map(t=>{
    const r=g.routes.find(route=>route.id===t.routeId)!,selectedLine=t.id===selectedTrackId||dropHighlights.includes(t.id),state=t.state??'clear',appearance=trackAppearance(t,r.kind,zoom),echo=!!t.relationId&&echoRelations.has(t.relationId)
    const dimmed=!active.has(r.id)&&!selectedLine,opacity=composing?.original.some(old=>old.id===t.relationId)?.1:dimmed?.12:appearance.opacity,sizing=topologyTrackSizing(zoom,r.kind==='plot',selectedLine,sharedTracks.has(t.id))
    const width=echo?Math.min(sizing.stroke,selectedLine?4:2):sizing.stroke
    return <g key={t.id}><path className={`network-track state-${state} ${selectedLine?'selected':''}`} data-dark-ink={lowLuma(r.color)} style={{'--track-contrast':`${.65/zoom}px`} as CSSProperties} data-track-id={t.id} data-track-from={t.from} data-track-to={t.to} data-semantics={t.semantics} data-state={state} data-certainty={appearance.certainty} data-visibility={appearance.hidden?'hidden':'clear'} data-route-id={r.id} d={roundedMetroPath(t.path)} fill="none" stroke={r.color} strokeWidth={width/zoom} strokeDasharray={appearance.dash} strokeLinecap={appearance.lineCap} strokeLinejoin="round" opacity={opacity}><title>{r.label} · {trackMeaning(r.kind,t.semantics)} · {appearance.label}{t.longSpan?' · 长距离跨段':''}</title></path></g>
   })}
   {author&&!composing&&visibleTracks.filter(track=>active.has(track.routeId)).map(t=>{const r=g.routes.find(route=>route.id===t.routeId)!;return <path className="network-track-hit" key={'hit:'+t.id} aria-label={`编辑线路：${r.label}，${g.stations.find(s=>s.id===t.from)?.event.title??t.from} 到 ${g.stations.find(s=>s.id===t.to)?.event.title??t.to}`} role="button" tabIndex={0} d={roundedMetroPath(t.path)} fill="none" stroke="var(--text)" strokeOpacity={.001} strokeWidth={topologyTrackSizing(zoom,r.kind==='plot',t.id===selectedTrackId,sharedTracks.has(t.id)).hit/zoom} onPointerDown={event=>{event.stopPropagation();openTrack(t,flow.screenToFlowPosition({x:event.clientX,y:event.clientY}))}} onClick={event=>event.stopPropagation()} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();const a=g.stations.find(s=>s.id===t.from)!,b=g.stations.find(s=>s.id===t.to)!;openTrack(t,{x:(a.x+b.x)/2,y:(a.y+b.y)/2})}}}/>})}
   {author&&selected&&narrativeEvidence(app.project).relations.filter(r=>r.from===selected||r.to===selected).filter(r=>echoKind(r)&&r.status!=='conflict').map(r=>{
    const a=g.stations.find(s=>s.id===r.from),b=g.stations.find(s=>s.id===r.to);if(!a||!b)return null
    const track=visibleTracks.find(track=>track.relationId===r.id),appearance=trackAppearance({state:r.displayStyle,relationStatus:r.status,relationType:r.type} as TopologyTrack,'mystery',zoom)
    return <g key={'echo:'+r.id} aria-label={echoLabels[echoKind(r)!]}>{!track&&<path data-echo-fallback={r.id} d={g.tracks.find(t=>t.relationId===r.id)?.path??octilinearPath(a,b)} fill="none" stroke="#9574ae" strokeWidth={2/zoom} strokeDasharray={appearance.dash} strokeLinecap={appearance.lineCap} opacity={appearance.opacity} pointerEvents="none"/>}<text className="information-echo-label" x={(a.x+b.x)/2} y={(a.y+b.y)/2-12/zoom} fontSize={13/zoom} textAnchor="middle" fill="var(--text)">{echoLabels[echoKind(r)!]} · {app.project.volumes.find(v=>v.id===b.event.volumeId)?.title??'未归卷'}</text></g>
   })}
   {author&&selected&&app.project.entities.filter(e=>e.type==='Secret'&&informationEvents(app.project,e).some(event=>event.id===selected)).slice(0,3).map((e,i)=>{const s=g.stations.find(s=>s.id===selected);return s?<text key={'info:'+e.id} className="information-echo-label" x={s.x} y={s.y-(45+i*20)/zoom} fontSize={12/zoom} textAnchor="middle" fill="var(--text)">{e.name.slice(0,18)} · {informationStatus(app.project,e)}</text>:null})}
   {composing&&<g className="sequence-preview">{composing.eventIds.slice(1).map((id,index)=>{const a=g.stations.find(s=>s.id===composing.eventIds[index]),b=g.stations.find(s=>s.id===id),color=g.routes.find(r=>r.id===composing.routeId)?.color??(composing.routeId.startsWith('plot:')?'#b1914c':topologyColor(composing.routeId.split(':').slice(1).join(':'),app.project.entities.find(e=>composing.routeId.endsWith(':'+e.id))?.defaultColor));return a&&b?<path key={index} d={octilinearPath(a,b,0)} fill="none" stroke={color} strokeWidth={5/zoom} strokeDasharray={`${8/zoom} ${5/zoom}`} opacity={.85}/>:null})}{composing.eventIds.map((id,index)=>{const s=g.stations.find(s=>s.id===id);return s?<text key={id} x={s.x} y={s.y-30/zoom} fontSize={15/zoom} strokeWidth={4/zoom} textAnchor="middle">{index+1}</text>:null})}</g>}
   {boxes.map(b=>{const s=g.stations.find(s=>s.id===b.id)!;return <path key={b.id} d={`M${s.x} ${s.y} L${b.x+110} ${b.y+115}`} stroke="var(--muted)" strokeWidth={1/zoom} strokeDasharray={`${3/zoom} ${3/zoom}`} opacity=".5"/>})}
   {causal.map(r=>{const a=g.stations.find(s=>s.id===r.from),b=g.stations.find(s=>s.id===r.to);if(!a||!b)return null;return <g key={r.id}><path d={`M${a.x} ${a.y+25} Q${(a.x+b.x)/2} ${Math.max(a.y,b.y)+150} ${b.x} ${b.y+25}`} fill="none" stroke="#a56e50" strokeWidth={1.5/zoom} opacity={r.status==='draft'?.38:1}/><text x={(a.x+b.x)/2} y={Math.max(a.y,b.y)+70} fill="#a56e50" fontSize={12/Math.max(.5,zoom)}>直接因果</text></g>})}
   {g.ranges.map(range=><ModuleControls key={range.id} range={range} frame={frames.get(range.id)!} zoom={zoom} color={moduleColors.color(range.volumeId,range.id)} active={moduleControl.selected===range.id} enabled={author&&rail.order==='story'&&!composing} onCollapse={()=>{if(app.project.events.some(e=>e.id===range.id))app.toggleEventCollapsed(range.id)}} handlers={moduleControl.handlers}/>)}
   {author&&g.darkBand&&!darkResize&&<DarkAreaControls frame={darkFrame} zoom={zoom} active={darkEdges.active} handlers={darkEdges.handlers}/>}
  </svg></ViewportPortal>{ui.grid&&<Background gap={30} color="#9993"/>}
 </ReactFlow>
 <ViewportY>{viewY=>{return <>
 {author&&g.darkBand&&<div className="network-dark-divider" style={{top:viewY+Math.max(180,darkResize?.y??g.darkBand.y)*zoom}} onPointerDown={event=>{event.preventDefault();event.stopPropagation();event.currentTarget.setPointerCapture(event.pointerId);const next={startClientY:event.clientY,startY:g.darkBand!.y,y:g.darkBand!.y};darkResizeRef.current=next;setDarkResize(next)}} onPointerMove={event=>{const active=darkResizeRef.current;if(!active)return;const next={...active,y:Math.max(180,active.startY+(event.clientY-active.startClientY)/Math.max(.018,zoom))};darkResizeRef.current=next;setDarkResize(next)}} onPointerUp={event=>{const active=darkResizeRef.current;if(!active)return;event.currentTarget.releasePointerCapture(event.pointerId);const y=Math.max(180,active.y);darkResizeRef.current=null;setDarkResize(null);const regions=Object.fromEntries(g.stations.filter(station=>(station.y>=g.darkBand!.y)!==(station.y>=y)).map(station=>[station.id,station.y>=y?'dark':'light'])) as Record<string,MapRegion>;const patch={darkBoundaryY:y,eventRegions:{...prefs.eventRegions,...Object.fromEntries(g.stations.map(station=>[station.id,station.y>=y?'dark' as const:'light' as const]))}};useAppStore.getState().setEventMapRegions(regions,mapLayoutEffects(app.project.id,prefs,patch));setNotice('明暗分界及跨区事件状态已同步。')}} onPointerCancel={()=>{darkResizeRef.current=null;setDarkResize(null)}}><span>↕ 拖动调整明线／暗线区域</span></div>}
</>}}</ViewportY>
 {author&&<div className="network-dark-badge" onPointerDown={event=>event.stopPropagation()}><div><b>暗线区</b><span>普通事件节点 · 可跨区连接</span></div><button onClick={()=>onOpenInformation('unclassified')}>谜团与暗线档案</button><button onClick={()=>setDarkCreate(true)}>＋ 新建暗线事件</button></div>}
 {mapMenu&&<MapContextMenu key={`${mapMenu.x}:${mapMenu.y}`} location={mapMenu} onCreate={createFromMenu} onPlace={placeFromMenu} onClose={()=>setMapMenu(null)}/>}
 <div className="rail-zoom-controls"><button aria-label="放大地铁图" onClick={()=>flow.zoomIn()}>＋</button><button aria-label="缩小地铁图" onClick={()=>flow.zoomOut()}>−</button><button onClick={fit}>适合当前范围</button><small>{Math.round(zoom*100)}% · {overview?'概览':zoom<.65?'阶段':'细看'}</small></div>

 <MapSymbolGuide/>
 {dropChoice&&<section className="connection-panel route-drop-choice" role="dialog" aria-label="选择要插入的线路"><header><h3>选择要插入的线路</h3><button aria-label="取消插入" onClick={()=>setDropChoice(null)}>×</button></header><p className="connection-help">当前位置有多条线，请选择一条。</p>{dropChoice.items.map(item=>{const route=g.routes.find(r=>r.id===item.track.routeId);return <button className="connection-owner" key={item.track.id} onClick={()=>{try{chooseDraggedTarget(dropChoice.eventId,item)}catch(error){setNotice(error instanceof Error?error.message:String(error));setDropChoice(null)}}}><i style={{background:route?.color}}/>{route?.label??'线路'}<span>{item.afterEventId?`${g.stations.find(s=>s.id===item.afterEventId)?.event.title}之后`:`${g.stations.find(s=>s.id===item.track.from)?.event.title} → ${g.stations.find(s=>s.id===item.track.to)?.event.title}`}</span></button>})}</section>}
 {sourceChoice&&<SourceLineChoice choice={sourceChoice} onClose={()=>setSourceChoice(null)} onChoose={id=>{try{performExisting(sourceChoice.eventId,sourceChoice.item.track,sourceChoice.item.point,sourceChoice.item.afterEventId,id)}catch(error){setNotice(error instanceof Error?error.message:String(error));setSourceChoice(null)}}}/>}
 {hovered&&!drag&&<div className="rail-hover-summary"><strong>{hovered.event.title}</strong>{hovered.event.observableOutcome&&hovered.event.observableOutcome!==hovered.event.title&&<p>{hovered.event.observableOutcome}</p>}{topologyStationSymbols(hovered,ui.growth).length>0&&<div className="station-symbol-meanings">{topologyStationSymbols(hovered,ui.growth).map(item=><span key={item.symbol}><b aria-hidden="true">{item.symbol}</b>{item.label}</span>)}</div>}</div>}
 <div className="rail-status">{notice||(selected?`已选“${app.project.events.find(event=>event.id===selected)?.title??'节点'}” · 拖过分界可切换明暗展示 · 点击“连接其他事件”开始接线`:'空白拖动平移 · 拖动分界调整明暗区 · 拖站点圆点跨区')}{layout.error&&<b role="alert">{layout.error}</b>}{!!g.errors.length&&<b role="alert">叙事关系待修正：{g.errors[0]}</b>}</div>
 <details className="map-shortcuts-help"><summary>快捷键</summary><div><dl><dt>Delete / Backspace</dt><dd>删除选中节点／连线</dd><dt>Space / Enter</dt><dd>确认当前操作</dd><dt>Esc</dt><dd>取消／关闭</dd><dt>↑ ↓ ← →</dt><dd>平移视图</dd><dt>Shift ＋ 方向键</dt><dd>快速平移</dd><dt>Ctrl ＋ 拖动节点</dt><dd>拖到线上插入，或拖到节点上接在其后</dd><dt>Ctrl ＋ Z</dt><dd>撤销内容修改</dd></dl><p>先点击画布或选中对象。输入框内正常输入；删除需再确认。</p></div></details>
 {deleteEventId&&<EventDeleteConfirmation eventId={deleteEventId} onClose={()=>{setDeleteEventId('');canvas.current?.focus({preventScroll:true})}}/>}
 {author&&selected&&g.stations.some(s=>s.id===selected)&&!app.inspectorOpen&&!composing&&!connectionUI.request&&<EventActionPanel key={selected} eventId={selected}/>}
 {composing&&<RouteSequenceEditor key={composing.routeId} onFinish={finishSequence} onCancel={cancelSequence}/>}
 {darkCreate&&<DarkEventCreator initialVolumeId={rail.scope==='first'?app.project.volumes[0]?.id??'':rail.scope==='all'?'':rail.scope} initialEventId={selected} onClose={()=>setDarkCreate(false)}/>}
 {pending&&<BoundaryConfirmation onApply={applyBoundary} onCancel={()=>setPending(null)}/>}
 {!g.stations.length&&<div className="map-empty">当前范围没有事件。可点篇章名称旁的“＋ 新阶段”继续添加。</div>}
 </div>
}
export function TopologyMap({onOpenInformation}:{onOpenInformation:(kind:'unclassified'|'foreshadow')=>void}){return <ReactFlowProvider><Canvas onOpenInformation={onOpenInformation}/></ReactFlowProvider>}
