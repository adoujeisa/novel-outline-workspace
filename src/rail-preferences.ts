import { create } from 'zustand'
import { projectStorage } from './local-workspace.ts'
import { defaultRailPreferences, type RailPreferences } from './rail-layout.ts'
export const RAIL_LAYOUTS_KEY='wasteland-rail-layouts-v1'
interface Entry {current:RailPreferences;saved?:RailPreferences}
type Entries=Record<string,Entry>
export function validateRailPreferences(value:unknown):RailPreferences {
  if(!value||typeof value!=='object')throw new Error('无效地铁布局')
  const p=value as RailPreferences
  if(!Number.isFinite(p.spacing)||p.spacing<160||p.spacing>500||!Number.isFinite(p.laneGap)||p.laneGap<60||p.laneGap>180||!Array.isArray(p.laneOrder)||!p.laneOrder.every(x=>typeof x==='string')||!p.annotations||typeof p.annotations!=='object')throw new Error('地铁布局参数无效')
  for(const a of Object.values(p.annotations))if(!a||!Number.isFinite(a.x)||!Number.isFinite(a.y)||Math.abs(a.x)>1e7||Math.abs(a.y)>1e6||typeof a.locked!=='boolean'||(a.frameBottom!==undefined&&(!Number.isFinite(a.frameBottom)||Math.abs(a.frameBottom)>1e6)))throw new Error('说明框位置无效')
  return {spacing:p.spacing,laneGap:p.laneGap,laneOrder:[...new Set(p.laneOrder)],annotations:structuredClone(p.annotations),manual:!!p.manual}
}
function parseEntries(raw:string|null):Entries {if(!raw)return {};const data=JSON.parse(raw),out:Entries={};for(const [id,value] of Object.entries(data)){const v=value as Entry;out[id]={current:validateRailPreferences(v.current),...(v.saved?{saved:validateRailPreferences(v.saved)}:{})}}return out}
let initial:Entries={},initialError=''
try{initial=parseEntries(projectStorage.getItem(RAIL_LAYOUTS_KEY))}catch{initialError='已有地铁布局无法读取，原始内容未覆盖。请先导出布局或检查本机存储。'}
interface RailState {
  entries:Entries;past:Record<string,RailPreferences[]>;future:Record<string,RailPreferences[]>;error:string;
  commit:(id:string,patch:Partial<RailPreferences>)=>void;undo:(id:string)=>void;redo:(id:string)=>void;
  save:(id:string)=>void;restore:(id:string)=>void;importLayout:(id:string,value:unknown)=>void;mergeRaw:(raw:string)=>void;
}
export const useRailPreferences=create<RailState>((set,get)=>{
  const persist=(entries:Entries)=>{if(initialError){set({error:initialError});return false}try{projectStorage.setItem(RAIL_LAYOUTS_KEY,JSON.stringify(entries));set({entries,error:''});return true}catch{set({error:'布局保存失败：请查看共享文件状态并导出备份。'});return false}}
  const commit=(id:string,patch:Partial<RailPreferences>)=>{const previous=get().entries[id]?.current??defaultRailPreferences(),next=validateRailPreferences({...previous,...patch});if(persist({...get().entries,[id]:{...get().entries[id],current:next}}))set(s=>({past:{...s.past,[id]:[...(s.past[id]??[]).slice(-49),previous]},future:{...s.future,[id]:[]}}))}
  return {entries:initial,past:{},future:{},error:initialError,commit,
    undo:id=>{const prev=get().past[id]?.at(-1);if(!prev)return;const current=get().entries[id]?.current??defaultRailPreferences();if(persist({...get().entries,[id]:{...get().entries[id],current:prev}}))set(s=>({past:{...s.past,[id]:s.past[id].slice(0,-1)},future:{...s.future,[id]:[current,...s.future[id]??[]]}}))},
    redo:id=>{const next=get().future[id]?.[0];if(!next)return;const current=get().entries[id]?.current??defaultRailPreferences();if(persist({...get().entries,[id]:{...get().entries[id],current:next}}))set(s=>({past:{...s.past,[id]:[...s.past[id]??[],current]},future:{...s.future,[id]:s.future[id].slice(1)}}))},
    save:id=>{const entry=get().entries[id]??{current:defaultRailPreferences()};persist({...get().entries,[id]:{...entry,saved:structuredClone(entry.current)}})},
    restore:id=>{const saved=get().entries[id]?.saved;if(saved)commit(id,structuredClone(saved))},
    importLayout:(id,value)=>commit(id,validateRailPreferences(value)),
    mergeRaw:raw=>{const incoming=parseEntries(raw);persist({...incoming,...get().entries})},
  }
})
