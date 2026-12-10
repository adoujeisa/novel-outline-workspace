import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpRight, GripVertical, Link2, Pencil, Plus, X } from 'lucide-react'
import {
  emptyPlanningBoard, newPlanningNode, planningColumns, planningNodesForEvent, planningRowKinds,
  pendingColumn, type PlanningColumnId, type PlanningCommand, type PlanningEdge, type PlanningLink, type PlanningNode, type PlanningPeriod, type PlanningPlacement, type PlanningRow,
} from '../planning-board'
import { useAppStore } from '../store'
import type { ProjectData, StoryEvent, Volume } from '../types'
import { readMapViewport, readPlanningSession, saveMapViewport, savePlanningSession } from '../workspace-session'
import { DismissibleBackdrop } from './DismissibleBackdrop'
import { ArrangementEventPicker } from './ArrangementEventPicker'
import { watchOutsideClick } from './outside-click'
import { useKeyboardScope } from './useKeyboardScope'
import './keyboard-shortcuts.css'
import './narrative-arrangement.css'

type Placement = PlanningPlacement
type Editor = { type: 'row'; id?: string } | { type: 'node'; id: string } | { type: 'new-node'; placement: Placement }
type Column = ReturnType<typeof planningColumns>[number]
type Move = Extract<PlanningCommand, { type: 'move-node' }>
type ArrangementDrag = { kind: 'node'; id: string; from: Placement } | { kind: 'row'; id: string }
type RowDrop = { rowId: string; edge: 'above' | 'below'; beforeId?: string }

const rowColors: Record<PlanningRow['kind'], string> = {
  foreshadow: '#8563B1', offstage: '#617E9C', mystery: '#A65976', story: '#967746', other: '#578275',
}

function samePlacement(a: Placement | undefined, b: Placement | undefined) {
  return a?.rowId === b?.rowId && a?.columnId === b?.columnId
}

function cellPlacement(target: EventTarget) {
  const cell = target instanceof Element ? target.closest<HTMLTableCellElement>('td[data-arrangement-column]') : null
  const { arrangementRow, arrangementColumn } = cell?.dataset ?? {}
  if (arrangementRow && arrangementColumn) return { rowId: arrangementRow, columnId: arrangementColumn as PlanningColumnId }
  return undefined
}

function scrollAtEdge(offset: number, size: number) {
  const margin = 36
  if (offset < margin) return -Math.ceil((margin - offset) / 4)
  if (offset > size - margin) return Math.ceil((offset - size + margin) / 4)
  return 0
}

