import { useEffect, useId, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { ArrowUpRight, Columns3, GitBranch, Plus, Route, X } from 'lucide-react'
import { useConnectionUI } from '../connection-ui'
import { developmentTechniques, milestoneStages, threadStages, type DevelopmentNode, type ForeshadowingRow } from '../foreshadowing'
import { timelineCellKey, timelineLinkCells, timelineRows, type TimelineCell, type TimelineOrder } from '../foreshadowing-timeline'
import { echoKind, echoLabels } from '../information-model'
import { relationNames, type NarrativeRelation } from '../narrative'
import type { ProjectData, StoryEvent } from '../types'
import './foreshadowing-timeline.css'

type Point = { x: number; y: number }
type Anchor = Point & { top: number; bottom: number }
type LinkPath = { relation: NarrativeRelation; d: string }
const stages: Record<string, string> = { ...threadStages, ...milestoneStages, developing: '关联事件', revealed: '事件揭示' }

function savedColumns(projectId: string): string[] | undefined {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem('wasteland-timeline-columns:' + projectId) ?? 'null')
    if (Array.isArray(stored)) return stored.filter((id): id is string => typeof id === 'string')
  } catch { /* The default columns are usable without session storage. */ }
}

function pathFor(a: Anchor, b: Anchor, offset: number) {
  const x = a.x + offset, dest = b.x + offset
  if (a.x === b.x) return `M${a.x} ${a.y} H${x} V${b.y} H${b.x + 3}`
  const middle = b.y > a.y ? a.bottom - 1 : a.top + 1
  return `M${a.x} ${a.y} H${x} V${middle} H${dest} V${b.y} H${b.x + 3}`
}

function useTimelinePaths(matrix: React.RefObject<HTMLDivElement | null>, relations: NarrativeRelation[], layout: unknown) {
  const [paths, setPaths] = useState<LinkPath[]>([])
  useEffect(() => {
    const root = matrix.current
    if (!root) return
    let frame = 0
    const measure = () => {
      const origin = root.getBoundingClientRect()
      const anchors = new Map<string, Anchor>()
      root.querySelectorAll<HTMLElement>('[data-timeline-anchor]').forEach(element => {
        const box = element.getBoundingClientRect(), row = element.closest('tr')!.getBoundingClientRect()
        anchors.set(element.dataset.timelineAnchor!, { x: box.left + box.width / 2 - origin.left,
          y: box.top + box.height / 2 - origin.top, top: row.top - origin.top, bottom: row.bottom - origin.top })
      })
      const getAnchor = (cell: TimelineCell) => anchors.get(timelineCellKey(cell)) ?? anchors.get(timelineCellKey({ eventId: cell.eventId }))
      const drawn: LinkPath[] = []
      const lanes = new Map<string, number>()
      for (const relation of relations) {
        const [from, to] = timelineLinkCells(relation)
        const a = getAnchor(from), b = getAnchor(to)
        if (!a || !b) continue
        const pair = [relation.from, relation.to].sort().join('|'), lane = lanes.get(pair) ?? 0
        lanes.set(pair, lane + 1)
        const offset = 8 + (lane % 3) * 4
        drawn.push({ relation, d: pathFor(a, b, offset) })
      }
      setPaths(drawn)
    }
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure) }
    const observer = new ResizeObserver(schedule)
    observer.observe(root)
    schedule()
    return () => { observer.disconnect(); cancelAnimationFrame(frame) }
  }, [matrix, relations, layout])
  return paths
}

interface TimelineProps {
  project: ProjectData
  lines: ForeshadowingRow[]
  focusId?: string
  goEvent: (id: string) => void
  goLine: (id: string) => void
  connect: (from: TimelineCell, to: TimelineCell) => 'saved' | 'exists' | 'error'
  addNode: (lineId: string, eventId: string) => boolean
  renderEditor: (node: DevelopmentNode, event: StoryEvent, row: ForeshadowingRow) => ReactNode
  openPending: () => void
}

