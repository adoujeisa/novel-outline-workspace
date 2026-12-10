import type { FlowPort, NarrativeRelation } from './narrative.ts'
import type { Position } from './types.ts'

export const flowShapes = { rectangle: '矩形', rounded: '圆角矩形', diamond: '菱形', ellipse: '椭圆' }
export type FlowShape = keyof typeof flowShapes
export interface FlowNodeAppearance { shape?: FlowShape; color?: string; position?: Position }
export type FlowLayout = Record<string, FlowNodeAppearance>
export const flowNodeSize = { width: 216, height: 104 }
export const flowPorts: readonly FlowPort[] = ['top', 'right', 'bottom', 'left']
export const flowColors = ['#278077', '#3974B8', '#8563B1', '#BC7736', '#B65469', '#667481']

export function validateFlowLayout(value: unknown): void {
  if (value === undefined) return
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('流程图排版格式无效。')
  for (const [id, node] of Object.entries(value) as Array<[string, FlowNodeAppearance]>) {
    if (!id || !node || typeof node !== 'object' || Array.isArray(node)) throw Error('流程图节点格式无效。')
    if (node.shape !== undefined && !Object.hasOwn(flowShapes, node.shape)) throw Error('流程图节点形状无效。')
    if (node.color !== undefined && (typeof node.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(node.color))) throw Error('流程图节点颜色无效。')
    if (node.position !== undefined && (!node.position || !Number.isFinite(node.position.x) || !Number.isFinite(node.position.y) ||
      Math.abs(node.position.x) > 1e7 || Math.abs(node.position.y) > 1e6)) throw Error('流程图节点坐标无效。')
  }
}

export function chooseFlowPorts(relation: Pick<NarrativeRelation,'flowPorts'>, from: Position, to: Position): { from: FlowPort; to: FlowPort } {
  const dx = to.x - from.x, dy = to.y - from.y
  const horizontal = Math.abs(dx) * 0.85 >= Math.abs(dy)
  const fromAuto = horizontal ? dx >= 0 ? 'right' : 'left' : dy >= 0 ? 'bottom' : 'top'
  const toAuto = horizontal ? dx >= 0 ? 'left' : 'right' : dy >= 0 ? 'top' : 'bottom'
  return { from: relation.flowPorts?.from ?? fromAuto, to: relation.flowPorts?.to ?? toAuto }
}
