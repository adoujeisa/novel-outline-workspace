import {changeEntityIds} from './event-marks.ts'
import {validatePlanningBoard} from './planning-board.ts'
import type { ProjectData, StoryEvent } from './types.ts'

export type HealthSeverity = 'error' | 'warning' | 'info'
export type HealthCategory = '引用完整性' | '状态矛盾' | '粒度异常' | '信息管理' | '内容过载' | '卷边界'
export interface HealthIssue { id: string; severity: HealthSeverity; category: HealthCategory; subjectId?: string; message: string; suggestion: string }
export interface HealthReport { generatedAt: string; score: number; counts: Record<HealthSeverity, number>; issues: HealthIssue[]; metrics: Record<string, number> }

const macroWords = ['逐渐', '全面', '主轴', '整卷', '汇流', '围剿与', '前置']
const knownIds = (project: ProjectData) => new Set([...project.entities.map((item) => item.id), ...project.events.map((item) => item.id), ...project.volumes.map((item) => item.id), 'READER', 'AUTHOR'])

function push(issues: HealthIssue[], severity: HealthSeverity, category: HealthCategory, subjectId: string | undefined, message: string, suggestion: string) {
  issues.push({ id: `${category}-${subjectId ?? 'project'}-${issues.length + 1}`, severity, category, subjectId, message, suggestion })
}

function refsInEvent(event: StoryEvent): string[] {
  return [
    ...event.povEntityIds,
    ...event.participants.map((item) => item.entityId), ...event.factions.map((item) => item.entityId), ...event.locations.map((item) => item.entityId),
    ...event.rulesUsed.map((item) => item.entityId), ...event.abilitiesUsed.map((item) => item.entityId), ...event.artifactsUsed.map((item) => item.entityId),
    ...event.threads.map((item) => item.threadId), ...event.setupFrom, ...event.payoffTo, ...event.childEventIds,
    ...(event.parentEventId ? [event.parentEventId] : []), ...event.revealsSecretIds, ...event.hidesSecretIds,
    ...event.knowledgeChanges.flatMap((item) => [item.secretId, item.subjectId]), ...event.stateChanges.flatMap(changeEntityIds),
  ]
}

