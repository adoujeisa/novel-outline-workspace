import { flowColors, flowPorts, flowShapes, type FlowShape } from './foreshadowing-flow.ts'
import type { FlowPort } from './narrative.ts'
import type { SettingTarget } from './setting-content-types.ts'
import type { Position, Volume } from './types.ts'

export type PlanningColumnId = string
export interface PlanningPeriod { id: string; title: string }
export const pendingColumn = { id: 'pending', title: '待定' }
export function chapterColumnId(volumeId: string) { return 'chapter:' + volumeId }
export function planningColumns(board: PlanningBoard, volumes: Volume[]) {
  const periods = (board.periods ?? []).map(period => ({...period, kind: 'period' as const}))
  const chapters = volumes.map(volume => ({ id: chapterColumnId(volume.id), title: volume.title, kind: 'chapter' as const }))
  return [...periods, ...chapters, {...pendingColumn, kind: 'pending' as const}]
}
export interface PlanningPlacement { rowId:string; columnId:PlanningColumnId }
export const planningRowKinds = {foreshadow:'伏笔',offstage:'暗线',mystery:'谜团',story:'故事线',other:'其他'}
export interface PlanningRow { id:string; title:string; kind:keyof typeof planningRowKinds }

export const planningEdgeKinds = { related:'关联', before:'先后', causes:'因果', setup:'铺垫 → 回收', offstage:'暗线 → 明线', parallel:'并行' }
type EdgeKind = keyof typeof planningEdgeKinds

export type PlanningLink = {id:string; kind:'internal'; target:SettingTarget} | {id:string; kind:'web'; href:string; label:string}
export interface PlanningNode {
  id:string
  title:string
  note:string
  timeLabel:string
  position:Position
  shape:FlowShape
  color:string
  links:PlanningLink[]
  narrativeVolumeIds?:string[]
  placement?:PlanningPlacement
}
export interface PlanningEdge {
  id:string
  from:string
  to:string
  fromPort?:FlowPort
  toPort?:FlowPort
  kind:EdgeKind
  label:string
}
export interface PlanningBoard { nodes:PlanningNode[]; edges:PlanningEdge[]; rows?:PlanningRow[]; periods?:PlanningPeriod[] }

export const emptyPlanningBoard:PlanningBoard = {nodes:[],edges:[]}

export function safePlanningUrl(value:string):string | null {
  try {
    const url = new URL(value.trim())
    return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password ? url.href : null
  } catch { return null }
}

export function planningNodesForEvent(board:PlanningBoard | undefined, eventId:string) {
  return board?.nodes.filter(node=>node.links.some(link=>link.kind==='internal'&&link.target.kind==='event'&&link.target.id===eventId))??[]
}

function isRecord(value:unknown):value is Record<string,unknown> {
  return !!value&&typeof value==='object'&&!Array.isArray(value)
}

function nonempty(value:unknown):value is string {
  return typeof value==='string'&&!!value.trim()
}

