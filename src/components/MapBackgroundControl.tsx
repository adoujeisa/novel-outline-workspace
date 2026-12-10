import {useEffect,useRef,useState,type CSSProperties} from 'react'
import {create} from 'zustand'
import {useAppStore} from '../store'
import {useTopologyPreferences} from '../topology-preferences'
import {normalizeTopologyColor,type TopologyPreferences} from '../topology-layout'
import {backgroundChannels,backgroundFromChannels,backgroundIsDark,moduleBackground} from '../map-background'
import './map-background.css'

type Scope={volumeId?:string;stageId?:string}
type Pending=Scope&{id:string;color?:string}
const usePreview=create<{value:Pending|null;set:(value:Pending|null)=>void}>(set=>({value:null,set:value=>set({value})}))
function useTheme(){const [theme,setTheme]=useState(document.documentElement.dataset.theme==='dark'?'dark':'light');useEffect(()=>{const observer=new MutationObserver(()=>setTheme(document.documentElement.dataset.theme==='dark'?'dark':'light'));observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});return()=>observer.disconnect()},[]);return theme as 'light'|'dark'}
function patchFor(prefs:Partial<TopologyPreferences>,scope:Scope,color?:string):Partial<TopologyPreferences>{
 const field=scope.stageId?'stageBackgrounds':scope.volumeId?'chapterBackgrounds':undefined,key=scope.stageId??scope.volumeId
 if(!field||!key)return {backgroundColor:color}
 const colors={...prefs[field]};if(color)colors[key]=color;else delete colors[key]
 return {[field]:colors}
}
export function moduleColorStyle(color:string):CSSProperties {const dark=backgroundIsDark(color);return {'--module-background':color,'--module-label':dark?'#edf1e9':'#26332e','--module-muted':dark?'#c3cec4':'#58645c'} as CSSProperties}
export function useModuleColors(){
 const id=useAppStore(s=>s.project.id),saved=useTopologyPreferences(s=>s.entries[id]?.current),preview=usePreview(s=>s.value),theme=useTheme()
 const prefs=preview?.id===id?{...saved,...patchFor(saved??{},preview,preview.color)}:saved??{}
 return {color:(volumeId?:string,stageId?:string)=>moduleBackground(prefs,volumeId,stageId,theme)}
}
export function useModuleBackground(){const colors=useModuleColors();return {style:moduleColorStyle(colors.color())}}
export function MapBackgroundControl({volumeId,stageId,title='模块背景'}:Scope&{title?:string}){
 const id=useAppStore(s=>s.project.id),prefs=useTopologyPreferences(s=>s.entries[id]?.current),theme=useTheme(),scope={volumeId,stageId}
 const current=moduleBackground(prefs??{},volumeId,stageId,theme)
 const [color,setColor]=useState(current),[hex,setHex]=useState(current),[channels,setChannels]=useState(backgroundChannels(current).map(String)),[error,setError]=useState('')
 const pending=useRef<Pending|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null)
 const flush=()=>{if(timer.current)clearTimeout(timer.current);timer.current=null;const next=pending.current;pending.current=null;if(next){const store=useTopologyPreferences.getState();store.commit(next.id,patchFor(store.entries[next.id]?.current??{},next,next.color));usePreview.getState().set(null)}}
 useEffect(()=>{if(!pending.current){setColor(current);setHex(current);setChannels(backgroundChannels(current).map(String))}},[current])
 useEffect(()=>()=>flush(),[])
 const choose=(next:string)=>{setColor(next);setHex(next);setChannels(backgroundChannels(next).map(String));setError('');const value={id,...scope,color:next};usePreview.getState().set(value);pending.current=value;if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(flush,350)}
 const applyHex=()=>{const next=normalizeTopologyColor(hex);if(next){choose(next);flush()}else setError('请输入 #RRGGBB 或 rgb(R, G, B)')}
 const reset=()=>{if(timer.current)clearTimeout(timer.current);pending.current=null;usePreview.getState().set(null);const store=useTopologyPreferences.getState(),old=store.entries[id]?.current??{},patch=patchFor(old,scope);store.commit(id,patch);const fallback=moduleBackground({...old,...patch},volumeId,stageId,theme);setColor(fallback);setHex(fallback);setChannels(backgroundChannels(fallback).map(String));setError('')}
 return <section className="map-background-control" aria-label={title+'颜色'}><div className="background-heading"><strong>{title}</strong><button onClick={reset}>{stageId?'跟随篇章':volumeId?'跟随全局':'恢复默认'}</button></div><p className="background-scope-hint">{stageId?'只调整这个阶段的色块。':volumeId?'调整本篇章内的阶段色块；单独设色的阶段保持自己的颜色。':'调整阶段模块的默认底色；单独设色的模块保持自己的颜色。'}</p>
  <div className="background-color-row"><input type="color" aria-label={'选择'+title+'颜色'} value={color} onChange={e=>choose(e.target.value)} onBlur={flush}/><input aria-label="背景 HEX 或 RGB" value={hex} onChange={e=>setHex(e.target.value)} onBlur={applyHex} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();applyHex()}}}/></div>
  <div className="background-rgb">{channels.map((value,index)=><label key={index}>{['R','G','B'][index]}<input type="number" min="0" max="255" step="1" aria-label={`背景 ${['R','G','B'][index]}`} value={value} onChange={e=>{const values=channels.map((old,i)=>i===index?e.target.value:old);setChannels(values);const next=backgroundFromChannels(values);if(next)choose(next);else setError('RGB 每项应为 0–255 的整数')}} onBlur={flush}/></label>)}</div>
  {error&&<small role="alert">{error}</small>}
 </section>
}
