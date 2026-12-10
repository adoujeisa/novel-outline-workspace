import {SettingLibraryBrowser} from './SettingLibrary'
import {SettingReferenceText} from './SettingReferences'
import {settingText} from '../setting-dossiers'
import { useState } from 'react'
import { useAppStore } from '../store'
import {pendingInformation} from '../pending-information'
import { useAuthorUI, ideaGroups, type Idea } from '../author-ui'
import { cn, defaultReaderCursor, eventsThrough, knowledgeAt, lineLabels, linkedEvents, needsBasicReaderView, orderedEvents, relatedIds, relationVerbs, visibleEvents, type LineKind, type Perspective } from '../author-view'
import { buildDisplayRoutes } from '../display-lines'
import { makeRailRoutes, isCoreRail, railColor } from '../rail-layout'
import { useRailUI } from '../rail-ui'
import { TopologyFilter } from './TopologyMap'
import { ImportedIdeas } from './NarrativeEditing'
import { readingOrder, narrativeEvidence, isMacro } from '../narrative'
import type { Entity, EntityType, ProjectData } from '../types'
import { LineCreateButton } from './LineCreator'
import { isCoreCharacter } from '../core-characters'
import { isSettingEntity, settingCategories, settingCategory, settingCategoryCounts, settingCategoryGroups, type SettingCategory } from '../setting-categories'
import { pendingCount, pendingItems } from '../pending-settings'
import {EventPendingFields} from './EventPendingFields'
import {BufferedTextarea} from './EditorFields'

export {AuthorToolbar} from './ViewOptions'

export function AuthorFilterPanel({onMouseLeave}: {onMouseLeave?:()=>void}){return <TopologyFilter onMouseLeave={onMouseLeave}/>}
function CardFilterPanel({onMouseLeave}: {onMouseLeave?:()=>void}) {
  const { project, select, updateEntity } = useAppStore(), ui=useAuthorUI(),rail=useRailUI()
  const scope=rail.scope==='first'?project.volumes[0]?.id:rail.scope
  const routes=rail.mode==='cards'?buildDisplayRoutes(project,ui.lines,ui.perspective,ui.cursorId,ui.characterId):makeRailRoutes(project,visibleEvents(project,ui.perspective,ui.cursorId,ui.characterId),ui.perspective,ui.cursorId,ui.characterId).filter(r=>(!rail.coreOnly||isCoreRail(r,project))&&r.eventIds.some(id=>scope==='all'||project.events.find(e=>e.id===id)?.volumeId===scope)).map(r=>({...r,eventIds:r.eventIds.filter(id=>scope==='all'||project.events.find(e=>e.id===id)?.volumeId===scope)}))
  const toggle=(id:string)=>{const current=ui.routeIds.length?ui.routeIds:routes.map(r=>r.id);const next=current.includes(id)?current.filter(v=>v!==id):[...current,id];ui.change({routeIds:next.length?next:['display:none']})}
  return <aside className="author-filter" onMouseLeave={onMouseLeave}><h3>显示线路组</h3><p>每条线路汇总相关记录；连接表示经历顺序，不自动等同于因果。</p><button onClick={()=>ui.change({routeIds:[],highlightId:''})}>显示全部</button>
    {(Object.entries(lineLabels) as [LineKind,string][]).filter(([kind])=>ui.lines.includes(kind)).map(([kind,label])=><section className="line-family" key={kind}><h4>{label}</h4>{routes.filter(r=>r.kind===kind).map(r=>{const characterId=r.group?.sourceCharacterId,core=!!characterId&&isCoreCharacter(project,characterId);return <div className="route-choice" data-group-id={r.group?.groupId??r.id} key={r.id}><label><input type="checkbox" checked={!ui.routeIds.length||ui.routeIds.includes(r.id)} onChange={()=>toggle(r.id)}/><i className={`line-swatch ${r.kind}`} style={{borderColor:rail.mode==='rail'?railColor(r):r.color}}/>{r.label}<small>{r.eventIds.length}</small></label>{ui.perspective==='author'&&kind==='character'&&characterId&&<button className={`core-character-toggle ${core?'active':''}`} aria-pressed={core} aria-label={`${core?'取消核心人物':'设为核心人物'}：${r.label}`} onClick={()=>updateEntity(characterId,{characterTier:core?'supporting':'core'})}>{core?'★':'☆'}</button>}
      {ui.perspective==='author'&&r.group&&<details className="route-sources"><summary>来源映射</summary><p>{r.group.mergeReason}</p>{[r.group.sourceCharacterId,r.group.sourceFactionId,...r.group.sourceThreadIds,...r.group.sourceSecretIds].filter((id):id is string=>!!id).map(id=><button key={id} onClick={()=>select({kind:'entity',id})}>{project.entities.find(e=>e.id===id)?.name??id}</button>)}</details>}
      {(r.basis==='basic-reader'||r.basis==='reading-order')&&<small className="route-basis">基础阅读顺序</small>}
    </div>})}{!routes.some(r=>r.kind===kind)&&<p>此分类在当前视角下暂无可见线路。</p>}{ui.perspective==='author'&&<LineCreateButton kind={kind}/>}</section>)}
    {!routes.length&&<p>暂无可显示线路。请选择截止事件与分类；角色视角还需选择人物。</p>}
  </aside>
}

