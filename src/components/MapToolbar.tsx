import {storyStages} from '../story-structure'
import {ChapterTabs,StageNavigation} from './ChapterNavigation'
import {MapBackgroundControl} from './MapBackgroundControl'
import {useEffect,useRef,useState} from 'react'
import {Bookmark,BookOpen,ChevronDown,Layers2,Map,MoreHorizontal,PanelLeft,SlidersHorizontal,SquareStack,Workflow} from 'lucide-react'
import {useAppStore} from '../store'
import {useAuthorUI} from '../author-ui'
import {hasSavedRailSession,useRailUI} from '../rail-ui'
import {useTopologyPreferences} from '../topology-preferences'
import {defaultTopologyPreferences,topologyRoutes} from '../topology-layout'
import {visibleEvents} from '../author-view'
import {narrativeEvidence} from '../narrative'
import {AuthorToolbar} from './ViewOptions'
import {topologySymbolLegend} from '../topology-symbols'
import {PlotMatrixEntry} from './PlotMatrixEntry'
import {openTimelineAtEvent} from '../foreshadowing-timeline'
import {planningNodesForEvent} from '../planning-board'

export function TopologyToolbar({onOpenForeshadow}:{onOpenForeshadow:()=>void}){
 const app=useAppStore(),project=app.project,ui=useAuthorUI(),rail=useRailUI(),layout=useTopologyPreferences(),root=useRef<HTMLDivElement>(null)
 const prefs=layout.entries[project.id]?.current??defaultTopologyPreferences(),author=ui.perspective==='author',breaks=narrativeEvidence(project).routeBreaks??[]
 const routes=topologyRoutes(project,visibleEvents(project,ui.perspective,ui.cursorId,ui.characterId),ui.perspective).filter(route=>route.kind==='character')
 const selectedEventId=app.selection?.kind==='event'?app.selection.id:undefined
 const planningView=author&&selectedEventId&&planningNodesForEvent(project.foreshadowBoard,selectedEventId).some(node=>node.placement)
 const [routeId,setRouteId]=useState(''),initialFocus=useRef(false)
 useEffect(()=>{if(!initialFocus.current&&project.events.length){initialFocus.current=true;if(!hasSavedRailSession&&rail.scope==='first'&&!rail.focusStage)rail.change({focusStage:storyStages(project,project.volumes[0]?.id??'')[0]?.id??''})}},[project.events])
 useEffect(()=>{const close=(event:PointerEvent|KeyboardEvent)=>{if('key'in event&&event.key!=='Escape')return;for(const item of root.current?.querySelectorAll<HTMLDetailsElement>('details[open]')??[])if('key'in event||!item.contains(event.target as Node))item.open=false};document.addEventListener('pointerdown',close);document.addEventListener('keydown',close);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',close)}},[])
 const title=(id:string)=>project.events.find(event=>event.id===id)?.title??id
 return <div className="network-toolbar-shell" ref={root}>
  <div className="network-toolbar">
   <button className={`map-tool-button ${app.filterOpen?'active':''}`} aria-label="线路筛选" aria-expanded={app.filterOpen} onClick={()=>app.setFilterOpen(!app.filterOpen)}><PanelLeft size={16}/><span>线路</span></button>
   <div className="segmented map-mode-tabs"><button className={rail.mode==='rail'?'active':''} onClick={()=>rail.change({mode:'rail'})}><Map size={14}/>地铁图</button><button className={rail.mode==='cards'?'active':''} onClick={()=>rail.change({mode:'cards'})}><SquareStack size={14}/>卡片</button></div>
   <PlotMatrixEntry/>
   {selectedEventId&&planningView&&
    <button className="map-tool-button" onClick={()=>openTimelineAtEvent(app,selectedEventId)}><Workflow size={15}/>
     在编排表定位
    </button>}
   <StageNavigation/>
   {author&&<button className="map-tool-button map-foreshadow-entry" onClick={onOpenForeshadow}><Bookmark size={14}/>伏笔与回收</button>}
   <div className="map-toolbar-end">
    <details className="map-tool-popover view-popover" name="map-tools"><summary><BookOpen size={15}/><span>{({author:'作者视角',reader:'读者首读',reread:'读者回看',character:'角色视角'})[ui.perspective]}</span><ChevronDown size={12}/></summary><div className="map-popover-content"><h4>查看视角</h4><AuthorToolbar/></div></details>
    <details className="map-tool-popover layers-popover" name="map-tools"><summary><Layers2 size={15}/><span>显示</span><ChevronDown size={12}/></summary><div className="map-popover-content"><h4>地图显示</h4><MapBackgroundControl/><AuthorToolbar/><label>时间排列<select aria-label="时间排列方式" value={rail.order} onChange={event=>rail.change({order:event.target.value as 'story'|'reading',focusStage:''})}><option value="story">故事时间</option><option value="reading">阅读顺序</option></select></label>{rail.mode==='rail'&&<label>场景说明<select aria-label="外挂说明密度" value={rail.annotations} onChange={event=>rail.change({annotations:event.target.value as typeof rail.annotations})}><option value="none">只看站点</option><option value="important">关键场景</option><option value="all">全部说明</option></select></label>}<label><input type="checkbox" checked={ui.grid} onChange={event=>ui.change({grid:event.target.checked})}/>辅助网格</label>{author&&<><label><input type="checkbox" checked={rail.legacyRelations} onChange={event=>rail.change({legacyRelations:event.target.checked})}/>初版待定关系</label><label><input type="checkbox" checked={rail.causal} onChange={event=>rail.change({causal:event.target.checked})}/>因果辅助线</label></>}<p className="map-tool-help">显示选项只影响查看，不会删除关系或改动设定。</p></div></details>
    <details className="map-tool-popover map-more-popover" name="map-tools"><summary aria-label="地图工具"><MoreHorizontal size={18}/></summary><div className="map-popover-content"><h4><SlidersHorizontal size={14}/>布局与恢复</h4><label>默认站点间距<input aria-label="站点间距" type="range" min="160" max="600" step="20" value={prefs.spacing} disabled={!author} onChange={event=>layout.commit(project.id,{spacing:Number(event.target.value)})}/></label><label>优先放在上方<select aria-label="选择布局线路" value={routeId} onChange={event=>setRouteId(event.target.value)}><option value="">选择人物线</option>{routes.map(route=><option key={route.id} value={route.id}>{route.label}</option>)}</select></label><button disabled={!routeId||!author} onClick={()=>layout.commit(project.id,{routeOrder:[routeId,...(prefs.routeOrder.length?prefs.routeOrder:routes.map(route=>route.id)).filter(id=>id!==routeId)]})}>调整线路顺序</button><div className="map-tool-buttons"><button disabled={!author} onClick={()=>layout.save(project.id)}>保存布局</button><button disabled={!layout.entries[project.id]?.saved||!author} onClick={()=>layout.restore(project.id)}>恢复布局</button><button disabled={!layout.past[project.id]?.length||!author} onClick={()=>layout.undo(project.id)}>撤销布局</button><button disabled={!layout.future[project.id]?.length||!author} onClick={()=>layout.redo(project.id)}>重做布局</button></div>{author&&<><button disabled={!Object.keys(prefs.hiddenTracks??{}).length} onClick={()=>layout.commit(project.id,{hiddenTracks:{}})}>恢复隐藏线段 · {Object.keys(prefs.hiddenTracks??{}).length}</button><details className="map-restoration-list"><summary>已断开的关系 · {breaks.length}</summary>{breaks.length?breaks.map(item=><article key={item.id}><small>{item.routeLabel}</small><p>{title(item.from)} → {title(item.to)}</p><button onClick={()=>app.updateNarrativeData({routeBreaks:breaks.filter(candidate=>candidate.id!==item.id)})}>恢复连接</button></article>):<p>没有人工断开的关系。</p>}</details></>}<details><summary>图例与操作</summary><p className="map-tool-help">圆点是事件；同心圆从内向外依次是现实在场人物、故事／势力线、伏笔／关联线索；没有内容的层不显示。没有圆点的交叉不表示相遇。</p><div className="map-station-symbol-legend">{topologySymbolLegend.map(item=><span key={item.symbol}><b aria-hidden="true">{item.symbol}</b>{item.label}</span>)}</div><p className="map-tool-help">以上符号统一放在圆圈内；同一事件可显示多个符号。死亡只用 ✕，不再加下横线，也不表示当前线路人物死亡。悬停站点可查看含义。<br/>已确定关系统一用实线；待定关系用圆头虚线。明暗与伏笔类型在连线详情中查看；跨区拖动不会改变关系是否确定。颜色始终代表所属线路。<br/>拖动圆点排版；点击线段编辑或删除；点击圆点后选择“连接其他事件”，再点另一个圆点；也可用 Ctrl＋点击。</p></details></div></details>
   </div>
  </div>
  <ChapterTabs/>
 </div>
}
