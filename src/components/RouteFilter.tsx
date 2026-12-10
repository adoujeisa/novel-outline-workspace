import {informationKind,informationLabels} from '../information-model'
import {useEffect,useRef,useState} from 'react'
import {watchOutsideClick} from './outside-click'
import {useAppStore} from '../store'
import {useAuthorUI} from '../author-ui'
import {useRailUI} from '../rail-ui'
import {useRouteEdit} from '../route-edit-ui'
import {topologyRoutes,topologyColor,normalizeTopologyColor,type TopologyRoute} from '../topology-layout'
import {visibleEvents,lineLabels,type LineKind} from '../author-view'
import {narrativeEvidence} from '../narrative'
import {characterTagOptions,matchesCharacterTags} from '../character-tags'
import {mysteryCategoryLabels,mysteryCategoryOrder} from '../mystery-categories'
import {lineKind} from '../line-membership'
import {mysteryCategoryFor} from '../mystery-categories'
import {RouteMembersDialog} from './RouteMembershipEditor'
import {LineCreateButton} from './LineCreator'
import {TagsEditor} from './TagsEditor'
import './route-editor.css'

function CharacterTools({id,color}:{id:string;color:string}){
 const app=useAppStore(),entity=app.project.entities.find(e=>e.id===id)!,[open,setOpen]=useState(false),[rgb,setRgb]=useState(color),[error,setError]=useState('')
 return <><div className="route-row-tools"><button aria-expanded={open} aria-label={`编辑标签与颜色：${entity.name}`} onClick={()=>{setOpen(!open);setRgb(color)}}>标签 · 颜色</button></div>{open&&<div className="route-tag-popover"><TagsEditor label={`${entity.name}标签`} value={entity.tags} options={characterTagOptions(app.project)} onChange={tags=>app.updateEntity(id,{tags})}/><div className="tag-color-row"><input type="color" value={normalizeTopologyColor(color)??'#777777'} aria-label={`选择线路颜色：${entity.name}`} onChange={e=>{app.updateEntity(id,{defaultColor:e.target.value});setRgb(e.target.value)}}/><input value={rgb} aria-label={`${entity.name} RGB 颜色值`} placeholder="#000000 / rgb(0, 0, 0)" onChange={e=>setRgb(e.target.value)}/><button onClick={()=>{const color=normalizeTopologyColor(rgb);if(color){app.updateEntity(id,{defaultColor:color});setError('')}else setError('请输入十六进制或 rgb(0, 0, 0)')}}>应用</button></div>{error&&<small role="alert">{error}</small>}</div>}</>
}
export function TopologyFilter({onMouseLeave}:{onMouseLeave?:()=>void}){
 const app=useAppStore(),ui=useAuthorUI(),rail=useRailUI(),edit=useRouteEdit(),[query,setQuery]=useState(''),[managing,setManaging]=useState<string|null>(null),scope=rail.scope==='first'?app.project.volumes[0]?.id:rail.scope,author=ui.perspective==='author'
 const root=useRef<HTMLElement>(null)
 useEffect(()=>{
  if(managing)return
  // Match the detail panel: a completed outside click closes; dragging and child dialogs do not.
  const outside=(target:EventTarget|null)=>target instanceof Element&&!!root.current&&!root.current.contains(target)&&!target.closest('[aria-label="线路筛选"],.focus-lines')&&!document.querySelector('[role="dialog"],[role="alertdialog"],.modal-backdrop')
  return watchOutsideClick(outside,()=>app.setFilterOpen(false))
 },[app.setFilterOpen,managing])
 const events=visibleEvents(app.project,ui.perspective,ui.cursorId,ui.characterId).filter(e=>scope==='all'||e.volumeId===scope),ids=new Set(events.map(e=>e.id))
 const routes=topologyRoutes(app.project,events,ui.perspective)
 if(author)for(const entity of app.project.entities){const prefix=lineKind(entity),kind=prefix==='secret'?'mystery':prefix;if(kind&&!routes.some(r=>r.entityId===entity.id))routes.push({id:prefix+':'+entity.id,entityId:entity.id,label:entity.name,kind,color:kind==='plot'?(normalizeTopologyColor(entity.defaultColor)??'#b1914c'):topologyColor(entity.id,entity.defaultColor),mysteryCategory:kind==='mystery'?mysteryCategoryFor(entity):undefined,eventIds:[]})}
 for(const route of routes)route.eventIds=[...new Set([...route.eventIds,...narrativeEvidence(app.project).relations.filter(r=>r.routeId===route.id).flatMap(r=>[r.from,r.to]).filter(id=>ids.has(id))])]
 const tags=characterTagOptions(app.project),characters=routes.filter(r=>r.kind==='character'&&matchesCharacterTags(app.project.entities.find(e=>e.id===r.entityId)!,rail.characterTags,rail.untagged)&&(!query||[r.label,...app.project.entities.find(e=>e.id===r.entityId)!.tags].some(text=>text.toLowerCase().includes(query.toLowerCase()))))
 const toggle=(id:string)=>ui.change({routeIds:ui.routeIds.includes(id)?ui.routeIds.filter(r=>r!==id):[...ui.routeIds,id],highlightId:''})
 const start=(route:TopologyRoute)=>{edit.start(route.id);ui.change({routeIds:[route.id],highlightId:''});rail.change({mode:'rail'});app.select(null);app.setInspectorOpen(false);app.setFilterOpen(false)}
 const row=(r:TopologyRoute)=><div className="route-filter-card" key={r.id}><div className="route-filter-main"><button className={`network-route ${ui.routeIds.includes(r.id)?'active':''}`} aria-pressed={ui.routeIds.includes(r.id)} onClick={()=>toggle(r.id)}><i style={{background:r.color}}/>{r.label}<small>{r.eventIds.length}</small></button>{author&&<button className="route-compose-button" aria-label={`管理线路事件：${r.label}`} onClick={()=>setManaging(r.entityId)}>事件</button>}{author&&<button className="route-compose-button" aria-label={`编排线路：${r.label}`} disabled={!!edit.draft} onClick={()=>start(r)}>编排</button>}</div>{r.kind==='character'&&<><div className="route-tag-summary">{app.project.entities.find(e=>e.id===r.entityId)!.tags.map(tag=><span key={tag}>{tag}</span>)}</div>{author&&<CharacterTools id={r.entityId} color={r.color}/>}</>}{author&&r.kind==='mystery'&&<button className="route-setting-open" onClick={()=>{app.select({kind:'entity',id:r.entityId});app.setInspectorOpen(true)}}>设定</button>}</div>
 return <aside ref={root} className="author-filter" onMouseLeave={()=>{if(!managing)onMouseLeave?.()}}><div className="filter-panel-heading"><h3>叙事线路</h3><button aria-label="关闭线路筛选" onClick={()=>app.setFilterOpen(false)}>×</button></div><p>点击可同时高亮多条线路；编排时一次编辑一条。</p><button className="filter-reset" onClick={()=>ui.change({routeIds:[],highlightId:''})}>全部高亮</button>{(Object.entries(lineLabels) as [LineKind,string][]).filter(([kind])=>ui.lines.includes(kind)).map(([kind,label])=><section className="line-family" key={kind}><h4>{label}</h4>{kind==='character'&&<div className="character-tag-filter"><input aria-label="搜索人物或标签" placeholder="搜索人物或标签" value={query} onChange={e=>setQuery(e.target.value)}/><div className="tag-filter-options" aria-label="按人物标签筛选"><button aria-pressed={!rail.characterTags.length&&!rail.untagged} onClick={()=>rail.change({characterTags:[],untagged:false})}>全部</button><button aria-pressed={rail.untagged} onClick={()=>rail.change({untagged:!rail.untagged})}>未打标签</button>{tags.map(tag=><button key={tag} aria-pressed={rail.characterTags.includes(tag)} onClick={()=>rail.change({characterTags:rail.characterTags.includes(tag)?rail.characterTags.filter(t=>t!==tag):[...rail.characterTags,tag]})}>{tag}</button>)}</div><small>多选包含任一标签的人物 · {characters.length} 人</small><button className="tag-highlight" disabled={!characters.length} onClick={()=>ui.change({routeIds:characters.map(r=>r.id),highlightId:''})}>高亮筛选结果</button></div>}{kind==='mystery'?(author?['mystery','offstage','unclassified']:mysteryCategoryOrder).map(category=>{const grouped=routes.filter(r=>r.kind==='mystery'&&(author?informationKind(app.project.entities.find(e=>e.id===r.entityId)!)===category:r.mysteryCategory===category));return grouped.length?<details className="mystery-subgroup" key={category} open><summary>{author?informationLabels[category]:mysteryCategoryLabels[category as keyof typeof mysteryCategoryLabels]} <small>{grouped.length}</small></summary>{grouped.map(row)}</details>:null}):(kind==='character'?characters:routes.filter(r=>r.kind===kind)).map(row)}{kind==='character'&&!characters.length&&<p>没有符合标签的人物，试试“全部”。</p>}{author&&<LineCreateButton kind={kind}/>}</section>)}{managing&&<RouteMembersDialog entityId={managing} onClose={()=>setManaging(null)}/>}</aside>
}