export function PerspectiveDetails({hoverDismiss=false}: {hoverDismiss?:boolean}) {
  const {project,selection,inspectorOpen,setInspectorOpen}=useAppStore(),ui=useAuthorUI()
  if(!inspectorOpen)return null
  const event=visibleEvents(project,ui.perspective,ui.cursorId,ui.characterId).find(e=>selection?.kind==='event'&&e.id===selection.id)
  const subject=ui.perspective==='character'?ui.characterId:'READER',known=knowledgeAt(project,ui.cursorId,subject)
  return <aside className="inspector" onMouseLeave={hoverDismiss?()=>setInspectorOpen(false):undefined}><div className="inspector-toolbar"><span>此刻可知 · 只读</span><button onClick={()=>setInspectorOpen(false)}>关闭</button></div><div className="inspector-scroll"><h3>{event?.title??'选择可见场景'}</h3>{event?.knowledgeChanges.map((k,i)=><article className="author-card" key={i}><strong>{project.entities.find(e=>e.id===k.secretId)?.name??'线索'} · {cn(k.after)}</strong><p>{k.evidence||'尚未填写证据'}</p></article>)}{!known.size&&<p>尚未录入{ui.perspective==='character'?'人物':'读者'}知情状态；不会根据作者真相推断。</p>}<p className="panel-copy">未显示的内容不代表不存在，只代表本视角没有足够的已录入依据。</p></div></aside>
}

function settingSummaryRows(entity:Entity,project:ProjectData): Array<[string,string]> {
  const rows:Array<[string,string]>=[]
  const add=(label:string,value:string|string[]|null|undefined)=>{
    const text=Array.isArray(value)?value.filter(Boolean).join('；'):value?.trim()
    if(text)rows.push([label,text])
  }
  const names=(ids:string[]|undefined)=>ids?.map(id=>project.entities.find(item=>item.id===id)?.name??id)
  if(entity.type==='Character'){
    add('设定',entity.description)
    add('人物概述',entity.stableTraits)
  }else if(entity.type==='Faction'){
    add('设定',entity.description)
    add('稳定原则',entity.invariants?.length?entity.invariants:entity.stableTraits)
    add('当前目标',entity.currentGoal)
    add('当前顾虑',entity.currentFear)
    add('内部矛盾',entity.internalFractures)
  }else if(entity.type==='Location'){
    add('设定',entity.description)
    add('历史',entity.baseHistory)
    add('当前状况',entity.currentCondition)
    add('风险与冲突',[...(entity.risks??[]),...(entity.pressures??[])])
    add('剧情用途',[...(entity.storyInterfaces??[]),...(entity.opportunities??[])])
    add('未开发方向',entity.unresolvedPotential)
  }else if(entity.type==='WorldRule'){
    add('规则',entity.statement||entity.description)
    add('适用范围',entity.scope)
    add('限制',entity.limits)
    add('后果',entity.consequences)
  }else if(entity.type==='Ability'){
    add('设定',entity.baseConcept||entity.description)
    add('持有者',names(entity.ownerIds))
    add('表现',entity.manifestations)
    add('限制',entity.knownLimits)
  }else if(entity.type==='Artifact'){
    const historyHolder=entity.holderHistory?.at(-1)?.holderId
    add('器物类型',entity.artifactKind)
    add('当前持有者',names(entity.ownerIds?.length?entity.ownerIds:historyHolder?[historyHolder]:[]))
    add('设定',entity.description)
  }else if(entity.type==='Secret'){
    add(entity.informationKind==='offstage'?'暗线内容':'谜题',entity.description)
    add('作者答案',entity.truthSummary)
    add('真相状态',cn(entity.truthStatus??'authorUnknown'))
  }else if(entity.type==='Lore'||entity.type==='Thread'){
    add('设定',entity.description)
  }
  return rows
}

