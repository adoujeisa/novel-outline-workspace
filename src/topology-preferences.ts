import {validateModuleFrames} from './module-layout.ts'
import {create} from 'zustand'
import {validateBackgroundOverrides} from './map-background.ts'
import { projectStorage } from './local-workspace.ts'
import {defaultTopologyPreferences,type TopologyPreferences} from './topology-layout.ts'
import {validateFlowLayout} from './foreshadowing-flow.ts'
export const TOPOLOGY_KEY='wasteland-topology-layout-v1'
interface Entry {current:TopologyPreferences;saved?:TopologyPreferences}
export function validateTopology(value:unknown):TopologyPreferences {
 const p=value as TopologyPreferences
 validateModuleFrames(p?.moduleFrames)
 validateFlowLayout(p?.foreshadowFlow)
 validateBackgroundOverrides(p?.chapterBackgrounds);validateBackgroundOverrides(p?.stageBackgrounds)
 if(p?.backgroundColor!==undefined&&!/^#[0-9a-fA-F]{6}$/.test(p.backgroundColor))throw Error('背景颜色无效')
 if(!p||!Number.isFinite(p.spacing)||p.spacing<160||p.spacing>600||!p.positions||!p.annotations||!Array.isArray(p.routeOrder)||!p.routeOrder.every(x=>typeof x==='string'))throw Error('无效地铁网络布局')
 for(const point of [...Object.values(p.positions),...Object.values(p.cardPositions??{}),...Object.values(p.darkNodePositions??{}),...Object.values(p.annotations)])if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y)||Math.abs(point.x)>1e7||Math.abs(point.y)>1e6)throw Error('布局坐标无效')
 if(p.eventRegions&&Object.values(p.eventRegions).some(region=>region!=='light'&&region!=='dark'))throw Error('事件明暗区域无效')
 for(const point of Object.values(p.boundaryPositions??{}))if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.sourceTime))throw Error('卷界线布局无效')
 if(p.darkBoundaryY!==undefined&&(!Number.isFinite(p.darkBoundaryY)||p.darkBoundaryY<180||p.darkBoundaryY>1e6))throw Error('明暗分界线位置无效')
 if(p.darkAreaX!==undefined&&(!Number.isFinite(p.darkAreaX)||Math.abs(p.darkAreaX)>1e7))throw Error('暗区位置无效')
 if(p.darkAreaSize&&(!Number.isFinite(p.darkAreaSize.width)||!Number.isFinite(p.darkAreaSize.height)||p.darkAreaSize.width<200||p.darkAreaSize.height<160||p.darkAreaSize.width>1e7||p.darkAreaSize.height>1e6))throw Error('暗区大小无效')
 if(p.darkIndexFrame&&(![p.darkIndexFrame.x,p.darkIndexFrame.y,p.darkIndexFrame.width,p.darkIndexFrame.height].every(Number.isFinite)||p.darkIndexFrame.x<0||p.darkIndexFrame.y<0||p.darkIndexFrame.width<180||p.darkIndexFrame.height<100||p.darkIndexFrame.x>1e5||p.darkIndexFrame.y>1e5||p.darkIndexFrame.width>1e5||p.darkIndexFrame.height>1e5))throw Error('暗区目录位置或大小无效')
 for(const point of Object.values(p.annotations))if(typeof point.locked!=='boolean')throw Error('说明框固定状态无效')
 if(p.hiddenTracks!==undefined&&(!p.hiddenTracks||typeof p.hiddenTracks!=='object'||Array.isArray(p.hiddenTracks)||Object.entries(p.hiddenTracks).some(([id,value])=>!id||value!==true)))throw Error('隐藏线路记录无效')
 return structuredClone(p)
}
function read(raw:string|null){const parsed=raw?JSON.parse(raw):{},out:Record<string,Entry>={};for(const [id,e]of Object.entries(parsed)){const v=e as Entry;out[id]={current:validateTopology(v.current),...(v.saved?{saved:validateTopology(v.saved)}:{})}}return out}
let initial:Record<string,Entry>={},readError='';try{initial=read(projectStorage.getItem(TOPOLOGY_KEY))}catch{readError='布局读取失败；原始布局未覆盖，请先导出备份。'}
interface State {entries:Record<string,Entry>;past:Record<string,TopologyPreferences[]>;future:Record<string,TopologyPreferences[]>;error:string;commit:(id:string,patch:Partial<TopologyPreferences>,recordHistory?:boolean|'preserve')=>void;undo:(id:string)=>void;redo:(id:string)=>void;save:(id:string)=>void;restore:(id:string)=>void;mergeRaw:(raw:string)=>void}
export const useTopologyPreferences=create<State>((set,get)=>{
 const persist=(entries:Record<string,Entry>)=>{try{if(readError)throw Error(readError);projectStorage.setItem(TOPOLOGY_KEY,JSON.stringify(entries));set({entries,error:''});return true}catch(e){set({error:String(e)});return false}}
 const commit=(id:string,patch:Partial<TopologyPreferences>,recordHistory:boolean|'preserve'=true)=>{try{const old=get().entries[id]?.current??defaultTopologyPreferences(),next=validateTopology({...old,...patch});if(persist({...get().entries,[id]:{...get().entries[id],current:next}})&&recordHistory!=='preserve')set(s=>({past:{...s.past,[id]:recordHistory?[...(s.past[id]??[]).slice(-49),old]:[]},future:{...s.future,[id]:[]}}))}catch(e){set({error:String(e)})}}
 return {entries:initial,past:{},future:{},error:readError,commit,
 undo:id=>{const prev=get().past[id]?.at(-1),current=get().entries[id]?.current;if(prev&&current&&persist({...get().entries,[id]:{...get().entries[id],current:{...prev,foreshadowFlow:current.foreshadowFlow}}}))set(s=>({past:{...s.past,[id]:s.past[id].slice(0,-1)},future:{...s.future,[id]:[current,...s.future[id]??[]]}}))},
 redo:id=>{const next=get().future[id]?.[0],current=get().entries[id]?.current;if(next&&current&&persist({...get().entries,[id]:{...get().entries[id],current:{...next,foreshadowFlow:current.foreshadowFlow}}}))set(s=>({past:{...s.past,[id]:[...s.past[id]??[],current]},future:{...s.future,[id]:s.future[id].slice(1)}}))},
 save:id=>{const entry=get().entries[id]??{current:defaultTopologyPreferences()};persist({...get().entries,[id]:{...entry,saved:structuredClone(entry.current)}})},
 restore:id=>{const entry=get().entries[id];if(entry?.saved)commit(id,{...entry.saved,foreshadowFlow:entry.current.foreshadowFlow})},
 mergeRaw:raw=>{try{persist({...read(raw),...get().entries})}catch(e){set({error:String(e)})}},
 }
})
