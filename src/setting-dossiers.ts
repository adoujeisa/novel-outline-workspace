import type {Entity,GraphEdge,ProjectData,SettingModule} from './types.ts'
import {isSettingEntity} from './setting-categories.ts'

export type AffiliationKind=NonNullable<GraphEdge['affiliationKind']>
export const affiliationLabels:Record<AffiliationKind,string>={member:'成员',leader:'负责人',former:'曾经所属',undercover:'卧底／潜入',ally:'合作关系'}
export const affiliationKind=(edge:GraphEdge):AffiliationKind=>edge.affiliationKind??(edge.validToEventId?'former':edge.relationType==='leaderOf'?'leader':edge.relationType==='alliedWith'?'ally':'member')
/** A document's optional type does not determine where the author may file it. */
export const isDossierEntity=(entity:Entity)=>isSettingEntity(entity)||entity.type==='Thread'
export const settingModuleChoices:Array<{id:SettingModule;label:string}>=[{id:'Character',label:'人物资料'},{id:'Location',label:'地点资料'},{id:'Faction',label:'组织资料'},{id:'WorldRule',label:'规则资料'},{id:'Ability',label:'能力资料'},{id:'Artifact',label:'器物资料'},{id:'Secret',label:'谜团资料'},{id:'Thread',label:'故事线资料'}]
/** Reading old documents never writes a preference or changes their classification. */
export function settingModules(entity:Entity):SettingModule[]{
 const requested=Array.isArray(entity.documentModules)?entity.documentModules:[entity.type==='AppConstraint'?'WorldRule':entity.type]
 return [...new Set(requested.filter((id):id is SettingModule=>settingModuleChoices.some(choice=>choice.id===id)))]
}
export function affiliations(project:ProjectData,entityId?:string){
 const types=new Map(project.entities.map(e=>[e.id,e.type]))
 return project.edges.filter(e=>types.get(e.sourceId)==='Character'&&types.get(e.targetId)==='Faction'&&['memberOf','leaderOf','alliedWith'].includes(e.relationType)&&(!entityId||e.sourceId===entityId||e.targetId===entityId))
}
export function canNestSetting(project:ProjectData,id:string,parentId:string|null){
 if(parentId===null)return true
 const byId=new Map(project.entities.map(e=>[e.id,e])),seen=new Set([id]);let cursor:string|null|undefined=parentId
 while(cursor){if(seen.has(cursor))return false;seen.add(cursor);const parent=byId.get(cursor);if(!parent||!isDossierEntity(parent))return false;cursor=parent.settingParentId}
 return true
}
/** Broken imported parents remain accessible at the root instead of hiding data. */
export function settingParent(project:ProjectData,entity:Entity){return entity.settingParentId&&canNestSetting(project,entity.id,entity.settingParentId)?entity.settingParentId:null}
export function settingChildren(project:ProjectData,id:string|null){return project.entities.filter(e=>isDossierEntity(e)&&settingParent(project,e)===id)}
export function relatedSettings(project:ProjectData,id:string){return project.entities.filter(e=>e.id!==id&&isDossierEntity(e)&&(project.entities.find(x=>x.id===id)?.relatedSettingIds?.includes(e.id)||e.relatedSettingIds?.includes(id)))}
export function settingText(entity:Entity){
 return [entity.name,...entity.aliases,entity.description,...entity.tags,...entity.notes,...entity.stableTraits,
  entity.baseHistory,entity.currentCondition,...entity.operatingRules??[],...entity.risks??[],...entity.storyInterfaces??[],
  entity.publicFace,entity.worldview,entity.currentGoal,...entity.storyPressures??[],entity.baseConcept,
  entity.statement,entity.scope,entity.truthSummary,entity.informationNotes,entity.currentStateSummary,entity.lifeStatus,
  entity.currentFear,entity.ultimateGoal,entity.governance,entity.recruitment,entity.userUnderstanding,entity.artifactKind,
  ...entity.unknownAspects??[],...entity.relationships??[],...entity.affiliations??[],...entity.invariants??[],
  ...entity.manifestations??[],...entity.knownLimits??[],...entity.costs??[],...entity.limits??[],...entity.consequences??[],
  ...entity.pressures??[],...entity.opportunities??[],...entity.unresolvedPotential??[],...entity.internalFractures??[],
  ...entity.resources??[],...entity.methods??[],...entity.taboos??[],...entity.internalFactions??[],...entity.knownSecrets??[],
  ...entity.relationsSummary??[],...entity.enemies??[],...entity.allies??[],...entity.currentActions??[],
  ...entity.politicalConsequences??[],...entity.everydayConsequences??[],...entity.localFactions??[],
  ...entity.beneficiaries??[],...entity.victims??[],...entity.localActors??[],...entity.exploitableBy??[],...entity.harmedBy??[],...entity.storySeeds??[],
  ...(entity.stages??[]).flatMap(stage=>[stage.name,stage.description,stage.understandingByOwner,...stage.manifestations,...stage.limits,...stage.costs,...stage.bodyEffects]),
  ...(entity.informationMilestones??[]).map(item=>item.summary),...(entity.holderHistory??[]).map(item=>item.note),
  ...(entity.settingSections??[]).flatMap(s=>[s.title,s.body]),
  ...(entity.internalReferences??[]).flatMap(ref=>[ref.label,ref.note]),
  ...(entity.relationGraph?.nodes??[]).flatMap(node=>[node.title,node.summary,node.notes,node.timeLabel]),
  ...(entity.relationGraph?.edges??[]).map(edge=>edge.label),...(entity.relationGraph?.timeSections??[]).map(section=>section.label),
 ].filter(Boolean).join(' ')
}
export const settingSearchText=(entity:Entity)=>settingText(entity).toLocaleLowerCase()
export function settingPath(project:ProjectData,id:string){
 const path:Entity[]=[],seen=new Set<string>();let current=project.entities.find(e=>e.id===id)
 while(current&&!seen.has(current.id)){path.unshift(current);seen.add(current.id);const parent=settingParent(project,current);current=parent?project.entities.find(e=>e.id===parent):undefined}
 return path
}

