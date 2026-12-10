import {eventBadges} from './story-symbols.ts'
import type {ProjectData,StoryEvent} from './types.ts'
import {eventEvidence,narrativeEvidence} from './narrative.ts'
import {eventForeshadowRecords,eventInformationRecords} from './event-information.ts'
import {echoKind} from './information-model.ts'
import {isHistorySetting} from './setting-categories.ts'

export const EVENT_PANEL_SECTIONS = ['content','connections','time','foreshadow','settings','truth','notes','pending','outcome'] as const
export type EventPanelSection = typeof EVENT_PANEL_SECTIONS[number]
export const DEFAULT_OPEN_EVENT_SECTIONS:EventPanelSection[] = ['content','connections']
const legacyGroups:Record<string,EventPanelSection>={characters:'connections',people:'connections',lines:'connections',relations:'connections',settings:'settings',causes:'settings',otherThreads:'settings',knowledge:'truth',truth:'truth',changes:'notes',notes:'notes'}
export function panelSectionOrder(value:unknown,legacy=false):EventPanelSection[]{
 const supplied=Array.isArray(value)?value.filter((id):id is string=>typeof id==='string').map(id=>legacyGroups[id]??id).filter((id):id is EventPanelSection=>EVENT_PANEL_SECTIONS.includes(id as EventPanelSection)):[]
 return [...new Set([...(legacy?['content' as const]:[]),...supplied,...EVENT_PANEL_SECTIONS])]
}
export function readableState(value:unknown):string {
 if(value===null||value===undefined||value==='')return '未记录'
 if(Array.isArray(value))return value.map(readableState).join('、')
 if(typeof value==='object')return Object.entries(value).map(([key,val])=>`${key}：${readableState(val)}`).join('；')
 return String(value)
}
export function changeLabel(field:string){
 if(/ability|power|能力|力量/i.test(field))return '能力'
 if(/identity|recognition|身份|认知/i.test(field))return '身份／认知'
 if(/relation|allies|enemies|关系|阵营/i.test(field))return '人物关系'
 if(/life|death|alive|死亡|生死/i.test(field))return '生死状态'
 if(/artifact|owner|holder|器物|持有/i.test(field))return '器物归属'
 return /[\u4e00-\u9fff]/.test(field)?field:'状态'
}
/** View-only summaries: opening a panel never migrates or rewrites authored data. */
export function eventPanelPreview(event:StoryEvent,section:EventPanelSection,project?:ProjectData){
 const compact=(value:string)=>value.replace(/\s+/g,' ').trim()
 switch(section){
  case 'content':return compact(event.observableOutcome??'')
  case 'connections':return ''
  case 'time':return [project?.volumes.find(item=>item.id===event.volumeId)?.title,event.timeLabel,event.narrativeExposure==='offstage'?'暗线事件':'',eventEvidence(event)?.timeStatus==='conflict'?'时间顺序有冲突':''].filter(Boolean).join(' · ')
  case 'settings':{const count=event.locations.length+event.factions.length+event.rulesUsed.length+event.abilitiesUsed.length+event.artifactsUsed.length+event.threads.filter(ref=>project?.entities.some(entity=>entity.id===ref.threadId&&isHistorySetting(entity))).length;return count?`${count} 项关联设定`:''}
  case 'truth':return [event.authorTruth?'已记作者真相':'',event.publicInterpretations.length?'有人物理解':'',event.knowledgeChanges.length?`${event.knowledgeChanges.length} 项知情变化`:'',project&&eventInformationRecords(project,event.id).length?'已关联叙事档案':'',event.hidesSecretIds.length?`${event.hidesSecretIds.length} 处隐藏信息关联`:'',event.revealsSecretIds.length?`${event.revealsSecretIds.length} 处揭示`:''].filter(Boolean).join(' · ')
  case 'foreshadow':{const records=project?eventForeshadowRecords(project,event.id).length:0,echoes=project?narrativeEvidence(project).relations.filter(relation=>echoKind(relation)==='setupPayoff'&&(relation.from===event.id||relation.to===event.id)).length:0;return records?`${records} 项铺垫与回收`:echoes||event.payoffTo.length?'已有关联回收安排':''}
  case 'notes':return compact(event.notes[0]??'')||(event.tags.length?`${event.tags.length} 个标签`:'')||(event.changesSummary.length||event.stateChanges.length?'有原有变化记录':'')
  case 'pending':{const original=event.unresolvedQuestions.length?`${event.unresolvedQuestions.length} 项待定问题`:(event.resolvedQuestions?.length?`${event.resolvedQuestions.length} 项已解决`:''),count=eventEvidence(event)?.pendingInformation?.length??0;return [original,count?`${count} 项待归属`:''].filter(Boolean).join(' · ')}
  case 'outcome':return [...(project?eventBadges(event,project):[]),event.intensity==='climax'?'★ 剧情高潮':'',event.structuralRoles.includes('volumeEnding')?'⊙ 卷终关键节点':'',...(eventEvidence(event)?.deathOf??[]).map(id=>`${project?.entities.find(entity=>entity.id===id)?.name??'人物'}在此死亡`)].filter(Boolean).join(' · ')
 }
}