export function auditProject(project: ProjectData, now = new Date().toISOString()): HealthReport {
  const issues: HealthIssue[] = []
  const ids = knownIds(project)
  if(project.foreshadowBoard!==undefined)try{
    validatePlanningBoard(project.foreshadowBoard)
    const volumeIds=new Set(project.volumes.map(volume=>volume.id))
    for(const node of project.foreshadowBoard.nodes){
      for(const id of node.narrativeVolumeIds??[])if(!volumeIds.has(id)){
        push(issues,'warning','卷边界',node.id,`草图方框引用的叙事卷不存在：${id}`,'在方框属性中核对关联分卷。')
      }
      for(const link of node.links)if(link.kind==='internal'&&!ids.has(link.target.id)){
        push(issues,'warning','引用完整性',node.id,`纪元草图超链接目标不存在：${link.target.id}`,'在草图中更新链接目标。')
      }
    }
  }catch(error){push(issues,'error','引用完整性',undefined,error instanceof Error?error.message:'纪元草图格式无效','从备份核对纪元草图。')}
  const allOwnIds = [...project.entities.map((item) => item.id), ...project.events.map((item) => item.id), ...project.edges.map((item) => item.id), ...project.conflicts.map((item) => item.id)]
  const seenIds = new Set<string>(), duplicates: string[] = []
  for (const id of allOwnIds) { if (seenIds.has(id)) duplicates.push(id); else seenIds.add(id) }
  for (const id of [...new Set(duplicates)]) push(issues, 'error', '引用完整性', id, `ID 重复：${id}`, '为重复记录分配新稳定 ID，不要按名称合并。')

  for (const event of project.events) {
    for (const id of refsInEvent(event)) if (id && !ids.has(id)) push(issues, 'error', '引用完整性', event.id, `事件引用不存在的 ID：${id}`, '修复映射或补回被删除的记录。')
    if (event.existenceStatus === 'confirmed' && event.placementStatus === 'unplaced') push(issues, 'warning', '状态矛盾', event.id, '已确认事件仍未安置卷次。', '确认它确实待安置，或设置 volumeId。')
    if (['written', 'revised'].includes(event.writingStatus) && event.sourceRefs.length === 0) push(issues, 'error', '状态矛盾', event.id, '标为已写/修订，但没有来源。', '补正文锚点，或降低 writingStatus。')
    if (event.granularity === 'scene' && event.participants.length === 0) push(issues, 'warning', '状态矛盾', event.id, 'scene 没有参与人物。', '补参与者；若它其实是宏观结构，改为 sequence/arc。')
    if (event.granularity === 'scene' && event.locations.length === 0 && !event.tags.some((tag) => tag.includes('地点未定'))) push(issues, 'warning', '状态矛盾', event.id, 'scene 没有地点，也未标记“地点未定”。', '补地点引用或添加“地点未定”标签。')
    if (event.granularity === 'scene' && macroWords.some((word) => event.title.includes(word))) push(issues, 'warning', '粒度异常', event.id, '标题像宏观弧，但粒度仍是 scene。', '检查并改为 sequence/arc，必要时建立候选子场景。')
    if (event.granularity === 'arc' && event.povEntityIds.length > 0) push(issues, 'warning', '粒度异常', event.id, 'arc 不应绑定单一 POV。', '把 POV 放到子 scene。')
    if (event.granularity === 'sequence' && event.childEventIds.length === 0) push(issues, 'warning', '粒度异常', event.id, 'sequence 没有子事件。', '补结构槽位或降级为 scene。')
    if (event.payoffTo.length > 0 && event.setupFrom.length === 0 && !event.structuralRoles.includes('setup')) push(issues, 'info', '信息管理', event.id, '存在 payoff 指向，但本事件没有记录前置来源。', '人工检查跨卷桥，不要自动生成因果。')
    if (event.revealsSecretIds.length > 0 && event.sourceRefs.length === 0) push(issues, 'warning', '信息管理', event.id, '重大 reveal 没有来源。', '补来源或将 reveal 标为候选。')
  }

  for (const edge of project.edges) {
    for (const id of [edge.sourceId, edge.targetId, edge.validFromEventId, edge.validToEventId]) if (id && !ids.has(id)) push(issues, 'error', '引用完整性', edge.id, `关系边引用不存在的 ID：${id}`, '修复关系边端点或有效期。')
  }

  const knowledgeSecretIds = new Set(project.events.flatMap((event) => event.knowledgeChanges.map((item) => item.secretId)))
  const eventIds = new Set(project.events.map(event => event.id))
  for (const line of project.entities.filter(entity => entity.type === 'Thread' || entity.type === 'Secret')) {
    const refs = new Set([line.firstAppearanceEventId, line.plannedPayoffEventId, ...(line.informationMilestones ?? []).map(milestone => milestone.eventId)])
    for (const id of refs) if (id && !eventIds.has(id)) {
      push(issues, 'error', '引用完整性', line.id, `伏笔节点引用不存在的事件：${id}`, '重新选择实际事件。')
    }
  }
  for (const secret of project.entities.filter((item) => item.type === 'Secret')) {
    if (!knowledgeSecretIds.has(secret.id)) push(issues, 'info', '信息管理', secret.id, 'Secret 尚无 knowledgeChanges。', '只在有来源的事件中记录人物/读者知识变化。')
  }

  const ordered = [...project.events].filter((event) => event.granularity === 'scene').sort((a, b) => a.timelinePosition - b.timelinePosition)
  for (let index = 0; index <= ordered.length - 10; index += 1) {
    const window = ordered.slice(index, index + 10)
    const threadCount = new Set(window.flatMap((event) => event.threads.map((item) => item.threadId))).size
    const names = new Set(window.flatMap((event) => [...event.participants.map((item) => item.entityId), ...event.factions.map((item) => item.entityId)]))
    const reveals = window.reduce((sum, event) => sum + event.revealsSecretIds.length, 0)
    if (threadCount > 8 || names.size > 18 || reveals > 8) push(issues, 'info', '内容过载', `${window[0].id}…${window.at(-1)?.id}`, `连续 10 场景包含 ${threadCount} 条线、${names.size} 个参与实体、${reveals} 次 reveal。`, '仅作负荷提醒；不要自动删除内容。')
  }

  for (const event of project.events) {
    if (event.volumeId && !project.volumes.some((volume) => volume.id === event.volumeId)) push(issues, 'error', '卷边界', event.id, `卷 ID 无效：${event.volumeId}`, '选择本作品的有效篇章，或把事件移至未归卷。')
    if (!event.id.startsWith('EV-')) push(issues, 'error', '卷边界', event.id, '事件 ID 不是稳定 EV- 前缀。', '运行 v1→v2 ID 映射；移动卷界线时绝不改 ID。')
  }

  const counts = {
    error: issues.filter((item) => item.severity === 'error').length,
    warning: issues.filter((item) => item.severity === 'warning').length,
    info: issues.filter((item) => item.severity === 'info').length,
  }
  return {
    generatedAt: now,
    score: Math.max(0, 100 - counts.error * 8 - counts.warning * 2), counts, issues,
    metrics: { entities: project.entities.length, events: project.events.length, edges: project.edges.length, conflicts: project.conflicts.length, secrets: project.entities.filter((item) => item.type === 'Secret').length, artifacts: project.entities.filter((item) => item.type === 'Artifact').length, stateChanges: project.events.reduce((sum, event) => sum + event.stateChanges.length, 0), knowledgeChanges: project.events.reduce((sum, event) => sum + event.knowledgeChanges.length, 0) },
  }
}
