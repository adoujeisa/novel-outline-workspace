import { echoKind, informationKind } from './information-model.ts'
import { narrativeEvidence, readingOrder } from './narrative.ts'
import { secretStageAtEvent } from './line-membership.ts'
import { pendingInformation } from './pending-information.ts'
import type { Entity, ProjectData, StoryEvent } from './types.ts'

export const developmentTechniques = {
  foreshadow: '埋设／铺垫', clue: '提供线索', reinforce: '强化', misdirect: '误导',
  turn: '转折', converge: '汇流', reveal: '揭示', payoff: '回收',
}
export const lineStatuses = {
  draft: '尚未决定／草案', speculative: '候选／推测', confirmed: '已确定', conflict: '存在冲突', deprecated: '已弃用',
}
export const milestoneStages = { introduced: '首次埋设', progressed: '推进', partial: '局部揭示／回收', resolved: '完整揭示／回收' }
export const milestoneCompletion = { '': '沿用档案记录', planned: '计划', written: '已落地' }
export const threadStages = { sleeping: '休眠', seeded: '首次埋设', activated: '推进', complicated: '复杂化', converging: '汇流', paidOff: '回收', aftershock: '余波' }
export const threadProminence = { foreground: '前景／主线', midground: '中景', background: '背景／暗线', dormant: '休眠' }
export const threadCategories = { plot: '故事线', mystery: '谜团', relationship: '人物关系', theme: '主题', world: '世界设定', faction: '势力', characterArc: '人物弧' }
export const secretCategories = { unclassified: '独立铺垫／待归属', mystery: '谜团', offstage: '暗线', foreshadow: '伏笔（旧分类）' }
export const truthStatuses = { authorUnknown: '尚未决定', authorDraft: '作者草案', authorConfirmed: '作者已确定', deliberatelyAmbiguous: '刻意留白' }

export type DevelopmentNode = {
  key: string
  lineId: string
  source: 'thread' | 'milestone' | 'event' | 'plan'
  recordId: string
  eventId: string | null
  stage: string
  technique: string
  prominence: string
  note: string
  completion?: 'planned' | 'written'
}

const nodeKey = (...parts: string[]) => JSON.stringify(parts)

export function detachedMilestones(project: ProjectData) {
  return new Set(project.events.flatMap(event => pendingInformation(event)
    .flatMap(item => item.milestones.map(milestone => nodeKey('milestone', item.entityId, milestone.id)))))
}

