import {useMemo,useState} from 'react'
import {useAppStore} from '../store'
import {isMacro} from '../narrative'
import {topologyColor} from '../topology-layout'
import {lineKind} from '../line-membership'
export const connectionKinds:Record<string,string>={character:'人物',plot:'故事',faction:'势力',secret:'谜团与暗线'}
export function useConnectionRoutes(){
 const entities=useAppStore(s=>s.project.entities)
 return useMemo(()=>entities.flatMap(e=>{
  const kind=lineKind(e)
  return kind?[{id:kind+':'+e.id,entityId:e.id,label:e.name,kind,color:topologyColor(e.id,e.defaultColor),tags:e.tags}]:[]
 }),[entities])
}
export function RoutePicker({value,onChange,allowIndependent=true}:{value?:string;onChange:(id:string|undefined)=>void;allowIndependent?:boolean}){
 const routes=useConnectionRoutes(),[open,setOpen]=useState(false),[search,setSearch]=useState(''),[kind,setKind]=useState(''),current=routes.find(r=>r.id===value)
 const filtered=routes.filter(r=>(!kind||r.kind===kind)&&(!search.trim()||(r.label+' '+r.tags.join(' ')).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())))
 const choose=(id:string|undefined)=>{onChange(id);setOpen(false);setSearch('')}
 return <div className="connection-route-picker"><span className="field-caption">所属线路</span><button className="connection-owner" aria-label="选择所属线路" aria-expanded={open} onClick={()=>setOpen(!open)}>{current&&<i style={{background:current.color}}/>}{current?`${connectionKinds[current.kind]} · ${current.label}`:allowIndependent?'独立关系':'请选择线路'}<span>更换⌄</span></button>{open&&<div className="connection-route-options"><input aria-label="搜索线路或标签" placeholder="搜索人物、线路或标签" value={search} onChange={e=>setSearch(e.target.value)}/><div className="connection-tabs"><button aria-pressed={!kind} onClick={()=>setKind('')}>全部</button>{Object.entries(connectionKinds).map(([id,label])=><button key={id} aria-pressed={kind===id} onClick={()=>setKind(id)}>{label}</button>)}</div><div className="connection-route-list">{allowIndependent&&<button onClick={()=>choose(undefined)}>独立关系</button>}{filtered.map(r=><button key={r.id} aria-label={`使用线路：${r.label}`} aria-pressed={value===r.id} onClick={()=>choose(r.id)}><i style={{background:r.color}}/><span>{r.label}</span><small>{connectionKinds[r.kind]}</small></button>)}{!filtered.length&&<p>没有匹配的线路。</p>}</div></div>}</div>
}
export function EventPicker({exclude,onPick}:{exclude:string[];onPick:(id:string)=>void}){
 const project=useAppStore(s=>s.project),[search,setSearch]=useState(''),[volume,setVolume]=useState('')
 const events=project.events.filter(e=>!isMacro(e)&&e.existenceStatus!=='rejected'&&!exclude.includes(e.id)&&(!volume||e.volumeId===volume)&&(!search.trim()||e.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())))
 return <div className="connection-event-picker"><input aria-label="搜索要连接的事件" placeholder="搜索事件标题" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="筛选目标事件所在篇章" value={volume} onChange={e=>setVolume(e.target.value)}><option value="">所有篇章</option>{project.volumes.map(v=><option key={v.id} value={v.id}>{v.title}</option>)}</select><div className="connection-event-results">{events.slice(0,40).map(e=><button key={e.id} onClick={()=>onPick(e.id)}><span>{e.title}</span><small>{project.volumes.find(v=>v.id===e.volumeId)?.title??'未定篇章'}</small></button>)}{events.length>40&&<p>还有 {events.length-40} 个事件，可输入名称缩小范围。</p>}{!events.length&&<p>没有匹配的事件。</p>}</div></div>
}
