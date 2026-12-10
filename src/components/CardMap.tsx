import {useRememberedMapView} from './useRememberedMapView'
import {stageForEvent,storyStages} from '../story-structure'
import {useEffect,useMemo,useRef,useState} from 'react'
import {Background,Handle,Position,ReactFlow,ReactFlowProvider,useReactFlow,type Edge,type Node,type NodeProps} from '@xyflow/react'
import {useShallow} from 'zustand/react/shallow'
import {cn,visibleEvents} from '../author-view'
import {useConnectionUI} from '../connection-ui'
import {useRouteEdit} from '../route-edit-ui'
import {EventActionPanel} from './EventActionPanel'
import {RouteSequenceEditor} from './RouteSequenceEditor'
import {defaultTopologyPreferences,type TopologyStation} from '../topology-layout'
import {useTopologyPreferences} from '../topology-preferences'
import {useAppStore} from '../store'
import {useAuthorUI} from '../author-ui'
import {useRailUI} from '../rail-ui'
import {useTopologyModel} from './useTopologyModel'
import {trackAppearance} from '../topology-appearance'
import {mapLayoutEffects} from '../map-layout-effects'
import type {MapRegion} from '../map-region'
import {insertionMapPoint} from '../insert-on-connection'
import {moduleDropTarget,moduleDropLayout,prepareModuleResize} from '../module-layout'
import {MapContextMenu,type MapContextPoint} from './MapContextMenu'


type CardData={station:TopologyStation;dimmed:boolean;dark:boolean;color:string;author:boolean;region:()=>void}
function SceneCard({data,selected}:NodeProps<Node<CardData,'sceneCard'>>){
  const event=data.station.event
  return <article className={`event-node ${selected?'selected':''} ${data.dimmed?'dimmed':''}`} data-event-id={event.id}>
    {data.author&&<Handle type="target" position={Position.Left}/>}
    <div className="event-node-topline"><span style={{color:data.color}}>{data.dark?'暗线区':'明线区'}</span><span>{cn(event.writingStatus)}</span></div>
    <strong>{event.title}</strong><div className="event-node-meta"><span>{cn(event.granularity)}</span><span>{event.participants.length} 人物</span></div>
    {event.observableOutcome&&<p className="card-event-summary">{event.observableOutcome}</p>}
    {data.author&&<button className="nodrag nopan card-region-toggle" onClick={event=>{event.stopPropagation();data.region()}}>移到{data.dark?'明线区':'暗线区'}</button>}
    {data.author&&<Handle type="source" position={Position.Right}/>}
  </article>
}
const nodeTypes={sceneCard:SceneCard}
const defaults=defaultTopologyPreferences()

