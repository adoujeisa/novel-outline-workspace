import {useEffect,useLayoutEffect,useRef,useState,type TextareaHTMLAttributes} from 'react'
import {cn} from '../author-view'
import {useAppStore} from '../store'
import {registerBufferedEditor} from '../local-workspace'
import type {AbilityStage,Entity,KnowledgeState,StoryEvent} from '../types'

export function BufferedTextarea({value,onCommit,autoResize=false,...props}:Omit<TextareaHTMLAttributes<HTMLTextAreaElement>,'value'|'onChange'> & {value:string;onCommit:(value:string)=>void;autoResize?:boolean}) {
  const [text,setText]=useState(value),focused=useRef(false),composing=useRef(false),element=useRef<HTMLTextAreaElement>(null),latest=useRef({text,value,onCommit}),timer=useRef<ReturnType<typeof setTimeout>|null>(null)
  latest.current={text,value,onCommit}
  const flush=()=>{if(timer.current)clearTimeout(timer.current);timer.current=null;const item=latest.current;if(item.text!==item.value)item.onCommit(item.text)}
  useEffect(()=>registerBufferedEditor(flush),[])
  useEffect(()=>{if(!focused.current)setText(value)},[value])
  useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);const item=latest.current;if(item.text!==item.value)item.onCommit(item.text)},[])
  useEffect(()=>{const beforeUnload=(event:BeforeUnloadEvent)=>{const item=latest.current;if(item.text!==item.value){flush();event.preventDefault();event.returnValue=''}};window.addEventListener('beforeunload',beforeUnload);return()=>window.removeEventListener('beforeunload',beforeUnload)},[])
  useLayoutEffect(()=>{const node=element.current;if(autoResize&&node){node.style.height='auto';node.style.height=node.scrollHeight+'px'}},[autoResize,text])
  return <textarea {...props} ref={element} value={text} onFocus={event=>{focused.current=true;props.onFocus?.(event)}} onChange={event=>{
    const next=event.target.value;setText(next);latest.current={...latest.current,text:next};if(timer.current)clearTimeout(timer.current);if(!composing.current)timer.current=setTimeout(flush,350)
  }} onCompositionStart={event=>{composing.current=true;if(timer.current)clearTimeout(timer.current);props.onCompositionStart?.(event)}} onCompositionEnd={event=>{composing.current=false;const next=event.currentTarget.value;setText(next);latest.current={...latest.current,text:next};if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(flush,350);props.onCompositionEnd?.(event)}} onBlur={event=>{focused.current=false;flush();props.onBlur?.(event)}}/>
}

