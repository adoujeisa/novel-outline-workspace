import { eventEvidence, narrativeEvidence, withNarrativeEvidence, isMacro, presenceFor, withEventEvidence, type PresenceMode } from './narrative.ts'
import type { Entity, ParticipantRole, ProjectData, Prominence, Significance, ThreadLifecycleStage, StoryEvent } from './types.ts'
import {detachSecretInformation} from './pending-information.ts'

export type SecretEventStage = 'seeded' | 'developing' | 'revealed'
export type EventLineChange =
  | { kind: 'character'; enabled: boolean; role?: ParticipantRole; significance?: Significance; presence?: PresenceMode }
  | { kind: 'faction'; enabled: boolean; role?: string; significance?: Significance }
  | { kind: 'thread'; enabled: boolean; prominence?: Prominence; lifecycleStage?: ThreadLifecycleStage }
  | { kind: 'secret'; stage: SecretEventStage | null }

export const factionActionRoles = ['actor', 'instigator', 'opponent', 'target', 'helper', 'mentioned'] as const

const unique = (items: string[]) => [...new Set(items)]

/** Shared by the map, pickers and both membership editing directions. */
export function lineKind(entity:Entity){
 return entity.type==='Character'?'character':entity.type==='Faction'?'faction':entity.type==='Secret'?'secret':entity.type==='Thread'&&(entity.threadType??'plot')==='plot'?'plot':null
}
export function membershipChange(entity:Entity,enabled:boolean):EventLineChange {
 if(entity.type==='Character')return {kind:'character',enabled}
 if(entity.type==='Faction')return {kind:'faction',enabled}
 if(entity.type==='Thread')return {kind:'thread',enabled}
 if(entity.type==='Secret')return {kind:'secret',stage:enabled?'seeded':null}
 throw Error('这项设定不是线路。')
}
function removeLineConnections(project:ProjectData,eventId:string,routeId:string){
 const before=narrativeEvidence(project).relations,relations=before.filter(r=>r.routeId!==routeId||r.from!==eventId&&r.to!==eventId)
 if(relations.length!==before.length)project.legacyData=withNarrativeEvidence(project,{relations})
}
/** Full event editors use the same membership cleanup as the route editor. */
export function applyEventPatch(project:ProjectData,eventId:string,patch:Partial<StoryEvent>){
 const index=project.events.findIndex(e=>e.id===eventId);if(index<0)return
 const before=project.events[index],after={...before,...structuredClone(patch)};project.events[index]=after
 if(!['participants','factions','threads','hidesSecretIds','revealsSecretIds','knowledgeChanges'].some(key=>key in patch))return
 for(const entity of project.entities){const kind=lineKind(entity);if(kind&&eventBelongsToLine(before,entity)&&!eventBelongsToLine(after,entity))removeLineConnections(project,eventId,kind+':'+entity.id)}
}

export function secretStageAtEvent(event: ProjectData['events'][number], secret: Entity): SecretEventStage | null {
  if (event.revealsSecretIds.includes(secret.id)) return 'revealed'
  if (event.hidesSecretIds.includes(secret.id)) return 'seeded'
  if ((secret.importantEventIds ?? []).includes(event.id) || (secret.informationMilestones??[]).some(item=>item.eventId===event.id) || event.knowledgeChanges.some((item) => item.secretId === secret.id)) return 'developing'
  return null
}

export function eventBelongsToLine(event: ProjectData['events'][number], entity: Entity): boolean {
  if (entity.type === 'Character') return event.participants.some((item) => item.entityId === entity.id)
  if (entity.type === 'Faction') return event.factions.some((item) => item.entityId === entity.id)
  if (entity.type === 'Thread') return event.threads.some((item) => item.threadId === entity.id)
  if (entity.type === 'Secret') return secretStageAtEvent(event, entity) !== null
  return false
}