function CardCanvas(){
  const canvas=useRef<HTMLDivElement>(null),placedCreation=useRef('')
  const app=useAppStore(useShallow(state=>({project:state.project,selection:state.selection,inspectorOpen:state.inspectorOpen,select:state.select,setInspectorOpen:state.setInspectorOpen,search:state.search})))
  const ui=useAuthorUI(),rail=useRailUI(),layout=useTopologyPreferences(),flow=useReactFlow(),author=ui.perspective==='author'
  const connectionUI=useConnectionUI(),edit=useRouteEdit(),composing=author?edit.draft:null
  const prefs=layout.entries[app.project.id]?.current??defaults
  const visible=useMemo(()=>visibleEvents(app.project,ui.perspective,ui.cursorId,ui.characterId),[app.project,ui.perspective,ui.cursorId,ui.characterId])
  const model=useTopologyModel(app.project,visible,prefs,{realDarkEvents:true,scope:rail.scope,order:rail.order,perspective:ui.perspective,coreOnly:rail.coreOnly,relationship:ui.relationship,artifactId:ui.artifactId,legacyRelations:author&&rail.legacyRelations})
  const [drag,setDrag]=useState<{id:string;x:number;y:number}|null>(null),[trackId,setTrackId]=useState(''),[mapMenu,setMapMenu]=useState<MapContextPoint|null>(null)
  useEffect(()=>{if(!connectionUI.request)setTrackId('')},[connectionUI.request])
  const selected=app.selection?.kind==='event'?app.selection.id:''
  const routes=new Map(model.routes.map(route=>[route.id,route]))
  const active=new Set(model.routes.filter(route=>(route.kind==='narrative'||route.kind==='relationship'?route.kind==='narrative'||ui.relationship:route.kind==='artifact'?!!ui.artifactId:ui.lines.includes(route.kind))&&(!ui.routeIds.length||ui.routeIds.includes(route.id))).map(route=>route.id))
  const nodes:Node[]=model.stations.map(station=>({
    id:station.id,type:'sceneCard',position:drag?.id===station.id?{x:drag.x,y:drag.y}:prefs.cardPositions?.[station.id]??station.event.positions?.metro??{x:station.x*1.3,y:station.y*1.8},selected:station.id===selected,draggable:author,selectable:false,deletable:false,
    data:{station,author,dark:!!model.darkBand&&station.y>=model.darkBand.y,color:routes.get(station.routeIds[0])?.color??'#9574ae',dimmed:station.routeIds.length>0&&!station.routeIds.some(id=>active.has(id))||!!app.search&&!station.event.title.toLocaleLowerCase().includes(app.search.toLocaleLowerCase()),region:()=>{const region:MapRegion=station.y>=(model.darkBand?.y??Infinity)?'light':'dark',patch={eventRegions:{...prefs.eventRegions,[station.id]:region}};useAppStore.getState().setEventMapRegions({[station.id]:region},mapLayoutEffects(app.project.id,prefs,patch))}}
  }))
  const tracks=model.tracks.filter(track=>!prefs.hiddenTracks?.[track.id])
  const edges:Edge[]=tracks.map(track=>{
    const route=routes.get(track.routeId),appearance=trackAppearance(track,route?.kind??'narrative')
    return {id:track.id,source:track.from,target:track.to,type:'smoothstep',interactionWidth:18,selectable:false,deletable:false,label:track.id===trackId?route?.label:undefined,style:{stroke:appearance.conflict?'#bb675b':appearance.dormant?'#8b8b86':route?.color,strokeWidth:track.id===trackId?4:2,opacity:active.has(track.routeId)?appearance.opacity:.12,strokeDasharray:appearance.dash,strokeLinecap:appearance.lineCap,strokeLinejoin:'round'}}
  })
  const fit=()=>{const targets=rail.focusStage?model.stations.filter(station=>stageForEvent(app.project,app.project.events.find(event=>event.id===station.id)!)?.id===rail.focusStage):model.stations;return flow.fitView({nodes:(targets.length?targets:model.stations).map(station=>({id:station.id})),padding:.2,duration:180})}
  const rememberViewport=useRememberedMapView(JSON.stringify([app.project.id,'cards',rail.scope,rail.order,rail.focusStage,ui.perspective,ui.cursorId]),model.stations.length>0,rail.focusRequest,fit)
  const menuTarget=(id?:string)=>{const existing=id?app.project.events.find(event=>event.id===id):undefined,stage=app.project.volumes.flatMap(volume=>storyStages(app.project,volume.id)).find(item=>item.id===rail.focusStage),volume=stage?.volumeId??(rail.scope==='first'?app.project.volumes[0]?.id:rail.scope==='all'?existing?.volumeId:rail.scope)??null;return {volumeId:volume,stageId:stage?.id??null}}
  const menuEffects=(id:string,point:{x:number;y:number})=>mapLayoutEffects(app.project.id,prefs,{cardPositions:{...prefs.cardPositions,[id]:{x:point.x-107,y:point.y-48}}})
  const createFromMenu=()=>{if(mapMenu)useAppStore.getState().createMapEvent(menuTarget(),id=>menuEffects(id,mapMenu.point))}
  const placeFromMenu=(id:string)=>{if(mapMenu)useAppStore.getState().placePendingEvent(id,menuTarget(id),menuEffects(id,mapMenu.point))}
  useEffect(()=>{const state=useAppStore.getState(),element=canvas.current;if(!author||state.selectionOrigin!=='new'||!selected||!element||!model.stations.some(item=>item.id===selected)||placedCreation.current===selected)return;placedCreation.current=selected;const rect=element.getBoundingClientRect(),center=flow.screenToFlowPosition({x:rect.left+rect.width*.5,y:rect.top+rect.height*.5}),node=flow.getNode(selected),width=node?.measured?.width??200,height=node?.measured?.height??100;state.placeNewEvent(selected,mapLayoutEffects(app.project.id,prefs,{cardPositions:{...prefs.cardPositions,[selected]:{x:center.x-width/2,y:center.y-height/2}}}))},[selected,model.stations,author,flow,app.project.id,prefs])
  useEffect(()=>{if(selected&&model.stations.some(item=>item.id===selected)&&useAppStore.getState().selectionOrigin==='new-positioned')useAppStore.setState({selectionOrigin:'back'})},[selected,model.stations])
  return <div ref={canvas} className="graph-shell card-map">
    <ReactFlow onMoveEnd={rememberViewport} nodes={nodes} edges={edges} nodeTypes={nodeTypes} minZoom={.03} maxZoom={2} deleteKeyCode={null} nodeDragThreshold={4} zoomOnDoubleClick={false} nodesConnectable={author} onPaneContextMenu={event=>{if(!author||composing||connectionUI.request||!canvas.current)return;event.preventDefault();const rect=canvas.current.getBoundingClientRect();setMapMenu({x:event.clientX-rect.left,y:event.clientY-rect.top,point:flow.screenToFlowPosition({x:event.clientX,y:event.clientY})})}} onNodeClick={(event,node)=>{
      if(author&&composing){edit.append(node.id);return}if(author&&connectionUI.request&&!connectionUI.request.to){connectionUI.pick(node.id);return}if(author&&(event.ctrlKey||event.metaKey)&&selected&&selected!==node.id){connectionUI.open({from:selected,to:node.id});app.setInspectorOpen(false)}else{setTrackId('');app.select({kind:'event',id:node.id});app.setInspectorOpen(false)}
    }} onEdgeClick={(event,edge)=>{if(author){setTrackId(edge.id);const track=tracks.find(t=>t.id===edge.id);if(track){const a=model.stations.find(s=>s.id===track.from),b=model.stations.find(s=>s.id===track.to);if(a&&b){const card=flow.screenToFlowPosition({x:event.clientX,y:event.clientY}),first=nodes.find(n=>n.id===a.id)!.position,second=nodes.find(n=>n.id===b.id)!.position,dx=second.x-first.x,dy=second.y-first.y,t=Math.max(0,Math.min(1,((card.x-first.x-100)*dx+(card.y-first.y-40)*dy)/(dx*dx+dy*dy||1))),clicked={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t},placement=insertionMapPoint(a,b,clicked,model.darkBand?.y),firstStage=stageForEvent(app.project,a.event),secondStage=stageForEvent(app.project,b.event),nearest=t<=.5?a:b,cardPoint={x:card.x-100,y:card.y-40};connectionUI.open({from:track.from,to:track.to,routeId:track.routeId,relationId:track.relationId,trackId:track.id,mapPoint:placement.point,cardPoint,mapOrder:rail.order,region:placement.region,volumeId:nearest.event.volumeId,stageId:firstStage?.id===secondStage?.id?firstStage?.id:null,insertExisting:id=>{const drop=rail.order==='story'?moduleDropTarget(app.project,model,prefs,id,placement.point):{point:placement.point,target:null,blocked:false};if(drop.blocked)throw Error('此事件已锁定篇章，不能拖入其他篇章。');const region:MapRegion=model.darkBand&&drop.point.y>=model.darkBand.y?'dark':'light',pinned=drop.target?moduleDropLayout(prepareModuleResize(app.project,model,prefs),id,drop.point):{positions:{...prefs.positions,[rail.order+':'+id]:drop.point}},effects=mapLayoutEffects(app.project.id,prefs,{...pinned,cardPositions:{...prefs.cardPositions,[id]:cardPoint},eventRegions:{...prefs.eventRegions,[id]:region}}),segment=(item:typeof track)=>({from:item.from,to:item.to,routeId:item.routeId,relationId:item.relationId,trackId:item.id});useAppStore.getState().insertExistingOnMap({eventId:id,target:segment(track),segments:tracks.map(segment),region,...(drop.target?{stage:{stageId:drop.target.stageId,volumeId:drop.target.volumeId}}:{})},effects)}})}}app.setInspectorOpen(false)}}} onConnect={connection=>{if(author&&connection.source&&connection.target)connectionUI.open({from:connection.source,to:connection.target})}}
    onPaneClick={()=>{const state=useAppStore.getState();if(state.selection?.kind==='entity'&&state.selectionHistory.length)state.backSelection();else{app.select(null);app.setInspectorOpen(false)}}} onNodeDrag={(_,node)=>setDrag({id:node.id,...node.position})} onNodeDragStop={(_,node)=>{setDrag(null);if(author)layout.commit(app.project.id,{cardPositions:{...prefs.cardPositions,[node.id]:node.position}})}}>{ui.grid&&<Background gap={30} color="#9993"/>}</ReactFlow>
    <div className="rail-zoom-controls"><button onClick={()=>void flow.zoomIn()}>＋</button><button onClick={()=>void flow.zoomOut()}>−</button><button onClick={fit}>适合当前范围</button></div>
    {mapMenu&&<MapContextMenu key={`${mapMenu.x}:${mapMenu.y}`} location={mapMenu} onCreate={createFromMenu} onPlace={placeFromMenu} onClose={()=>setMapMenu(null)}/>}
    <div className="rail-status">卡片自由排版 · 与地铁图共用连接及人工断开记录 · Ctrl+点击第二张卡片创建连接</div>
    {author&&selected&&model.stations.some(s=>s.id===selected)&&!app.inspectorOpen&&!connectionUI.request&&!composing&&<EventActionPanel key={selected} eventId={selected}/>}
    {composing&&<RouteSequenceEditor onCancel={edit.close} onFinish={()=>{try{useAppStore.getState().saveRouteSequence(composing);edit.close()}catch(e){useRouteEdit.setState({message:String(e)})}}}/>}
  </div>
}
export function CardMap(){return <ReactFlowProvider><CardCanvas/></ReactFlowProvider>}
