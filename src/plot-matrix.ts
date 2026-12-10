import {buildRoutes, visibleEvents, type Perspective} from './author-view.ts'
import {eventEvidence, isMacro, narrativeEvidence, readingOrder} from './narrative.ts'
import {eventBelongsToLine, lineKind} from './line-membership.ts'
import {stageForEvent} from './story-structure.ts'
import type {ProjectData, StoryEvent} from './types.ts'

export interface MatrixOptions {
  perspective: Perspective
  cursorId: string
  characterId: string
  scope: string
  order: 'story' | 'reading'
  query?: string
  certainty?: 'all' | 'confirmed' | 'candidate'
}
export interface MatrixColumn {
  id: string
  label: string
  kind: 'all' | 'character' | 'faction' | 'plot' | 'secret'
  color: string
  eventIds: string[]
}
export interface MatrixSection {id: string; label: string; events: StoryEvent[]}
export interface MatrixVolume {id: string; label: string; sections: MatrixSection[]}
export interface MatrixProjection {
  columns: MatrixColumn[]
  volumes: MatrixVolume[]
  events: StoryEvent[]
  unplacedCount: number
}

/** A read-only projection. Only existing visibility rules may supply event text. */
export function projectPlotMatrix(project: ProjectData, options: MatrixOptions): MatrixProjection {
  const author = options.perspective === 'author'
  const visible = visibleEvents(project, options.perspective, options.cursorId, options.characterId)
  const volumeRanks = new Map(project.volumes.map((volume, index) => [volume.id, index]))
  const scope = options.scope === 'first' ? project.volumes[0]?.id : options.scope
  const placed = visible.filter(event => !isMacro(event) && event.existenceStatus !== 'rejected' &&
    event.volumeId && volumeRanks.has(event.volumeId) && event.placementStatus !== 'unplaced')
  const inScope = placed.filter(event => scope === 'all' || event.volumeId === scope)
  const allowedIds = new Set(inScope.map(event => event.id))
  const columns: MatrixColumn[] = [{id: 'visible:events', label: author ? '全部已归位事件' : '可见事件', kind: 'all', color: '#78877b', eventIds: [...allowedIds]}]

  if (author) {
    const relations = narrativeEvidence(project).relations
    for (const entity of project.entities) {
      const kind = lineKind(entity)
      if (!kind) continue
      const id = `${kind}:${entity.id}`
      const linked = new Set(relations.filter(relation => relation.routeId === id).flatMap(relation => [relation.from, relation.to]))
      columns.push({id, label: entity.name, kind, color: entity.defaultColor || '#78877b',
        eventIds: inScope.filter(event => eventBelongsToLine(event, entity) || linked.has(event.id)).map(event => event.id)})
    }
  } else {
    // Never expose author-only membership, dossier names or route labels here.
    // The existing perspective projection supplies only explicitly visible knowledge.
    if (options.perspective === 'character' && options.characterId) {
      columns.push({id: `character:${options.characterId}`, label: '当前角色经历', kind: 'character', color: '#678c7b', eventIds: [...allowedIds]})
    }
    for (const route of buildRoutes(project, ['mystery'], options.perspective, options.cursorId, options.characterId)) {
      const eventIds = route.eventIds.filter(id => allowedIds.has(id))
      if (eventIds.length) columns.push({id: `secret:${route.id}`, label: route.label, kind: 'secret', color: route.color, eventIds})
    }
  }

  const rawById = new Map(project.events.map(event => [event.id, event]))
  const readRanks = new Map(readingOrder(project).map((event, index) => [event.id, index]))
  const query = (options.query ?? '').trim().toLocaleLowerCase()
  const events = inScope.filter(event => {
    if (options.certainty === 'confirmed' && event.existenceStatus !== 'confirmed') return false
    if (options.certainty === 'candidate' && !['candidate', 'speculative'].includes(event.existenceStatus)) return false
    return !query || [event.title, event.observableOutcome, event.timeLabel].filter(Boolean).join(' ').toLocaleLowerCase().includes(query)
  }).sort((a, b) => {
    if (options.order === 'reading') return (readRanks.get(a.id) ?? 0) - (readRanks.get(b.id) ?? 0)
    return (volumeRanks.get(a.volumeId!)! - volumeRanks.get(b.volumeId!)!) ||
      (eventEvidence(rawById.get(a.id)!)?.stageOrder ?? 99) - (eventEvidence(rawById.get(b.id)!)?.stageOrder ?? 99) ||
      a.timelinePosition - b.timelinePosition || a.id.localeCompare(b.id)
  })

  // Contiguous groups keep a reading sequence such as A, B, A in that exact order.
  // Grouping never reassigns an event or sorts the underlying project arrays.
  const volumes: MatrixVolume[] = []
  for (const event of events) {
    let volume = volumes.at(-1)
    if (!volume || volume.id !== event.volumeId) {
      const index = volumeRanks.get(event.volumeId!)!
      volume = {id: event.volumeId!, label: author ? project.volumes[index].title : `第 ${index + 1} 卷`, sections: []}
      volumes.push(volume)
    }
    const stage = stageForEvent(project, rawById.get(event.id)!)
    const stageId = stage?.id ?? 'unassigned'
    let section = volume.sections.at(-1)
    const group = `${volume.id}:${stageId}`
    if (!section || !section.id.startsWith(group + ':run:')) {
      const label = stage ? (author ? stage.title : `阶段 ${stage.order}`) : '未分阶段'
      section = {id: `${group}:run:${volume.sections.length}`, label, events: []}
      volume.sections.push(section)
    }
    section.events.push(event)
  }
  return {columns, volumes, events,
    unplacedCount: author ? visible.filter(event => !isMacro(event) && (!event.volumeId || !volumeRanks.has(event.volumeId) || event.placementStatus === 'unplaced')).length : 0}
}

export function matrixDefaultColumns(columns: MatrixColumn[], highlighted: string[]): string[] {
  const chosen = columns.filter(column => highlighted.includes(column.id)).map(column => column.id)
  return chosen.length ? chosen : columns.filter(column => column.kind !== 'all' && column.eventIds.length).slice(0, 5).map(column => column.id).concat(
    columns.some(column => column.kind !== 'all' && column.eventIds.length) ? [] : ['visible:events'])
}
