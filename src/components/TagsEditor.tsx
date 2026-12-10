import {useId,useState} from 'react'
import {normalizeTags} from '../character-tags'
export function TagsEditor({value,options,onChange,label='标签'}:{value:string[];options:string[];onChange:(tags:string[])=>void;label?:string}){
 const [text,setText]=useState(''),list=useId()
 const add=()=>{const tags=normalizeTags([...value,...text.split(/[,，\n]/)]);if(tags.length!==value.length)onChange(tags);setText('')}
 return <div className="tags-editor"><div className="tag-pills">{value.map(tag=><span className="tag-pill" key={tag}>{tag}<button type="button" aria-label={`移除标签：${tag}`} onClick={()=>onChange(value.filter(t=>t!==tag))}>×</button></span>)}{!value.length&&<small>还没有标签</small>}</div><div className="tag-input-row"><input aria-label={`自定义${label}`} value={text} list={list} placeholder="输入自定义标签，回车添加" onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();add()}}}/><button type="button" disabled={!text.trim()} onClick={add}>添加</button><datalist id={list}>{options.filter(tag=>!value.includes(tag)).map(tag=><option key={tag} value={tag}/>)}</datalist></div></div>
}