function SettingCard({entity,compact=false}: {entity:Entity;compact?:boolean}) {
  const {project,select,setView,updateEntity,hydrated,loadError,operationBusy,saveState}=useAppStore(),ui=useAuthorUI(),events=linkedEvents(project,entity.id),[editingOverview,setEditingOverview]=useState(false)
  const changes=events.filter(e=>e.stateChanges.some(s=>s.entityId===entity.id))
  const abilities=entity.type==='Character'?project.entities.filter(e=>e.type==='Ability'&&e.ownerIds?.includes(entity.id)):entity.type==='Ability'?[entity]:[]
  const rows=settingSummaryRows(entity,project)
  if(editingOverview&&!rows.some(([label])=>label==='人物概述'))rows.splice(entity.description?.trim()?1:0,0,['人物概述',''])
  const shownRows=compact?rows.slice(0,2):rows,canEdit=hydrated&&!loadError&&!operationBusy&&saveState!=='error'
  return <article data-setting-id={entity.id} className={`author-card ${ui.highlightId===entity.id?'highlighted':''}`}>
    <div className="card-title"><button onClick={()=>ui.change({highlightId:ui.highlightId===entity.id?'':entity.id})}>{entity.name}</button><small>{entity.type==='Secret'&&entity.informationKind==='offstage'?'暗线':entity.documentKind==='graph'?'关系图':settingCategory(entity)??'故事线'} · {cn(entity.canonStatus)}</small><button onClick={()=>select({kind:'entity',id:entity.id})}>编辑</button></div>
    {shownRows.map(([label,value])=><p className="setting-summary-line" key={label}><strong>{label}：</strong>{entity.type==='Character'&&label==='人物概述'&&!compact?(editingOverview?<BufferedTextarea autoFocus autoResize rows={2} className="setting-overview-input" aria-label={`编辑${entity.name}的人物概述`} value={entity.stableTraits.join('\n')} onCommit={value=>updateEntity(entity.id,{stableTraits:value.split('\n').map(line=>line.trim()).filter(Boolean)})} onBlur={()=>setEditingOverview(false)}/>:<button className="setting-overview-trigger" disabled={!canEdit} aria-label={`编辑${entity.name}的人物概述`} title="点击修改，点到框外自动保存" onClick={()=>setEditingOverview(true)}>{value}</button>):entity.internalReferences?.length?<SettingReferenceText text={value} entity={entity}/>:value}</p>)}
    {!shownRows.length&&entity.type!=='Lore'&&<p className="setting-card-empty">尚未填写设定。</p>}
    {!compact&&(entity.type!=='Lore'||pendingCount(entity)>0)&&<details className={`pending-details ${pendingCount(entity)?'has-items':''}`} open={pendingCount(entity)>0}><summary>待定 {pendingCount(entity)}</summary>{pendingItems(entity).map((item,index)=><p key={`${item}-${index}`}>{item}</p>)}{!pendingCount(entity)&&<p className="setting-card-empty">暂无待定；点击“编辑”可先记下灵感。</p>}</details>}
    {(entity.type!=='Lore'||events.length>0)&&<details open={ui.highlightId===entity.id}><summary>相关事件 {events.length} · 状态变更 {changes.length}</summary>{events.map(e=><button className="event-link" key={e.id} onClick={()=>{setView('metro');ui.change({highlightId:entity.id,settings:true});select({kind:'event',id:e.id})}}>{e.title}{changes.includes(e)?' · 改变状态':''}</button>)}{!events.length&&<p>尚未连接到故事事件。</p>}</details>}
    {!!abilities.length&&<details><summary>能力轨迹（按已录入阶段）</summary>{abilities.map(a=><div key={a.id}><strong>{a.name}</strong>{a.stages?.length?a.stages.map(s=><p key={s.id}>{s.name} · {cn(s.canonStatus)}<br/>{project.events.find(e=>e.id===s.validFromEventId)?.title??'起点未定'} → {project.events.find(e=>e.id===s.validToEventId)?.title??'终点未定'}<br/>{s.description||'尚未填写'}</p>):<p>尚未记录阶段；不推测成长。</p>}</div>)}</details>}
    {entity.type==='Thread'&&entity.threadType==='world'&&<p className="panel-copy">此卡是历史与时代设定。关联场景表示故事中的使用或发现，不自动视为古代事件的发生时间。</p>}
  </article>
}

