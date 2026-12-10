import type {Entity,ProjectData} from './types.ts'
import {characterTier} from './core-characters.ts'
import {narrativeEvidence,withNarrativeEvidence} from './narrative.ts'

export const normalizeTags=(tags:string[])=>[...new Set(tags.map(tag=>tag.trim()).filter(Boolean))]
export function characterTagOptions(project:ProjectData){return normalizeTags(project.entities.filter(e=>e.type==='Character').flatMap(e=>e.tags)).sort((a,b)=>a.localeCompare(b,'zh-CN'))}
export function matchesCharacterTags(entity:Entity,tags:string[],untagged=false){return !tags.length&&!untagged||tags.some(tag=>entity.tags.includes(tag))||untagged&&!entity.tags.length}
/** Once only: preserve the author's previous choices as ordinary editable tags. */
export function migrateCharacterTags(project:ProjectData){
 if(narrativeEvidence(project).characterTagsVersion===1)return project
 return {...project,entities:project.entities.map(entity=>{
  if(entity.type!=='Character')return entity
  const {characterTier:old,...rest}=entity
  return {...rest,tags:normalizeTags([...entity.tags,...(characterTier(entity)==='core'?['重点']:[])])}
 }),legacyData:withNarrativeEvidence(project,{characterTagsVersion:1})}
}