function MoveConfirmation({ nodeTitle, source, destination, error, confirm, cancel }: {
  nodeTitle: string; source: string; destination: string; error: string; confirm: () => void; cancel: () => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const titleId = useId(), descriptionId = useId()
  useKeyboardScope(root, { dialog: true, onConfirm: confirm, onCancel: cancel })
  return createPortal(<DismissibleBackdrop className="keyboard-confirm-backdrop" onClose={cancel}>
    <div ref={root} className="keyboard-confirm arrangement-move-confirm" role="dialog" aria-modal="true"
      aria-labelledby={titleId} aria-describedby={descriptionId} tabIndex={-1}>
      <h3 id={titleId}>移动到另一条线路</h3>
      <p className="keyboard-confirm-name">{nodeTitle}</p>
      <p id={descriptionId}>从「{source}」移到「{destination}」。</p>
      {error && <p role="alert">{error}</p>}
      <footer><button onClick={cancel}>取消</button><button className="primary-button" onClick={confirm}>移动节点</button></footer>
    </div>
  </DismissibleBackdrop>, document.body)
}

function connectionPath(from: DOMRect, to: DOMRect, sheet: DOMRect) {
  const forward = to.left > from.left
  const x1 = (forward ? from.right : from.left) - sheet.left
  const x2 = (forward ? to.left : to.right) - sheet.left
  const y1 = from.top + from.height / 2 - sheet.top
  const y2 = to.top + to.height / 2 - sheet.top
  if (Math.abs(to.left - from.left) < 2) {
    const right = Math.max(from.right, to.right) - sheet.left
    return 'M ' + (from.right - sheet.left) + ' ' + y1 + ' C ' + (right + 24) + ' ' + y1 + ' ' + (right + 24) + ' ' + y2 + ' ' + (to.right - sheet.left) + ' ' + y2
  }
  const bend = Math.min(84, Math.abs(x2 - x1) / 2)
  const direction = forward ? 1 : -1
  return 'M ' + x1 + ' ' + y1 + ' C ' + (x1 + bend * direction) + ' ' + y1 + ' ' + (x2 - bend * direction) + ' ' + y2 + ' ' + x2 + ' ' + y2
}

function connectedNodes(edges: PlanningEdge[], selected: string | undefined) {
  const included = new Set<string>()
  if (!selected) return included
  const adjacent = new Map<string, string[]>()
  for (const { from, to } of edges) {
    if (!adjacent.has(from)) adjacent.set(from, [])
    if (!adjacent.has(to)) adjacent.set(to, [])
    adjacent.get(from)!.push(to)
    adjacent.get(to)!.push(from)
  }
  const queue = [selected]
  included.add(selected)
  for (const id of queue) {
    for (const neighbor of adjacent.get(id) ?? []) {
      if (included.has(neighbor)) continue
      included.add(neighbor)
      queue.push(neighbor)
    }
  }
  return included
}

function RowEditor({ row, save, remove }: { row?: PlanningRow; save: (row: PlanningRow) => void; remove?: () => void }) {
  const [title, setTitle] = useState(row?.title ?? '')
  const [kind, setKind] = useState<PlanningRow['kind']>(row?.kind ?? 'foreshadow')
  function submit(event: FormEvent) {
    event.preventDefault()
    if (title.trim()) save({ id: row?.id ?? crypto.randomUUID(), title: title.trim(), kind })
  }
  return <form onSubmit={submit}>
    <label>线路名称<input autoFocus required value={title} onChange={event => setTitle(event.target.value)} /></label>
    <label>线路类型<select value={kind} onChange={event => setKind(event.target.value as PlanningRow['kind'])}>
      {Object.entries(planningRowKinds).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select></label>
    <footer>
      <button className="primary-button" disabled={!title.trim()}>保存线路</button>
      {remove && <button type="button" onClick={remove}>删除空线路</button>}
    </footer>
  </form>
}

function linkedEventId(link: PlanningLink) {
  return link.kind === 'internal' && link.target.kind === 'event' ? link.target.id : undefined
}

function NodeEditor({ node, initialPlacement, columns, rows, events, volumes, save, remove, goEvent }: {
  node?: PlanningNode; initialPlacement: Placement; columns: Column[]; rows: PlanningRow[]; events: StoryEvent[]; volumes: Volume[]
  save: (title: string, note: string, placement: Placement, eventIds?: string[]) => void
  remove?: () => void; goEvent: (id: string) => void
}) {
  const [title, setTitle] = useState(node?.title ?? '')
  const [note, setNote] = useState(node?.note ?? '')
  const [placement, setPlacement] = useState(initialPlacement)
  useLayoutEffect(() => {
    setPlacement({ rowId: initialPlacement.rowId, columnId: initialPlacement.columnId })
  }, [initialPlacement.rowId, initialPlacement.columnId])
  const [eventDraft, setEventDraft] = useState<string[]>()
  const savedEventIds = [...new Set(node?.links.map(linkedEventId).filter(id => id !== undefined))]
  const selectedEventIds = eventDraft ?? savedEventIds
  const usedEventIds = new Set(selectedEventIds)
  const eventsById = useMemo(() => new Map(events.map(event => [event.id, event])), [events])
  function submit(event: FormEvent) {
    event.preventDefault()
    if (title.trim()) save(title.trim(), note, placement, eventDraft)
  }
  return <form onSubmit={submit}>
    <label>节点标题<input autoFocus={!node} required value={title} onChange={event => setTitle(event.target.value)} /></label>
    <label>内容<textarea rows={5} value={note} onChange={event => setNote(event.target.value)} /></label>
    <div className="arrangement-fields">
      <label>所属线路<select value={placement.rowId} onChange={event => setPlacement({ ...placement, rowId: event.target.value })}>
        {rows.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}
      </select></label>
      <label>所在列<select value={placement.columnId} onChange={event => setPlacement({ ...placement, columnId: event.target.value as PlanningColumnId })}>
        {columns.map(column => <option key={column.id} value={column.id}>{column.title}</option>)}
      </select></label>
    </div>
    <fieldset className="arrangement-event-fields">
      <legend>关联事件</legend>
      <ArrangementEventPicker events={events} volumes={volumes} exclude={usedEventIds}
        onPick={id => setEventDraft(previous => {
          const current = previous ?? savedEventIds
          return current.includes(id) ? current : [...current, id]
        })} />
      {selectedEventIds.length > 0 && <ul className="arrangement-event-list">
        {selectedEventIds.map((id, index) => {
          const event = eventsById.get(id)
          return <li key={id} className="arrangement-event-field">
            {event && savedEventIds.includes(id) ? <button type="button" className="arrangement-event-link" onClick={() => goEvent(id)}>
              <ArrowUpRight size={14} /><span>{event.title}</span>
            </button> : <span>{event?.title ?? '原事件已移除'}</span>}
            <button type="button" aria-label={'移除关联事件 ' + (index + 1)} title="移除关联事件"
              onClick={() => setEventDraft(selectedEventIds.filter(selected => selected !== id))}><X size={14} /></button>
          </li>
        })}
      </ul>}
    </fieldset>
    <footer>
      <button className="primary-button" disabled={!title.trim()}>保存节点</button>
      {remove && <button type="button" onClick={remove}>删除节点</button>}
    </footer>
  </form>
}

function PeriodControls({periods, edit}: { periods: PlanningPeriod[]; edit: (command: PlanningCommand) => boolean }) {
  const [name, setName] = useState('')
  const [dragged, setDragged] = useState('')
  return <details className="arrangement-period-controls">
    <summary>管理故事时间</summary>
    <form onSubmit={event => {
      event.preventDefault()
      if (name.trim() && edit({ type:'save-period', period:{id:'period:'+crypto.randomUUID(),title:name.trim()} })) setName('')
    }}>
      <input aria-label="新时间段名称" placeholder="如 十年前" value={name} maxLength={100} onChange={event=>setName(event.target.value)}/>
      <button disabled={!name.trim()}>添加时间段</button>
    </form>
    <ol>{periods.map((period,index)=><li key={period.id}
      onDragOver={event=>{if(dragged)event.preventDefault()}} onDrop={event=>{
        if(!dragged)return
        event.preventDefault()
        edit({type:'move-period',id:dragged,beforeId:period.id})
        setDragged('')
      }}>
      <button type="button" draggable onDragStart={event=>{
        event.dataTransfer.setData('text/plain',period.id)
        setDragged(period.id)
      }} onDragEnd={()=>setDragged('')} aria-label={'拖动 '+period.title}><GripVertical size={14}/></button>
      <input key={period.title} aria-label={'时间段 '+period.title} defaultValue={period.title} maxLength={100}
        onBlur={event=>{
          const title=event.currentTarget.value.trim()
          if(!title){event.currentTarget.value=period.title;return}
          if(title!==period.title)edit({type:'save-period',period:{...period,title}})
        }} onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur()}}/>
      <button type="button" disabled={!index} aria-label={'上移 '+period.title} onClick={()=>edit({type:'move-period',id:period.id,beforeId:periods[index-1]?.id})}>↑</button>
      <button type="button" disabled={index===periods.length-1} aria-label={'下移 '+period.title} onClick={()=>edit({type:'move-period',id:period.id,beforeId:periods[index+2]?.id})}>↓</button>
      <button type="button" aria-label={'删除 '+period.title} onClick={()=>{
        if(window.confirm('删除这个时间段？其中的节点会移至「待定」。'))edit({type:'delete-period',id:period.id})
      }}><X size={15}/></button>
    </li>)}</ol>
    <small>正文篇章可在故事地图的「篇章管理」中编辑。</small>
  </details>
}