export function validatePlanningBoard(value:unknown):asserts value is PlanningBoard {
  if (!isRecord(value)||!Array.isArray(value.nodes)||!Array.isArray(value.edges)) throw Error('纪元草图格式无效。')
  const periods = new Set<string>()
  if (value.periods !== undefined) {
    if (!Array.isArray(value.periods)) throw Error('时间段列表格式无效。')
    for (const period of value.periods) {
      if (!isRecord(period) || !nonempty(period.id) || !period.id.startsWith('period:') ||
        periods.has(period.id) || !nonempty(period.title)) throw Error('时间段格式无效。')
      periods.add(period.id)
    }
  }
  const rows = new Set<string>()
  if (value.rows !== undefined) {
    if (!Array.isArray(value.rows)) throw Error('叙事线列表格式无效。')
    for (const row of value.rows) {
      if (!isRecord(row)||!nonempty(row.id)||rows.has(row.id)||!nonempty(row.title)||
        typeof row.kind!=='string'||!Object.hasOwn(planningRowKinds,row.kind)) throw Error('叙事线格式无效。')
      rows.add(row.id)
    }
  }
  const nodes = new Map<string,boolean>(), edges = new Set<string>()
  for (const node of value.nodes) {
    if (!isRecord(node)||!nonempty(node.id)||nodes.has(node.id)||!nonempty(node.title)||typeof node.note!=='string'||
      typeof node.timeLabel!=='string'||typeof node.shape!=='string'||!Object.hasOwn(flowShapes,node.shape)||
      typeof node.color!=='string'||!/^#[0-9a-f]{6}$/i.test(node.color)||!Array.isArray(node.links)) throw Error('纪元草图中的方框格式无效。')
    if (!isRecord(node.position)||typeof node.position.x!=='number'||typeof node.position.y!=='number'||
      !Number.isFinite(node.position.x)||!Number.isFinite(node.position.y)||node.position.x<0||
      node.position.x>1e7||Math.abs(node.position.y)>1e6) throw Error('纪元草图中的坐标无效。')
    if (node.narrativeVolumeIds !== undefined && (!Array.isArray(node.narrativeVolumeIds) ||
      !node.narrativeVolumeIds.every(nonempty) || new Set(node.narrativeVolumeIds).size !== node.narrativeVolumeIds.length)) {
      throw Error('纪元草图中的叙事线引用无效。')
    }
    const placement = node.placement
    if (placement !== undefined && (!isRecord(placement) || typeof placement.rowId !== 'string' ||
      !rows.has(placement.rowId) || typeof placement.columnId !== 'string' || !(placement.columnId === pendingColumn.id || periods.has(placement.columnId) || /^chapter:.+$/.test(placement.columnId)))) {
      throw Error('节点所属的叙事线或时间栏无效。')
    }
    const links = new Set<string>()
    for (const link of node.links) {
      if (!isRecord(link)||!nonempty(link.id)||links.has(link.id)) throw Error('纪元草图中的超链接格式无效。')
      if (link.kind==='internal') {
        if (!isRecord(link.target)||!['event','entity'].includes(String(link.target.kind))||!nonempty(link.target.id)) throw Error('内部链接目标无效。')
      } else if (link.kind!=='web'||typeof link.href!=='string'||!safePlanningUrl(link.href)||typeof link.label!=='string') {
        throw Error('网页链接必须使用 http 或 https。')
      }
      links.add(link.id)
    }
    nodes.set(node.id,node.placement!==undefined)
  }
  for (const edge of value.edges) {
    if (!isRecord(edge)||!nonempty(edge.id)||edges.has(edge.id)||!nonempty(edge.from)||!nonempty(edge.to)||
      !nodes.has(edge.from)||!nodes.has(edge.to)||edge.from===edge.to||typeof edge.label!=='string'||
      typeof edge.kind!=='string'||!Object.hasOwn(planningEdgeKinds,edge.kind)||
      [edge.fromPort,edge.toPort].some(port=>port!==undefined&&!flowPorts.includes(port as FlowPort))) throw Error('纪元草图中的连线无效。')
    if (nodes.get(edge.from)!==nodes.get(edge.to)) throw Error('连线的两个节点必须在同一编排视图中。')
    edges.add(edge.id)
  }
}

export function newPlanningNode(id:string, position:Position):PlanningNode {
  return {id,title:'未命名方框',note:'',timeLabel:'',position,shape:'rectangle',color:flowColors[0],links:[]}
}

export type PlanningCommand =
  | {type:'save-period'; period:PlanningPeriod}
  | {type:'move-period'; id:string; beforeId?:string}
  | {type:'delete-period'; id:string}
  | {type:'save-row'; row:PlanningRow}
  | {type:'move-row'; id:string; beforeId?:string}
  | {type:'delete-row'; id:string}
  | {type:'add-node'; node:PlanningNode}
  | {type:'update-node'; id:string; patch:Partial<Omit<PlanningNode,'id'>>}
  | {type:'move-node'; id:string; from:PlanningPlacement; to:PlanningPlacement}
  | {type:'delete-node'; id:string}
  | {type:'add-link'; id:string; link:PlanningLink}
  | {type:'delete-link'; id:string; linkId:string}
  | {type:'save-edge'; edge:PlanningEdge}
  | {type:'delete-edge'; id:string}

export function editPlanningBoard(base:PlanningBoard|undefined, command:PlanningCommand):PlanningBoard {
  const board = structuredClone(base??emptyPlanningBoard)
  switch (command.type) {
    case 'save-period': {
      const periods = board.periods ?? (board.periods = [])
      const index = periods.findIndex(period => period.id === command.period.id)
      if (index < 0) periods.push(structuredClone(command.period))
      else periods[index] = structuredClone(command.period)
      break
    }
    case 'move-period': {
      const periods = board.periods ?? []
      const item = periods.find(period => period.id === command.id)
      if (!item || command.id === command.beforeId) break
      const others = periods.filter(period => period.id !== command.id)
      const target = command.beforeId ? others.findIndex(period => period.id === command.beforeId) : others.length
      if (target < 0) throw Error('目标时间段已不存在。')
      others.splice(target, 0, item)
      board.periods = others
      break
    }
    case 'delete-period':
      board.periods = board.periods?.filter(period => period.id !== command.id)
      for (const node of board.nodes) if (node.placement?.columnId === command.id) node.placement.columnId = pendingColumn.id
      break
    case 'save-row': {
      const row=structuredClone(command.row)
      const rows=board.rows??(board.rows=[])
      const index=rows.findIndex(item=>item.id===row.id)
      if(index===-1)rows.push(row)
      else rows[index]=row
      break
    }
    case 'move-row': {
      const rows = board.rows ?? []
      const from = rows.findIndex(row => row.id === command.id)
      if (from < 0) throw Error('这条叙事线已不存在。')
      const to = command.beforeId === undefined ? rows.length : rows.findIndex(row => row.id === command.beforeId)
      if (to < 0) throw Error('目标位置已不存在，请重新拖动。')
      if (from === to || from + 1 === to) break
      const [row] = rows.splice(from,1)
      rows.splice(to > from ? to - 1 : to,0,row)
      break
    }
    case 'delete-row':
      if(board.nodes.some(node=>node.placement?.rowId===command.id)) throw Error('请先移走或删除这条叙事线里的节点。')
      if(board.rows)board.rows=board.rows.filter(row=>row.id!==command.id)
      break
    case 'add-node':
      board.nodes.push(structuredClone(command.node))
      break
    case 'move-node': {
      const index=board.nodes.findIndex(item=>item.id===command.id)
      const node=board.nodes[index]
      const placement=node?.placement
      if (!placement) throw Error('这个编排节点已不存在。')
      if (placement.rowId!==command.from.rowId||placement.columnId!==command.from.columnId) {
        throw Error('节点位置已变化，请重新拖动。')
      }
      if (placement.rowId===command.to.rowId&&placement.columnId===command.to.columnId) break
      node.placement={...command.to}
      board.nodes.splice(index,1)
      board.nodes.push(node)
      break
    }
    case 'delete-node':
      board.nodes=board.nodes.filter(node=>node.id!==command.id)
      board.edges=board.edges.filter(edge=>edge.from!==command.id&&edge.to!==command.id)
      break
    case 'update-node':
    case 'add-link':
    case 'delete-link': {
      const node=board.nodes.find(item=>item.id===command.id)
      if (!node) throw Error('这个方框已不存在。')
      if(command.type==='update-node') Object.assign(node,structuredClone(command.patch))
      else if(command.type==='add-link') node.links.push(structuredClone(command.link))
      else node.links=node.links.filter(link=>link.id!==command.linkId)
      break
    }
    case 'save-edge': {
      const edge=structuredClone(command.edge)
      if(edge.from===edge.to)throw Error('请选择另一个方框。')
      if(board.edges.some(other=>other.id!==edge.id&&other.kind===edge.kind&&(
        other.from===edge.from&&other.to===edge.to||edge.kind==='parallel'&&other.from===edge.to&&other.to===edge.from))) throw Error('这两个方框之间已有同类连线。')
      const index=board.edges.findIndex(other=>other.id===edge.id)
      if(index===-1)board.edges.push(edge)
      else board.edges[index]=edge
      break
    }
    case 'delete-edge':
      board.edges=board.edges.filter(edge=>edge.id!==command.id)
      break
  }
  validatePlanningBoard(board)
  return board
}

export function mergePlanningBoard(current:PlanningBoard|undefined, incoming:PlanningBoard):PlanningBoard {
  validatePlanningBoard(incoming)
  if(!current)return structuredClone(incoming)
  const mergeById = <T extends {id:string}>(base:T[], added:T[]) => {
    const ids=new Set(base.map(item=>item.id))
    return [...base,...structuredClone(added.filter(item=>!ids.has(item.id)))]
  }
  const result:PlanningBoard={nodes:mergeById(current.nodes,incoming.nodes),edges:mergeById(current.edges,incoming.edges)}
  if(current.rows||incoming.rows)result.rows=mergeById(current.rows??[],incoming.rows??[])
  if(current.periods||incoming.periods)result.periods=mergeById(current.periods??[],incoming.periods??[])
  validatePlanningBoard(result)
  return result
}
