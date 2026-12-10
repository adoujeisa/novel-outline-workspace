import {Fragment, useMemo, useRef, useState, type CSSProperties} from 'react'
import {createPortal} from 'react-dom'
import {X, ChevronDown, ChevronRight, Search, Focus} from 'lucide-react'
import {useAppStore} from '../store'
import {useAuthorUI} from '../author-ui'
import {useRailUI} from '../rail-ui'
import {cn} from '../author-view'
import {matrixDefaultColumns, projectPlotMatrix, type MatrixOptions} from '../plot-matrix'
import type {StoryEvent} from '../types'
import {useKeyboardScope} from './useKeyboardScope'
import './plot-matrix.css'

const kindNames = {all: '总览', character: '人物线', faction: '势力线', plot: '故事线', secret: '信息线'}

export default function PlotMatrix({onClose}: {onClose: () => void}) {
  const project = useAppStore(state => state.project)
  const ui = useAuthorUI(), rail = useRailUI()
  const root = useRef<HTMLElement>(null)
  const [scope, setScope] = useState(rail.scope)
  const [order, setOrder] = useState<MatrixOptions['order']>(rail.order)
  const [grouping, setGrouping] = useState<'stage' | 'event'>('stage')
  const [query, setQuery] = useState(''), [lineQuery, setLineQuery] = useState('')
  const [certainty, setCertainty] = useState<MatrixOptions['certainty']>('all')
  const [chosen, setChosen] = useState<string[] | null>(null)
  const [focus, setFocus] = useState(''), [folded, setFolded] = useState<Set<string>>(new Set())
  const author = ui.perspective === 'author'
  useKeyboardScope(root, {dialog: true, onCancel: onClose})
  const projection = useMemo(() => projectPlotMatrix(project, {perspective: ui.perspective, cursorId: ui.cursorId,
    characterId: ui.characterId, scope, order, query, certainty}), [project, ui.perspective, ui.cursorId, ui.characterId, scope, order, query, certainty])
  const selectedIds = chosen ?? matrixDefaultColumns(projection.columns, ui.routeIds)
  const columns = projection.columns.filter(column => selectedIds.includes(column.id) && (!focus || column.id === focus))
  const toggleFold = (id: string) => setFolded(previous => {const next = new Set(previous); next.has(id) ? next.delete(id) : next.add(id); return next})
  const toggleColumn = (id: string) => {setChosen(selectedIds.includes(id) ? selectedIds.filter(item => item !== id) : [...selectedIds, id]); setFocus('')}
  const openEvent = (id: string) => {
    // Navigation only. Editing remains in the original editor and save pipeline.
    if (!projection.events.some(event => event.id === id)) return
    const app = useAppStore.getState()
    app.select({kind: 'event', id}); app.setInspectorOpen(true); onClose()
  }
  const card = (event: StoryEvent) => <button className="plot-matrix-event" data-matrix-event={event.id} onClick={() => openEvent(event.id)}>
    <span className="plot-matrix-event-top"><span>{cn(event.existenceStatus)}</span>{author && <span>{event.narrativeExposure === 'offstage' ? '暗线' : '明线'}</span>}</span>
    <strong>{event.title}</strong>
    {event.timeLabel && <small>{event.timeLabel}</small>}
    {event.observableOutcome && <p>{event.observableOutcome}</p>}
    <small>{author ? '打开原事件编辑器 ↗' : '查看当前视角详情 ↗'}</small>
  </button>
  const cells = (events: StoryEvent[]) => columns.map(column => <td key={column.id} data-matrix-column={column.id} style={{'--matrix-line': column.color} as CSSProperties}>
    {events.filter(event => column.eventIds.includes(event.id)).map(event => <Fragment key={event.id}>{card(event)}</Fragment>)}
  </td>)
  const perspective = ({author: '作者视角', reader: '读者首读', reread: '读者回看', character: '人物视角'})[ui.perspective]

  return createPortal(<div className="plot-matrix-backdrop" onPointerDown={event => {if (event.target === event.currentTarget) onClose()}}>
    <section ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="plot-matrix-title" className="plot-matrix-dialog">
      <header className="plot-matrix-header"><div><small>多线剧情总览 · {perspective}</small><h2 id="plot-matrix-title">剧情矩阵</h2></div><button aria-label="关闭剧情矩阵" onClick={onClose}><X size={20}/></button></header>
      <div className="plot-matrix-controls">
        <label>篇章<select aria-label="矩阵篇章范围" value={scope} onChange={event => setScope(event.target.value)}><option value="all">全书</option><option value="first">第一篇章</option>{project.volumes.map((volume, index) => <option key={volume.id} value={volume.id}>{author ? volume.title : `第 ${index + 1} 卷`}</option>)}</select></label>
        <label>排列<select aria-label="矩阵时间排列" value={order} onChange={event => setOrder(event.target.value as MatrixOptions['order'])}><option value="story">故事时间</option><option value="reading">阅读顺序</option></select></label>
        <label>行分组<select aria-label="矩阵行分组" value={grouping} onChange={event => setGrouping(event.target.value as 'stage' | 'event')}><option value="stage">按阶段汇总</option><option value="event">逐事件排列</option></select></label>
        <label>事件<select aria-label="矩阵事件筛选" value={certainty} onChange={event => setCertainty(event.target.value as MatrixOptions['certainty'])}><option value="all">全部状态</option><option value="confirmed">已确定</option><option value="candidate">候选／推测</option></select></label>
        <label className="plot-matrix-search"><Search size={15}/><input aria-label="搜索矩阵事件" placeholder="搜索可见事件内容" value={query} onChange={event => setQuery(event.target.value)}/></label>
      </div>
      <div className="plot-matrix-body">
        <aside className="plot-matrix-columns" aria-label="矩阵线路选择"><h3>选择栏目 <small>{selectedIds.length}</small></h3>
          <input aria-label="搜索矩阵线路" placeholder="搜索线路" value={lineQuery} onChange={event => setLineQuery(event.target.value)}/>
          <div className="plot-matrix-column-actions"><button onClick={() => {setChosen(projection.columns.map(column => column.id)); setFocus('')}}>全选</button><button onClick={() => {setChosen([]); setFocus('')}}>清空</button></div>
          {projection.columns.filter(column => column.label.toLocaleLowerCase().includes(lineQuery.toLocaleLowerCase())).map(column => <div className="plot-matrix-column-choice" key={column.id}>
            <label><input type="checkbox" aria-label={`矩阵栏目：${column.label}`} checked={selectedIds.includes(column.id)} onChange={() => toggleColumn(column.id)}/><span><strong>{column.label}</strong><small>{kindNames[column.kind]} · {column.eventIds.length} 个事件</small></span></label>
            <button disabled={!selectedIds.includes(column.id)} aria-label={`聚焦矩阵线路：${column.label}`} aria-pressed={focus === column.id} onClick={() => setFocus(focus === column.id ? '' : column.id)}><Focus size={14}/></button>
          </div>)}
        </aside>
        <div className="plot-matrix-main"><div className="plot-matrix-note">{author ? '空白保持空白。同一事件在不同栏目中引用同一个编号；点击后使用原事件编辑器。' : '沿用当前地图的截止事件与知情规则；未录入的信息不作推断。切换视角请关闭矩阵后使用原视角入口。'}{projection.unplacedCount > 0 && <span> {projection.unplacedCount} 个未归位事件仍保留在灵感簿。</span>}{focus && <button onClick={() => setFocus('')}>取消线路聚焦</button>}</div>
          {!columns.length ? <p className="plot-matrix-empty">请从左侧选择要对照的线路。</p> : !projection.events.length ? <p className="plot-matrix-empty">当前范围没有符合条件的可见事件。</p> : <div className="plot-matrix-scroll" tabIndex={0} aria-label="剧情矩阵表格滚动区">
            <table className="plot-matrix-table"><caption>{perspective} · {order === 'story' ? '故事时间' : '阅读顺序'} · {projection.events.length} 个事件</caption><thead><tr><th scope="col">篇章／阶段</th>{columns.map(column => <th key={column.id} scope="col"><span style={{borderColor: column.color}}>{column.label}</span></th>)}</tr></thead>
              <tbody>{projection.volumes.map(volume => <Fragment key={volume.id}>
                <tr className="plot-matrix-volume"><th colSpan={columns.length + 1}><button aria-expanded={!folded.has(volume.id)} aria-label={`折叠或展开矩阵篇章：${volume.label}`} onClick={() => toggleFold(volume.id)}>{folded.has(volume.id) ? <ChevronRight size={15}/> : <ChevronDown size={15}/>} {volume.label}</button></th></tr>
                {!folded.has(volume.id) && volume.sections.map(section => <Fragment key={section.id}>
                  <tr className="plot-matrix-stage" data-matrix-stage={section.id}><th scope="row"><button aria-expanded={!folded.has(section.id)} aria-label={`折叠或展开矩阵阶段：${section.label}`} onClick={() => toggleFold(section.id)}>{folded.has(section.id) ? <ChevronRight size={14}/> : <ChevronDown size={14}/>} {section.label}</button><small>{section.events.length} 个事件</small></th>{grouping === 'stage' && !folded.has(section.id) ? cells(section.events) : columns.map(column => <td key={column.id}/>)}</tr>
                  {grouping === 'event' && !folded.has(section.id) && section.events.map((event, index) => <tr key={event.id} data-matrix-row={event.id}><th scope="row"><span>{event.timeLabel || (order === 'story' ? `时间位置 ${event.timelinePosition}` : `阅读 ${index + 1}`)}</span></th>{cells([event])}</tr>)}
                </Fragment>)}
              </Fragment>)}</tbody>
            </table>
          </div>}
        </div>
      </div>
      <footer className="plot-matrix-footer"><span>只读组织视图 · 排列与筛选只在本窗口生效</span><button onClick={onClose}>返回原地图</button></footer>
    </section>
  </div>, document.body)
}
