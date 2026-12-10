import { cn } from '../author-view'
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Archive, Bookmark, Check, ChevronRight, CircleSlash2, GitMerge, Plus, RefreshCw, Save, SearchX, ShieldCheck, Trash2 } from 'lucide-react'
import { eventInvolves } from '../schema-v2'
import { useAppStore } from '../store'
import { db, type SnapshotRecord } from '../db'
import type { EntityType, StoryEvent } from '../types'

const entityLabels: Record<EntityType, string> = { Lore: '背景专题', Character: '人物', Faction: '势力', Location: '地点', WorldRule: '世界规则', AppConstraint: '软件约束', Ability: '能力', Artifact: '器物', Secret: '秘密', Thread: '长期线' }
const routeLabels = { character: '人物', faction: '势力', thread: '长期线（Thread）', location: '地点', rule: '规则', artifact: '器物', secret: '秘密' }

export function FilterPanel() {
  const { project, routeMode, filterIds, toggleFilter, clearFilters, saveCurrentView, applySavedView, deleteSavedView } = useAppStore(); const [viewName, setViewName] = useState('')
  const routes = project.entities.filter((entity) => routeMode === 'character' ? entity.type === 'Character' : routeMode === 'faction' ? entity.type === 'Faction' : routeMode === 'thread' ? entity.type === 'Thread' : routeMode === 'location' ? entity.type === 'Location' : routeMode === 'rule' ? entity.type === 'WorldRule' : routeMode === 'artifact' ? entity.type === 'Artifact' : entity.type === 'Secret')
  const usage = useMemo(() => new Map(routes.map((entity) => [entity.id, project.events.filter((event) => eventInvolves(event, entity, routeMode)).length])), [project.events, routeMode, routes])
  return <aside className="filter-panel"><div className="panel-heading"><span>{routeLabels[routeMode]}筛选</span>{filterIds.length > 0 && <button className="text-button" onClick={clearFilters}>清空</button>}</div><p className="panel-copy">多选叠加；所有视图读取同一套事件引用。</p><div className="route-list">{routes.map((entity) => <button key={entity.id} className={`route-option ${filterIds.includes(entity.id) ? 'active' : ''}`} onClick={() => toggleFilter(entity.id)}><i style={{ background: entity.defaultColor ?? undefined }} /><span>{entity.name}</span><small>{usage.get(entity.id)}</small></button>)}{!routes.length && <div className="empty-small"><SearchX size={16} /> 暂无可用线路</div>}</div><div className="saved-view-block"><div className="panel-heading"><span>保存视图</span><Bookmark size={14} /></div><div className="inline-input"><input value={viewName} onChange={(event) => setViewName(event.target.value)} placeholder="例如：日本汇流" /><button aria-label="保存筛选视图" onClick={() => { if (viewName.trim()) { saveCurrentView(viewName.trim()); setViewName('') } }}><Save size={15} /></button></div>{project.savedViews.map((view) => <div className="saved-view" key={view.id}><button onClick={() => applySavedView(view)}>{view.name}</button><button aria-label="删除保存视图" onClick={() => deleteSavedView(view.id)}><Trash2 size={13} /></button></div>)}</div></aside>
}

function EventCard({ event }: { event: StoryEvent }) {
  const { project, select, updateEvent } = useAppStore()
  return <article className="list-card event-list-card" onClick={() => select({ kind: 'event', id: event.id })}><div className="list-card-kicker"><span>{event.granularity} · {event.structuralRoles[0] ?? '未分类'}</span><em>{event.existenceStatus}/{event.writingStatus}</em></div><h3>{event.title}</h3><p>{event.notes[0] || event.unresolvedQuestions[0] || '尚未补充场景说明'}</p><div className="tag-row"><span>{event.id}</span>{event.legacyId && <span>{event.legacyId}</span>}{event.tags.map((tag) => <span key={tag}>{tag}</span>)}</div><div className="card-actions" onClick={(e) => e.stopPropagation()}><span>放入</span><select value={event.volumeId ?? ''} onChange={(e) => updateEvent(event.id, { volumeId: e.target.value || null, placementStatus: e.target.value ? 'movable' : 'unplaced' })}><option value="">未定卷</option>{project.volumes.map((volume) => <option key={volume.id} value={volume.id}>{volume.id} · {volume.title}</option>)}</select></div></article>
}

