import {changeEntityIds} from './event-marks.ts'
import {readerEvent} from './information-model.ts'
import type { Entity, ProjectData, StoryEvent } from './types.ts'
import { readingOrder,narrativeEvidence,isMacro,eventEvidence,presenceFor } from './narrative.ts'
import { basicReaderTitle, isSeedEvent, isRevealEvent, readerSummary, isAbilityChange, isArtifactTransfer } from './story-symbols.ts'

export type Perspective = 'author' | 'reader' | 'reread' | 'character'
export type LineKind = 'plot' | 'character' | 'faction' | 'mystery'
export const lineLabels: Record<LineKind, string> = { plot: '故事线', character: '人物线', faction: '势力线', mystery: '谜团／伏笔／暗线' }
export const labels: Record<string, string> = {
  Lore: '背景专题', Character: '人物', Faction: '势力与组织', Location: '地点', WorldRule: '世界规则', AppConstraint: '软件约束', Ability: '能力', Artifact: '器物', Secret: '谜团与真相', Thread: '叙事线索',
  confirmed: '已确认', draft: '草案', speculative: '推测', conflict: '待定', deprecated: '已弃用', candidate: '候选', rejected: '暂不采用',
  moment: '瞬间', scene: '场景', sequence: '场景组', arc: '阶段故事', volume: '整卷',
  written: '已写', unwritten: '未写', note: '笔记', fragment: '片段', revised: '已修订', fixed: '已定位', movable: '可调整', unplaced: '未归位',
  low: '低', medium: '中', high: '高', minor: '轻', major: '强', climax: '高潮',
  plot: '故事线', characterArc: '人物线', faction: '势力线', relationship: '人物关系', mystery: '谜团线', world: '历史与设定', theme: '主题',
  foreground: '前景', midground: '中景', background: '背景', dormant: '休眠', sleeping: '休眠', seeded: '埋下', activated: '启动', complicated: '复杂化', converging: '汇流', paidOff: '回收', aftershock: '余波',
  authorUnknown: '作者尚未确定', authorConfirmed: '作者已确定', authorDraft: '作者草案', deliberatelyAmbiguous: '刻意留白',
  unknown: '尚不知情', suspects: '怀疑', misunderstands: '误解', knowsPartially: '知道一部分', knowsConfirmed: '明确知道',
  actor: '行动者', instigator: '发起者', target: '目标', victim: '受害者', observer: '观察者', helper: '协助者', opponent: '对手', beneficiary: '受益者', mentioned: '仅被提及', memory: '记忆／幻象', remains: '遗骸', unspecified: '角色待确认', pov: '视角人物',
  memberOf: '属于', leaderOf: '领导', enemyOf: '敌对', alliedWith: '结盟', siblingOf: '手足', parentOf: '亲子', teacherOf: '教授', studentOf: '师从', trusts: '信任', betrayed: '背叛', protects: '保护', controls: '控制', holds: '持有', locatedIn: '位于', dependsOn: '依赖', causedBy: '由此引发', knows: '知晓', uses: '使用', setup: '铺垫', payoff: '回收',
}
export const cn = (value: string) => labels[value] ?? value
function readerOrdered(project:ProjectData){return narrativeEvidence(project).appliedPackages.length?readingOrder(project).filter(e=>!isMacro(e)):orderedEvents(project)}
export function orderedEvents(project: ProjectData) {
  return [...project.events].sort((a, b) => {
    const ai = project.volumes.findIndex(v => v.id === a.volumeId), bi = project.volumes.findIndex(v => v.id === b.volumeId)
    return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi) || (a.orderInVolume ?? a.timelinePosition) - (b.orderInVolume ?? b.timelinePosition) || a.id.localeCompare(b.id)
  })
}
export function eventsThrough(project: ProjectData, cursorId: string) {
  const ordered = readerOrdered(project).filter(e => e.volumeId && e.placementStatus !== 'unplaced' && e.existenceStatus !== 'rejected'), index = ordered.findIndex(e => e.id === cursorId)
  return index < 0 ? [] : ordered.slice(0, index + 1)
}
export function defaultReaderCursor(project: ProjectData) {
  const events = readerOrdered(project).filter(e => readerEvent(e) && e.volumeId && e.placementStatus !== 'unplaced' && e.existenceStatus !== 'rejected')
  return events.filter(e => e.volumeId === events[0]?.volumeId).at(-1)?.id ?? ''
}
export function needsBasicReaderView(project: ProjectData, cursorId: string) {
  const events = eventsThrough(project, cursorId).filter(readerEvent)
  // Conservative coverage indicator: missing visible summaries or relevant reader changes keep the notice on.
  return !events.length || events.some(e => !readerSummary(e) || !e.knowledgeChanges.some(k => k.subjectId === 'READER'))
}
export function subjectEventsThrough(project:ProjectData,cursorId:string,subjectId:string){
 const prefix=eventsThrough(project,cursorId)
 if(subjectId==='READER')return prefix.filter(readerEvent)
 if(subjectId==='AUTHOR')return prefix
 const cursor=project.events.find(e=>e.id===cursorId);if(!cursor)return []
 const vi=project.volumes.findIndex(v=>v.id===cursor.volumeId)
 const past=(e:StoryEvent)=>{const i=project.volumes.findIndex(v=>v.id===e.volumeId);return i>=0&&(i<vi||i===vi&&((eventEvidence(e)?.stageOrder??99)<(eventEvidence(cursor)?.stageOrder??99)||(eventEvidence(e)?.stageOrder??99)===(eventEvidence(cursor)?.stageOrder??99)&&e.timelinePosition<=cursor.timelinePosition))}
 const ids=new Set(prefix.filter(e=>readerEvent(e)||past(e)).map(e=>e.id))
 const result=readerOrdered(project).filter(e=>ids.has(e.id)||e.narrativeExposure==='offstage'&&e.existenceStatus!=='rejected'&&e.placementStatus!=='unplaced'&&past(e))
 return result.some(e=>!readerEvent(e))?result.sort((a,b)=>project.volumes.findIndex(v=>v.id===a.volumeId)-project.volumes.findIndex(v=>v.id===b.volumeId)||(eventEvidence(a)?.stageOrder??99)-(eventEvidence(b)?.stageOrder??99)||a.timelinePosition-b.timelinePosition):result
}
export function knowledgeAt(project: ProjectData, cursorId: string, subjectId: string) {
  const known = new Map<string, { state: string; evidence: string; eventId: string }>()
  for (const event of subjectEventsThrough(project, cursorId,subjectId)) for (const change of event.knowledgeChanges) {
    if(subjectId==='READER'&&!readerEvent(event))continue
    if (change.subjectId === subjectId) known.set(change.secretId, { state: change.after, evidence: change.evidence, eventId: event.id })
  }
  return known
}
export function characterExperience(event: StoryEvent, id: string): string | null {
  if(eventEvidence(event)){
    const mode=presenceFor(event).find(p=>p.entityId===id)?.mode
    if(mode==='physical')return '亲历'
    if(mode==='experience')return '记忆／幻象'
    if(mode==='remote')return '远程获知'
    return event.knowledgeChanges.some(k=>k.subjectId===id&&k.after!=='unknown')?'听闻／获知':null
  }
  const ref = event.participants.find(p => p.entityId === id)
  if (ref && !['mentioned', 'remains', 'unspecified'].includes(ref.role)) return ref.role === 'memory' ? '记忆／幻象' : '亲历'
  const changes = event.knowledgeChanges.filter(c => c.subjectId === id)
  if (changes.some(c => c.after === 'misunderstands')) return '误解'
  if (changes.some(c => c.after === 'suspects')) return '推断'
  return changes.some(c=>c.after!=='unknown') ? '听闻／获知' : null
}
/** Display-only projection: the source object and hidden author fields never reach reader cards. */
export function visibleEvents(project: ProjectData, perspective: Perspective, cursorId: string, characterId: string): StoryEvent[] {
  if (perspective === 'author') return project.events
  const upto = subjectEventsThrough(project, cursorId,perspective==='character'?characterId:'READER')
  return upto.filter(e => perspective !== 'character' || characterExperience(e, characterId)).map((event, index) => ({
    id: event.id, volumeId: event.volumeId, timelinePosition: event.timelinePosition, orderInVolume: event.orderInVolume,
    positions: event.positions, granularity: event.granularity, existenceStatus: event.existenceStatus, placementStatus: event.placementStatus, writingStatus: event.writingStatus, detailStability: event.detailStability,
    intensity: 'minor', timeLabel: null,
    title: perspective === 'character' ? `${characterExperience(event, characterId)} · ${['亲历','记忆／幻象'].includes(characterExperience(event,characterId)??'') ? event.observableOutcome || '此处尚未记录可见结果' : event.knowledgeChanges.filter(k=>k.subjectId===characterId).map(k=>k.evidence).filter(Boolean).join('；') || '尚未记录获知依据'}` : basicReaderTitle(event, index),
    observableOutcome: perspective === 'character' ? (['亲历','记忆／幻象'].includes(characterExperience(event,characterId)??'') ? event.observableOutcome : null) : readerSummary(event) || null,
    authorTruth: null, notes: [], sourceRefs: [], tags: perspective === 'character' ? [] : [isSeedEvent(event) ? 'seed' : '', isRevealEvent(event) ? 'reveal' : ''].filter(Boolean), publicInterpretations: [], changesSummary: [], unresolvedQuestions: [], stateChanges: [], structuralRoles: [], dramaticFunctions: [], parentEventId: null, childEventIds: [],
    setupFrom: [], payoffTo: [], revealsSecretIds: [], hidesSecretIds: [],
    knowledgeChanges: event.knowledgeChanges.filter(c => c.subjectId === (perspective === 'character' ? characterId : 'READER')).map(c=>({...c, sourceRefs: []})),
    participants: perspective === 'character' ? event.participants.filter(p => p.entityId === characterId).map(p => ({ entityId: p.entityId, role: p.role, significance: p.significance })) : [],
    factions: [], locations: [], rulesUsed: [], abilitiesUsed: [], artifactsUsed: [], threads: [], povEntityIds: [],
  }))
}
export interface Route { id: string; label: string; kind: LineKind | 'relationship' | 'artifact'; eventIds: string[]; color: string; dashed: boolean }
export function fixedColor(id: string) { let h = 0; for (const char of id) h = (h * 31 + char.charCodeAt(0)) | 0; return ['#b47d39','#428cad','#b96970','#5d977d','#9279b3','#8d8862'][Math.abs(h) % 6] }
const classified = (entity: Entity, kind: string) => entity.type === 'Thread' && (entity.threadType === kind || entity.secondaryTypes?.includes(kind as never))
export function buildRoutes(project: ProjectData, kinds: (LineKind | 'relationship')[], perspective: Perspective, cursorId: string, characterId: string, artifactId = ''): Route[] {
  const ordered = orderedEvents(project)
  if (perspective !== 'author') {
    // Only explicit knowledge records can create information links. No title-based inference.
    const subject = perspective === 'character' ? characterId : 'READER'
    const through = subjectEventsThrough(project, cursorId,subject), known = knowledgeAt(project, cursorId, subject)
    return [...known.entries()].filter(([, k]) => k.state !== 'unknown').map(([secretId, state], index) => ({
      id: secretId, label: `线索 ${index + 1} · ${cn(state.state)}${perspective === 'reread' ? '（揭晓后回看）' : ''}`, kind: 'mystery', color: '#9279b3', dashed: true,
      eventIds: through.filter(e => e.knowledgeChanges.some(c => c.subjectId === subject && c.secretId === secretId && c.after !== 'unknown') || (perspective === 'reread' && state.state === 'knowsConfirmed' && e.revealsSecretIds.includes(secretId))).map(e => e.id),
    }))
  }
  const routes: Route[] = []
  const add = (id: string, label: string, kind: Route['kind'], predicate: (e: StoryEvent) => boolean) => routes.push({ id, label, kind, eventIds: ordered.filter(predicate).map(e => e.id), color: kind === 'plot' ? '#8c887e' : fixedColor(id), dashed: ['faction','relationship','mystery'].includes(kind) })
  for (const entity of project.entities) {
    if (kinds.includes('character') && entity.type === 'Character') add(entity.id, entity.name, 'character', e => e.participants.some(p => p.entityId === entity.id && !['mentioned','remains'].includes(p.role)) || e.stateChanges.some(c => c.entityId === entity.id))
    if (kinds.includes('faction') && entity.type === 'Faction') add(entity.id, entity.name, 'faction', e => e.factions.some(f => f.entityId === entity.id && (f.significance === 'primary' || ['actor','instigator','opponent','target'].includes(f.role))) || e.stateChanges.some(c => c.entityId === entity.id) || project.edges.some(edge => [edge.sourceId,edge.targetId].includes(entity.id) && [edge.validFromEventId,edge.validToEventId].includes(e.id)))
    for (const kind of ['plot','relationship','mystery','faction','character'] as const) {
      const classification = kind === 'character' ? 'characterArc' : kind
      if (kinds.includes(kind) && classified(entity, classification)) add(entity.id, entity.name, kind, e => e.threads.some(t => t.threadId === entity.id))
    }
    if (kinds.includes('mystery') && entity.type === 'Secret') add(entity.id, entity.name, 'mystery', e => e.revealsSecretIds.includes(entity.id) || e.hidesSecretIds.includes(entity.id) || e.knowledgeChanges.some(k => k.secretId === entity.id))
  }
  if (kinds.includes('relationship')) {
    for (const edge of project.edges) {
      if (!project.entities.some(e=>e.id===edge.sourceId && e.type==='Character') || !project.entities.some(e=>e.id===edge.targetId && e.type==='Character')) continue
      const ids = [edge.validFromEventId,edge.validToEventId].filter(Boolean)
      add(`relationship-${edge.id}`, `${project.entities.find(e=>e.id===edge.sourceId)?.name}—${project.entities.find(e=>e.id===edge.targetId)?.name} · ${cn(edge.relationType)}`, 'relationship', e=>ids.includes(e.id))
    }
    for (const person of project.entities.filter(e=>e.type==='Character')) add(`relationship-state-${person.id}`, `${person.name} · 关系变化`, 'relationship', e=>e.stateChanges.some(c=>c.entityId===person.id && /relation|allies|enemies|关系|盟友|敌人/i.test(c.fieldPath)))
  }
  if (artifactId) add(artifactId, project.entities.find(e => e.id === artifactId)?.name ?? '器物去向', 'artifact', e => e.artifactsUsed.some(a => a.entityId === artifactId) || e.stateChanges.some(s => s.entityId === artifactId) || project.entities.find(a => a.id === artifactId)?.holderHistory?.some(h => [h.fromEventId,h.toEventId].includes(e.id)) === true)
  return routes
}
function entityReferencesEvent(entity:Entity,eventId:string){return (entity.importantEventIds??[]).includes(eventId)||(entity.informationMilestones??[]).some(item=>item.eventId===eventId)||entity.firstAppearanceEventId===eventId||entity.onstageFromEventId===eventId||(entity.stages??[]).some(stage=>stage.validFromEventId===eventId||stage.validToEventId===eventId)||(entity.holderHistory??[]).some(item=>item.fromEventId===eventId||item.toEventId===eventId)}
export function relatedIds(event: StoryEvent,project?:ProjectData): string[] {
  const explicit=project?.entities.filter(entity=>entityReferencesEvent(entity,event.id)).map(entity=>entity.id)??[]
  return [...new Set([...event.participants, ...event.factions, ...event.locations, ...event.rulesUsed, ...event.abilitiesUsed, ...event.artifactsUsed].map(r => r.entityId).concat(event.stateChanges.flatMap(changeEntityIds),event.threads.map(t=>t.threadId),event.revealsSecretIds,event.hidesSecretIds,event.knowledgeChanges.map(k=>k.secretId),explicit))]
}
export function linkedEvents(project: ProjectData, entityId: string) {
  const entity=project.entities.find(item=>item.id===entityId)
  return orderedEvents(project).filter(e => relatedIds(e).includes(entityId) || !!entity&&entityReferencesEvent(entity,e.id) || project.edges.some(edge => (edge.sourceId === entityId && edge.targetId === e.id) || (edge.targetId === entityId && edge.sourceId === e.id)))
}
export const settingVerbs = ['提供条件','造成限制','引发冲突','提供线索','改变局势','暴露真相','使能力成长','使器物转移'] as const
export function relationVerbs(project: ProjectData, event: StoryEvent, entity: Entity): string[] {
  // Unknown causal roles remain unlabelled instead of being invented from names/descriptions.
  const verbs = project.edges.filter(edge => [edge.sourceId, edge.targetId].includes(entity.id) && [edge.sourceId, edge.targetId].includes(event.id))
    .flatMap(edge => settingVerbs.filter(verb => edge.label.includes(verb)))
  const refs = [...event.rulesUsed,...event.locations,...event.factions,...event.participants,...event.artifactsUsed,...event.abilitiesUsed].filter(r=>r.entityId===entity.id)
  for (const ref of refs) {
    if (/constraint|limit|restriction|限[制定]/i.test(ref.role)) verbs.push('造成限制')
    else if (/conflict|冲突/i.test(ref.role)) verbs.push('引发冲突')
    else if (/clue|线索/i.test(ref.role)) verbs.push('提供线索')
    else if (/growth|成长/i.test(ref.role)) verbs.push('使能力成长')
    else if (/transfer|转移/i.test(ref.role)) verbs.push('使器物转移')
    else if (/condition|条件/i.test(ref.role) || event.rulesUsed.includes(ref) || event.locations.includes(ref)) verbs.push('提供条件')
  }
  if (event.knowledgeChanges.some(k=>k.secretId===entity.id&&k.after!=='unknown')) verbs.push('提供线索')
  if (event.revealsSecretIds.includes(entity.id)) verbs.push('暴露真相')
  for (const s of event.stateChanges.filter(s=>s.entityId===entity.id)) {
    if (isArtifactTransfer(s,project)) verbs.push('使器物转移')
    else if (isAbilityChange(s,project) && typeof s.before==='number' && typeof s.after==='number' && s.after>s.before) verbs.push('使能力成长')
    else verbs.push('改变局势')
  }
  if (entity.type==='Artifact' && entity.holderHistory?.some(h=>[h.fromEventId,h.toEventId].includes(event.id))) verbs.push('使器物转移')
  if (event.threads.some(t=>t.threadId===entity.id&&t.lifecycleStage==='seeded')) verbs.push('提供线索')
  return [...new Set(verbs)]
}
