import {useState} from 'react'
import {Plus,X} from 'lucide-react'
import {lineLabels,type LineKind} from '../author-view'
import {useAppStore} from '../store'
import {useRailUI} from '../rail-ui'
import type {EntityType,ThreadType} from '../types'

const configs:Record<LineKind,{type:EntityType;button:string;placeholder:string;threadType?:ThreadType}>={
  plot:{type:'Thread',threadType:'plot',button:'管理故事线',placeholder:'例如：寻找失踪者'},
  character:{type:'Character',button:'添加人物线',placeholder:'人物名称'},
  faction:{type:'Faction',button:'添加势力线',placeholder:'势力名称'},
  mystery:{type:'Secret',button:'添加谜团线',placeholder:'例如：青的真正来源'},
}
export function LineCreateButton({kind}:{kind:LineKind}){
  const app=useAppStore(),rail=useRailUI(),[open,setOpen]=useState(false),[mode,setMode]=useState<'existing'|'new'>('existing'),[name,setName]=useState(''),[selected,setSelected]=useState(''),[allowDuplicate,setAllowDuplicate]=useState(false)
  const config=configs[kind],candidates=app.project.entities.filter(entity=>entity.type===config.type&&(!config.threadType||entity.threadType===config.threadType)),duplicates=candidates.filter(entity=>entity.name.trim()===name.trim())
  const choose=(id:string)=>{if(kind==='character')rail.change({coreOnly:false});app.select({kind:'entity',id});app.setInspectorOpen(true);setOpen(false)}
  const submit=()=>{
    const value=name.trim();if(!value||duplicates.length&&!allowDuplicate)return
    const id=app.addEntity({name:value,type:config.type,informationKind:kind==='mystery'?'mystery':undefined})
    if(config.threadType)app.updateEntity(id,{threadType:config.threadType})
    if(kind==='mystery')app.updateEntity(id,{truthStatus:'authorUnknown',importantEventIds:[]})
    setName('');choose(id)
  }
  if(!open)return <button className="line-create-button" onClick={()=>setOpen(true)}><Plus size={13}/>{config.button}</button>
  return <div className="line-create-form"><div><strong>{lineLabels[kind]}</strong><button aria-label="取消添加线路" onClick={()=>setOpen(false)}><X size={13}/></button></div>
    <div className="segmented"><button className={mode==='existing'?'active':''} onClick={()=>setMode('existing')}>选择已有</button><button className={mode==='new'?'active':''} onClick={()=>setMode('new')}>新建</button></div>
    {mode==='existing'?<><select aria-label="选择已有线路设定" value={selected} onChange={event=>setSelected(event.target.value)}><option value="">请选择</option>{candidates.map(entity=><option key={entity.id} value={entity.id}>{entity.name}{candidates.some(other=>other.id!==entity.id&&other.name===entity.name)?` · ${entity.id.slice(-6)}`:''}</option>)}</select><button disabled={!selected} onClick={()=>choose(selected)}>编辑关联事件</button><p>在详情中勾选事件，即可加入这条线路。</p></>:<>
      <input autoFocus value={name} onChange={event=>{setName(event.target.value);setAllowDuplicate(false)}} onKeyDown={event=>{if(event.key==='Enter')submit()}} placeholder={config.placeholder}/>
      {!!duplicates.length&&<div className="duplicate-notice"><p>已有同名设定，通常可以直接使用：</p>{duplicates.map(entity=><button key={entity.id} onClick={()=>choose(entity.id)}>使用“{entity.name}” · {entity.id.slice(-6)}</button>)}<label><input type="checkbox" checked={allowDuplicate} onChange={event=>setAllowDuplicate(event.target.checked)}/>这是不同对象，仍新建同名卡</label></div>}
      <button className="primary-button" disabled={!name.trim()||!!duplicates.length&&!allowDuplicate} onClick={submit}>创建并关联事件</button>
    </>}
  </div>
}
