import { detachedMilestones, developmentTechniques, lineStatuses, milestoneCompletion, milestoneStages, secretCategories, threadCategories, threadProminence, threadStages, truthStatuses } from './foreshadowing.ts'
import type { Entity, ProjectData, ThreadUseRef } from './types.ts'

type Milestone = NonNullable<Entity['informationMilestones']>[number]

export const overviewFields = {
  name: '名称', category: '类别', canonStatus: '设定状态', firstAppearanceEventId: '首次出现 ID（手填）',
  plannedPayoffEventId: '计划回收 ID（手填）', relatedSettingIds: '手工关联设定 ID（JSON 数组）',
  truthStatus: '作者答案状态', truthSummary: '作者答案（依状态）',
}
export const nodeFields = {
  eventId: '事件 ID', stage: '进展阶段', technique: '写法', prominence: '线路显著程度', completion: '档案进展落地状态', note: '进展内容',
}
export type CellChange = { key: string; field: string; value: string }
export type WorkbookRow = { key: string; cells: Record<string, string>; display?: string[] }

export function lineCells(entity: Entity): WorkbookRow {
  return { key: entity.id, cells: {
    name: entity.name, category: entity.type === 'Thread' ? entity.threadType ?? 'plot' : entity.informationKind ?? 'unclassified',
    canonStatus: entity.canonStatus, firstAppearanceEventId: entity.firstAppearanceEventId ?? '',
    plannedPayoffEventId: entity.type === 'Thread' ? entity.plannedPayoffEventId ?? '' : '', relatedSettingIds: JSON.stringify(entity.relatedSettingIds ?? []),
    truthStatus: entity.truthStatus ?? 'authorUnknown', truthSummary: entity.truthSummary ?? '',
  } }
}

export function workbookRows(project: ProjectData) {
  const overview: WorkbookRow[] = [], development: WorkbookRow[] = []
  const detached = detachedMilestones(project)
  for (const entity of project.entities) {
    if (entity.type !== 'Thread' && entity.type !== 'Secret') continue
    overview.push(lineCells(entity))
    if (entity.type === 'Thread') {
      for (const event of project.events) {
        const ref = event.threads.find(item => item.threadId === entity.id)
        if (ref) development.push({
          key: JSON.stringify(['thread', entity.id, event.id]), cells: {
            eventId: event.id, stage: ref.lifecycleStage, technique: ref.technique ?? '', prominence: ref.prominence, completion: '', note: ref.note ?? '',
          },
        })
      }
    } else for (const milestone of entity.informationMilestones ?? []) {
      const key = JSON.stringify(['milestone', entity.id, milestone.id])
      if (!detached.has(key)) development.push({ key, cells: {
        eventId: milestone.eventId ?? '', stage: milestone.stage, technique: milestone.technique ?? '', prominence: '', completion: milestone.completion ?? '', note: milestone.summary,
      } })
    }
  }
  return { overview, development }
}

function enumValue<T extends string>(value: string, options: Record<T, string>): T {
  if (!Object.hasOwn(options, value)) throw Error('无效选项，请填写列批注中列出的值。')
  return value as T
}

function eventRef(project: ProjectData, id: string) {
  if (!id) return null
  if (!project.events.some(event => event.id === id && event.existenceStatus !== 'rejected')) throw Error('事件 ID 不存在或已弃用。')
  return id
}

function linkSecretEvent(entity: Entity, eventId: string | null) {
  if (entity.type === 'Secret' && eventId && !entity.importantEventIds?.includes(eventId)) {
    entity.importantEventIds = [...(entity.importantEventIds ?? []), eventId]
  }
}

export function applyForeshadowCell(project: ProjectData, { key, field, value }: CellChange) {
  if (value.length > 32767) throw Error('单个单元格最多 32767 个字符。')
  const [source, lineId, id] = key.startsWith('[') ? JSON.parse(key) as string[] : ['overview', key, '']
  const entity = project.entities.find(item => item.id === lineId)
  if (!entity || entity.type !== 'Thread' && entity.type !== 'Secret') throw Error('线索 ID 不存在。')
  if (source === 'overview') {
    switch (field) {
      case 'name':
        if (!value.trim()) throw Error('名称不能为空。')
        entity.name = value.trim()
        return
      case 'category':
        if (entity.type === 'Thread') entity.threadType = enumValue(value, threadCategories)
        else {
          const category = enumValue(value, secretCategories)
          if (entity.informationKind === 'foreshadow' && category !== 'foreshadow') entity.foreshadowing = true
          entity.informationKind = category === 'unclassified' ? undefined : category
        }
        return
      case 'canonStatus':
        entity.canonStatus = enumValue(value, lineStatuses)
        return
      case 'firstAppearanceEventId':
        entity.firstAppearanceEventId = eventRef(project, value)
        linkSecretEvent(entity, entity.firstAppearanceEventId)
        return
      case 'plannedPayoffEventId':
        if (entity.type !== 'Thread') throw Error('Secret 的计划回收在发展节点表编辑。')
        entity[field] = eventRef(project, value)
        return
      case 'relatedSettingIds': {
        const ids: unknown = JSON.parse(value || '[]')
        if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || id === entity.id || !project.entities.some(item => item.id === id))) {
          throw Error('请使用由现有设定 ID 组成的 JSON 数组。')
        }
        entity.relatedSettingIds = [...new Set<string>(ids)]
        return
      }
      case 'truthStatus':
        entity.truthStatus = enumValue(value, truthStatuses)
        return
      case 'truthSummary':
        entity.truthSummary = value || null
        return
    }
  }
  if (source === 'thread' && entity.type === 'Thread') {
    const ref = project.events.find(event => event.id === id)?.threads.find(item => item.threadId === lineId)
    if (!ref) throw Error('事件中的 Thread 记录已不存在。')
    switch (field) {
      case 'stage': ref.lifecycleStage = enumValue(value, threadStages); return
      case 'technique': ref.technique = value ? enumValue(value, developmentTechniques) : undefined; return
      case 'prominence': ref.prominence = enumValue(value, threadProminence); return
      case 'note': ref.note = value || undefined; return
    }
  }
  if (source === 'milestone' && entity.type === 'Secret') {
    const milestone = entity.informationMilestones?.find(item => item.id === id)
    if (!milestone || detachedMilestones(project).has(key)) throw Error('Secret 的进展记录已移除或待重新归属。')
    switch (field) {
      case 'eventId':
        milestone.eventId = eventRef(project, value)
        linkSecretEvent(entity, milestone.eventId)
        return
      case 'stage': milestone.stage = enumValue(value, milestoneStages); return
      case 'technique': milestone.technique = value ? enumValue(value, developmentTechniques) : undefined; return
      case 'completion':
        milestone.completion = enumValue(value, milestoneCompletion) || undefined
        return
      case 'note': milestone.summary = value; return
    }
  }
  throw Error('这个单元格由现有记录推导或用作行标识。')
}