export function applyEventLineMembership(project: ProjectData, eventId: string, entityId: string, change: EventLineChange): void {
  const event = project.events.find((item) => item.id === eventId)
  const entity = project.entities.find((item) => item.id === entityId)
  if (!event || !entity) return
  const expected={character:'Character',faction:'Faction',thread:'Thread',secret:'Secret'}[change.kind]
  if(entity.type!==expected)throw Error('线路类型与设定不一致，请重新选择。')
  if(change.kind==='secret'&&!change.stage)detachSecretInformation(project,event,entity)
  if(('enabled' in change&&!change.enabled)||(change.kind==='secret'&&!change.stage)){
    const prefix={character:'character',faction:'faction',thread:'plot',secret:'secret'}[change.kind],routeId=prefix+':'+entityId
    removeLineConnections(project,eventId,routeId)
  }

  if (change.kind === 'character' && entity.type === 'Character') {
    if (!change.enabled) {
      event.participants = event.participants.filter((item) => item.entityId !== entityId)
      const meta = eventEvidence(event)
      const presence = presenceFor(event).filter((item) => item.entityId !== entityId)
      const physical = presence.filter((item) => item.mode === 'physical').map((item) => item.entityId)
      event.legacyData = withEventEvidence(event, {
        presence,
        coPresent: !isMacro(event) && physical.length >= 2 ? [physical] : [],
        deathOf: (meta?.deathOf ?? []).filter((id) => id !== entityId),
      })
      return
    }
    const existing = event.participants.find((item) => item.entityId === entityId)
    if (existing) {
      existing.role = change.role ?? existing.role
      existing.significance = change.significance ?? existing.significance
    } else event.participants.push({ entityId, role: change.role ?? 'actor', significance: change.significance ?? 'secondary' })
    const previousPresence=presenceFor(event)
    const presence = previousPresence.filter((item) => item.entityId !== entityId)
    presence.push({ entityId, mode: change.presence ?? previousPresence.find(item=>item.entityId===entityId)?.mode ?? 'physical' })
    const physical = presence.filter((item) => item.mode === 'physical').map((item) => item.entityId)
    event.legacyData = withEventEvidence(event, { presence, coPresent: !isMacro(event) && physical.length >= 2 ? [physical] : [] })
    return
  }

  if (change.kind === 'faction' && entity.type === 'Faction') {
    if (!change.enabled) {
      event.factions = event.factions.filter((item) => item.entityId !== entityId)
      return
    }
    const existing = event.factions.find((item) => item.entityId === entityId)
    if (existing) {
      existing.role = change.role ?? existing.role
      existing.significance = change.significance ?? existing.significance
    } else event.factions.push({ entityId, role: change.role ?? 'actor', significance: change.significance ?? 'primary' })
    return
  }

  if (change.kind === 'thread' && entity.type === 'Thread') {
    if (!change.enabled) {
      event.threads = event.threads.filter((item) => item.threadId !== entityId)
      return
    }
    const existing = event.threads.find((item) => item.threadId === entityId)
    if (existing) {
      existing.prominence = change.prominence ?? existing.prominence
      existing.lifecycleStage = change.lifecycleStage ?? existing.lifecycleStage
    } else event.threads.push({ threadId: entityId, prominence: change.prominence ?? 'foreground', lifecycleStage: change.lifecycleStage ?? 'activated' })
    return
  }

  if (change.kind === 'secret' && entity.type === 'Secret') {
    event.hidesSecretIds = event.hidesSecretIds.filter((id) => id !== entityId)
    event.revealsSecretIds = event.revealsSecretIds.filter((id) => id !== entityId)
    entity.importantEventIds = (entity.importantEventIds ?? []).filter((id) => id !== eventId)
    if (!change.stage) {
      event.knowledgeChanges=event.knowledgeChanges.filter(item=>item.secretId!==entityId)
      return
    }
    entity.importantEventIds = unique([...(entity.importantEventIds ?? []), eventId])
    if (change.stage === 'seeded') event.hidesSecretIds = unique([...event.hidesSecretIds, entityId])
    if (change.stage === 'revealed') event.revealsSecretIds = unique([...event.revealsSecretIds, entityId])
  }
}
