import {useModuleBackground} from './MapBackgroundControl'
import { useEffect, useRef, useState } from 'react'
import { CardMap } from './CardMap'
import { TopologyMap, TopologyToolbar } from './TopologyMap'
import { useRailUI } from '../rail-ui'
import { SettingLinks } from './AuthorPanels'
import { useAppStore } from '../store'
import { useAuthorUI } from '../author-ui'
import { linkedEvents, relatedIds, relationVerbs } from '../author-view'
import { isSettingEntity } from '../setting-categories'
import {InformationManager} from './InformationPanel'

type Bridge = { id:string; x1:number;y1:number;x2:number;y2:number;label:string;reverse:boolean }

/** Cross-pane arrows use rendered screen coordinates, never story positions or persisted data. */
export function StoryWorkspace() {
  const root=useRef<HTMLElement>(null),ui=useAuthorUI(),rail=useRailUI(),{project,selection,setInspectorOpen}=useAppStore()
  const background=useModuleBackground()
  const [bridges,setBridges]=useState<Bridge[]>([]),[arrows,setArrows]=useState(false),[informationOpen,setInformationOpen]=useState<'unclassified'|'foreshadow'|null>(null)
  const selectedEvent=selection?.kind==='event'?project.events.find(event=>event.id===selection.id):undefined
  const relatedSettingIds=selectedEvent?new Set([...relatedIds(selectedEvent,project),...project.edges.filter(edge=>edge.sourceId===selectedEvent.id||edge.targetId===selectedEvent.id).flatMap(edge=>[edge.sourceId,edge.targetId])]):new Set<string>()
  const relatedSettingCount=project.entities.filter(entity=>entity.type!=='Secret'&&isSettingEntity(entity)&&relatedSettingIds.has(entity.id)).length
  const enabled=ui.settings&&ui.perspective==='author'&&!!selectedEvent
  useEffect(()=>{
    if(!enabled||!arrows){setBridges([]);return}
    let frame=0,stopped=false,last='',lastTime=0
    const draw=(time:number)=>{
      if(stopped)return
      if(time-lastTime<50){frame=requestAnimationFrame(draw);return} lastTime=time
      const container=root.current, graph=container?.querySelector('.react-flow')
      if(container&&graph){
        const bounds=container.getBoundingClientRect(),area=graph.getBoundingClientRect()
        const events=ui.highlightId?linkedEvents(project,ui.highlightId):project.events.filter(e=>selection?.kind==='event'&&selection.id===e.id)
        const cards=Array.from(container.querySelectorAll<HTMLElement>('[data-setting-id]'))
        const nodes=Array.from(graph.querySelectorAll<HTMLElement>('.react-flow__node-event, .react-flow__node-station, .react-flow__node-sceneCard'))
        const next:Bridge[]=[]
        for(const event of events){
          const node=nodes.find(n=>n.dataset.id===event.id);if(!node)continue
          const nr=(node.querySelector('.station-hit')??node).getBoundingClientRect(),ny=(nr.top+nr.bottom)/2
          if(nr.right<area.left||nr.left>area.right||ny<area.top||ny>area.bottom)continue
          for(const card of cards){
            const entity=project.entities.find(e=>e.id===card.dataset.settingId)
            if(!entity||(ui.highlightId&&entity.id!==ui.highlightId))continue
            const verbs=relationVerbs(project,event,entity); if(!verbs.length)continue
            const cr=card.getBoundingClientRect(),cy=cr.top+Math.min(50,cr.height/2)
            if(cy<bounds.top||cy>bounds.bottom)continue
            const explicit=project.edges.filter(e=>[e.sourceId,e.targetId].includes(event.id)&&[e.sourceId,e.targetId].includes(entity.id))
            const links=verbs.map(label=>{const edge=explicit.find(e=>e.label.includes(label));return {label,reverse:edge?edge.sourceId===entity.id:!['改变局势','暴露真相','使能力成长','使器物转移'].includes(label)}})
            for(const [i,link] of links.entries())next.push({id:`${event.id}-${entity.id}-${i}`,x1:Math.min(nr.right,area.right)-bounds.left,y1:ny-bounds.top+i*7,x2:cr.left-bounds.left,y2:cy-bounds.top+i*14,...link})
          }
        }
        const serialized=JSON.stringify(next);if(serialized!==last){last=serialized;setBridges(next)}
      }
      frame=requestAnimationFrame(draw)
    }
    frame=requestAnimationFrame(draw)
    return()=>{stopped=true;cancelAnimationFrame(frame)}
  },[enabled,arrows,project,selection,ui.highlightId,rail.mode])
  return <div className="story-map-space"><TopologyToolbar onOpenForeshadow={()=>setInformationOpen('foreshadow')}/><section ref={root} className={`story-split ${enabled?'with-settings ':''}${selectedEvent?'has-setting-trigger':''}`}><div className="main-canvas" style={background.style}>{rail.mode==='rail'?<TopologyMap onOpenInformation={setInformationOpen}/>:<CardMap/>}</div>{selectedEvent&&ui.perspective==='author'&&<button className={`setting-link-trigger ${enabled?'active':''}`} onClick={()=>{ui.change({settings:!enabled});if(!enabled)setInspectorOpen(false)}}>关联设定 {relatedSettingCount}</button>}{enabled&&<SettingLinks arrows={arrows} onArrowsChange={setArrows} onClose={()=>ui.change({settings:false})}/>}
    {enabled&&arrows&&<svg className="setting-bridge-overlay" aria-label="事件与设定之间的动词箭头"><defs><marker id="setting-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto-start-reverse"><path d="M0,0 L7,3.5 L0,7 z" fill="var(--accent)"/></marker></defs>{bridges.map((b,i)=>{const middle=b.x1+(b.x2-b.x1)*.56;return <g key={b.id}><path d={`M${b.x1},${b.y1} C${middle},${b.y1} ${middle},${b.y2} ${b.x2},${b.y2}`} fill="none" stroke="var(--accent)" strokeWidth="1.7" opacity=".8" markerStart={b.reverse?'url(#setting-arrow)':undefined} markerEnd={!b.reverse?'url(#setting-arrow)':undefined}/><text x={middle} y={(b.y1+b.y2)/2-5-(i%2)*12} textAnchor="middle">{b.label}</text></g>})}</svg>}
  </section>{ui.perspective==='author'&&informationOpen&&<InformationManager initialKind={informationOpen} onClose={()=>setInformationOpen(null)}/>}</div>
}