export function SettingLinks({arrows,onArrowsChange,onClose}: {arrows:boolean;onArrowsChange:(value:boolean)=>void;onClose:()=>void}) {
  const {project,selection}=useAppStore(),ui=useAuthorUI(),[group,setGroup]=useState('全部'),[includeMysteries,setIncludeMysteries]=useState(false)
  if(ui.perspective!=='author')return null
  const event=selection?.kind==='event'?project.events.find(e=>e.id===selection.id):undefined
  const ids=event?new Set([...relatedIds(event,project),...project.edges.filter(e=>e.sourceId===event.id||e.targetId===event.id).flatMap(e=>[e.sourceId,e.targetId])]):null
  const categories=settingCategories.filter(category=>includeMysteries||category!=='谜团与真相')
  const entities=project.entities.filter(e=>isSettingEntity(e)&&(includeMysteries||e.type!=='Secret')&&(!ids||ids.has(e.id))&&(group==='全部'||settingCategory(e)===group)).sort((a,b)=>event?Number(relationVerbs(project,event,b).length>0)-Number(relationVerbs(project,event,a).length>0):0)
  return <aside className="setting-links"><div className="sticky-heading"><div className="setting-links-title"><div><small>按需查看</small><h3>场景与设定</h3></div><button aria-label="关闭场景与设定" onClick={onClose}>×</button></div><p>{event?`当前场景：${event.title}`:'选择场景后查看直接关联。'} 这里用于核对条件、规则、状态、能力和器物；谜团推进由地图上的“谜团线”表达。</p><div className="setting-links-controls"><label><input type="checkbox" checked={arrows} onChange={e=>onArrowsChange(e.target.checked)}/>显示关系箭头</label><label><input type="checkbox" checked={includeMysteries} onChange={e=>{const checked=e.target.checked;setIncludeMysteries(checked);if(!checked&&group==='谜团与真相')setGroup('全部')}}/>包括谜团卡</label><select aria-label="关联设定分类" value={group} onChange={e=>setGroup(e.target.value)}>{['全部',...categories].map(c=><option key={c}>{c}</option>)}</select></div></div>{entities.map(entity=><div key={entity.id}><SettingCard entity={entity} compact/></div>)}{!entities.length&&<p>该场景在当前筛选下没有已录入的直接关联设定。</p>}</aside>
}

export function SettingLibrary() {return <SettingLibraryBrowser renderCard={entity=><SettingCard entity={entity}/>}/>}