export function Orphanage() {
  const { project, addEvent } = useAppStore(); const events = project.events.filter((event) => event.volumeId === null || event.placementStatus === 'unplaced')
  return <section className="content-board"><div className="board-title"><div><span className="eyebrow">SCENE ORPHANAGE</span><h2>场景孤儿院</h2><p>只以 volumeId=null / unplaced 判断，不把“未写”误认为“未安置”。</p></div><button className="primary-button" onClick={() => addEvent({ title: '未命名场景', volumeId: null, placementStatus: 'unplaced' })}><Plus size={16} /> 新场景</button></div><div className="metric-strip"><div><strong>{events.length}</strong><span>待安置场景</span></div><div><strong>{events.filter((event) => event.tags.includes('必须保留')).length}</strong><span>必须保留</span></div><div><strong>{events.filter((event) => event.structuralRoles.includes('intersection')).length}</strong><span>换乘候选</span></div></div>{events.length ? <div className="card-grid">{events.map((event) => <EventCard key={event.id} event={event} />)}</div> : <div className="large-empty"><Archive /><h3>这里暂时是空的</h3><p>新建未定卷场景后，它会自动出现在这里。</p></div>}</section>
}

export function ConflictPool() {
  const { project, select, addConflict, updateConflict } = useAppStore()
  return <section className="content-board"><div className="board-title"><div><span className="eyebrow">VERSION CONTROL</span><h2>冲突池</h2><p>并列保存版本和关联对象，不自动覆盖旧设定。</p></div><button className="primary-button" onClick={()=>addConflict()}><Plus size={16} /> 新冲突</button></div><div className="conflict-stack">{project.conflicts.map((conflict) => <article key={conflict.id} className={`conflict-card ${conflict.resolved ? 'resolved' : ''}`} onClick={() => select({ kind: 'conflict', id: conflict.id })}><div className="conflict-title"><span>{conflict.resolved ? <Check size={16} /> : <GitMerge size={16} />}</span><h3>{conflict.title}</h3><em>{conflict.resolved ? '已解决' : '待决策'}</em></div><div className="version-grid">{conflict.options.slice(0, 2).map((option) => <div key={option.id}><small>{option.label}</small><p>{option.description || '—'}</p></div>)}</div><div className="latest-lean"><strong>关联</strong><span>{conflict.relatedEntityIds.length} 实体 · {conflict.relatedEventIds.length} 事件</span></div><button className="resolve-button" onClick={(event) => { event.stopPropagation(); updateConflict(conflict.id, { resolved: !conflict.resolved }) }}>{conflict.resolved ? '恢复为待决策' : '标记已解决'}</button></article>)}</div></section>
}

export function EntityLibrary() {
  const { project, search, select, addEntity } = useAppStore(); const query = search.trim().toLocaleLowerCase(); const groups = (Object.keys(entityLabels) as EntityType[]).map((type) => ({ type, items: project.entities.filter((entity) => entity.type === type && (!query || [entity.name, entity.description ?? '', ...entity.tags].join(' ').toLocaleLowerCase().includes(query))) }))
  return <section className="content-board entity-library"><div className="board-title"><div><span className="eyebrow">SINGLE SOURCE OF TRUTH</span><h2>实体库</h2><p>人物、势力、地点、规则、能力、器物、秘密和长期线共用一套事实源。</p></div></div><div className="entity-groups">{groups.map(({ type, items }) => <section className="entity-group" key={type}><header><div><span>{entityLabels[type]}</span><small>{items.length}</small></div><button onClick={() => addEntity({ name: `未命名${entityLabels[type]}`, type })}><Plus size={14} /></button></header><div>{items.map((entity) => <button key={entity.id} className="entity-row" onClick={() => select({ kind: 'entity', id: entity.id })}><span className={`entity-glyph glyph-${type.toLowerCase()}`}>{entity.name.slice(0, 1)}</span><span><strong>{entity.name}</strong><small>{entity.description || '暂无描述'}</small></span><em className={`canon-${entity.canonStatus}`}>{entity.canonStatus}</em><ChevronRight size={14} /></button>)}{!items.length && <div className="empty-row"><CircleSlash2 size={15} /> 无匹配实体</div>}</div></section>)}</div></section>
}

