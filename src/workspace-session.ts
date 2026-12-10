import { projectStorage } from './local-workspace'
export interface WorkspaceSelection {kind:'event'|'entity'|'edge'|'conflict';id:string}
export interface SelectionEntry {selection:WorkspaceSelection;inspectorOpen:boolean}
export interface WorkspaceSession {activeView:string;selection:WorkspaceSelection|null;inspectorOpen:boolean;selectionHistory:SelectionEntry[]}
export interface MapViewport {x:number;y:number;zoom:number}
const sessionKey='wasteland-workspace-session-v1',viewportKey='wasteland-map-viewports-v1'
function read(key:string):Record<string,any>{try{const value=JSON.parse(projectStorage.getItem(key)??'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{}}catch{return {}}}
function write(key:string,value:unknown){try{projectStorage.setItem(key,JSON.stringify(value))}catch{/* Navigation remains usable when local storage is unavailable. */}}
function isSelection(value:any):value is WorkspaceSelection{return !!value&&['event','entity','edge','conflict'].includes(value.kind)&&typeof value.id==='string'}
export function readWorkspaceSession(projectId:string):WorkspaceSession|undefined{const value=read(sessionKey)[projectId];if(!value||typeof value.activeView!=='string')return;return {activeView:value.activeView,selection:isSelection(value.selection)?value.selection:null,inspectorOpen:value.inspectorOpen===true,selectionHistory:Array.isArray(value.selectionHistory)?value.selectionHistory.filter((entry:any)=>entry&&isSelection(entry.selection)).slice(-20).map((entry:any)=>({selection:entry.selection,inspectorOpen:entry.inspectorOpen===true})):[]}}
export function saveWorkspaceSession(projectId:string,value:WorkspaceSession){write(sessionKey,{...read(sessionKey),[projectId]:value})}
export function readMapViewport(key:string):MapViewport|undefined{const value=read(viewportKey)[key];return value&&Number.isFinite(value.x)&&Number.isFinite(value.y)&&Number.isFinite(value.zoom)&&value.zoom>=.018&&value.zoom<=2.5?value:undefined}
export function saveMapViewport(key:string,value:MapViewport){if(Number.isFinite(value.x)&&Number.isFinite(value.y)&&value.zoom>=.018&&value.zoom<=2.5)write(viewportKey,{...read(viewportKey),[key]:value})}

export type PlanningTab = 'arrangement'|'overview'|'development'
export interface PlanningSession {
  tab:PlanningTab
  era:number
  lineId:string
  showGuides:boolean
  nodeId:string
  edgeId:string
  edgeKind:string
  arrangementNodeId?:string
}
const planningKey='wasteland-planning-session-v1'
export function readPlanningSession(projectId:string):PlanningSession {
  const state=read(planningKey)[projectId]??{}
  return {
    tab:['overview','development'].includes(state.tab)?state.tab:'arrangement',
    era:Number.isInteger(state.era)&&state.era>=0&&state.era<=4?state.era:0,
    lineId:typeof state.lineId==='string'?state.lineId:'',
    showGuides:state.showGuides===true,
    nodeId:typeof state.nodeId==='string'?state.nodeId:'',
    edgeId:typeof state.edgeId==='string'?state.edgeId:'',
    edgeKind:typeof state.edgeKind==='string'?state.edgeKind:'related',
    ...(typeof state.arrangementNodeId==='string' ? {arrangementNodeId:state.arrangementNodeId} : {}),
  }
}
export function savePlanningSession(projectId:string,patch:Partial<PlanningSession>) {
  write(planningKey,{...read(planningKey),[projectId]:{...readPlanningSession(projectId),...patch}})
}
