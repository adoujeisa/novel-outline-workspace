import { projectStorage } from '../local-workspace'
import {useEffect,useMemo,useRef,useState,type DragEvent,type KeyboardEvent,type ReactNode} from 'react'
import {ChevronRight,ChevronDown,Plus,GripVertical,FileText,Users,Route} from 'lucide-react'
import {useAppStore} from '../store'
import {isDossierEntity,settingParent,settingPath,settingSearchText,settingChildren} from '../setting-dossiers'
import {DossierContent,NewSettingForm} from './SettingDossiers'
import {hasForeshadowing} from '../information-model'
import {SettingDocumentEditor} from './SettingDocumentEditor'
import type {Entity} from '../types'
import './setting-documents.css'

const tabs=[
 ['all','全部设定','article'],['characters','人物','Character'],['stories','故事线','story'],['factions','势力与组织','Faction'],['offstage','暗线','offstage'],['mysteries','谜团与真相','Secret'],['foreshadow','伏笔与回收','foreshadow'],['locations','地点','Location'],['history','历史与时代','Thread'],['rules','世界规则','WorldRule'],['lore','背景专题','article'],['abilities','能力','Ability'],['artifacts','器物','Artifact'],
] as const
type Tab=typeof tabs[number][0]
const tabKey='wasteland-setting-library-category-v2'
function savedTab():Tab{try{const value=projectStorage.getItem(tabKey);return tabs.some(([id])=>id===value)?value as Tab:'all'}catch{return 'all'}}
type Drop={id:string;position:'before'|'inside'|'after'}
const foldKey='wasteland-document-tree-open-v1',dragType='application/wasteland-setting'
function savedOpen(){try{const value=JSON.parse(projectStorage.getItem(foldKey)??'[]');return new Set<string>(Array.isArray(value)?value.filter(id=>typeof id==='string'):[])}catch{return new Set<string>()}}