export function DataHealthPanel() {
  const { healthReport, refreshHealth, project } = useAppStore(); const grouped = Object.entries(healthReport.issues.reduce<Record<string, typeof healthReport.issues>>((groups, issue) => { (groups[issue.category] ??= []).push(issue); return groups }, {}))
  return <section className="content-board health-board"><div className="board-title"><div><span className="eyebrow">完整性检查</span><h2>完整性检查</h2><p>只报告，不自动改写小说内容。得分 {healthReport.score}/100。</p></div><button className="secondary-button" onClick={refreshHealth}><RefreshCw size={15} /> 重新检查</button></div><div className="metric-strip"><div><strong>{healthReport.counts.error}</strong><span>错误</span></div><div><strong>{healthReport.counts.warning}</strong><span>警告</span></div><div><strong>{healthReport.counts.info}</strong><span>提醒</span></div><div><strong>{healthReport.metrics.stateChanges}</strong><span>状态变化</span></div></div>{grouped.map(([category, issues]) => <section className="health-group" key={category}><h3>{category}<small>{issues?.length ?? 0}</small></h3>{issues?.map((issue) => <article className={`health-issue ${issue.severity}`} key={issue.id}>{issue.severity === 'error' ? <AlertTriangle size={15} /> : <ShieldCheck size={15} />}<div><strong>{project.events.find(e=>e.id===issue.subjectId)?.title ?? project.entities.find(e=>e.id===issue.subjectId)?.name ?? '项目'}</strong><p>{friendlyHealth(issue.message)}</p><small>{friendlyHealth(issue.suggestion)}</small></div></article>)}</section>)}</section>
}

function friendlyHealth(text: string) { return text.replaceAll('Secret','谜团与真相').replaceAll('knowledgeChanges','知情记录').replaceAll('volumeId','卷归属').replaceAll('writingStatus','写作状态').replaceAll('sequence','场景组').replaceAll('scene','场景').replaceAll('arc','阶段故事').replaceAll('POV','视角人物').replaceAll('payoff','回收').replaceAll('reveal','真相揭示').replaceAll('Thread','叙事线索') }

export function ComparisonPanel() {
  const { project } = useAppStore()
  const [snapshots,setSnapshots]=useState<SnapshotRecord[]>()
  const [error,setError]=useState('')
  useEffect(()=>{
    let active=true
    db.snapshots.where('projectId').equals(project.id).sortBy('createdAt')
      .then(records=>{if(active)setSnapshots(records.reverse())})
      .catch(()=>{if(active)setError('无法读取本机快照。')})
    return ()=>{active=false}
  },[project.id])
  return <section className="author-page"><h1>本机版本记录</h1>
    {error&&<p role="alert">{error}</p>}
    {!error&&(!snapshots?<p>正在读取快照…</p>:snapshots.length===0?<p>这部作品暂时没有自动快照。</p>:
      <ul>{snapshots.map(snapshot=><li key={snapshot.id}>
        {new Date(snapshot.createdAt).toLocaleString('zh-CN')} · {snapshot.data.events.length} 个事件 · {snapshot.reason}
      </li>)}</ul>)}
  </section>
}
