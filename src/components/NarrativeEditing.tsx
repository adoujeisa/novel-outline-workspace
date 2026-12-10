import {useAppStore} from '../store'
import {narrativeEvidence} from '../narrative'
import {EventConnections} from './TopologyLinkEditor'
import type {StoryEvent} from '../types'

export function NarrativeEditor({event}:{event:StoryEvent}){return <EventConnections eventId={event.id}/>}
export function ImportedIdeas(){
 const app=useAppStore(),ideas=narrativeEvidence(app.project).importedIdeas??[]
 if(!ideas.length)return null
 const update=(id:string,patch:{title?:string;text?:string})=>app.updateNarrativeData({importedIdeas:ideas.map(i=>i.id===id?{...i,...patch}:i)})
 return <details className="imported-ideas"><summary>本次整理的草案与灵感 · {ideas.length} 条（随项目保存）</summary><p>与原有灵感簿分别保留；这些记录不是已采用的正典，可直接修改。</p><div className="author-cards">{ideas.filter(i=>(i.title+i.text).includes(app.search)).map(i=><article className="author-card" key={i.id}><small>{i.group}</small><input aria-label="整理灵感标题" value={i.title} onChange={e=>update(i.id,{title:e.target.value})}/><textarea aria-label="整理灵感内容" rows={7} value={i.text} onChange={e=>update(i.id,{text:e.target.value})}/></article>)}</div></details>
}
