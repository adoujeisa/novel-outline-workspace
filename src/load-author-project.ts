import { isTemporalProject } from './schema-v2.ts'
import { planningColumns, validatePlanningBoard } from './planning-board.ts'
import type { ProjectData } from './types.ts'

export function loadAuthorProject(saved: unknown, bundled: unknown): ProjectData {
  const source = saved ?? bundled
  if (!isTemporalProject(source) || typeof source.id !== 'string' || !source.id ||
    typeof source.title !== 'string' || !source.title.trim() || !Number.isFinite(Date.parse(source.updatedAt)) ||
    ![source.volumes,source.volumeBoundaries,source.entities,source.edges,source.conflicts,source.savedViews,source.collapsedEventIds].every(Array.isArray)) {
    throw Error('文件缺少作品资料或使用了不兼容的数据格式。')
  }
  if (source.foreshadowBoard !== undefined) {
    validatePlanningBoard(source.foreshadowBoard)
    const columns = new Set(planningColumns(source.foreshadowBoard,source.volumes).map(column=>column.id))
    if(source.foreshadowBoard.nodes.some(node=>node.placement&&!columns.has(node.placement.columnId))) {
      throw Error('编排节点引用了不存在的时间段或篇章。')
    }
  }
  return structuredClone(source)
}
