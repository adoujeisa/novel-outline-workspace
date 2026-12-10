import type { ProjectData } from './types.ts'
import {eventEvidence,narrativeEvidence,withEventEvidence,withNarrativeEvidence} from './narrative.ts'
import {detachSettingReferences} from './setting-dossiers.ts'

/** Mutates a cloned draft. Zustand keeps the untouched project in undo history. */
export function deleteEventCascade(draft: ProjectData, id: string, visibleSegments:Array<{from:string;to:string;routeId:string}>=[]): void {
  deleteEventsCascade(draft,[id],visibleSegments)
}

/** Remove references to a deleted setting, but keep the remaining authored records. */
export function deleteEntityCascade(draft:ProjectData,id:string):void {
  const deletedName=draft.entities.find(entity=>entity.id===id)?.name??id
  detachSettingReferences(draft,id)
  const meta=narrativeEvidence(draft)
  const relations=meta.relations.filter(r=>!r.routeId?.endsWith(':'+id)).map(relation=>{
    const cells=relation.timelineCells
    if(!cells||cells.fromLineId!==id&&cells.toLineId!==id)return relation
    return {...relation,timelineCells:{fromLineId:cells.fromLineId===id?undefined:cells.fromLineId,toLineId:cells.toLineId===id?undefined:cells.toLineId}}
  })
  draft.legacyData=withNarrativeEvidence(draft,{relations,routeBreaks:meta.routeBreaks?.filter(r=>!r.routeId.endsWith(':'+id))})
  draft.entities=draft.entities.filter(item=>item.id!==id)
  draft.edges=draft.edges.filter(edge=>edge.sourceId!==id&&edge.targetId!==id)
  for(const event of draft.events){
    event.povEntityIds=event.povEntityIds.filter(item=>item!==id);event.participants=event.participants.filter(item=>item.entityId!==id)
    event.factions=event.factions.filter(item=>item.entityId!==id);event.locations=event.locations.filter(item=>item.entityId!==id)
    event.rulesUsed=event.rulesUsed.filter(item=>item.entityId!==id);event.abilitiesUsed=event.abilitiesUsed.filter(item=>item.entityId!==id);event.artifactsUsed=event.artifactsUsed.filter(item=>item.entityId!==id)
    event.threads=event.threads.filter(item=>item.threadId!==id);event.stateChanges=event.stateChanges.filter(item=>item.entityId!==id);event.knowledgeChanges=event.knowledgeChanges.filter(item=>item.secretId!==id&&item.subjectId!==id)
    for(const change of event.stateChanges)if(change.fieldPath==='holderId'&&(change.before===id||change.after===id)){const name=change.before===id?'原持有者':'获得者';change.causeSummary=[change.causeSummary,`${name}已移除：${deletedName}`].filter(Boolean).join('；');if(change.before===id)change.before=null;if(change.after===id)change.after=null}
    event.revealsSecretIds=event.revealsSecretIds.filter(item=>item!==id);event.hidesSecretIds=event.hidesSecretIds.filter(item=>item!==id)
    const evidence=eventEvidence(event)
    if(evidence&&(evidence.presence?.some(item=>item.entityId===id)||evidence.coPresent?.some(group=>group.includes(id))||evidence.deathOf?.includes(id)))event.legacyData=withEventEvidence(event,{
      ...(evidence.presence?{presence:evidence.presence.filter(item=>item.entityId!==id)}:{}),
      ...(evidence.coPresent?{coPresent:evidence.coPresent.map(group=>group.filter(item=>item!==id))}:{}),
      ...(evidence.deathOf?{deathOf:evidence.deathOf.filter(item=>item!==id)}:{}),
    })
  }
  for(const entity of draft.entities){
    if(entity.ownerIds?.includes(id))entity.ownerIds=entity.ownerIds.filter(item=>item!==id)
    if(entity.holderHistory?.some(item=>item.holderId===id||item.locationId===id))entity.holderHistory=entity.holderHistory.map(item=>({...item,holderId:item.holderId===id?null:item.holderId,locationId:item.locationId===id?null:item.locationId}))
  }
  for(const conflict of draft.conflicts)conflict.relatedEntityIds=conflict.relatedEntityIds.filter(item=>item!==id)
}

