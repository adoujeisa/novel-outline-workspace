import type {Position} from './types.ts'

/** Targets always point to the original record, including graph documents. */
export interface SettingTarget {kind:'entity'|'event';id:string}
export interface SettingInternalReference {id:string;target:SettingTarget;label?:string;note?:string}
export type SettingGraphLayout='free'|'time'
export interface SettingGraphNode {
 id:string
 target?:SettingTarget
 title:string
 summary:string
 notes:string
 timeLabel:string
 timeSectionId:string|null
 positions:Partial<Record<SettingGraphLayout,Position>>
}
export interface SettingGraphEdge {
 id:string;source:string;target:string;label:string
 direction:'forward'|'reverse'|'both'|'none'
 certainty:'tentative'|'confirmed'
}
export interface SettingRelationGraph {
 version:1
 layout:SettingGraphLayout
 nodes:SettingGraphNode[]
 edges:SettingGraphEdge[]
 timeSections:Array<{id:string;label:string}>
 viewports?:Partial<Record<SettingGraphLayout,Position&{zoom:number}>>
}
