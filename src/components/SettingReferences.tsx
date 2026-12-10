import {lazy,Suspense,useRef,useState,type ReactNode,type TextareaHTMLAttributes} from 'react'
import {createPortal} from 'react-dom'
import {useAppStore} from '../store'
import {useAuthorUI} from '../author-ui'
import {insertSettingReference,readableReferenceText,referenceParts,settingBacklinks,settingFieldText,settingTarget,settingTargets,type SettingTextField} from '../setting-references'
import type {Entity} from '../types'
import type {SettingTarget} from '../setting-content-types'
import {BufferedTextarea} from './EditorFields'
import {useKeyboardScope} from './useKeyboardScope'
import './setting-references.css'

const OriginalEventEditor=lazy(()=>import('./Inspector').then(module=>({default:module.EventInspector})))

export function SettingDialog({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}){
 const root=useRef<HTMLDivElement>(null)
 useKeyboardScope(root,{dialog:true,onCancel:onClose})
 return createPortal(<div className="setting-dialog-shade"><div ref={root} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="setting-dialog"><header><h2>{title}</h2><button onClick={onClose}>返回原文</button></header>{children}</div></div>,document.body)
}

export function SettingTargetPicker({onChoose,onClose,withNote=false,title,confirmLabel}:{onChoose:(target:SettingTarget,note:string)=>void;onClose:()=>void;withNote?:boolean;title?:string;confirmLabel?:string}){
 const project=useAppStore(state=>state.project),[query,setQuery]=useState(''),[chosen,setChosen]=useState(''),[note,setNote]=useState('')
 const items=settingTargets(project),filtered=items.filter(item=>item.search.includes(query.trim().toLocaleLowerCase())),item=filtered.find(item=>JSON.stringify(item.target)===chosen)
 const author=useAuthorUI(state=>state.perspective)==='author'
 if(!author)return null
 return <SettingDialog title={title??(withNote?'插入内部引用':'添加引用节点')} onClose={onClose}><label>搜索资料<input autoFocus aria-label="搜索引用资料" value={query} onChange={event=>{setQuery(event.target.value);setChosen('')}} placeholder="名称、别名或标签"/></label><select size={9} aria-label="引用目标" value={chosen} onChange={event=>setChosen(event.target.value)}><option value="">{filtered.length?'选择一份资料…':'没有匹配的资料'}</option>{filtered.map(item=><option key={JSON.stringify(item.target)} value={JSON.stringify(item.target)}>{item.name} · {item.category}</option>)}</select>{withNote&&<label>引用说明（可选）<textarea aria-label="引用说明（可选）" rows={2} value={note} onChange={event=>setNote(event.target.value)}/></label>}<footer><button onClick={onClose}>取消</button><button disabled={!item} onClick={()=>item&&onChoose(item.target,note.trim())}>{confirmLabel??(withNote?'插入引用':'添加节点')}</button></footer></SettingDialog>
}

export function SettingTargetLink({target,label,note,className=''}:{target:SettingTarget;label?:string;note?:string;className?:string}){
 const app=useAppStore(),author=useAuthorUI(state=>state.perspective)==='author',[hover,setHover]=useState<{left:number;top:number}|null>(null),[eventOpen,setEventOpen]=useState(false),button=useRef<HTMLButtonElement>(null)
 // These are authoring tools. Never expose an author summary in reader/character UI.
 const resolved=author?settingTarget(app.project,target):null
 const show=()=>{const rect=button.current?.getBoundingClientRect();if(rect)setHover({left:Math.max(8,Math.min(rect.left,window.innerWidth-336)),top:Math.max(8,Math.min(rect.bottom+8,window.innerHeight-250))})}
 const entity=target.kind==='entity'?app.project.entities.find(item=>item.id===target.id):undefined
 const summary=resolved?readableReferenceText(app.project,resolved.summary,entity).slice(0,280):''
 return <><button ref={button} type="button" className={`setting-internal-link ${!resolved?'broken':''} ${className}`} aria-disabled={!resolved} onMouseEnter={show} onMouseLeave={()=>setHover(null)} onFocus={show} onBlur={()=>setHover(null)} onClick={()=>{setHover(null);if(!resolved)return;if(target.kind==='entity')app.select({kind:'entity',id:target.id});else setEventOpen(true)}}>{label||resolved?.name||'引用资料已不可用'}{!resolved&&author?'（失效）':''}</button>{hover&&author&&createPortal(<aside className="setting-reference-preview" role="tooltip" style={hover}><strong>{resolved?.name??'引用资料已不可用'}</strong><small>{resolved?resolved.category+' · '+resolved.status:'目标可能已删除；引用编号仍被保留。'}</small><p>{summary||'尚未填写简介。'}</p>{note&&<p className="setting-reference-note">本处说明：{note}</p>}</aside>,document.body)}{eventOpen&&author&&<SettingDialog title="故事事件" onClose={()=>setEventOpen(false)}>{app.project.events.find(event=>event.id===target.id)?<Suspense fallback={<p>正在打开事件…</p>}><OriginalEventEditor event={app.project.events.find(event=>event.id===target.id)!}/></Suspense>:<p>此事件已不存在。</p>}</SettingDialog>}</>
}