export function buildForeshadowing(project: ProjectData) {
  const events = new Map(project.events.map(event => [event.id, event]))
  const order = new Map(readingOrder(project).map((event, index) => [event.id, index]))
  const entities = new Map(project.entities.map(entity => [entity.id, entity]))
  const lines = project.entities.filter(entity => entity.type === 'Thread' || entity.type === 'Secret')
  const byEvent = new Map<string, Set<string>>()
  const visibleEvents = new Map<string, Set<string>>()
  const detached = detachedMilestones(project)
  const rows = lines.map(entity => {
    const nodes: DevelopmentNode[] = []
    const add = (source: DevelopmentNode['source'], recordId: string, eventId: string | null, stage: string, technique = '', prominence = '', note = '') => {
      nodes.push({ key: nodeKey(source, entity.id, recordId), lineId: entity.id, source, recordId, eventId, stage, technique, prominence, note })
      if (!eventId || !events.has(eventId)) return
      const memberships = byEvent.get(eventId) ?? new Set<string>()
      memberships.add(entity.id)
      byEvent.set(eventId, memberships)
    }
    if (entity.type === 'Thread') {
      for (const event of project.events) {
        const ref = event.threads.find(ref => ref.threadId === entity.id)
        if (ref) add('thread', event.id, event.id, ref.lifecycleStage, ref.technique, ref.prominence, ref.note)
      }
    } else {
      const milestones = entity.informationMilestones ?? []
      const milestoneEvents = new Set(milestones.map(item => item.eventId))
      for (const item of milestones) {
        if (detached.has(nodeKey('milestone', entity.id, item.id))) {
          add('event', item.id, null, '待重新归属', item.technique, '', item.summary)
          continue
        }
        add('milestone', item.id, item.eventId, item.stage, item.technique, '', item.summary)
        nodes[nodes.length - 1].completion = item.completion
      }
      for (const event of project.events) {
        const stage = secretStageAtEvent(event, entity)
        if (stage && !milestoneEvents.has(event.id)) add('event', event.id, event.id, stage)
      }
    }
    const category = entity.type === 'Thread' ? entity.threadType ?? 'plot' : informationKind(entity)
    const explicit = entity.firstAppearanceEventId
    if (explicit && !nodes.some(node => node.eventId === explicit)) add('event', explicit, explicit, 'introduced')
    const rank = (id: string | null) => id ? order.get(id) ?? Infinity : Infinity
    const sorted = nodes.sort((a, b) => rank(a.eventId) - rank(b.eventId) || a.key.localeCompare(b.key))
    const plantings = sorted.filter(node => node.eventId && events.has(node.eventId) && node.completion !== 'planned' &&
      (isPlanting(node) || events.get(node.eventId)?.hidesSecretIds.includes(entity.id)))
    const appearance = explicit && events.has(explicit) ? explicit : plantings[0]?.eventId ?? null
    const anchored = new Set(nodes.flatMap(node => node.eventId && events.has(node.eventId) ? [node.eventId] : []))
    visibleEvents.set(entity.id, anchored)
    return { entity, category, nodes, appearance, plantings }
  })

  const echoes = narrativeEvidence(project).relations.filter(relation => echoKind(relation) === 'setupPayoff')
  const graphEchoes = project.edges.filter(edge => edge.relationType === 'setup' || edge.relationType === 'payoff')
  const result = rows.map(row => {
    const { entity, nodes } = row
    const anchored = visibleEvents.get(entity.id)!
    const relatedIds = new Set([...(entity.relatedSettingIds ?? []),
      ...project.entities.filter(other => other.relatedSettingIds?.includes(entity.id)).map(other => other.id)])
    const attachedSecretIds = new Set(entity.type === 'Secret' ? [entity.id] : [])
    const explicitMeetings = new Map<string, Set<string>>()
    for (const edge of project.edges) {
      const other = edge.sourceId === entity.id ? edge.targetId : edge.targetId === entity.id ? edge.sourceId : ''
      if (!other) continue
      relatedIds.add(other)
      if (entities.get(other)?.type === 'Secret') attachedSecretIds.add(other)
      if (!['Thread', 'Secret'].includes(entities.get(other)?.type ?? '')) continue
      const at = edge.validFromEventId
      if (edge.confidence === 'confirmed' && at && events.has(at)) {
        const meeting = explicitMeetings.get(at) ?? new Set<string>()
        meeting.add(other)
        explicitMeetings.set(at, meeting)
      }
    }
    for (const id of relatedIds) if (entities.get(id)?.type === 'Secret') attachedSecretIds.add(id)
    const linkedPayoffs = new Map<string, Set<string>>()
    const addPayoff = (from: string, to: string) => {
      if (!events.has(from) || !events.has(to) || from === to) return
      const setup = linkedPayoffs.get(to) ?? new Set<string>()
      setup.add(from)
      linkedPayoffs.set(to, setup)
    }
    for (const relation of echoes) {
      const owner = relation.routeId?.slice(relation.routeId.indexOf(':') + 1)
      const belongs = owner ? owner === entity.id : anchored.has(relation.from) && anchored.has(relation.to)
      if (relation.status === 'confirmed' && belongs) addPayoff(relation.from, relation.to)
    }
    for (const edge of graphEchoes) if (edge.confidence === 'confirmed' && anchored.has(edge.sourceId) && anchored.has(edge.targetId)) addPayoff(edge.sourceId, edge.targetId)

    const threadPlan = entity.type === 'Thread' && entity.plannedPayoffEventId && events.has(entity.plannedPayoffEventId) ? entity.plannedPayoffEventId : null
    const plannedIds = [...new Set([threadPlan, ...nodes.filter(node => node.completion === 'planned' && isPayoff(node)).map(node => node.eventId)]
      .filter((id): id is string => !!id && events.has(id)))]
    const planned = plannedIds[0] ?? null
    const missingRefs = [...new Set([entity.firstAppearanceEventId, entity.plannedPayoffEventId, ...nodes.map(node => node.eventId)]
      .filter((id): id is string => !!id && !events.has(id)))]
    const payoffIds = new Set([...linkedPayoffs.keys(), ...nodes.filter(isPayoff).flatMap(node => node.eventId && events.has(node.eventId) ? [node.eventId] : [])])
    for (const id of plannedIds) payoffIds.add(id)
    for (const event of project.events) {
      for (const from of event.setupFrom) if (anchored.has(from) && (anchored.has(event.id) || payoffIds.has(event.id))) addPayoff(from, event.id)
      for (const to of event.payoffTo) if (anchored.has(event.id) && (anchored.has(to) || payoffIds.has(to))) addPayoff(event.id, to)
    }
    for (const id of linkedPayoffs.keys()) payoffIds.add(id)
    const completed = nodes.some(node => node.eventId && events.has(node.eventId) && node.completion !== 'planned' && (node.stage === 'paidOff' || node.stage === 'resolved'))
    const partial = nodes.some(node => node.eventId && events.has(node.eventId) && node.completion !== 'planned' && isPayoff(node))
    const checkIds = new Set([...anchored, ...payoffIds, ...explicitMeetings.keys(), ...[...linkedPayoffs.values()].flatMap(setup => [...setup])])
    const intersections = new Map<string, string[]>()
    for (const id of checkIds) {
      const event = events.get(id)!
      for (const ref of [...event.participants, ...event.factions]) relatedIds.add(ref.entityId)
      for (const change of event.knowledgeChanges) if (attachedSecretIds.has(change.secretId) && entities.get(change.subjectId)?.type === 'Character') relatedIds.add(change.subjectId)
      const others = [...new Set([...(byEvent.get(id) ?? []), ...(explicitMeetings.get(id) ?? [])])].filter(other => other !== entity.id)
      if (others.length) intersections.set(id, others)
    }
    const eventIds = [...checkIds].sort((a, b) => (order.get(a) ?? Infinity) - (order.get(b) ?? Infinity))
    const chain = [...nodes]
    for (const id of eventIds) if (!anchored.has(id)) chain.push({
      key: nodeKey('reference', entity.id, id), lineId: entity.id, source: 'plan', recordId: id, eventId: id,
      stage: id === planned ? '计划回收' : payoffIds.has(id) ? '已有回收呼应' : linkedPayoffs.size && [...linkedPayoffs.values()].some(ids => ids.has(id)) ? '已有回收铺垫' : '关系交汇',
      technique: '', prominence: '', note: '',
    })
    chain.sort((a, b) => (order.get(a.eventId ?? '') ?? Infinity) - (order.get(b.eventId ?? '') ?? Infinity))
    const prior = (before: string | null, after: string) => before && order.has(before) && order.has(after) && order.get(before)! < order.get(after)!
    const unprepared = [...payoffIds].filter(id => !prior(row.appearance, id) &&
      !row.plantings.some(node => prior(node.eventId, id)) &&
      ![...(linkedPayoffs.get(id) ?? [])].some(from => prior(from, id)))
    const developed = nodes.some(node => node.eventId && events.has(node.eventId) &&
      (['activated', 'complicated', 'converging', 'progressed', 'developing'].includes(node.stage) ||
        ['clue', 'reinforce', 'misdirect', 'turn', 'converge'].includes(node.technique)))
    return {
      ...row, nodes: chain, planned, plannedIds, eventIds, payoffIds: [...payoffIds], completed, partial,
      developed, unprepared, missingRefs, intersections, attachedSecretIds,
      characterIds: [...relatedIds].filter(id => entities.get(id)?.type === 'Character'),
      factionIds: [...relatedIds].filter(id => entities.get(id)?.type === 'Faction'),
      relatedLineIds: [...relatedIds].filter(id => id !== entity.id && ['Thread', 'Secret'].includes(entities.get(id)?.type ?? '')),
      volumeIds: new Set(eventIds.map(id => events.get(id)?.volumeId ?? '')),
    }
  })
  return { rows: result, events, entities }
}

export type ForeshadowingRow = ReturnType<typeof buildForeshadowing>['rows'][number]

function isPlanting(node: DevelopmentNode) {
  return ['seeded', 'introduced'].includes(node.stage) || node.technique === 'foreshadow'
}

function isPayoff(node: DevelopmentNode) {
  return ['paidOff', 'resolved'].includes(node.stage) || node.technique === 'payoff'
}

export function progressLabel(row: ForeshadowingRow) {
  if (row.completed) return '已回收／收束'
  if (row.partial) return '部分回收'
  if (row.payoffIds.length) return '已安排回收'
  return '未安排回收'
}

export function sameEventChanges(event: StoryEvent, secretIds: Set<string>) {
  return event.knowledgeChanges.filter(change => secretIds.has(change.secretId))
}