export function InspirationBook() {
  const app=useAppStore(),ui=useAuthorUI(),[group,setGroup]=useState(ideaGroups[0]),[title,setTitle]=useState(''),[text,setText]=useState(''),[editId,setEditId]=useState(''),[entityType,setEntityType]=useState<EntityType>('Character')
  const save=()=>{if(!title.trim()&&!text.trim())return; const old=ui.ideas.find(i=>i.id===editId); const idea:Idea={id:old?.id??crypto.randomUUID(),title:title.trim()||'未命名灵感',text,group,createdAt:old?.createdAt??new Date().toISOString(),converted:old?.converted};ui.saveIdeas(old?ui.ideas.map(i=>i.id===old.id?idea:i):[...ui.ideas,idea]);setTitle('');setText('');setEditId('')}
  const convert=(idea:Idea,kind:'event'|'entity'|'conflict',volumeId:string|null=null)=>{
    if(idea.converted){const target=idea.converted;const exists=target.kind==='event'?app.project.events.some(e=>e.id===target.id):target.kind==='entity'?app.project.entities.some(e=>e.id===target.id):app.project.conflicts.some(e=>e.id===target.id);if(exists){app.select(target);return}}
    const index=app.project.volumes.findIndex(v=>v.id===volumeId),x=volumeId?(app.project.volumeBoundaries[index]?.x??0)+140:0
    const id=kind==='event'?app.addEvent({title:idea.title,notes:[idea.text],volumeId,placementStatus:volumeId?'movable':'unplaced',timelinePosition:x,positions:{metro:{x,y:140}},writingStatus:'note',existenceStatus:'candidate'}):kind==='entity'?app.addEntity({name:idea.title,type:entityType,description:idea.text,notes:['来自灵感簿；原始文本仍保留。']}):app.addConflict({title:idea.title,options:[{id:crypto.randomUUID(),label:'原始灵感',description:idea.text,sourceRefs:[]}]})
    ui.saveIdeas(ui.ideas.map(i=>i.id===idea.id?{...i,converted:{kind,id}}:i))
  }
  const matches=(s:string)=>s.includes(app.search)
  return <section className="author-page"><h1>灵感簿</h1><p>普通笔记不会自动变成故事事实。只有点击转换或拖到卷槽时，才新建候选卡；原文仍保留。灵感随本机共享项目保存，换浏览器也能继续编辑，可随完整备份导出。</p><div className="category-tabs">{ideaGroups.map(g=><button key={g} className={group===g?'active':''} onClick={()=>setGroup(g)}>{g}</button>)}</div>
    <div className="idea-editor"><input value={title} onChange={e=>setTitle(e.target.value)} placeholder="灵感标题"/><textarea value={text} onChange={e=>setText(e.target.value)} placeholder="台词、画面、结构问题……先记下，不必立即归卷。" rows={4}/><button onClick={save}>{editId?'保存灵感修改':'保存普通笔记'}</button>{editId&&<button onClick={()=>{setEditId('');setText('');setTitle('')}}>取消编辑</button>}<button disabled={!ui.ideaPast.length} onClick={ui.undoIdeas}>撤销笔记修改</button>{ui.ideasError&&<p role="alert">{ui.ideasError}</p>}</div>
    <div className="volume-drop-row">{app.project.volumes.map(v=><div key={v.id} className="volume-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const idea=ui.ideas.find(i=>i.id===e.dataTransfer.getData('application/wasteland-idea'));if(idea)convert(idea,'event',v.id);const event=app.project.events.find(i=>i.id===e.dataTransfer.getData('application/wasteland-event'));if(event){const x=(app.project.volumeBoundaries[app.project.volumes.findIndex(i=>i.id===v.id)]?.x??0)+140;app.moveEventOnTimeline(event.id,{x,y:event.positions?.metro?.y??140})}}}>{v.title}<small>拖灵感到此卷 → 候选事件</small></div>)}</div>
    <ImportedIdeas/>
    <label>转换设定卡类型 <select value={entityType} onChange={e=>setEntityType(e.target.value as EntityType)}>{(['Character','Faction','Location','WorldRule','Lore','Ability','Artifact','Secret'] as EntityType[]).map(t=><option key={t} value={t}>{cn(t)}</option>)}</select></label>
    <div className="author-cards">{ui.ideas.filter(i=>i.group===group&&matches(i.title+i.text)).map(idea=><article className="author-card" draggable onDragStart={e=>e.dataTransfer.setData('application/wasteland-idea',idea.id)} key={idea.id}><h3>{idea.title}</h3><p className="preserve-text">{idea.text}</p><small>{idea.converted?'已转换 · 原始文本保留':'普通灵感 · 可拖到上方卷槽'}</small><div className="card-actions"><button onClick={()=>{setEditId(idea.id);setTitle(idea.title);setText(idea.text)}}>编辑笔记</button>{(idea.converted?[idea.converted.kind]:(['event','entity','conflict'] as const)).map((kind,i)=><button key={kind} onClick={()=>convert(idea,kind)}>{idea.converted?'查看转换卡':`转为${['事件','设定','待定项'][i]}`}</button>)}</div></article>)}{group==='未归位场景'&&app.project.events.filter(e=>(!e.volumeId||e.placementStatus==='unplaced')&&matches(e.title)).map(e=><article key={e.id} className="author-card" draggable onDragStart={ev=>ev.dataTransfer.setData('application/wasteland-event',e.id)}><h3>{e.title}</h3><p>已有场景 · {cn(e.existenceStatus)} · {cn(e.writingStatus)}</p><p>{e.notes.join('\n')}</p><button onClick={()=>app.select({kind:'event',id:e.id})}>编辑场景</button></article>)}</div>
  </section>
}

export function PendingVersions() {
  const app=useAppStore(),{project,search,select,addConflict}=app,[group,setGroup]=useState('尚未决定')
  const groups=['尚未决定','事件待定问题','当前倾向','并列版本','已确认修正','已弃用旧设定']
  const conflicts=project.conflicts.filter(c=>c.title.includes(search)&&(group==='已确认修正'?c.resolved:group==='当前倾向'?!c.resolved&&!!c.currentLeaning:group==='并列版本'?!c.resolved&&c.options.length>1:group==='尚未决定'?!c.resolved&&!c.currentLeaning&&c.options.length<=1:false))
  const events=project.events.filter(event=>[event.title,...event.unresolvedQuestions,...event.resolvedQuestions??[],...pendingInformation(event).flatMap(item=>[item.entityName,...item.milestones.map(m=>m.summary),...item.knowledgeChanges.map(k=>k.evidence),...item.relations.map(r=>r.note)])].join(' ').includes(search)&&(group==='事件待定问题'?event.unresolvedQuestions.length||event.resolvedQuestions?.length||pendingInformation(event).length:group==='尚未决定'?event.unresolvedQuestions.length||pendingInformation(event).length:group==='已确认修正'?event.resolvedQuestions?.length:false))
  return <section className="author-page"><h1>待定与版本</h1><p>写作问题集中放在这里，解决后保留记录。备注仍留在原事件中。</p><button onClick={()=>addConflict()}>新增待定事项</button><div className="category-tabs">{groups.map(g=><button key={g} className={g===group?'active':''} onClick={()=>setGroup(g)}>{g}</button>)}</div><div className="author-cards">{events.map(event=><article className="author-card event-pending-card" key={event.id}><small>事件待定问题</small><h3>{event.title}</h3><EventPendingFields event={event}/><button onClick={()=>{useRailUI.getState().change({scope:event.volumeId??'all'});app.setView('metro');app.select({kind:'event',id:event.id});app.setInspectorOpen(false)}}>在地图中查看</button></article>)}{conflicts.map(c=><article className="author-card" key={c.id}><h3>{c.title}</h3>{c.options.map(o=><p key={o.id}><strong>{o.label}</strong> {o.description}</p>)}<p>当前倾向：{c.currentLeaning||'未决定'}</p>{c.resolved&&<p>确认记录：{c.resolutionNote||'未填写说明'}</p>}<button onClick={()=>select({kind:'conflict',id:c.id})}>查看与编辑</button></article>)}{group==='已弃用旧设定'&&project.entities.filter(e=>e.canonStatus==='deprecated'&&e.type!=='AppConstraint'&&e.name.includes(search)).map(e=><SettingCard key={e.id} entity={e}/>)}</div></section>
}

export function AuthorSearch() {
  const {project,search,setSearch,select}=useAppStore(),q=search.trim()
  const results=[...project.events.map(e=>({kind:'event' as const,id:e.id,title:e.title,text:[e.observableOutcome,e.authorTruth,...e.notes,...e.tags].join(' '),label:'场景'})),...project.entities.filter(e=>e.type!=='AppConstraint').map(e=>({kind:'entity' as const,id:e.id,title:e.name,text:settingText(e),label:e.type==='Thread'?cn(e.threadType??'plot'):cn(e.type)})),...project.conflicts.map(c=>({kind:'conflict' as const,id:c.id,title:c.title,text:c.options.map(o=>o.description).join(' '),label:'待定事项'}))].filter(r=>q&&(r.title+r.text).toLocaleLowerCase().includes(q.toLocaleLowerCase()))
  return <section className="author-page"><h1>搜索</h1><p>作者检索：场景、设定、叙事线索与待定事项。</p><input className="wide-search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="输入标题、内容或标签"/><p>{q?`${results.length} 项结果`:'请输入关键词'}</p><div className="author-cards">{results.map(r=><article className="author-card" key={r.kind+r.id}><small>{r.label}</small><h3>{r.title}</h3><p>{r.text.slice(0,180)}</p><button onClick={()=>select({kind:r.kind,id:r.id})}>查看与编辑</button></article>)}</div></section>
}
