import { canonicalNarrativeRelations, eventEvidence, isMacro, narrativeEvidence, readingOrder, type NarrativeRelation } from './narrative.ts'
import type { ForeshadowingRow } from './foreshadowing.ts'
import type { ProjectData, StoryEvent } from './types.ts'

export type TimelineCell = { eventId: string; lineId?: string }
export type TimelineOrder = 'story' | 'reading'
export const timelineCellKey = (cell: TimelineCell) => JSON.stringify([cell.eventId, cell.lineId ?? ''])

export function timelineRows(project: ProjectData, lines: ForeshadowingRow[], order: TimelineOrder, focusId?: string) {
  const anchored = new Set(lines.flatMap(line => line.eventIds))
  const relations = canonicalNarrativeRelations(narrativeEvidence(project).relations)
  const endpoints = new Set(relations.flatMap(relation => [relation.from, relation.to]))
  const volumes = new Map(project.volumes.map((volume, index) => [volume.id, index]))
  const ordered = order === 'reading' ? readingOrder(project) : [...project.events].sort((a, b) =>
    (volumes.get(a.volumeId ?? '') ?? Infinity) - (volumes.get(b.volumeId ?? '') ?? Infinity) ||
    Number(a.placementStatus === 'unplaced') - Number(b.placementStatus === 'unplaced') ||
    (eventEvidence(a)?.stageOrder ?? Infinity) - (eventEvidence(b)?.stageOrder ?? Infinity) ||
    a.timelinePosition - b.timelinePosition || a.id.localeCompare(b.id))
  const groups: Array<{ id: string; title: string; events: StoryEvent[] }> = []
  const eligible = ordered.filter(event => event.existenceStatus !== 'rejected' &&
    (!isMacro(event) || anchored.has(event.id) || endpoints.has(event.id) || event.id === focusId))
  const unassigned: StoryEvent[] = []
  for (const event of eligible) {
    if (!event.volumeId || !volumes.has(event.volumeId)) {
      unassigned.push(event)
      continue
    }
    let group = groups.at(-1)
    if (!group || group.id !== event.volumeId) {
      group = { id: event.volumeId, title: project.volumes[volumes.get(event.volumeId)!].title, events: [] }
      groups.push(group)
    }
    group.events.push(event)
  }
  if (unassigned.length) groups.push({ id: '', title: '未归卷／待安排', events: unassigned })
  return { groups, relations, anchored, endpoints }
}

export function makeTimelineLink(project: ProjectData, from: TimelineCell, to: TimelineCell, id: string,
  semantics: Pick<NarrativeRelation,'type'|'informationRole'> = {type:'related'}): NarrativeRelation | undefined {
  if (from.eventId === to.eventId) throw Error('这两个格子是同一个事件，请选择另一个时间点。')
  for (const cell of [from, to]) {
    if (!project.events.some(event => event.id === cell.eventId && event.existenceStatus !== 'rejected')) throw Error('事件已不存在或已弃用。')
    if (cell.lineId && !project.entities.some(entity => entity.id === cell.lineId && (entity.type === 'Thread' || entity.type === 'Secret'))) {
      throw Error('伏笔列已不存在，请刷新时间表。')
    }
  }
  if (narrativeEvidence(project).relations.some(relation =>
    (relation.from === from.eventId && relation.to === to.eventId || semantics.type === 'parallel' && relation.from === to.eventId && relation.to === from.eventId) &&
    relation.type === semantics.type && !relation.routeId && relation.informationRole === semantics.informationRole && relation.mapPresentation === 'association')) return
  return {
    id, from: from.eventId, to: to.eventId, ...semantics, status: 'draft', mapCreated: true,
    mapPresentation: 'association', displayStyle: 'clear', sourceRefs: [], note: '',
    timelineCells: { fromLineId: from.lineId, toLineId: to.lineId },
  }
}

export function timelineLinkCells(relation: NarrativeRelation): [TimelineCell, TimelineCell] {
  const owner = relation.routeId?.split(':').slice(1).join(':')
  return [
    { eventId: relation.from, lineId: relation.timelineCells ? relation.timelineCells.fromLineId : owner },
    { eventId: relation.to, lineId: relation.timelineCells ? relation.timelineCells.toLineId : owner },
  ]
}

export function openTimelineAtEvent(app: {
  setView: (view: 'foreshadowing') => void
  select: (selection: { kind: 'event'; id: string }) => void
  setInspectorOpen: (open: boolean) => void
}, id: string) {
  app.setView('foreshadowing')
  app.select({ kind: 'event', id })
  app.setInspectorOpen(false)
}