export function ForeshadowingTimeline({ project, lines, focusId, goEvent, goLine, connect, addNode, renderEditor, openPending }: TimelineProps) {
  const marker = useId()
  const markerId = marker + 'arrow'
  const matrix = useRef<HTMLDivElement>(null)
  const [order, setOrder] = useState<TimelineOrder>('story')
  const [scope, setScope] = useState('*')
  const [relatedOnly, setRelatedOnly] = useState(false)
  const [eventQuery, setEventQuery] = useState('')
  const [lineQuery, setLineQuery] = useState('')
  const [selectedLines, setSelectedLines] = useState(() => savedColumns(project.id))
  const [active, setActive] = useState(false)
  const [source, setSource] = useState<TimelineCell>()
  const [preview, setPreview] = useState<{ from: Point; to: Point }>()
  const [editing, setEditing] = useState('')
  const [status, setStatus] = useState('')
  const drag = useRef<{ cell: TimelineCell; start: Point; moved: boolean } | undefined>(undefined)
  const skipClick = useRef(false)
  const projection = useMemo(() => timelineRows(project, lines, order, focusId), [project, lines, order, focusId])
  const columns = useMemo(() => {
    const initial = [...lines].sort((a, b) => Number(b.eventIds.includes(focusId ?? '')) - Number(a.eventIds.includes(focusId ?? '')) ||
      b.eventIds.length - a.eventIds.length).slice(0, 3).map(line => line.entity.id)
    const byId = new Map(lines.map(line => [line.entity.id, line]))
    return (selectedLines ?? initial).flatMap(id => { const line = byId.get(id); return line ? [line] : [] })
  }, [lines, focusId, selectedLines])
  const cellNodes = useMemo(() => {
    const result = new Map<string, DevelopmentNode[]>()
    for (const row of columns) for (const node of row.nodes) {
      if (!node.eventId) continue
      const key = timelineCellKey({ eventId: node.eventId, lineId: row.entity.id })
      result.set(key, [...(result.get(key) ?? []), node])
    }
    return result
  }, [columns])
  const groups = useMemo(() => {
    const query = eventQuery.trim().toLocaleLowerCase()
    return projection.groups.filter(group => scope === '*' || group.id === scope).map(group => ({
      ...group, events: group.events.filter(event =>
        (!relatedOnly || projection.anchored.has(event.id) || projection.endpoints.has(event.id) || event.id === focusId) &&
        (!query || [event.title, event.id, event.timeLabel ?? ''].some(text => text.toLocaleLowerCase().includes(query)))),
    })).filter(group => group.events.length)
  }, [projection, scope, relatedOnly, focusId, eventQuery])
  const layout = useMemo(() => ({ groups, columns, editing }), [groups, columns, editing])
  const paths = useTimelinePaths(matrix, projection.relations, layout)
  const names = useMemo(() => new Map(project.events.map(event => [event.id, event.title])), [project.events])
  const pending = lines.reduce((total, row) => total + row.nodes.filter(node => !node.eventId || !names.has(node.eventId)).length, 0)

  useEffect(() => {
    if (!focusId) return
    const frame = requestAnimationFrame(() => {
      const row = Array.from(matrix.current?.querySelectorAll<HTMLElement>('[data-timeline-event]') ?? [])
        .find(element => element.dataset.timelineEvent === focusId)
      row?.scrollIntoView({ block: 'center', inline: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [focusId])
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('[role="dialog"]')) return
      if (active) { setActive(false); setSource(undefined); setPreview(undefined); setStatus('') }
      else setEditing('')
    }
    window.addEventListener('keydown', cancel)
    return () => window.removeEventListener('keydown', cancel)
  }, [active])

  const choose = (cell: TimelineCell, start = source) => {
    if (!start) {
      setSource(cell)
      setStatus('已选起点。点击另一个事件格继续。')
      return
    }
    if (timelineCellKey(start) === timelineCellKey(cell)) {
      setSource(undefined)
      setStatus('')
      return
    }
    const outcome = connect(start, cell)
    if (outcome === 'error') return
    setSource(cell)
    setStatus(outcome === 'exists' ? '已有这条连线。可从当前格继续接线。' : '已添加待定连线。可从当前格继续接线。')
  }

  const startDrag = (event: PointerEvent<HTMLButtonElement>, cell: TimelineCell) => {
    if (!active || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { cell, start: { x: event.clientX, y: event.clientY }, moved: false }
  }
  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const gesture = drag.current, root = matrix.current
    if (!gesture || !root) return
    gesture.moved ||= Math.hypot(event.clientX - gesture.start.x, event.clientY - gesture.start.y) > 5
    if (!gesture.moved) return
    const origin = root.getBoundingClientRect(), handle = event.currentTarget.getBoundingClientRect()
    setPreview({ from: { x: handle.left + handle.width / 2 - origin.left, y: handle.top + handle.height / 2 - origin.top },
      to: { x: event.clientX - origin.left, y: event.clientY - origin.top } })
  }
  const endDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const gesture = drag.current
    drag.current = undefined
    setPreview(undefined)
    if (!gesture?.moved) return
    skipClick.current = true
    window.setTimeout(() => { skipClick.current = false }, 0)
    const block = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-timeline-block]')
    if (!block || !matrix.current?.contains(block) || !block.dataset.timelineEventId) return
    choose({ eventId: block.dataset.timelineEventId, lineId: block.dataset.timelineLineId || undefined }, gesture.cell)
  }

  const connector = (cell: TimelineCell, label: string) => {
    const key = timelineCellKey(cell)
    const selected = source && timelineCellKey(source) === key
    return <button className="timeline-connector" type="button" aria-label={`连接 ${label}`} aria-pressed={!!selected}
      data-timeline-anchor={key} tabIndex={active ? 0 : -1} title={active ? '点击选端点，或拖到另一格' : undefined}
      onClick={() => { if (active && !skipClick.current) choose(cell) }}
      onPointerDown={event => startDrag(event, cell)} onPointerMove={moveDrag} onPointerUp={endDrag}
      onPointerCancel={() => { drag.current = undefined; setPreview(undefined) }} />
  }
  const cellAttrs = (cell: TimelineCell) => ({
    'data-timeline-block': timelineCellKey(cell), 'data-timeline-event-id': cell.eventId, 'data-timeline-line-id': cell.lineId,
    onClick: (event: React.MouseEvent) => { if (active && !skipClick.current && !(event.target as HTMLElement).closest('button,textarea,select')) choose(cell) },
  })
  const openLink = (relation: NarrativeRelation) => {
    useConnectionUI.getState().open({ from: relation.from, to: relation.to, relationId: relation.id, routeId: relation.routeId })
  }
  const matches = lines.filter(line => [line.entity.name, line.entity.id].some(text => text.toLocaleLowerCase().includes(lineQuery.trim().toLocaleLowerCase())))
  const changeColumns = (id: string, enabled: boolean) => {
    const current = columns.map(line => line.entity.id)
    const next = enabled ? [...current, id] : current.filter(key => key !== id)
    setSelectedLines(next)
    try { sessionStorage.setItem('wasteland-timeline-columns:' + project.id, JSON.stringify(next)) } catch { /* Session only. */ }
  }

  return <div className="foreshadow-timeline">
    <div className="timeline-controls" aria-label="时间表工具">
      <input aria-label="搜索时间表事件" type="search" value={eventQuery} onChange={event => setEventQuery(event.target.value)} placeholder="找事件或时间…" />
      <label>时间顺序<select aria-label="时间表时间顺序" value={order} onChange={e => setOrder(e.target.value as TimelineOrder)}>
        <option value="story">故事时间</option><option value="reading">正文顺序</option>
      </select></label>
      <label>卷次<select aria-label="时间表卷次" value={scope} onChange={e => setScope(e.target.value)}>
        <option value="*">全部卷</option>{project.volumes.map(volume => <option key={volume.id} value={volume.id}>{volume.title}</option>)}
        <option value="">未归卷／待安排</option>
      </select></label>
      <details className="timeline-column-picker">
        <summary><Columns3 size={15} /> 伏笔列 · {columns.length}</summary>
        <div>
          <input aria-label="搜索时间表伏笔列" value={lineQuery} onChange={e => setLineQuery(e.target.value)} placeholder="搜索伏笔或暗线" />
          {matches.map(({ entity }) => <label key={entity.id}><input type="checkbox" checked={columns.some(line => line.entity.id === entity.id)} onChange={e =>
            changeColumns(entity.id, e.target.checked)} />
            {entity.name}</label>)}
          {!matches.length && <p>没有匹配的伏笔</p>}
        </div>
      </details>
      <label className="timeline-toggle"><input type="checkbox" checked={relatedOnly} onChange={e => setRelatedOnly(e.target.checked)} /> 仅有伏笔或连线</label>
      {pending > 0 && <button type="button" onClick={openPending}>待安排 · {pending}</button>}
      <button className="timeline-connect-toggle" type="button" aria-pressed={active} onClick={() => {
        setActive(!active); setSource(undefined); setPreview(undefined); setEditing(''); setStatus('')
      }}><GitBranch size={16} />{active ? '结束接线' : '连续接线'}</button>
      {source && <button aria-label="取消连线起点" title="取消连线起点" onClick={() => {setSource(undefined);setStatus('')}}><X size={14} /></button>}
    </div>
    {active && <p className="timeline-help" role="status">{source ? `起点：${names.get(source.eventId) ?? source.eventId} · ` : ''}
      {status || '点击两个格子，或从格边圆点拖到目标格。'} <kbd>Esc</kbd> 结束</p>}
    <div className={`timeline-scroll ${active ? 'is-connecting' : ''}`} tabIndex={0} aria-label="伏笔时间表网格">
      <div className="timeline-matrix" ref={matrix} style={{minWidth: 390 + columns.length * 195}}>
        <table className="foreshadow-grid timeline-table">
          <colgroup><col className="timeline-time-column" /><col className={columns.length ? 'timeline-event-column' : undefined} />
            {columns.map(line => <col key={line.entity.id} />)}</colgroup>
          <thead><tr><th scope="col">时间</th><th scope="col">事件 <span>↗ 地图</span></th>
            {columns.map(line => <th scope="col" key={line.entity.id}><button className="foreshadow-link" onClick={() => goLine(line.entity.id)}>{line.entity.name}</button></th>)}
          </tr></thead>
          {groups.map(group => <tbody key={group.id}>
            <tr className="timeline-volume"><th colSpan={columns.length + 2}>{group.title}</th></tr>
            {group.events.map((event, index) => {
              const eventCell = { eventId: event.id }
              return <tr className={event.id === focusId ? 'timeline-located' : undefined} key={event.id} data-timeline-event={event.id}>
                <th className="timeline-time" scope="row"><span>{event.timeLabel || String(index + 1).padStart(2, '0')}</span>
                  {event.placementStatus === 'unplaced' && <small>位置待定</small>}</th>
                <td className="timeline-event" {...cellAttrs(eventCell)}>
                  <button type="button" className="foreshadow-link" aria-label={`在地铁图查看 ${event.title}`} onClick={() => active ? choose(eventCell) : goEvent(event.id)}>
                    {event.title}<ArrowUpRight size={13} />
                  </button>
                  {event.narrativeExposure === 'offstage' && <small>幕后</small>}
                  {connector(eventCell, event.title)}
                </td>
                {columns.map(line => {
                  const cell = { eventId: event.id, lineId: line.entity.id }
                  const key = timelineCellKey(cell), nodes = cellNodes.get(key) ?? [], label = `${line.entity.name} · ${event.title}`
                  const expanded = editing === key
                  const editable = nodes.filter(node => node.source === 'thread' || node.source === 'milestone')
                  return <td className={`timeline-line ${nodes.length ? 'has-nodes' : ''}`} key={line.entity.id} {...cellAttrs(cell)}>
                    <button type="button" className="timeline-block-button" aria-label={`${nodes.length ? '编辑' : '添加'} ${label}`} aria-expanded={expanded}
                      onClick={() => {
                        if (active) { choose(cell); return }
                        if (!nodes.length && !addNode(line.entity.id, event.id)) return
                        setEditing(expanded ? '' : key)
                      }}>
                      {nodes.length ? nodes.map(node => <span key={node.key} className={node.completion === 'planned' || line.plannedIds.includes(event.id) ? 'timeline-planned' : undefined}>
                        {node.technique && Object.hasOwn(developmentTechniques, node.technique) ? developmentTechniques[node.technique as keyof typeof developmentTechniques] : stages[node.stage] ?? node.stage}
                        {node.completion === 'planned' && ' · 计划'}{node.note && <small>{node.note}</small>}
                      </span>) : <Plus size={14} />}
                    </button>
                    {expanded && editable.map(node => <div key={node.key} className="timeline-node-editor">{renderEditor(node, event, line)}</div>)}
                    {expanded && !editable.length && <button onClick={() => addNode(line.entity.id, event.id)}>＋ 记录进展</button>}
                    {connector(cell, label)}
                  </td>
                })}
              </tr>
            })}
          </tbody>)}
          {!groups.length && <tbody><tr><td colSpan={columns.length + 2} className="foreshadow-empty">当前范围没有事件</td></tr></tbody>}
        </table>
        <svg className="timeline-arrows" aria-label="事件间连线">
          <defs><marker id={markerId} markerWidth="8" markerHeight="7" refX="7" refY="3.5" orient="auto-start-reverse">
            <path d="M0,0 L8,3.5 L0,7 Z" fill="context-stroke" />
          </marker></defs>
          {paths.map(({ relation, d }) => {
            const echo = echoKind(relation), kind = echo ? echoLabels[echo] : relationNames[relation.type]
            const label = `编辑连线 ${names.get(relation.from)} → ${names.get(relation.to)} · ${kind}`
            return <g key={relation.id} data-timeline-link={relation.id} data-state={relation.status}>
              <title>{label}</title>
              <path className="timeline-arrow-hit" d={d} role="button" aria-label={label} tabIndex={active ? -1 : 0}
                onClick={() => openLink(relation)} onKeyDown={e => { if (['Enter', ' '].includes(e.key)) { e.preventDefault(); openLink(relation) } }} />
              <path d={d} className="timeline-arrow-line" markerEnd={`url(#${markerId})`} markerStart={relation.type === 'parallel' ? `url(#${markerId})` : undefined} />
            </g>
          })}
          {preview && <path className="timeline-arrow-preview" d={`M${preview.from.x} ${preview.from.y} L${preview.to.x} ${preview.to.y}`} markerEnd={`url(#${markerId})`} />}
        </svg>
      </div>
    </div>
  </div>
}
