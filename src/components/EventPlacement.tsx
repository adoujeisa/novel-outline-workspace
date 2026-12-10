import {useAppStore} from '../store'
import {storyStages,stageForEvent} from '../story-structure'
import {useStructureUI} from '../structure-ui'
import type {StoryEvent} from '../types'
export function EventPlacement({event}:{event:StoryEvent}){
 const app=useAppStore(),stages=storyStages(app.project,event.volumeId??''),stage=stageForEvent(app.project,event)
 return <div className="field-grid"><label className="field"><span>篇章</span><select aria-label="事件所属篇章" value={event.volumeId??''} onChange={e=>app.assignEventVolume(event.id,e.target.value||null)}><option value="">未定篇章</option>{app.project.volumes.map(v=><option key={v.id} value={v.id}>{v.title}</option>)}</select></label><label className="field"><span>阶段</span><select aria-label="事件所属阶段" value={stage?.id??''} onChange={e=>app.assignEventStage(event.id,e.target.value||null)}><option value="">暂不分阶段</option>{stages.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label><button className="add-inline" onClick={()=>useStructureUI.getState().open(event.volumeId??undefined)}>篇章管理</button></div>
}
