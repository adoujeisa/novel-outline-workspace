import { isTemporalProject } from './schema-v2.ts'
import type { ProjectData } from './types.ts'
import {narrativeEvidence,withNarrativeEvidence,envelope,NARRATIVE_KEY} from './narrative.ts'
import {mergePlanningBoard} from './planning-board.ts'

/** Explicit v2 import only: existing records win as whole records. No repair or migration. */
export function mergeAuthorProject(current: ProjectData, incoming: unknown): ProjectData {
  if (!isTemporalProject(incoming)) throw new Error('仅接受当前数据版本；不会自动迁移。')
  if (current.id !== incoming.id) throw new Error('这不是当前项目的备份，已取消合并。')
  const result = structuredClone(current)
  const merge = <T extends {id:string}>(local:T[], other:T[]) => { const ids=new Set(local.map(i=>i.id)); return [...local,...structuredClone(other.filter(i=>!ids.has(i.id)))]; }
  result.entities=merge(result.entities,incoming.entities); result.events=merge(result.events,incoming.events)
  result.edges=merge(result.edges,incoming.edges); result.conflicts=merge(result.conflicts,incoming.conflicts)
  result.volumes=merge(result.volumes,incoming.volumes); result.volumeBoundaries=merge(result.volumeBoundaries,incoming.volumeBoundaries)
  result.savedViews=merge(result.savedViews,incoming.savedViews)
  if(incoming.foreshadowBoard!==undefined)result.foreshadowBoard=mergePlanningBoard(result.foreshadowBoard,incoming.foreshadowBoard)
  if(envelope(incoming.legacyData)[NARRATIVE_KEY]){
    const a=narrativeEvidence(result),b=narrativeEvidence(incoming),ids=new Set(result.events.map(e=>e.id))
    result.legacyData=withNarrativeEvidence(result,{relations:merge(a.relations,b.relations).filter(r=>ids.has(r.from)&&ids.has(r.to)),importedIdeas:merge(a.importedIdeas??[],b.importedIdeas??[]),appliedPackages:[...new Set([...a.appliedPackages,...b.appliedPackages])],mergeReport:a.mergeReport??b.mergeReport})
  }
  return result
}
