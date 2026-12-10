import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, ChevronDown, ChevronRight, Download, Upload, X } from 'lucide-react'
import { cn, knowledgeAt } from '../author-view'
import { useAuthorUI } from '../author-ui'
import { downloadJson } from '../backup'
import { buildForeshadowing, developmentTechniques, lineStatuses, milestoneCompletion, milestoneStages, progressLabel, secretCategories, threadCategories, threadProminence, threadStages, truthStatuses, type DevelopmentNode, type ForeshadowingRow } from '../foreshadowing'
import { lineCells, nodeFields, overviewFields, previewForeshadowImport, type CellChange, type WorkbookInput } from '../foreshadowing-edits'
import { isMacro, readingOrder } from '../narrative'

import { useRailUI } from '../rail-ui'
import { useAppStore } from '../store'
import { readPlanningSession, savePlanningSession, type PlanningTab } from '../workspace-session'
import { stageForEvent } from '../story-structure'
import type { Entity, ProjectData, StoryEvent } from '../types'
import { DismissibleBackdrop } from './DismissibleBackdrop'
import { useKeyboardScope } from './useKeyboardScope'

import { NarrativeArrangement } from './NarrativeArrangement'
import './foreshadowing.css'

type Choices = Record<string, string>
type Commit = (change: CellChange) => boolean
type EventOption = [id: string, label: string]
type Jump = (id: string) => void
const categories: Choices = { ...threadCategories, ...secretCategories }
const monitor = { none: '全部进度', payoff: '未安排回收', development: '缺少发展过程', setup: '回收缺少前置铺垫', broken: '引用缺失', completed: '已回收' }

