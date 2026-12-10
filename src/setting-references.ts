import type {Entity,ProjectData} from './types.ts'
import type {SettingInternalReference,SettingTarget} from './setting-content-types.ts'

const categories:Record<string,string>={Character:'人物',Faction:'势力／组织',Location:'地点',Ability:'能力',WorldRule:'世界规则',Artifact:'器物',Secret:'谜团',Thread:'故事线',Lore:'设定文档'}
export const settingStatusLabels:Record<string,string>={draft:'草稿',confirmed:'已确认',speculative:'暂定',conflict:'待核对',deprecated:'已停用',candidate:'候选',rejected:'已否定'}
export const referenceToken=(id:string)=>`[[ref:${id}]]`
export const sameSettingTarget=(a:SettingTarget,b:SettingTarget)=>a.kind===b.kind&&a.id===b.id
export function settingTarget(project:ProjectData,target:SettingTarget){
 if(target.kind==='event'){
  const event=project.events.find(item=>item.id===target.id)
  return event?{name:event.title,category:'故事事件',status:settingStatusLabels[event.existenceStatus]??event.existenceStatus,summary:event.observableOutcome??''}:null
 }
 const entity=project.entities.find(item=>item.id===target.id&&categories[item.type])
 return entity?{name:entity.name,category:entity.documentKind==='graph'?'关系图':categories[entity.type],status:settingStatusLabels[entity.canonStatus]??entity.canonStatus,summary:entity.description||entity.baseConcept||entity.statement||(entity.type==='Character'?entity.stableTraits.join('；'):'')}:null
}
export function settingTargets(project:ProjectData){
 return [...project.entities.filter(item=>categories[item.type]).map(item=>({target:{kind:'entity' as const,id:item.id},name:item.name,category:item.documentKind==='graph'?'关系图':categories[item.type],search:[item.name,...item.aliases,...item.tags].join(' ').toLocaleLowerCase()})),...project.events.map(item=>({target:{kind:'event' as const,id:item.id},name:item.title,category:'故事事件',search:[item.title,...item.tags].join(' ').toLocaleLowerCase()}))]
}
export type ReferencePart={text:string;reference?:SettingInternalReference}
/** Plain text is never matched by name. Even a token needs this document's metadata. */
export function referenceParts(text:string,references:SettingInternalReference[]=[]):ReferencePart[]{
 const byId=new Map(references.map(ref=>[ref.id,ref])),parts:ReferencePart[]=[]
 let start=0
 for(const match of text.matchAll(/\[\[ref:([A-Za-z0-9_-]+)\]\]/g)){
  const ref=byId.get(match[1]);if(!ref)continue
  if(match.index!>start)parts.push({text:text.slice(start,match.index)})
  parts.push({text:match[0],reference:ref});start=match.index!+match[0].length
 }
 if(start<text.length)parts.push({text:text.slice(start)})
 return parts
}
export function readableReferenceText(project:ProjectData,text:string,source?:Entity){
 return referenceParts(text,source?.internalReferences).map(part=>part.reference?(part.reference.label||settingTarget(project,part.reference.target)?.name||'引用资料已不可用'):part.text).join('')
}
export type SettingTextField='description'|'baseConcept'|'statement'|`section:${string}`
export function settingFieldText(source:Entity,field:SettingTextField){return field.startsWith('section:')?source.settingSections?.find(section=>section.id===field.slice(8))?.body??'':source[field as 'description'|'baseConcept'|'statement']??''}
/** A single existing updateEntity commit saves the text and metadata atomically. */
export function insertSettingReference(source:Entity,field:SettingTextField,snapshot:string,start:number,end:number,reference:SettingInternalReference):Partial<Entity>{
 if(settingFieldText(source,field)!==snapshot)throw Error('正文已发生变化，请重新选择引用位置。')
 if(!/^[A-Za-z0-9_-]+$/.test(reference.id)||source.internalReferences?.some(item=>item.id===reference.id))throw Error('引用编号重复或无效，请重试。')
 if(start<0||end<start||end>snapshot.length)throw Error('请选择有效的正文位置。')
 // Replacing only part of an existing marker would leave an unrepairable fragment.
 for(const match of snapshot.matchAll(/\[\[ref:[A-Za-z0-9_-]+\]\]/g)){
  const left=match.index!,right=left+match[0].length
  if(start>left&&start<right||end>left&&end<right)throw Error('请在引用标记之外插入，或完整选中原标记。')
 }
 const body=snapshot.slice(0,start)+referenceToken(reference.id)+snapshot.slice(end)
 const patch:Partial<Entity>={internalReferences:[...(source.internalReferences??[]),structuredClone(reference)]}
 if(field.startsWith('section:')){
  if(!source.settingSections?.some(section=>section.id===field.slice(8)))throw Error('内容段落已不存在。')
  patch.settingSections=source.settingSections.map(section=>section.id===field.slice(8)?{...section,body}:section)
 }else patch[field as 'description'|'baseConcept'|'statement']=body
 return patch
}
export function settingBacklinks(project:ProjectData,target:SettingTarget){
 const result:Array<{sourceId:string;sourceName:string;context:string;key:string}>=[]
 for(const source of project.entities){
  const texts=[{id:'description',text:source.description??''},{id:'baseConcept',text:source.baseConcept??''},{id:'statement',text:source.statement??''},...(source.settingSections??[]).map(section=>({id:section.id,text:section.body}))]
  for(const {id,text} of texts)for(const [index,part] of referenceParts(text,source.internalReferences).entries()){
   if(part.reference&&sameSettingTarget(part.reference.target,target)){
    const at=text.indexOf(part.text),context=readableReferenceText(project,text.slice(Math.max(0,at-45),at+part.text.length+65),source)
    result.push({sourceId:source.id,sourceName:source.name,context:context+(part.reference.note?' · '+part.reference.note:''),key:source.id+':'+id+':'+index})
   }
  }
  for(const node of source.relationGraph?.nodes??[])if(node.target&&sameSettingTarget(node.target,target))result.push({sourceId:source.id,sourceName:source.name,context:['关系图节点',node.title,node.timeLabel,node.notes].filter(Boolean).join(' · '),key:source.id+':node:'+node.id})
 }
 return result
}