export function SettingLibraryBrowser({renderCard}:{renderCard?:(entity:Entity)=>ReactNode}={}){
 const app=useAppStore(),[tab,setTab]=useState<Tab>(savedTab),[opened,setOpened]=useState(savedOpen),[creating,setCreating]=useState<{parentId:string|null;type:string}|null>(null),[dragging,setDragging]=useState(''),[drop,setDrop]=useState<Drop|null>(null),[error,setError]=useState('')
 const [tag,setTag]=useState('')
 const all=useMemo(()=>app.project.entities.filter(isDossierEntity),[app.project.entities])
 const tags=useMemo(()=>[...new Set(all.flatMap(entity=>entity.tags))].sort((a,b)=>a.localeCompare(b,'zh-CN')),[all])
 useEffect(()=>{if(app.quickCreateOpen){setCreating({parentId:null,type:tabs.find(([id])=>id===tab)?.[2]??'article'});app.setQuickCreateOpen(false)}},[app.quickCreateOpen,app.setQuickCreateOpen,tab])
 const query=app.search.trim().toLocaleLowerCase(),selected=app.selection?.kind==='entity'?all.find(entity=>entity.id===app.selection!.id):undefined
 const children=useMemo(()=>{const result=new Map<string|null,Entity[]>();for(const entity of all){const parent=settingParent(app.project,entity);result.set(parent,[...result.get(parent)??[],entity])}return result},[all,app.project.entities])
 const saveOpen=(next:Set<string>)=>{setOpened(next);try{projectStorage.setItem(foldKey,JSON.stringify([...next]))}catch{/* Expansion is local display state only. */}}
 const open=(id:string)=>{app.select({kind:'entity',id});const next=new Set(opened);for(const parent of settingPath(app.project,id))next.add(parent.id);saveOpen(next);setError('')}
 const startCreate=(parentId:string|null,template?:string)=>{setCreating({parentId,type:template??(parentId?'article':tabs.find(([id])=>id===tab)?.[2]??'article')});if(parentId){setTab('all');const next=new Set(opened);for(const parent of settingPath(app.project,parentId))next.add(parent.id);saveOpen(next)}}
 const toggle=(id:string)=>{const next=new Set(opened);if(next.has(id))next.delete(id);else next.add(id);saveOpen(next)}
 const matches=(entity:Entity,seen=new Set<string>()):boolean=>{if(!query||settingSearchText(entity).includes(query))return true;if(seen.has(entity.id))return false;const next=new Set(seen).add(entity.id);return (children.get(entity.id)??[]).some(child=>matches(child,next))}
 const place=(id:string,parentId:string|null,beforeId:string|null)=>{try{app.editSetting({type:'place',id,parentId,beforeId});setError('');if(parentId)saveOpen(new Set(opened).add(parentId))}catch(cause){setError((cause as Error).message)}}
 const finishDrop=(event:DragEvent,entity?:Entity)=>{
  event.preventDefault();event.stopPropagation();const source=event.dataTransfer.getData(dragType)||dragging
  if(source){if(!entity)place(source,null,null);else if(drop?.id===entity.id&&drop.position!=='inside'){const parent=settingParent(app.project,entity),siblings=settingChildren(app.project,parent),index=siblings.findIndex(item=>item.id===entity.id);place(source,parent,drop.position==='before'?entity.id:siblings[index+1]?.id??null)}else place(source,entity.id,null)}
  setDragging('');setDrop(null)
 }
 const moveWithKeyboard=(event:KeyboardEvent,entity:Entity)=>{
  if(event.target!==event.currentTarget)return
  if(event.altKey&&(event.key==='ArrowUp'||event.key==='ArrowDown')){event.preventDefault();event.stopPropagation();const parent=settingParent(app.project,entity),siblings=settingChildren(app.project,parent),index=siblings.findIndex(item=>item.id===entity.id),offset=event.key==='ArrowUp'?-1:1;if(index+offset>=0&&index+offset<siblings.length)place(entity.id,parent,offset<0?siblings[index-1].id:siblings[index+2]?.id??null);return}
  if(['Enter',' ','ArrowRight','ArrowLeft'].includes(event.key)){event.preventDefault();event.stopPropagation();if(event.key==='Enter'||event.key===' ')open(entity.id);else if(event.key==='ArrowRight')saveOpen(new Set(opened).add(entity.id));else if(opened.has(entity.id))toggle(entity.id);else{const parent=settingParent(app.project,entity);if(parent)open(parent)}}
 }
 const node=(entity:Entity,level=0,ancestors:string[]=[],flat=false,force=false):ReactNode=>{
  if(ancestors.includes(entity.id)||(!force&&!matches(entity)))return null
  const nested=flat?[]:children.get(entity.id)??[],expanded=!!query||opened.has(entity.id),position=drop?.id===entity.id?drop.position:''
  return <div key={entity.id} role="treeitem" aria-expanded={nested.length?expanded:undefined} aria-selected={selected?.id===entity.id} className="document-tree-node" data-setting-node={entity.id}>
   <div tabIndex={0} className={`document-tree-row ${selected?.id===entity.id?'selected':''} ${position?'drop-'+position:''}`} style={{paddingLeft:8+level*16}} onKeyDown={event=>moveWithKeyboard(event,entity)} onDragOver={event=>{if(!dragging&&!event.dataTransfer.types.includes(dragType))return;event.preventDefault();event.stopPropagation();const box=event.currentTarget.getBoundingClientRect(),ratio=(event.clientY-box.top)/box.height;setDrop({id:entity.id,position:ratio<.25?'before':ratio>.75?'after':'inside'})}} onDrop={event=>finishDrop(event,entity)}>
    <button className="document-drag" draggable aria-label={`拖动文档：${entity.name}`} title="拖动整理；聚焦行后可用 Alt+↑/↓ 排序" onDragStart={event=>{event.dataTransfer.setData(dragType,entity.id);event.dataTransfer.effectAllowed='move';setDragging(entity.id)}} onDragEnd={()=>{setDragging('');setDrop(null)}}><GripVertical size={13}/></button>
    <button className="document-fold" aria-label={`${expanded?'收起':'展开'}：${entity.name}`} disabled={!nested.length} onClick={()=>toggle(entity.id)}>{nested.length?(expanded?<ChevronDown size={14}/>:<ChevronRight size={14}/>):<FileText size={13}/>}</button>
    <button className="document-node-name" title={entity.name} onClick={()=>open(entity.id)}>{entity.name}</button>
    <button className="document-node-add" aria-label={`在「${entity.name}」下新增文档`} title="添加下级文档" onClick={()=>startCreate(entity.id)}><Plus size={15}/></button>
   </div>
   {expanded&&nested.length>0&&<div role="group">{nested.map(child=>node(child,level+1,[...ancestors,entity.id],false,force||!!query&&settingSearchText(entity).includes(query)))}</div>}
  </div>
 }
 const inCategory=(entity:Entity,id:Tab)=>id==='all'||(id==='characters'?entity.type==='Character':id==='stories'?entity.type==='Thread'&&entity.threadType!=='world':id==='factions'?entity.type==='Faction':id==='offstage'?entity.type==='Secret'&&entity.informationKind==='offstage':id==='mysteries'?entity.type==='Secret'&&entity.informationKind!=='offstage':id==='foreshadow'?entity.type==='Secret'&&hasForeshadowing(app.project,entity):id==='locations'?entity.type==='Location':id==='history'?entity.type==='Thread'&&entity.threadType==='world':id==='rules'?entity.type==='WorldRule':id==='lore'?entity.type==='Lore':id==='abilities'?entity.type==='Ability':entity.type==='Artifact')
 const filtered=all.filter(entity=>inCategory(entity,tab)&&(!tag||entity.tags.includes(tag)))
 const roots=tab==='all'&&!tag?children.get(null)??[]:filtered
 const counts=Object.fromEntries(tabs.map(([id])=>[id,all.filter(entity=>inCategory(entity,id)).length])) as Record<Tab,number>
 const board=filtered.filter(entity=>!query||settingSearchText(entity).includes(query))
 const changeCategory=(id:Tab)=>{setTab(id);setCreating(null);app.select(null);try{projectStorage.setItem(tabKey,id)}catch{}}
 const label=tabs.find(([id])=>id===tab)?.[1]??'全部设定'
 const main=useRef<HTMLElement>(null),scrollKey='wasteland-library-scroll:'+app.project.id+':'+tab+':'+(selected?.id??'board')
 useEffect(()=>{try{const value=Number(projectStorage.getItem(scrollKey)??0);if(main.current)main.current.scrollTop=Number.isFinite(value)?value:0}catch{/* Browsing still works when local display storage is unavailable. */}},[scrollKey])
 return <section className="settings-workspace">
  <aside className="document-sidebar" aria-label="设定文档目录">
   <div className="document-sidebar-heading"><h1>设定集</h1><button aria-label="新建模块" title="新建顶层模块" onClick={()=>startCreate(null)}><Plus size={18}/></button></div>
   <div className="document-tabs" role="tablist" aria-label="设定快捷入口">{tabs.map(([id,label])=><button key={id} role="tab" aria-selected={tab===id} onClick={()=>changeCategory(id)}>{label}<small>{counts[id]}</small></button>)}</div>
   <input className="document-search" aria-label="搜索设定全文" placeholder="搜索名称或正文…" value={app.search} onChange={event=>app.setSearch(event.target.value)}/>
   {!!tags.length&&<select aria-label="自定义分类标签" value={tag} onChange={event=>{setTag(event.target.value);app.select(null)}}>
     <option value="">全部标签</option>{tags.map(label=><option key={label}>{label}</option>)}
   </select>}
   <div className="document-tree-tools"><button onClick={()=>startCreate(selected?.id??null,'graph')}>新建关系图</button><button onClick={()=>saveOpen(new Set(all.map(entity=>entity.id)))}>展开全部</button><button onClick={()=>saveOpen(new Set())}>收起全部</button></div>
   {creating&&<section className="document-create" aria-label="新建文档"><strong>{creating.parentId?`添加到「${all.find(entity=>entity.id===creating.parentId)?.name??'文档'}」`:'新建顶层模块'}</strong><NewSettingForm key={(creating.parentId??'root')+creating.type} parentId={creating.parentId} initialType={creating.type} onCreated={id=>{app.setSearch('');open(id);setCreating(null)}} onCancel={()=>setCreating(null)}/></section>}
   <div className="document-tree-scroll"><div role="tree" aria-label="文档层级">{roots.map(entity=>node(entity,0,[],tab!=='all'))}</div>{!roots.some(entity=>matches(entity))&&<p className="document-tree-empty">{query?'没有匹配的内容。':tab==='characters'?'还没有人物，可用右上角加号创建。':tab==='stories'?'还没有故事线，可用右上角加号创建。':'点右上角 ＋，新建第一个模块。'}</p>}<div className={`document-root-drop ${dragging?'drag-active':''}`} onDragOver={event=>{if(dragging){event.preventDefault();setDrop(null)}}} onDrop={event=>finishDrop(event)}>{dragging?'拖到这里，移为顶层模块':'每个 ＋ 都能继续添加下级'}</div></div>
   {error&&<p className="document-tree-error" role="alert">{error}</p>}
  </aside>
  <main ref={main} className="document-main" aria-label="设定文档编辑区" onScroll={event=>{try{projectStorage.setItem(scrollKey,String(event.currentTarget.scrollTop))}catch{}}}>{selected?<><div className="document-back-actions">{app.selectionHistory.length>0&&<button aria-label="返回上一级" onClick={app.backSelection}>← 返回上一级</button>}<button onClick={()=>app.select(null)}>← 返回看板</button></div><nav className="document-breadcrumbs" aria-label="文档路径"><span>设定集</span>{settingPath(app.project,selected.id).map(entity=><span key={entity.id}> / <button onClick={()=>open(entity.id)}>{entity.name}</button></span>)}</nav><SettingDocumentEditor key={selected.id} entity={selected}/></>:<section className="setting-board" aria-label="设定看板"><header><div><h2>{label}</h2><small>{board.length} 份资料</small></div><button onClick={()=>startCreate(null)}>＋ 新建设定</button></header><div className="author-cards setting-board-cards">{board.map(entity=><div key={entity.id} className="setting-board-item">{renderCard?renderCard(entity):<article className="author-card"><h3>{entity.name}</h3><p className="preserve-text">{entity.description}</p><button onClick={()=>open(entity.id)}>编辑</button></article>}<DossierContent entity={entity}/></div>)}</div>{!board.length&&<p className="document-tree-empty">{query?'没有匹配的设定。':'这个分类还没有资料，可以直接新建。'}</p>}</section>}</main>
 </section>
}