export function SettingReferenceText({text,entity}:{text:string;entity:Entity}){
 return <>{referenceParts(text,entity.internalReferences).map((part,index)=>part.reference?<SettingTargetLink key={index} target={part.reference.target} label={part.reference.label} note={part.reference.note}/>:<span key={index}>{part.text}</span>)}</>
}

// Browsing state survives a reference round trip, without entering ProjectData.
const readingModes=new Map<string,boolean>()
type TextProps=TextareaHTMLAttributes<HTMLTextAreaElement>&{entity:Entity;field:SettingTextField;label:string;onCommit:(value:string)=>void}
export function SettingReferenceEditor({entity,field,label,onCommit,...props}:TextProps){
 const app=useAppStore(),modeKey=app.project.id+':'+entity.id+':'+field,root=useRef<HTMLDivElement>(null),[reading,changeReading]=useState(()=>readingModes.get(modeKey)??false),[selection,setSelection]=useState<{text:string;start:number;end:number}|null>(null),[picking,setPicking]=useState(false),[error,setError]=useState('')
 const setReading=(value:boolean)=>{readingModes.set(modeKey,value);changeReading(value)}
 const text=settingFieldText(entity,field),author=useAuthorUI(state=>state.perspective)==='author'
 const canEdit=app.hydrated&&!app.loadError&&!app.operationBusy&&app.saveState!=='error'&&author
 const references=referenceParts(text,entity.internalReferences).flatMap(part=>part.reference?[part.reference]:[]).filter((ref,index,all)=>all.findIndex(other=>other.id===ref.id)===index)
 const capture=()=>{const input=root.current?.querySelector('textarea');setSelection(input?{text:input.value,start:input.selectionStart,end:input.selectionEnd}:{text,start:text.length,end:text.length})}
 const choose=(target:SettingTarget,note:string)=>{
  const latest=useAppStore.getState(),source=latest.project.entities.find(item=>item.id===entity.id)
  if(!source||!selection||!canEdit)return
  try{const selected=selection.text.slice(selection.start,selection.end),isMarker=/\[\[ref:/.test(selected);latest.updateEntity(entity.id,insertSettingReference(source,field,selection.text,selection.start,selection.end,{id:crypto.randomUUID(),target,...(selected&&!isMarker?{label:selected}:{}),...(note?{note}:{})}));setPicking(false);setReading(true);setError('')}catch(cause){setError((cause as Error).message);setPicking(false)}
 }
 return <div ref={root} className="setting-reference-editor"><div className="setting-reference-tools"><span>{label}</span>{author&&<><button type="button" onClick={()=>setReading(!reading)}>{reading?'继续编辑':'阅读预览'}</button><button type="button" disabled={!canEdit||reading} onMouseDown={capture} onClick={()=>{if(!selection)capture();setPicking(true)}}>插入内部引用</button></>}</div>{reading?<div className="setting-reference-reader" aria-label={String(props['aria-label'])+'阅读预览'}><SettingReferenceText text={text} entity={entity}/>{!text&&<small>尚未填写正文。</small>}</div>:<BufferedTextarea {...props} aria-label={props['aria-label']??label} value={text} onCommit={onCommit} onSelect={capture} onKeyUp={capture}/>}<small className="setting-reference-edit-hint">{references.length>0&&!reading?'引用标记会在阅读预览中显示为链接；可完整删除标记来移除本处引用。':''}</small>{references.length>0&&author&&<details className="setting-reference-notes"><summary>本段引用说明 · {references.length}</summary>{references.map(ref=><label key={ref.id}>{ref.label||settingTarget(app.project,ref.target)?.name||'失效引用'}<BufferedTextarea rows={2} aria-label={`引用说明：${ref.id}`} placeholder="引用说明可留空" value={ref.note??''} onCommit={note=>{const state=useAppStore.getState(),source=state.project.entities.find(item=>item.id===entity.id);if(source&&canEdit)state.updateEntity(entity.id,{internalReferences:(source.internalReferences??[]).map(item=>item.id===ref.id?{...item,note}:item)})}}/></label>)}</details>}{error&&<p role="alert">{error}</p>}{picking&&<SettingTargetPicker withNote onChoose={choose} onClose={()=>setPicking(false)}/>}</div>
}

export function SettingBacklinks({entity}:{entity:Entity}){
 const project=useAppStore(state=>state.project),author=useAuthorUI(state=>state.perspective)==='author'
 if(!author)return null
 const backlinks=settingBacklinks(project,{kind:'entity',id:entity.id})
 return <details className="document-more setting-backlinks"><summary>哪些资料引用了我？ · {backlinks.length}</summary>{backlinks.map(link=><div key={link.key}><SettingTargetLink target={{kind:'entity',id:link.sourceId}} label={link.sourceName}/><p>{link.context}</p></div>)}{!backlinks.length&&<p className="setting-help">还没有正文引用或关系图节点引用。</p>}</details>
}
