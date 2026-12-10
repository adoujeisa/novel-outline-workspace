import {useEffect,useRef,useState} from 'react'
import {Plus,Settings2} from 'lucide-react'
import {useAppStore} from '../store'
import {useRailUI} from '../rail-ui'
import {useAuthorUI} from '../author-ui'
import {useStructureUI} from '../structure-ui'
import {storyStages} from '../story-structure'
import {InlineName,StructureGrip,useStructureReorder} from './InlineStructure'
import './story-structure.css'

export function ChapterTabs(){
 const app=useAppStore(),rail=useRailUI(),author=useAuthorUI(s=>s.perspective==='author')
 const [editing,setEditing]=useState<string|null>(null),[beforeId,setBeforeId]=useState<string|undefined>(),[error,setError]=useState('')
 const selected=rail.scope==='first'?app.project.volumes[0]?.id:rail.scope
 const choose=(id:string)=>{app.select(null);app.setInspectorOpen(false);rail.change({scope:id,focusStage:''})}
 const reorder=useStructureReorder(app.project.volumes.map(v=>v.id),(id,beforeId)=>{try{app.editStoryStructure({type:'placeVolume',id,beforeId});setError('')}catch(e){setError(String(e))}},'x')
 useEffect(()=>{reorder.root.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({block:'nearest',inline:'nearest'})},[selected])
 const save=(title:string)=>{try{if(editing==='new'){const id='VOL-'+crypto.randomUUID();app.editStoryStructure({type:'addVolume',id,title,beforeId});choose(id)}else if(editing)app.editStoryStructure({type:'renameVolume',id:editing,title});setEditing(null);setBeforeId(undefined);setError('');return true}catch(e){setError(String(e));return false}}
 return <div className="chapter-navigation"><nav className="chapter-tabs" aria-label="篇章切换" ref={reorder.root}>
  <button className="chapter-overview" aria-current={selected==='all'?'page':undefined} onClick={()=>choose('all')}>全书</button>
  {app.project.volumes.map(v=><div className="chapter-slot" key={v.id}>
   {author&&(editing==='new'&&beforeId===v.id?<InlineName label="新篇章名称" onSave={save} onCancel={()=>setEditing(null)}/>:<button className="chapter-insert-plus" aria-label={`在「${v.title}」之前添加篇章`} title="在此插入篇章" onClick={()=>{setBeforeId(v.id);setEditing('new')}}><Plus size={13}/></button>)}
   <div data-sort-id={v.id} className={`chapter-tab ${selected===v.id?'active':''} ${reorder.className(v.id)}`}>
   {author&&editing!==v.id&&<StructureGrip props={reorder.grip(v.id,v.title)}/>}
   {editing===v.id?<InlineName label="篇章名称" initial={v.title} onSave={save} onCancel={()=>setEditing(null)}/>:<button aria-label={`查看篇章：${v.title}`} aria-current={selected===v.id?'page':undefined} title={author?'点击切换，双击改名':v.title} onClick={()=>choose(v.id)} onDoubleClick={()=>author&&setEditing(v.id)}>{v.title}</button>}
  </div></div>)}
 </nav>{author&&<div className="chapter-add">{editing==='new'&&!beforeId?<InlineName label="新篇章名称" onSave={save} onCancel={()=>setEditing(null)}/>:<button onClick={()=>{setBeforeId(undefined);setEditing('new')}}><Plus size={15}/>新篇章</button>}</div>}{error&&<span role="alert" className="chapter-error">{error}</span>}</div>
}

export function StageNavigation(){
 const app=useAppStore(),rail=useRailUI(),author=useAuthorUI(s=>s.perspective==='author'),root=useRef<HTMLDivElement>(null)
 const [adding,setAdding]=useState(false),[error,setError]=useState('')
 const volumeId=rail.scope==='first'?app.project.volumes[0]?.id:rail.scope==='all'?undefined:rail.scope
 const stages=volumeId?storyStages(app.project,volumeId):[]
 useEffect(()=>{setAdding(false);setError('')},[volumeId])
 const save=(title:string)=>{try{if(!volumeId)return false;const id='STAGE-'+crypto.randomUUID(),index=stages.findIndex(s=>s.id===rail.focusStage);app.editStoryStructure({type:'addStage',id,volumeId,title,beforeId:index>=0?stages[index+1]?.id:undefined});rail.change({focusStage:id,focusRequest:rail.focusRequest+1});setAdding(false);setError('');return true}catch(e){setError(String(e));return false}}
 return <div className="map-scope-controls" ref={root}>
  <select aria-label="聚焦剧情阶段" value={rail.focusStage} onChange={e=>rail.change({focusStage:e.target.value,focusRequest:rail.focusRequest+1})}><option value="">{rail.scope==='all'?'全部阶段':'整个篇章'}</option>{app.project.volumes.filter(v=>rail.scope==='all'||v.id===volumeId).flatMap(v=>storyStages(app.project,v.id).map(s=><option key={s.id} value={s.id}>{rail.scope==='all'?v.title+' · ':''}{s.title}</option>))}</select>
  {author&&<>{volumeId&&<div className="stage-quick-add"><button className="map-tool-button" aria-label="新阶段" title="在当前阶段后添加" aria-expanded={adding} onClick={()=>setAdding(!adding)}><Plus size={15}/></button>{adding&&<div className="stage-name-popover"><InlineName label="新阶段名称" onSave={save} onCancel={()=>setAdding(false)}/>{error&&<p role="alert">{error}</p>}</div>}</div>}<button className="map-tool-button" title="管理篇章和阶段" onClick={()=>useStructureUI.getState().open(volumeId)}><Settings2 size={14}/><span>篇章管理</span></button></>}
 </div>
}
