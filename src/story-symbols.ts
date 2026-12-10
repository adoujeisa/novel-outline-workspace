import type { ProjectData, StateChange, StoryEvent } from './types.ts'

const tagMatch = (event: StoryEvent, words: string[]) => [...event.tags, ...event.structuralRoles].some(t => words.includes(t.toLocaleLowerCase()))
export const isSeedEvent = (event: StoryEvent) => tagMatch(event, ['seed', 'seeded', 'setup', '伏笔', '铺垫', '线索埋设']) || event.threads.some(t => t.lifecycleStage === 'seeded')
export const isRevealEvent = (event: StoryEvent) => tagMatch(event, ['reveal', 'revealed', '揭晓', '揭示', '真相揭示'])
/** Optional display metadata is read if present; never written or added to the schema. */
export function readerSummary(event: StoryEvent) {
  const summary = (event as StoryEvent & { readerVisibleSummary?: unknown }).readerVisibleSummary
  return (typeof summary === 'string' ? summary.trim() : '') || event.observableOutcome?.trim() || ''
}
export function basicReaderTitle(event: StoryEvent, index: number) {
  return readerSummary(event) || `场景 ${index + 1} · ${isRevealEvent(event) ? '真相揭示 · ' : isSeedEvent(event) ? '线索埋设 · ' : ''}可见摘要待补`
}
export const stationLegend = [
  { symbol: '□', label: '普通站' }, { symbol: '◆', label: '换乘站' },
  { symbol: '★', label: '爆点／高潮' }, { symbol: '⊙', label: '锚点／卷终关键站' },
]
export function stationMarker(event: StoryEvent, routeCount = 0) {
  if (event.structuralRoles.some(r => ['anchor', 'orphanAnchor', 'volumeEnding', '锚点', '卷终'].includes(r))) return stationLegend[3]
  if (event.intensity === 'climax' || event.dramaticFunctions.includes('climax')) return stationLegend[2]
  if (routeCount >= 2 || event.structuralRoles.includes('intersection')) return stationLegend[1]
  return stationLegend[0]
}
export const badgeLegend = ['▲ 能力变化', '◆ 身份／自我认知', '? 获得信息', '⇄ 阵营／关系', '✕ 死亡／重大失去', '◇ 器物获得／转移']
export const isAbilityChange = (s: StateChange, project: ProjectData) => /ability|stage|能力/i.test(s.fieldPath) || project.entities.some(e => e.id === s.entityId && e.type === 'Ability')
export const isArtifactTransfer = (s: StateChange, project: ProjectData) => project.entities.some(e => e.id === s.entityId && e.type === 'Artifact') && /holder|owner|location|归属|持有|位置|转移/i.test(s.fieldPath)
export function eventBadges(event: StoryEvent, project: ProjectData) {
  const badges: string[] = []
  if (event.stateChanges.some(s => isAbilityChange(s, project))) badges.push(badgeLegend[0])
  if (event.stateChanges.some(s => /identity|selfPerception|selfKnowledge|身份|自我认知/i.test(s.fieldPath))) badges.push(badgeLegend[1])
  if (event.knowledgeChanges.some(k => k.after !== 'unknown' && k.before !== k.after)) badges.push(badgeLegend[2])
  if (event.stateChanges.some(s => /affiliation|relation|allies|enemies|阵营|关系/i.test(s.fieldPath))) badges.push(badgeLegend[3])
  if (event.stateChanges.some(s => /lifeStatus|death|死亡/i.test(s.fieldPath) && /^(dead|deceased|死亡|已死|死去|true)$/i.test(String(s.after)) || /majorLoss|重大失去/i.test(s.fieldPath) && !!s.after)) badges.push(badgeLegend[4])
  if (event.stateChanges.some(s => isArtifactTransfer(s, project)) || project.entities.some(e => e.type === 'Artifact' && e.holderHistory?.some(h => h.fromEventId === event.id || h.toEventId === event.id))) badges.push(badgeLegend[5])
  return badges
}