export function addForeshadowNode(project: ProjectData, lineId: string, eventId: string, id: string) {
  const entity = project.entities.find(item => item.id === lineId)
  const event = project.events.find(item => item.id === eventRef(project, eventId))
  if (!event || !entity || entity.type !== 'Thread' && entity.type !== 'Secret') throw Error('请选择仍存在的伏笔和事件。')
  if (entity.type === 'Thread') {
    if (event.threads.some(item => item.threadId === lineId)) throw Error('这条线已经关联该事件，请编辑现有节点。')
    const ref: ThreadUseRef = { threadId: lineId, lifecycleStage: 'sleeping', prominence: 'background' }
    event.threads.push(ref)
  } else {
    const milestone: Milestone = { id, eventId, stage: 'progressed', summary: '' }
    entity.informationMilestones = [...(entity.informationMilestones ?? []), milestone]
    linkSecretEvent(entity, eventId)
  }
}

type WorkbookRows = ReturnType<typeof workbookRows>
export type WorkbookInput = { projectId: string; base: WorkbookRows; incoming: WorkbookRows }
export type WorkbookDifference = CellChange & { previous: string; current: string; outcome: 'apply' | 'conflict' | 'skip'; reason?: string }

export function previewForeshadowImport(project: ProjectData, input: WorkbookInput) {
  if (input.projectId !== project.id) throw Error('工作簿属于另一个项目。')
  const currentRows = workbookRows(project)
  const differences: WorkbookDifference[] = []
  const validation = structuredClone(project)
  for (const sheet of ['overview', 'development'] as const) {
    const base = new Map(input.base[sheet].map(row => [row.key, row.cells]))
    const current = new Map(currentRows[sheet].map(row => [row.key, row.cells]))
    for (const { key, cells } of input.incoming[sheet]) {
      const original = base.get(key), now = current.get(key)
      if (!original || !now) {
        differences.push({ key, field: '', previous: '', current: '', value: '', outcome: 'skip', reason: original ? '项目已移除该记录' : '工作簿缺少此记录的导出基线' })
        continue
      }
      for (const [field, value] of Object.entries(cells)) {
        const previous = original[field]
        if (value === previous || value === now[field]) continue
        const change = { key, field, value, previous, current: now[field] ?? '' }
        try {
          applyForeshadowCell(validation, change)
          differences.push({ ...change, outcome: now[field] === previous ? 'apply' : 'conflict' })
        } catch (error) {
          differences.push({ ...change, outcome: 'skip', reason: error instanceof Error ? error.message : String(error) })
        }
      }
    }
  }
  return differences
}

export function applyForeshadowImport(project: ProjectData, differences: WorkbookDifference[]) {
  for (const change of differences) {
    if (change.outcome === 'apply') applyForeshadowCell(project, change)
    if (change.outcome !== 'conflict') continue
    const [, lineId, recordId] = change.key.startsWith('[') ? JSON.parse(change.key) as string[] : ['', change.key, '']
    const line = project.entities.find(entity => entity.id === lineId)
    const eventId = project.events.some(event => event.id === recordId) ? recordId : line?.informationMilestones?.find(m => m.id === recordId)?.eventId
    const field = { ...overviewFields, ...nodeFields }[change.field as keyof (typeof overviewFields & typeof nodeFields)] ?? change.field
    const title = `伏笔 Excel 导入 · ${line?.name ?? lineId} · ${field}`
    const evidence = JSON.stringify([change.key, change.field, change.previous, change.current, change.value])
    if (project.conflicts.some(item => !item.resolved && item.legacyData === evidence)) continue
    project.conflicts.push({
      id: 'CON-' + crypto.randomUUID(), title, relatedEntityIds: [lineId], relatedEventIds: eventId ? [eventId] : [], relatedBoundaryIds: [],
      relatedFields: [change.field], options: [
        { id: 'current', label: '项目当前值', description: change.current, sourceRefs: [] },
        { id: 'incoming', label: 'Excel 提议值', description: change.value, sourceRefs: [] },
        { id: 'base', label: '导出时的值', description: change.previous, sourceRefs: [] },
      ],
      currentLeaning: 'current', resolved: false, resolutionNote: null, sourceRefs: [], legacyData: evidence,
    })
  }
}