export function NarrativeArrangement({ project, focusId, goEvent }: { project: ProjectData; focusId?: string; goEvent: (id: string) => void }) {
  const board = project.foreshadowBoard ?? emptyPlanningBoard
  const rows = board.rows ?? []
  const scroll = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const editorPanel = useRef<HTMLElement>(null)
  const columnsRef = useRef(new Map<PlanningColumnId, HTMLTableCellElement>())
  const cards = useRef(new Map<string, HTMLButtonElement>())
  const activeDrag = useRef<ArrangementDrag | undefined>(undefined)
  const edgeScroll = useRef<{ x: number; y: number; frame?: number }>({ x: 0, y: 0 })
  const markerId = useId()
  const viewportKey = JSON.stringify([project.id, 'narrative-arrangement'])
  const columns = useMemo(() => planningColumns(board, project.volumes), [board.periods, project.volumes])
  const periods = columns.filter(column => column.kind === 'period')
  const chapters = columns.filter(column => column.kind === 'chapter')
  const [editor, setEditor] = useState<Editor | undefined>(() => {
    const id = readPlanningSession(project.id).arrangementNodeId
    if (id && board.nodes.some(node => node.id === id && node.placement)) return { type: 'node', id }
    return undefined
  })
  const [linkFrom, setLinkFrom] = useState<string>()
  const [dropTarget, setDropTarget] = useState<Placement>()
  const [rowDrop, setRowDrop] = useState<RowDrop>()
  const [pendingMove, setPendingMove] = useState<Move>()
  const [error, setError] = useState('')
  const [paths, setPaths] = useState<Array<{ edge: PlanningEdge; d: string }>>([])
  const { byId, byCell, edges } = useMemo(() => {
    const byId = new Map<string, PlanningNode>()
    const byCell = new Map<string, PlanningNode[]>()
    for (const node of board.nodes) {
      if (!node.placement) continue
      byId.set(node.id, node)
      const key = node.placement.rowId + '|' + node.placement.columnId
      const items = byCell.get(key) ?? []
      items.push(node)
      byCell.set(key, items)
    }
    return { byId, byCell, edges: board.edges.filter(edge => byId.has(edge.from) && byId.has(edge.to)) }
  }, [board])
  const editingNode = editor?.type === 'node' ? byId.get(editor.id) : undefined
  const editingRow = editor?.type === 'row' ? rows.find(row => row.id === editor.id) : undefined
  const placement = editor?.type === 'new-node' ? editor.placement : editingNode?.placement
  const selected = editingNode?.id
  const chain = useMemo(() => connectedNodes(edges, selected), [edges, selected])
  const related = selected ? edges.filter(edge => edge.from === selected || edge.to === selected) : []
  const events = useMemo(() => [...project.events].sort((a, b) => a.title.localeCompare(b.title, 'zh-CN')), [project.events])

  useEffect(() => {
    if (!editor) return
    const outside = (target: EventTarget | null) => target instanceof Element &&
      !!editorPanel.current && !editorPanel.current.contains(target) &&
      !target.closest('button, a[href], input, select, textarea, label, summary, [role="button"], [contenteditable]') &&
      !document.querySelector('[role="dialog"], [role="alertdialog"], .modal-backdrop')
    return watchOutsideClick(outside, () => openEditor())
  }, [editor, project.id])

  function jumpTo(columnId: PlanningColumnId) {
    const heading = columnsRef.current.get(columnId)
    const viewport = scroll.current
    if (!heading || !viewport || !sheet.current) return
    const labelWidth = sheet.current.querySelector('th')?.getBoundingClientRect().width ?? 0
    viewport.scrollTo({ left: heading.getBoundingClientRect().left - sheet.current.getBoundingClientRect().left - labelWidth, top: viewport.scrollTop })
  }

  function revealNode(node: PlanningNode) {
    if (!node.placement) return
    jumpTo(node.placement.columnId)
    const viewport = scroll.current
    const card = cards.current.get(node.id)
    const head = sheet.current?.querySelector('thead')
    if (!viewport || !card || !head) return
    const cardBounds = card.getBoundingClientRect()
    const bounds = viewport.getBoundingClientRect()
    const top = bounds.top + head.getBoundingClientRect().height
    if (cardBounds.top < top) viewport.scrollTop -= top - cardBounds.top + 5
    else if (cardBounds.bottom > bounds.bottom) viewport.scrollTop += cardBounds.bottom - bounds.bottom + 14
  }

  useLayoutEffect(() => {
    const element = scroll.current
    const saved = readMapViewport(viewportKey)
    if (element && saved) element.scrollTo(saved.x, saved.y)
  }, [viewportKey])

  useLayoutEffect(() => {
    if (!focusId) return
    const linked = planningNodesForEvent(board, focusId).filter(item => item.placement)
    const remembered = readPlanningSession(project.id).arrangementNodeId
    const node = linked.find(item => item.id === remembered) ?? linked[0]
    if (!node?.placement) return
    openEditor({ type: 'node', id: node.id })
    revealNode(node)
    // Keep the current editor unchanged while saving an event-linked card.
  }, [focusId, project.id])

  useLayoutEffect(() => {
    const element = sheet.current
    if (!element || !edges.length) {
      setPaths(previous => previous.length ? [] : previous)
      return
    }
    const measure = () => {
      const bounds = element.getBoundingClientRect()
      setPaths(edges.flatMap(edge => {
        const from = cards.current.get(edge.from), to = cards.current.get(edge.to)
        return from && to ? [{ edge, d: connectionPath(from.getBoundingClientRect(), to.getBoundingClientRect(), bounds) }] : []
      }))
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    for (const card of cards.current.values()) observer.observe(card)
    measure()
    return () => observer.disconnect()
  }, [edges])

  function edit(command: PlanningCommand) {
    try {
      useAppStore.getState().editPlanning(command)
      setError('')
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
      return false
    }
  }

  function stopEdgeScroll() {
    const motion = edgeScroll.current
    if (motion.frame !== undefined) cancelAnimationFrame(motion.frame)
    motion.frame = undefined
  }

  useLayoutEffect(() => stopEdgeScroll, [])

  function tickEdgeScroll() {
    const motion = edgeScroll.current
    const viewport = scroll.current
    motion.frame = undefined
    if (!viewport || !activeDrag.current) return
    const { scrollLeft, scrollTop } = viewport
    viewport.scrollLeft += motion.x
    viewport.scrollTop += motion.y
    if (viewport.scrollLeft !== scrollLeft || viewport.scrollTop !== scrollTop) motion.frame = requestAnimationFrame(tickEdgeScroll)
  }

  function startDrag(event: DragEvent<HTMLButtonElement>, drag: ArrangementDrag) {
    if (linkFrom || pendingMove) {
      event.preventDefault()
      return
    }
    activeDrag.current = drag
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('application/x-wasteland-arrangement', drag.kind)
  }

  function rowDropAt(event: DragEvent<HTMLDivElement>, sourceId: string): RowDrop | undefined {
    const target = event.target instanceof Element ? event.target.closest<HTMLTableRowElement>('tr[data-arrangement-row-id]') : null
    const rowId = target?.dataset.arrangementRowId
    if (!target || !rowId || rowId === sourceId) return
    const source = rows.findIndex(row => row.id === sourceId)
    const index = rows.findIndex(row => row.id === rowId)
    if (source < 0 || index < 0) return
    const bounds = target.getBoundingClientRect()
    const below = event.clientY >= bounds.top + bounds.height / 2
    const beforeId = rows[index + (below ? 1 : 0)]?.id
    if (beforeId === sourceId || beforeId === rows[source + 1]?.id) return
    return { rowId, edge: below ? 'below' : 'above', beforeId }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    const drag = activeDrag.current
    if (!drag) return
    let canDrop: boolean
    if (drag.kind === 'node') {
      const target = cellPlacement(event.target)
      const placement = samePlacement(target, drag.from) ? undefined : target
      setDropTarget(current => samePlacement(current, placement) ? current : placement)
      canDrop = !!placement
    } else {
      const row = rowDropAt(event, drag.id)
      setRowDrop(current => current?.rowId === row?.rowId && current?.edge === row?.edge ? current : row)
      canDrop = !!row
    }
    if (canDrop) {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
    }

    const viewport = event.currentTarget.getBoundingClientRect()
    const motion = edgeScroll.current
    motion.x = drag.kind === 'node' ? scrollAtEdge(event.clientX - viewport.left, viewport.width) : 0
    motion.y = scrollAtEdge(event.clientY - viewport.top, viewport.height)
    if (!motion.x && !motion.y) stopEdgeScroll()
    else if (motion.frame === undefined) motion.frame = requestAnimationFrame(tickEdgeScroll)
  }

  function finishDrag() {
    activeDrag.current = undefined
    stopEdgeScroll()
    setDropTarget(undefined)
    setRowDrop(undefined)
  }

  function dropOnGrid(event: DragEvent<HTMLDivElement>) {
    const drag = activeDrag.current
    if (!drag) return
    event.preventDefault()
    if (drag.kind === 'row') {
      const target = rowDropAt(event, drag.id)
      finishDrag()
      if (target) edit({ type: 'move-row', id: drag.id, beforeId: target.beforeId })
      return
    }
    const to = cellPlacement(event.target)
    finishDrag()
    if (!to || samePlacement(to, drag.from)) return
    const move: Move = { type: 'move-node', id: drag.id, from: drag.from, to }
    if (drag.from.rowId === to.rowId) edit(move)
    else {
      setError('')
      setPendingMove(move)
    }
  }

  function describePlacement(spot: Placement) {
    const row = rows.find(row => row.id === spot.rowId)
    const column = columns.find(column => column.id === spot.columnId)
    return [row?.title ?? '原线路已移除', column?.title].filter(Boolean).join(' · ')
  }

  function openEditor(next?: Editor) {
    setEditor(next)
    savePlanningSession(project.id, { arrangementNodeId: next?.type === 'node' ? next.id : undefined })
    setLinkFrom(undefined)
    setError('')
  }

  function selectCard(id: string) {
    if (!linkFrom) {
      openEditor({ type: 'node', id })
      return
    }
    if (id === linkFrom) return
    if (edit({ type: 'save-edge', edge: { id: crypto.randomUUID(), from: linkFrom, to: id, kind: 'related', label: '' } })) setLinkFrom(undefined)
  }

  function saveNode(title: string, note: string, nextPlacement: Placement, eventIds?: string[]) {
    const id = editingNode?.id ?? crypto.randomUUID()
    let links: PlanningLink[] | undefined
    if (eventIds) {
      const current = useAppStore.getState().project.foreshadowBoard?.nodes.find(node => node.id === id)
      const toAdd = new Set(eventIds.filter(Boolean))
      links = (current?.links ?? []).filter(link => {
        const eventId = linkedEventId(link)
        return eventId === undefined || toAdd.delete(eventId)
      })
      for (const eventId of toAdd) links.push({
        id: crypto.randomUUID(), kind: 'internal', target: { kind: 'event', id: eventId },
      })
    }
    const patch = { title, note, placement: nextPlacement, ...(links ? { links } : {}) }
    const command: PlanningCommand = editingNode ? { type: 'update-node', id, patch }
      : { type: 'add-node', node: { ...newPlanningNode(id, { x: 0, y: 0 }), ...patch } }
    if (!edit(command)) return
    openEditor()
    if (nextPlacement.columnId !== placement?.columnId || nextPlacement.rowId !== placement?.rowId) {
      requestAnimationFrame(() => {
        const moved = useAppStore.getState().project.foreshadowBoard?.nodes.find(node => node.id === id)
        if (moved) revealNode(moved)
      })
    }
  }

  const heading = (column: Column, rowSpan?: number) => <th key={column.id} scope="col" rowSpan={rowSpan}
    className={column.id === 'pending' ? 'arrangement-pending' : undefined}
    ref={element => { if (element) columnsRef.current.set(column.id, element); else columnsRef.current.delete(column.id) }}>
    {column.title}
  </th>

  return <section className="narrative-arrangement" aria-label="叙事线编排表" onKeyDown={event => {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing || !editor) return
    event.stopPropagation()
    if (linkFrom) setLinkFrom(undefined)
    else openEditor()
  }}>
    <div className="arrangement-toolbar">
      <button className="primary-button arrangement-add-row" type="button" onClick={() => openEditor({ type: 'row' })}>
        <Plus size={15} /> 添加一条线
      </button>
      <nav aria-label="编排时间">
        {columns.map(column => <button key={column.id} type="button" onClick={() => jumpTo(column.id)}>
          {column.title}
        </button>)}
      </nav>
    </div>
    <PeriodControls periods={board.periods??[]} edit={edit}/>
    {linkFrom && <div className="arrangement-pick" role="status">点击要连接的节点 <button type="button" onClick={() => setLinkFrom(undefined)}>取消连接</button></div>}
    {error && !editor && !pendingMove && <p className="foreshadow-error" role="alert">{error}</p>}
    <div className="arrangement-body">
      <div className="arrangement-scroll" ref={scroll} tabIndex={0} aria-label="编排表格"
        onDragOver={handleDragOver} onDrop={dropOnGrid} onDragLeave={event => {
          if (!activeDrag.current) return
          const related = event.relatedTarget
          if (related instanceof Node && event.currentTarget.contains(related)) return
          stopEdgeScroll()
          setDropTarget(undefined)
          setRowDrop(undefined)
        }}
        onScroll={event => {
          saveMapViewport(viewportKey, { x: event.currentTarget.scrollLeft, y: event.currentTarget.scrollTop, zoom: 1 })
        }}>
        <div className="arrangement-sheet" ref={sheet} style={{ '--arrangement-columns': columns.length } as CSSProperties}>
          <table>
            <colgroup><col className="arrangement-name-col" />{columns.map(column => <col key={column.id} />)}</colgroup>
            <thead>
              <tr>
                <th className="arrangement-row-label" rowSpan={2}>线路</th>
                {!!periods.length && <th colSpan={periods.length} scope="colgroup" className="arrangement-era">故事时间</th>}
                {!!chapters.length && <th colSpan={chapters.length} scope="colgroup" className="arrangement-era">正文篇章</th>}
                {heading({...pendingColumn,kind:'pending'}, 2)}
              </tr>
              <tr>{[...periods,...chapters].map(column => heading(column))}</tr>
            </thead>
            <tbody>
              {rows.map(row => <tr key={row.id} data-arrangement-row-id={row.id} data-row-drop={rowDrop?.rowId === row.id ? rowDrop.edge : undefined}
                style={{ '--arrangement-row-color': rowColors[row.kind] } as CSSProperties}>
                <th scope="row" className="arrangement-row-label">
                  <div className="arrangement-row-controls">
                    <button type="button" className="arrangement-row-handle" aria-label={'拖动线路 ' + row.title} title="拖动调整线路顺序"
                      draggable={!linkFrom && !pendingMove && rows.length > 1} disabled={!!linkFrom || !!pendingMove || rows.length < 2}
                      onDragStart={event => startDrag(event, { kind: 'row', id: row.id })} onDragEnd={finishDrag}>
                      <GripVertical size={14} aria-hidden="true" />
                    </button>
                    <button type="button" className="arrangement-row-name" onClick={() => openEditor({ type: 'row', id: row.id })}>
                      <span><strong>{row.title}</strong><small>{planningRowKinds[row.kind]}</small></span>
                      <Pencil size={12} aria-hidden="true" />
                    </button>
                  </div>
                </th>
                {columns.map(column => <td key={column.id} className={column.id === 'pending' ? 'arrangement-pending' : undefined}
                  data-arrangement-row={row.id} data-arrangement-column={column.id}
                  data-drop-active={dropTarget?.rowId === row.id && dropTarget.columnId === column.id ? true : undefined}>
                  <div className="arrangement-cell">
                    {byCell.get(row.id + '|' + column.id)?.map(node => <button type="button" key={node.id}
                      className="arrangement-card" aria-label={node.title} aria-pressed={node.id === selected}
                      draggable={!linkFrom && !pendingMove} onDragStart={event => {
                        if (node.placement) startDrag(event, { kind: 'node', id: node.id, from: node.placement })
                      }} onDragEnd={finishDrag}
                      data-connected={chain.has(node.id)} disabled={node.id === linkFrom} onClick={() => selectCard(node.id)}
                      ref={element => { if (element) cards.current.set(node.id, element); else cards.current.delete(node.id) }}>
                      <strong>{node.title}</strong>
                      {node.note && <span>{node.note}</span>}
                    </button>)}
                    <button type="button" className="arrangement-add-card" aria-label={'在' + row.title + ' · ' + column.title + '添加节点'} title="添加节点"
                      disabled={!!linkFrom} onClick={() => openEditor({ type: 'new-node', placement: { rowId: row.id, columnId: column.id } })}>
                      <Plus size={12} aria-hidden="true" />
                    </button>
                  </div>
                </td>)}
              </tr>)}
            </tbody>
          </table>
          {paths.length > 0 && <svg className="arrangement-connections" aria-hidden="true">
            <defs><marker id={markerId} viewBox="0 0 8 8" refX="8" refY="4" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M 0 1 L 8 4 L 0 7 Z" fill="context-stroke" />
            </marker></defs>
            {paths.map(({ edge, d }) => <path key={edge.id} d={d} data-connected={chain.has(edge.from) && chain.has(edge.to)} markerEnd={'url(#' + markerId + ')'} />)}
          </svg>}
        </div>
      </div>
      {editor && <aside ref={editorPanel} className="arrangement-editor" aria-label="编排编辑">
        <header>
          <h2>{editor.type === 'row' ? editingRow ? '编辑线路' : '新增线路' : editingNode ? '编辑节点' : '新增节点'}</h2>
          <button type="button" aria-label="关闭编辑" onClick={() => openEditor()}><X size={16} /></button>
        </header>
        {error && !pendingMove && <p className="foreshadow-error" role="alert">{error}</p>}
        {editor.type === 'row' && (!editor.id || editingRow) && <RowEditor key={editingRow?.id ?? 'new-row'} row={editingRow}
          save={row => { if (edit({ type: 'save-row', row })) openEditor() }}
          remove={editingRow && ![...byId.values()].some(node => node.placement?.rowId === editingRow.id)
            ? () => { if (window.confirm('删除这条空线路？') && edit({ type: 'delete-row', id: editingRow.id })) openEditor() } : undefined} />}
        {placement && <NodeEditor key={editingNode?.id ?? placement.rowId + '|' + placement.columnId} node={editingNode}
          initialPlacement={placement} columns={columns} rows={rows} events={events} volumes={project.volumes} save={saveNode} goEvent={goEvent}
          remove={editingNode ? () => {
            if (window.confirm('删除这个编排节点及其连线？') && edit({ type: 'delete-node', id: editingNode.id })) openEditor()
          } : undefined} />}
        {editingNode && <div className="arrangement-editor-links">
          <button type="button" disabled={byId.size < 2 || !!linkFrom} onClick={() => {
            setLinkFrom(editingNode.id)
            setError('')
          }}><Link2 size={14} /> 连接到…</button>
          {related.map(edge => {
            const other = byId.get(edge.from === selected ? edge.to : edge.from)!
            return <div key={edge.id}>
              <button type="button" onClick={() => {
                openEditor({ type: 'node', id: other.id })
                revealNode(other)
              }}>{edge.from === selected ? '→ ' : '← '}{other.title}</button>
              <button type="button" aria-label={'移除与' + other.title + '的连线'} onClick={() => edit({ type: 'delete-edge', id: edge.id })}><X size={14} /></button>
            </div>
          })}
        </div>}
      </aside>}
    </div>
    {pendingMove && <MoveConfirmation nodeTitle={byId.get(pendingMove.id)?.title ?? '编排节点'}
      source={describePlacement(pendingMove.from)} destination={describePlacement(pendingMove.to)} error={error}
      cancel={() => { setPendingMove(undefined); setError('') }}
      confirm={() => { if (edit(pendingMove)) setPendingMove(undefined) }} />}
  </section>
}