/** Delete a whole chapter in one pass, with the same reference cleanup as one node. */
export function deleteEventsCascade(draft: ProjectData, eventIds: Iterable<string>, visibleSegments:Array<{from:string;to:string;routeId:string}>=[]): void {
  const ids=new Set(eventIds)
  if(!ids.size)return
  const narrative=narrativeEvidence(draft)
  if(narrative.relations.length||narrative.routeBreaks?.length||visibleSegments.length){
    const routeBreaks=(narrative.routeBreaks??[]).filter(item=>!ids.has(item.from)&&!ids.has(item.to)),ordinary=[...narrative.relations.filter(r=>r.routeId&&(r.type==='before'||r.type==='related'&&r.mapPresentation==='association')&&!r.informationRole),...visibleSegments.filter(s=>/^(character|plot|faction|secret):/.test(s.routeId))]
    for(const id of ids)for(const before of ordinary.filter(r=>r.to===id&&!ids.has(r.from)))for(const after of ordinary.filter(r=>r.from===id&&!ids.has(r.to)&&r.routeId===before.routeId)){
      if(before.from===after.to||routeBreaks.some(b=>b.routeId===before.routeId&&b.from===before.from&&b.to===after.to))continue
      const routeId=before.routeId!;routeBreaks.push({id:'BREAK-'+crypto.randomUUID(),routeId,routeLabel:draft.entities.find(e=>routeId.endsWith(':'+e.id))?.name??'线路',from:before.from,to:after.to,createdAt:new Date().toISOString()})
    }
    draft.legacyData=withNarrativeEvidence(draft,{relations:narrative.relations.filter(r=>!ids.has(r.from)&&!ids.has(r.to)),routeBreaks})
  }
  draft.collapsedEventIds=draft.collapsedEventIds.filter(x=>!ids.has(x))
  draft.events = draft.events.filter((item) => !ids.has(item.id))
  draft.edges = draft.edges.filter((edge) => !ids.has(edge.sourceId) && !ids.has(edge.targetId)).map(edge=>({
    ...edge,
    validFromEventId:edge.validFromEventId&&ids.has(edge.validFromEventId)?null:edge.validFromEventId,
    validToEventId:edge.validToEventId&&ids.has(edge.validToEventId)?null:edge.validToEventId,
  }))
  draft.events.forEach((event) => {
    event.setupFrom = event.setupFrom.filter((item) => !ids.has(item))
    event.payoffTo = event.payoffTo.filter((item) => !ids.has(item))
    event.childEventIds = event.childEventIds.filter((item) => !ids.has(item))
    if (event.parentEventId && ids.has(event.parentEventId)) event.parentEventId = null
  })
  draft.entities.forEach((entity) => {
    if(entity.importantEventIds)entity.importantEventIds=entity.importantEventIds.filter(item=>!ids.has(item))
    if(entity.informationMilestones)entity.informationMilestones=entity.informationMilestones.map(m=>m.eventId&&ids.has(m.eventId)?{...m,eventId:null}:m)
    if(entity.onstageFromEventId&&ids.has(entity.onstageFromEventId))entity.onstageFromEventId=null
    if(entity.firstAppearanceEventId&&ids.has(entity.firstAppearanceEventId))entity.firstAppearanceEventId=null
    if(entity.plannedPayoffEventId&&ids.has(entity.plannedPayoffEventId))entity.plannedPayoffEventId=null
    if(entity.stages)entity.stages=entity.stages.map(stage=>({
      ...stage,
      validFromEventId:stage.validFromEventId&&ids.has(stage.validFromEventId)?null:stage.validFromEventId,
      validToEventId:stage.validToEventId&&ids.has(stage.validToEventId)?null:stage.validToEventId,
    }))
    if (entity.type !== 'Artifact') return
    entity.holderHistory = (entity.holderHistory ?? []).map((entry) => ({
      ...entry,
      fromEventId: entry.fromEventId && ids.has(entry.fromEventId) ? null : entry.fromEventId,
      toEventId: entry.toEventId && ids.has(entry.toEventId) ? null : entry.toEventId,
    }))
  })
  draft.conflicts.forEach(conflict=>{conflict.relatedEventIds=conflict.relatedEventIds.filter(id=>!ids.has(id))})
}