const knowledgeStates:KnowledgeState[]=['unknown','suspects','misunderstands','knowsPartially','knowsConfirmed']
export function KnowledgeEditor({event}:{event:StoryEvent}) {
  const {project,updateEvent}=useAppStore(),secrets=project.entities.filter(item=>item.type==='Secret'),people=project.entities.filter(item=>item.type==='Character')
  const update=(index:number,patch:Partial<StoryEvent['knowledgeChanges'][number]>)=>{
    const current=useAppStore.getState().project.events.find(item=>item.id===event.id);if(!current)return
    updateEvent(event.id,{knowledgeChanges:current.knowledgeChanges.map((item,i)=>i===index?{...item,...patch}:item)})
  }
  return <div className="knowledge-editor"><p className="section-help">记录谁在这个事件中知道了什么；作者记录只进入作者视角；读者记录同步到首读与回看视角，角色记录只影响对应角色。幕后事件中的记录不会直接透露给读者。</p>{event.knowledgeChanges.map((change,index)=><article className="editor-record" key={index}>
    <label>涉及谜团／伏笔／暗线<select aria-label={`知情变化 ${index+1} 的谜团`} value={change.secretId} onChange={e=>update(index,{secretId:e.target.value})}>{secrets.map(secret=><option value={secret.id} key={secret.id}>{secret.name}</option>)}</select></label>
    <label>谁知道<select aria-label={`知情变化 ${index+1} 的主体`} value={change.subjectId} onChange={e=>update(index,{subjectId:e.target.value})}><option value="AUTHOR">作者</option><option value="READER">读者</option>{people.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
    <div className="field-grid"><label>此前<select aria-label={`知情变化 ${index+1} 的此前状态`} value={change.before} onChange={e=>update(index,{before:e.target.value as KnowledgeState})}>{knowledgeStates.map(state=><option key={state} value={state}>{change.subjectId==='AUTHOR'?({unknown:'尚未确定',suspects:'暂定方向',misunderstands:'旧案待修正',knowsPartially:'部分确定',knowsConfirmed:'已确定'}[state]):cn(state)}</option>)}</select></label><label>此后<select aria-label={`知情变化 ${index+1} 的此后状态`} value={change.after} onChange={e=>update(index,{after:e.target.value as KnowledgeState})}>{knowledgeStates.map(state=><option key={state} value={state}>{change.subjectId==='AUTHOR'?({unknown:'尚未确定',suspects:'暂定方向',misunderstands:'旧案待修正',knowsPartially:'部分确定',knowsConfirmed:'已确定'}[state]):cn(state)}</option>)}</select></label></div>
    <label>{change.subjectId==='AUTHOR'?'作者决定／真相记录':'如何得知'}<BufferedTextarea aria-label={`知情变化 ${index+1} 的依据`} value={change.evidence} onCommit={evidence=>update(index,{evidence})} rows={2}/></label>
    <button onClick={()=>updateEvent(event.id,{knowledgeChanges:event.knowledgeChanges.filter((_,i)=>i!==index)})}>移除这项知情变化</button>
  </article>)}<button className="add-inline" disabled={!secrets.length} onClick={()=>updateEvent(event.id,{knowledgeChanges:[...event.knowledgeChanges,{secretId:secrets[0].id,subjectId:'READER',before:'unknown',after:'suspects',evidence:'',sourceRefs:[]}]})}>＋ 添加知情变化</button></div>
}

export function AbilityStagesEditor({entity}:{entity:Entity}) {
  const {project,updateEntity}=useAppStore(),stages=entity.stages??[]
  const update=(id:string,patch:Partial<AbilityStage>)=>{const current=useAppStore.getState().project.entities.find(item=>item.id===entity.id);if(current)updateEntity(entity.id,{stages:(current.stages??[]).map(stage=>stage.id===id?{...stage,...patch}:stage)})}
  const eventOptions=<><option value="">尚未指定</option>{project.events.filter(event=>['scene','moment'].includes(event.granularity)).map(event=><option key={event.id} value={event.id}>{event.title}</option>)}</>
  return <div className="ability-stages-editor">{stages.map((stage,index)=><article className="editor-record" key={stage.id}>
    <label>阶段名称<input aria-label={`能力阶段 ${index+1} 名称`} value={stage.name} onChange={e=>update(stage.id,{name:e.target.value})}/></label>
    <label>阶段设定<BufferedTextarea rows={3} aria-label={`能力阶段 ${index+1} 设定`} value={stage.description} onCommit={description=>update(stage.id,{description})}/></label>
    <div className="field-grid"><label>开始事件<select value={stage.validFromEventId??''} onChange={e=>update(stage.id,{validFromEventId:e.target.value||null})}>{eventOptions}</select></label><label>结束事件<select value={stage.validToEventId??''} onChange={e=>update(stage.id,{validToEventId:e.target.value||null})}>{eventOptions}</select></label></div>
    <label>设定状态<select value={stage.canonStatus} onChange={e=>update(stage.id,{canonStatus:e.target.value as AbilityStage['canonStatus']})}><option value="draft">待定</option><option value="confirmed">设定</option><option value="speculative">推测</option><option value="deprecated">已弃用</option></select></label>
    {(['manifestations','limits','costs','bodyEffects'] as const).map((field,i)=><label key={field}>{['表现','限制','代价','身体影响'][i]}<BufferedTextarea rows={2} value={stage[field].join('\n')} onCommit={value=>update(stage.id,{[field]:value.split('\n').map(line=>line.trim()).filter(Boolean)})}/></label>)}
    <label>持有者的理解<BufferedTextarea rows={2} value={stage.understandingByOwner??''} onCommit={understandingByOwner=>update(stage.id,{understandingByOwner:understandingByOwner||null})}/></label>
    <button onClick={()=>{if(window.confirm(`移除阶段“${stage.name}”？可通过撤销恢复。`))updateEntity(entity.id,{stages:stages.filter(item=>item.id!==stage.id)})}}>移除阶段</button>
  </article>)}<button className="add-inline" onClick={()=>updateEntity(entity.id,{stages:[...stages,{id:'STAGE-'+crypto.randomUUID(),name:`阶段 ${stages.length+1}`,description:'',understandingByOwner:null,manifestations:[],limits:[],costs:[],bodyEffects:[],validFromEventId:null,validToEventId:null,sourceRefs:[],canonStatus:'draft'}]})}>＋ 添加能力阶段</button></div>
}