type Section=NonNullable<Entity['settingSections']>[number]
export type SettingCommand=
 | {type:'move';id:string;parentId:string|null}
 | {type:'place';id:string;parentId:string|null;beforeId:string|null}
 | {type:'section-add';id:string;section:Section}
 | {type:'section-update';id:string;sectionId:string;patch:Partial<Pick<Section,'title'|'body'>>}
 | {type:'section-remove';id:string;sectionId:string}
 | {type:'section-move';id:string;sectionId:string;offset:-1|1}
 | {type:'link';id:string;otherId:string;enabled:boolean}
 | {type:'affiliation-add';id:string;characterId:string;factionId:string}
 | {type:'affiliation-update';id:string;patch:Partial<Pick<GraphEdge,'affiliationKind'|'label'|'validFromEventId'|'validToEventId'>>}
 | {type:'affiliation-remove';id:string}

export function applySettingCommand(project:ProjectData,command:SettingCommand){
 if(command.type==='affiliation-add'){
  if(project.entities.find(e=>e.id===command.characterId)?.type!=='Character'||project.entities.find(e=>e.id===command.factionId)?.type!=='Faction')throw Error('请选择人物与势力')
  if(affiliations(project,command.characterId).some(e=>e.targetId===command.factionId))return
  project.edges.push({id:command.id,sourceId:command.characterId,targetId:command.factionId,relationType:'memberOf',affiliationKind:'member',label:'',validFromEventId:null,validToEventId:null,confidence:'confirmed',sourceRefs:[{file:'作者录入',evidenceType:'userConfirmed'}],notes:[]});return
 }
 if(command.type==='affiliation-update'||command.type==='affiliation-remove'){
  const edge=affiliations(project).find(e=>e.id===command.id);if(!edge)return
  if(command.type==='affiliation-remove'){project.edges=project.edges.filter(e=>e.id!==edge.id);return}
  Object.assign(edge,command.patch)
  if(command.patch.affiliationKind)edge.relationType=command.patch.affiliationKind==='leader'?'leaderOf':command.patch.affiliationKind==='ally'?'alliedWith':'memberOf'
  return
 }
 const entity=project.entities.find(e=>e.id===command.id);if(!entity||!isDossierEntity(entity))return
 if(command.type==='place'){
  if(command.beforeId===entity.id)return
  if(!canNestSetting(project,entity.id,command.parentId))throw Error('不能移动到自身或自己的下级中')
  const before=command.beforeId?project.entities.find(e=>e.id===command.beforeId):null
  if(command.beforeId&&(!before||!isDossierEntity(before)||settingParent(project,before)!==command.parentId))throw Error('目标位置已变化，请重新选择')
  // Keep sibling order in the existing array: no new schema, IDs or duplicate records.
  const remaining=project.entities.filter(e=>e.id!==entity.id)
  let index=before?remaining.findIndex(e=>e.id===before.id):-1
  if(index<0){const siblings=remaining.filter(e=>isDossierEntity(e)&&settingParent(project,e)===command.parentId);index=siblings.length?remaining.findIndex(e=>e.id===siblings.at(-1)!.id)+1:remaining.length}
  entity.settingParentId=command.parentId
  remaining.splice(index,0,entity);project.entities=remaining;return
 }
 if(command.type==='move'){if(!canNestSetting(project,entity.id,command.parentId))throw Error('不能把档案放入自身或自己的下级目录');entity.settingParentId=command.parentId;return}
 if(command.type==='link'){
  const other=project.entities.find(e=>e.id===command.otherId);if(!other||other.id===entity.id||!isDossierEntity(other))return
  for(const [a,b] of [[entity,other],[other,entity]])a.relatedSettingIds=command.enabled?[...new Set([...(a.relatedSettingIds??[]),b.id])]:(a.relatedSettingIds??[]).filter(id=>id!==b.id)
  return
 }
 if(command.type==='section-add'){
  if(!entity.settingSections?.some(s=>s.id===command.section.id))entity.settingSections=[...(entity.settingSections??[]),structuredClone(command.section)]
  return
 }
 const sections=entity.settingSections??[],index=sections.findIndex(s=>s.id===command.sectionId);if(index<0)return
 if(command.type==='section-update'){sections[index]={...sections[index],...command.patch};return}
 if(command.type==='section-remove'){entity.settingSections=sections.filter(s=>s.id!==command.sectionId);return}
 const target=index+command.offset;if(target<0||target>=sections.length)return
 ;[sections[index],sections[target]]=[sections[target],sections[index]]
}

/** Deleting a folder promotes its children; its contents are never cascade-deleted. */
export function detachSettingReferences(project:ProjectData,id:string){
 const removed=project.entities.find(e=>e.id===id),parent=removed?settingParent(project,removed):null
 for(const entity of project.entities){
  if(entity.settingParentId===id)entity.settingParentId=parent
  if(entity.relatedSettingIds?.includes(id))entity.relatedSettingIds=entity.relatedSettingIds.filter(x=>x!==id)
 }
}