function SelectField({ label, value, choices, onChange }: { label: string; value: string; choices: Choices | EventOption[]; onChange: (value: string) => void }) {
  const options = Array.isArray(choices) ? choices : Object.entries(choices)
  return <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
    {!options.some(([key]) => key === value) && <option value={value}>{value}</option>}
    {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
  </select>
}

function TextCell({ label, value, save, multiline }: { label: string; value: string; save: (value: string) => boolean; multiline?: boolean }) {
  const [draft, setDraft] = useState<string>()
  const cancelled = useRef(false)
  const props = {
    'aria-label': label, value: draft ?? value, maxLength: 32767,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(event.target.value),
    onBlur: (event: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (!cancelled.current && event.target.value !== value && !save(event.target.value)) return
      cancelled.current = false
      setDraft(undefined)
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (event.nativeEvent.isComposing) return
      if (event.key === 'Escape' || event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault()
        event.stopPropagation()
        cancelled.current = event.key === 'Escape'
        event.currentTarget.blur()
      }
    },
  }
  return multiline ? <textarea {...props} rows={1} /> : <input {...props} />
}

function EventCell({ label, value, display, options, jump, save }: { label: string; value: string; display?: string | null; options: EventOption[]; jump: Jump; save?: (value: string) => boolean }) {
  const [editing, setEditing] = useState(false)
  const shown = display ?? value
  return <div className="foreshadow-event-cell">
    {shown ? <button type="button" className="foreshadow-link" title={shown} onClick={() => jump(shown)}>
      {options.find(([id]) => id === shown)?.[1] ?? shown}<ArrowUpRight size={12} />
    </button> : <span className="foreshadow-muted">—</span>}
    {save && (editing ? <select autoFocus aria-label={label} value={value} onBlur={() => setEditing(false)}
      onKeyDown={event => { if (event.key === 'Escape') setEditing(false) }}
      onChange={event => { if (save(event.target.value)) setEditing(false) }}>
      {value && !options.some(([id]) => id === value) && <option value={value}>{value}</option>}
      <option value="">未指定</option>{options.map(([id, title]) => <option value={id} key={id}>{title} · {id}</option>)}
    </select> : <button type="button" aria-label={'编辑' + label} title={'编辑' + label} onClick={() => setEditing(true)}><ChevronDown size={14} /></button>)}
  </div>
}

function LineLinks({ ids, names, jump }: { ids: Iterable<string>; names: Map<string, Entity>; jump: Jump }) {
  return <div className="foreshadow-links">{[...ids].map(id => <button type="button" className="foreshadow-link" key={id} onClick={() => jump(id)} title={id}>{names.get(id)?.name ?? id}</button>)}</div>
}

function KnowledgeAtNode({ project, event, row, addDetails }: { project: ProjectData; event: StoryEvent; row: ForeshadowingRow; addDetails: () => void }) {
  const [open, setOpen] = useState(false)
  const secretIds = row.attachedSecretIds
  const knowledge = useMemo(() => {
    if (!open || !secretIds.size) return []
    const subjects = new Set(['READER', ...project.events.flatMap(item => item.knowledgeChanges.filter(change => secretIds.has(change.secretId) && change.subjectId !== 'AUTHOR').map(change => change.subjectId))])
    return [...subjects].map(subject => ({
      subject, name: subject === 'READER' ? '读者' : project.entities.find(item => item.id === subject)?.name ?? subject,
      states: [...knowledgeAt(project, event.id, subject)].filter(([id]) => secretIds.has(id)),
    }))
  }, [open, secretIds, project, event.id])
  return <details className="foreshadow-knowledge" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>人物／读者知情</summary>
    {open && <div>{!secretIds.size && <p>关联现有 Secret 后查看知情记录。</p>}
      {knowledge.map(({ subject, name, states }) => <section key={subject}><strong>{name}</strong>
        {states.length ? states.map(([id, state]) => <p key={id}>{project.entities.find(item => item.id === id)?.name ?? id} · {cn(state.state)}{state.evidence && <><br />{state.evidence}</>}</p>) : <p>截至该事件暂无记录</p>}
      </section>)}
      {event.narrativeExposure === 'offstage' && <p>此事件在幕后，读者状态来自此前的正文披露。</p>}
      {event.knowledgeChanges.filter(change => change.subjectId === 'AUTHOR' && secretIds.has(change.secretId)).map((change, index) => <p key={index}><strong>作者决定</strong><br />{change.evidence || '暂无依据'}</p>)}
      <button type="button" onClick={addDetails}>编辑事件知情记录</button>
    </div>}
  </details>
}

function NodeTable({ list, rows, project, entities, events, options, commit, goEvent, goEntity, sort, grouping }: {
  list: DevelopmentNode[]; rows: Map<string, ForeshadowingRow>; project: ProjectData; entities: Map<string, Entity>; events: Map<string, StoryEvent>;
  options: EventOption[]; commit: Commit; goEvent: Jump; goEntity: Jump; sort: string; grouping: string
}) {
  const volumes = new Map(project.volumes.map(volume => [volume.id, volume.title]))
  const ranks = new Map(options.map(([id], index) => [id, index]))
  const eventRank = (node: DevelopmentNode) => ranks.get(node.eventId ?? '') ?? Infinity
  const stageName = (node: DevelopmentNode) => ({ ...threadStages, ...milestoneStages, developing: '关联事件', revealed: '事件揭示' } as Choices)[node.stage] ?? node.stage
  const group = (node: DevelopmentNode) => {
    if (grouping === 'volume') return events.get(node.eventId ?? '')?.volumeId ?? ''
    if (grouping === 'line') return node.lineId
    return ''
  }
  const groupLabel = (key: string) => grouping === 'volume' ? volumes.get(key) ?? '未归卷' : `${entities.get(key)?.name ?? key} · ${key}`
  const sorted = [...list].sort((a, b) => group(a).localeCompare(group(b), 'zh-CN') ||
    (sort === 'later' ? eventRank(b) - eventRank(a) : sort === 'line' ? (entities.get(a.lineId)?.name ?? '').localeCompare(entities.get(b.lineId)?.name ?? '', 'zh-CN') : 0) ||
    eventRank(a) - eventRank(b) || a.key.localeCompare(b.key))
  return <table className="foreshadow-grid foreshadow-nodes"><thead><tr>
    {['所属伏笔', '卷／事件', '阶段', '写法', '显著程度／落地状态', '进展内容', '同事件交汇', '知情变化'].map(label => <th key={label}>{label}</th>)}
  </tr></thead><tbody>
    {sorted.map((node, index) => {
      const row = rows.get(node.lineId)!
      const event = events.get(node.eventId ?? '')
      const editable = node.source === 'thread' || node.source === 'milestone'
      const save = (field: string) => (value: string) => commit({ key: node.key, field, value })
      const label = (field: string) => `${row.entity.name} · ${event?.title ?? '未指定事件'} · ${field}`
      return <Fragment key={node.key}>
        {grouping && (index === 0 || group(sorted[index - 1]) !== group(node)) && <tr className="foreshadow-group"><th colSpan={8}>{groupLabel(group(node))}</th></tr>}
        <tr>
          <td><LineLinks ids={[node.lineId]} names={entities} jump={goEntity} /></td>
          <td><EventCell label={label('事件')} value={node.eventId ?? ''} options={options} jump={goEvent} save={node.source === 'milestone' ? save('eventId') : undefined} /></td>
          <td>{editable ? <SelectField label={label('阶段')} value={node.stage} choices={node.source === 'thread' ? threadStages : milestoneStages} onChange={save('stage')} /> : stageName(node)}</td>
          <td>{editable ? <SelectField label={label('写法')} value={node.technique} choices={{ '': '未标记', ...developmentTechniques }} onChange={save('technique')} /> : (developmentTechniques as Choices)[node.technique]}</td>
          <td>{node.source === 'thread' && <SelectField label={label('显著程度')} value={node.prominence} choices={threadProminence} onChange={save('prominence')} />}
            {node.source === 'milestone' && <SelectField label={label('落地状态')} value={node.completion ?? ''} choices={milestoneCompletion} onChange={save('completion')} />}
            {event && <small>{event.narrativeExposure === 'offstage' ? '幕后事件' : '正文事件'}</small>}</td>
          <td>{editable ? <TextCell label={label('进展内容')} value={node.note} save={save('note')} multiline /> : node.note}</td>
          <td><LineLinks ids={row.intersections.get(node.eventId ?? '') ?? []} names={entities} jump={goEntity} /></td>
          <td>{event && <KnowledgeAtNode project={project} event={event} row={row} addDetails={() => useAppStore.getState().select({kind:'event',id:event.id})} />}</td>
        </tr>
      </Fragment>
    })}
    {!sorted.length && <tr><td colSpan={8} className="foreshadow-empty">没有匹配的发展节点</td></tr>}
  </tbody></table>
}

function ImportReview({ project, workbook, feedback, close, confirm }: { project: ProjectData; workbook: WorkbookInput; feedback: string; close: () => void; confirm: () => void }) {
  const root = useRef<HTMLElement>(null)
  const [limit, setLimit] = useState(80)
  useKeyboardScope(root, { dialog: true, onCancel: close })
  const diffs = useMemo(() => previewForeshadowImport(project, workbook), [project, workbook])
  const ok = diffs.filter(diff => diff.outcome === 'apply').length, conflicts = diffs.filter(diff => diff.outcome === 'conflict').length
  const fields = { ...overviewFields, ...nodeFields } as Choices
  const describe = (key: string) => {
    let id = key, record = ''
    if (key.startsWith('[')) {
      try {
        const parsed: unknown = JSON.parse(key)
        if (Array.isArray(parsed) && typeof parsed[1] === 'string' && typeof parsed[2] === 'string') [, id, record] = parsed
      } catch { return key }
    }
    return [project.entities.find(entity => entity.id === id)?.name ?? id, project.events.find(event => event.id === record)?.title ?? record].filter(Boolean).join(' · ')
  }
  return <DismissibleBackdrop className="modal-backdrop" onClose={close}><section ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Excel 差异预览" className="foreshadow-review">
    <header><h2>Excel 差异预览</h2><button aria-label="关闭预览" onClick={close}><X size={18} /></button></header>
    <p>{ok} 项可合并 · {conflicts} 项冲突 · {diffs.length - ok - conflicts} 项跳过</p>
    {feedback && <p role="alert">{feedback}</p>}
    <p>应用后，冲突保留当前值，三个版本记录到「待定与版本」。删除表格行、添加新行和修改灰色参考列都不会改动项目。</p>
    <div className="foreshadow-review-scroll"><table className="foreshadow-grid"><thead><tr>{['记录／字段', '导出时', '当前项目', 'Excel 提议', '处理'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>
      {diffs.slice(0, limit).map(diff => <tr key={JSON.stringify([diff.key, diff.field])}>
        <td>{describe(diff.key)}<small>{fields[diff.field]}</small></td>
        <td>{diff.previous}</td><td>{diff.current}</td><td>{diff.value}</td>
        <td>{diff.reason ?? { apply: '可合并', conflict: '登记冲突', skip: '跳过' }[diff.outcome]}</td>
      </tr>)}
    </tbody></table>{!diffs.length && <p>没有可预览的改动。</p>}{limit < diffs.length && <button onClick={() => setLimit(limit + 80)}>显示更多</button>}</div>
    <footer><button onClick={close}>取消</button>{diffs.length > 0 && <button onClick={() => downloadJson(diffs, '小说大纲-伏笔Excel差异.json')}>下载差异</button>}
      <button className="primary-button" disabled={!ok && !conflicts} onClick={confirm}>应用可合并改动并记录冲突</button></footer>
  </section></DismissibleBackdrop>
}

export function ForeshadowingWorkbench() {
  const project = useAppStore(state => state.project)
  const focusId = useAppStore(state => state.selection?.kind === 'event' ? state.selection.id : undefined)
  const [entryEvent,setEntryEvent]=useState(()=>useAppStore.getState().selectionOrigin==='direct'?focusId:undefined)
  const model = useMemo(() => buildForeshadowing(project), [project])
  const { entries, choices } = useMemo(() => {
    const volumes = new Map(project.volumes.map(item => [item.id, item.title]))
    const entities = model.entities
    return {
      entries: readingOrder(project).filter(event => event.existenceStatus !== 'rejected').map(event =>
        [event.id, `${volumes.get(event.volumeId ?? '') ?? '未归卷'} · ${event.title}`] as EventOption),
      choices: [...entities.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')),
    }
  }, [project, model.entities])
  const [tabPreference, updateTab] = useState<PlanningTab>(()=>{
    const saved = readPlanningSession(project.id).tab
    return entryEvent ? 'arrangement' : saved
  })
  const tab = tabPreference
  const setTab=(next:PlanningTab)=>{
    setEntryEvent(undefined)
    updateTab(next)
  }
  useEffect(()=>{savePlanningSession(project.id,{tab})},[tab,project.id])
  const [pendingOnly, setPendingOnly] = useState(false)
  const [query, setQuery] = useState(''), [volume, setVolume] = useState('*'), [person, setPerson] = useState(''), [faction, setFaction] = useState('')
  const [status, setStatus] = useState(''), [check, setCheck] = useState('none'), [grouping, setGrouping] = useState(''), [sort, setSort] = useState('name')
  const [expanded, setExpanded] = useState(new Set<string>()), [newEvent, setNewEvent] = useState<Record<string, string>>({})
  const [message, setMessage] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const [pendingWorkbook, setPendingWorkbook] = useState<{ input: WorkbookInput; project: ProjectData }>()
  const file = useRef<HTMLInputElement>(null)
  const handle = (action: () => void) => {
    setError('')
    try { action(); return true } catch (error) { setError(error instanceof Error ? error.message : String(error)); return false }
  }
  const commit: Commit = change => handle(() => useAppStore.getState().editForeshadowing(change))
  const addNode = (lineId: string, eventId: string) => handle(() => useAppStore.getState().editForeshadowing({lineId,eventId}))
  const goEntity: Jump = id => useAppStore.getState().select({ kind: 'entity', id })
  const goEvent: Jump = id => {
    const event = model.events.get(id)
    if (!event) { setError('该事件已不存在。'); return }
    const app = useAppStore.getState(), macro = isMacro(event) || event.existenceStatus === 'rejected'
    useAuthorUI.getState().change({ perspective: 'author', highlightId: '', routeIds: [] })
    useRailUI.getState().change({ mode: 'rail', scope: event.volumeId ?? 'all', focusStage: macro ? stageForEvent(project, event)?.id ?? '' : '',
      ...(macro ? {order:'story'} : {}), locateEventId: macro ? '' : event.id })
    app.setFilterOpen(false)
    app.setSearch('')
    app.setView('metro')
    app.select({ kind: 'event', id })
  }
  const names = (ids: Iterable<string>) => [...ids].map(id => model.entities.get(id)?.name ?? id).join(' ')
  const search = query.trim().toLocaleLowerCase()
  const volumes = new Map(project.volumes.map(v => [v.id, v.title]))
  const rowIndex = new Map(model.rows.map(row => [row.entity.id, row]))
  const matches = model.rows.filter(row => {
    if (volume !== '*' && !row.volumeIds.has(volume) && !(volume === '' && !row.volumeIds.size)) return false
    if (person && !row.characterIds.includes(person) || faction && !row.factionIds.includes(faction) || status && row.entity.canonStatus !== status) return false
    if (check === 'payoff' && row.payoffIds.length || check === 'development' && row.developed || check === 'setup' && !row.unprepared.length ||
      check === 'broken' && !row.missingRefs.length || check === 'completed' && !row.completed) return false
    return !search || [row.entity.name, row.entity.id, row.entity.description ?? '', row.entity.truthSummary ?? '', ...row.entity.aliases, names([...row.characterIds, ...row.factionIds, ...row.relatedLineIds, ...[...row.intersections.values()].flat()]),
      ...row.nodes.flatMap(node => [node.note, model.events.get(node.eventId ?? '')?.title ?? '', node.eventId ?? ''])].some(text => text.toLocaleLowerCase().includes(search))
  })
  const group = (row: ForeshadowingRow) => {
    if (grouping === 'category') return categories[row.category] ?? row.category
    if (grouping === 'status') return lineStatuses[row.entity.canonStatus]
    if (grouping === 'volume') return volumes.get(model.events.get(row.appearance ?? '')?.volumeId ?? '') ?? '首次出现待归卷'
    return ''
  }
  const rank = new Map(entries.map(([id], index) => [id, index]))
  const sortRank = (row: ForeshadowingRow) => rank.get((sort === 'first' ? row.appearance : row.planned ?? row.payoffIds[0]) ?? '') ?? Infinity
  const sorted = [...matches].sort((a, b) => group(a).localeCompare(group(b), 'zh-CN') ||
    (sort === 'first' || sort === 'payoff' ? sortRank(a) - sortRank(b) : sort === 'status' ? a.entity.canonStatus.localeCompare(b.entity.canonStatus) : 0) ||
    (sort === 'id' ? a.entity.id.localeCompare(b.entity.id) : a.entity.name.localeCompare(b.entity.name, 'zh-CN')))
  const visibleNodes = matches.flatMap(row => row.nodes.filter(node => pendingOnly ? !model.events.has(node.eventId ?? '') :
    volume === '*' || (model.events.get(node.eventId ?? '')?.volumeId ?? '') === volume))
  const exportWorkbook = async () => {
    setBusy(true);setError('')
    try {
      const { exportForeshadowWorkbook } = await import('../foreshadowing-xlsx')
      const bytes = await exportForeshadowWorkbook(project)
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
      const link = document.createElement('a');link.href = url;link.download = '小说大纲-伏笔与暗线.xlsx';link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1500)
    } catch (error) { setError(String(error)) } finally { setBusy(false) }
  }
  const importWorkbook = async (upload?: File) => {
    if (!upload) return
    setBusy(true);setError('');setMessage('')
    try {
      if (!/\.xlsx$/i.test(upload.name) || upload.size > 8 * 1024 * 1024) throw Error('请选择最多 8 MB 的 .xlsx 文件。')
      const { readForeshadowWorkbook } = await import('../foreshadowing-xlsx')
      const input = await readForeshadowWorkbook(await upload.arrayBuffer())
      const current = useAppStore.getState().project
      if (input.projectId !== current.id) throw Error('工作簿属于另一个项目。')
      setPendingWorkbook({ input, project: current })
    } catch (error) { setError(String(error)) } finally { setBusy(false); if (file.current) file.current.value = '' }
  }
  const nodeProps = { project, rows: rowIndex, entities: model.entities, events: model.events, options: entries, commit, goEvent, goEntity }
  const updateExpanded = (id: string) => setExpanded(previous => {
    const next = new Set(previous)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })

  return <section className="author-page foreshadow-workbench">
    <header className="foreshadow-toolbar">
      <h1>叙事线编排</h1>
      <div><button disabled={busy} onClick={() => void exportWorkbook()}><Download size={14} /> 导出 Excel</button>
        <button disabled={busy} onClick={() => file.current?.click()}><Upload size={14} /> 导入并预览</button>
        <input hidden ref={file} type="file" accept=".xlsx" onChange={event => void importWorkbook(event.target.files?.[0])} /></div>
    </header>
    <div className="foreshadow-tabs">
      <button aria-pressed={tab === 'arrangement'} onClick={() => setTab('arrangement')}>编排表</button>
      <button aria-pressed={tab === 'overview'} onClick={() => {setTab('overview');setSort('name');setGrouping('');setPendingOnly(false)}}>伏笔总表 <small>{matches.length}</small></button>
      <button aria-pressed={tab === 'development'} onClick={() => {setTab('development');setSort('early');setGrouping('');setPendingOnly(false)}}>发展节点表 <small>{visibleNodes.length}</small></button>
      {(tab === 'overview' || tab === 'development') && <span>Enter 保存 · Esc 取消编辑</span>}
    </div>
    {(tab === 'overview'||tab === 'development') && <div className="foreshadow-filters">
      <input aria-label="搜索伏笔" placeholder="搜索名称、编号、事件、内容…" value={query} onChange={event => setQuery(event.target.value)} />
      <SelectField label="按卷筛选" value={volume} choices={ [['*','全部卷'], ...project.volumes.map(v => [v.id,v.title] as EventOption), ['', '未归卷']] } onChange={setVolume} />
      <SelectField label="按人物筛选" value={person} choices={ [['','全部人物'], ...choices.filter(e => e.type === 'Character').map(e => [e.id, e.name] as EventOption)] } onChange={setPerson} />
      <SelectField label="按组织筛选" value={faction} choices={ [['','全部组织'], ...choices.filter(e => e.type === 'Faction').map(e => [e.id, e.name] as EventOption)] } onChange={setFaction} />
      <SelectField label="按伏笔状态筛选" value={status} choices={{ '': '全部状态', ...lineStatuses }} onChange={setStatus} />
      <SelectField label="按进展筛选" value={check} choices={monitor} onChange={setCheck} />
      <SelectField label="排序" value={sort} choices={tab === 'overview' ? { name:'按名称', id:'按编号', first:'按首次出现', payoff:'按回收位置', status:'按状态' } : { early:'事件从早到晚', later:'事件从晚到早', line:'按伏笔名称' }} onChange={setSort} />
      <SelectField label="分组" value={grouping} choices={tab === 'overview' ? { '':'不分组', category:'按类别分组', status:'按状态分组', volume:'按首次出现卷分组' } : { '':'不分组', line:'按伏笔分组', volume:'按卷分组' }} onChange={setGrouping} />
      {tab === 'development' && <button type="button" aria-pressed={pendingOnly} onClick={() => setPendingOnly(!pendingOnly)}>仅待安排</button>}
    </div>}
    {error && <p className="foreshadow-error" role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    {tab === 'arrangement' ? <NarrativeArrangement key={project.id} project={project} focusId={entryEvent} goEvent={goEvent} />
      : <div className="foreshadow-grid-scroll" tabIndex={0} aria-label="伏笔工作表">
      {tab === 'development' ? <NodeTable {...nodeProps} list={visibleNodes} sort={sort} grouping={grouping} /> : <table className="foreshadow-grid foreshadow-overview">
        <thead><tr>{['名称／编号', '类别', '设定状态', '首次出现', '人物与组织', '关联暗线', '计划回收与呼应', '作者答案', '完成情况'].map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{sorted.map((row, index) => {
          const id = row.entity.id, values = lineCells(row.entity).cells, open = expanded.has(id), manual = row.entity.relatedSettingIds ?? []
          const save = (field: string) => (value: string) => commit({ key: id, field, value })
          const linked = new Set([...row.relatedLineIds, ...[...row.intersections.values()].flat()])
          return <Fragment key={id}>
            {grouping && (index === 0 || group(sorted[index - 1]) !== group(row)) && <tr className="foreshadow-group"><th colSpan={9}>{group(row)}</th></tr>}
            <tr>
              <td><div className="foreshadow-name"><button title={open ? '收起发展链' : '展开发展链'} aria-label={`${open?'收起':'展开'} ${row.entity.name} 的发展链`} aria-expanded={open} onClick={() => updateExpanded(id)}>{open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</button>
                <TextCell label={`${id} 名称`} value={values.name} save={save('name')} /></div>
                <button className="foreshadow-link" onClick={() => goEntity(id)} aria-label={`查看 ${row.entity.name} 详情`}>{id} <ArrowUpRight size={11} /></button></td>
              <td><SelectField label={`${id} 类别`} value={values.category} choices={row.entity.type === 'Thread' ? threadCategories : secretCategories} onChange={save('category')} /><small>{row.entity.type}</small></td>
              <td><SelectField label={`${id} 设定状态`} value={values.canonStatus} choices={lineStatuses} onChange={save('canonStatus')} /></td>
              <td><EventCell label={`${id} 首次出现`} value={values.firstAppearanceEventId} display={row.appearance} options={entries} jump={goEvent} save={save('firstAppearanceEventId')} /></td>
              <td><LineLinks ids={[...row.characterIds, ...row.factionIds]} names={model.entities} jump={goEntity} /></td>
              <td><LineLinks ids={linked} names={model.entities} jump={goEntity} />
                <details><summary>编辑手工关联</summary>
                  <div className="foreshadow-manual">{manual.map(key => <span key={key}>{model.entities.get(key)?.name ?? key}<button aria-label={`移除手工关联 ${model.entities.get(key)?.name ?? key}`} onClick={() => save('relatedSettingIds')(JSON.stringify(manual.filter(item => item !== key)))}>×</button></span>)}</div>
                  <SelectField label={`${id} 新增手工关联`} value="" choices={ [['', '选择人物、组织或线索'], ...choices.filter(item => item.id !== id && ['Thread','Secret','Character','Faction'].includes(item.type) && !manual.includes(item.id)).map(item => [item.id, item.name] as EventOption)] }
                    onChange={value => { if (value) save('relatedSettingIds')(JSON.stringify([...manual, value])) }} />
                </details></td>
              <td>{row.entity.type === 'Thread' ? <EventCell label={`${id} 计划回收`} value={values.plannedPayoffEventId} options={entries} jump={goEvent} save={save('plannedPayoffEventId')} />
                : row.plannedIds.map(key => <div key={key}><small>计划</small><EventCell label="计划回收" value={key} options={entries} jump={goEvent} /></div>)}
                {row.payoffIds.filter(key => !row.plannedIds.includes(key)).map(key => <EventCell key={key} label="已有回收" value={key} options={entries} jump={goEvent} />)}
                {row.entity.type === 'Secret' && !row.payoffIds.length && <small>展开后在发展节点安排回收</small>}</td>
              <td><SelectField label={`${id} 作者答案状态`} value={values.truthStatus} choices={truthStatuses} onChange={save('truthStatus')} />
                <TextCell label={`${id} 作者答案`} value={values.truthSummary} save={save('truthSummary')} multiline /></td>
              <td className="foreshadow-progress"><strong className={row.payoffIds.length ? '' : 'needs-attention'}>{progressLabel(row)}</strong>
                {!row.developed && <small className="needs-attention">缺少发展过程</small>}
                {row.unprepared.length > 0 && <small className="needs-attention" title={row.unprepared.join('、')}>{row.unprepared.length} 个回收缺少前置铺垫</small>}
                {row.missingRefs.length > 0 && <small className="needs-attention" title={row.missingRefs.join('、')}>{row.missingRefs.length} 个事件引用缺失</small>}</td>
            </tr>
            {open && <tr className="foreshadow-expansion"><td colSpan={9}><section aria-label={row.entity.name + '发展链'}>
              <div className="foreshadow-chain-title"><strong>{row.entity.name} · 发展链</strong><div>
                <SelectField label={`为 ${row.entity.name} 选择发展事件`} value={newEvent[id] ?? ''} choices={ [['','选择已有事件'], ...entries] } onChange={value => setNewEvent(previous => ({...previous,[id]:value}))} />
                <button disabled={!newEvent[id]} onClick={() => {
                  if (handle(() => useAppStore.getState().editForeshadowing({lineId:id,eventId:newEvent[id]}))) setNewEvent(previous => ({...previous,[id]:''}))
                }}>＋ 关联发展节点</button>
              </div></div>
              <NodeTable {...nodeProps} list={row.nodes} sort="early" grouping="" />
            </section></td></tr>}
          </Fragment>
        })}
        {!sorted.length && <tr><td colSpan={9} className="foreshadow-empty">没有匹配的伏笔。可使用顶部「新增」创建叙事线索或谜团。</td></tr>}</tbody>
      </table>}
    </div>}
    {pendingWorkbook && <ImportReview project={pendingWorkbook.project} workbook={pendingWorkbook.input} feedback={error || message} close={() => {setPendingWorkbook(undefined);setError('');setMessage('')}} confirm={() => {
      const current = useAppStore.getState().project
      if (current !== pendingWorkbook.project) {
        setPendingWorkbook({ ...pendingWorkbook, project: current });setMessage('项目已更新，已重新计算差异，请核对后再应用。')
        return
      }
      if (handle(() => useAppStore.getState().editForeshadowing({workbook:pendingWorkbook.input,expected:current}))) {
        setPendingWorkbook(undefined);setMessage('导入已应用。请等待顶部显示已保存。')
      }
    }} />}
  </section>
}
