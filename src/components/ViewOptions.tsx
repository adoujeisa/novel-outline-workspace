import {readerEvent} from '../information-model'
import {useAppStore} from '../store'
import {useAuthorUI} from '../author-ui'
import {defaultReaderCursor,eventsThrough,lineLabels,needsBasicReaderView,orderedEvents,type LineKind,type Perspective} from '../author-view'
import {readingOrder,narrativeEvidence,isMacro} from '../narrative'
export function AuthorToolbar() {
  const { project, select, setInspectorOpen } = useAppStore(), ui = useAuthorUI()
  const events = (narrativeEvidence(project).appliedPackages.length?readingOrder(project).filter(e=>!isMacro(e)):orderedEvents(project)).filter(e=>(ui.perspective==='character'||readerEvent(e))&&e.volumeId&&e.placementStatus!=='unplaced'&&e.existenceStatus!=='rejected'), author = ui.perspective === 'author'
  const hasKnowledge=eventsThrough(project,ui.cursorId).some(e=>e.knowledgeChanges.some(k=>k.subjectId===ui.characterId))
  return <div className="author-toolbar">
    <div className="author-control-row"><span>视角</span><div className="segmented">{([['author','作者'],['reader','读者·首读'],['reread','读者·回看'],['character','角色']] as [Perspective,string][]).map(([id,label])=><button key={id} className={ui.perspective===id?'active':''} onClick={()=>{ ui.change({perspective:id,cursorId:events.some(e=>e.id===ui.cursorId)?ui.cursorId:defaultReaderCursor(project),routeIds:[],highlightId:'',...(id!=='author'?{lines:['plot','character','mystery'] as LineKind[]}:{} )}); select(null); setInspectorOpen(false) }}>{label}</button>)}</div>
      {ui.perspective==='character' && <select aria-label="选择角色" value={ui.characterId} onChange={e=>ui.change({characterId:e.target.value,routeIds:[]})}><option value="">选择人物</option>{project.entities.filter(e=>e.type==='Character').map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select>}
      {!author&&<><select aria-label="时间游标按卷" value={project.events.find(e=>e.id===ui.cursorId)?.volumeId??''} onChange={e=>ui.change({cursorId:events.filter(v=>v.volumeId===e.target.value).at(-1)?.id??'',routeIds:[]})}><option value="">时间游标：选择卷</option>{project.volumes.map((v,i)=><option key={v.id} value={v.id}>第 {i+1} 卷{author?` · ${v.title}`:''}</option>)}</select>
      <select aria-label="时间游标按事件" value={ui.cursorId} onChange={e=>ui.change({cursorId:e.target.value,routeIds:[]})}><option value="">选择截止事件</option>{events.map((e,i)=><option key={e.id} value={e.id}>{author?e.title:`场景 ${i+1}`}</option>)}</select>
    </>} </div>
    <div className="author-control-row line-family-controls"><span>线路</span>{(Object.entries(lineLabels) as [LineKind,string][]).map(([id,label])=><label key={id}><input type="checkbox" checked={ui.lines.includes(id)} onChange={()=>ui.change({lines:ui.lines.includes(id)?ui.lines.filter(k=>k!==id):[...ui.lines,id],routeIds:[]})}/>{label}</label>)}</div>
    {author ? <div className="author-control-row overlay-controls"><span>辅助层</span><label><input type="checkbox" checked={ui.relationship} onChange={e=>ui.change({relationship:e.target.checked})}/>关系变化</label><label><input type="checkbox" checked={ui.growth} onChange={e=>ui.change({growth:e.target.checked})}/>事件符号</label><label><input type="checkbox" checked={ui.themes} onChange={e=>ui.change({themes:e.target.checked})}/>主题</label><select aria-label="查看器物去向" value={ui.artifactId} onChange={e=>ui.change({artifactId:e.target.value})}><option value="">器物去向：不显示</option>{project.entities.filter(e=>e.type==='Artifact').map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></div> : <p className="view-notice">{ui.perspective==='reread'?'仅在截止事件前已揭晓的线索使用回看名称。':'只显示截至当前事件的可见结果、线索标记和已录入知情状态。'} 此模式只读；作者真相与未来回收已隐藏。</p>}
    {(ui.perspective==='reader'||ui.perspective==='reread')&&needsBasicReaderView(project,ui.cursorId)&&<p className="view-notice basic-reader-notice">当前为基础首读视图，详细知情状态尚未完全录入。缺少摘要的场景保留占位，不补写剧情；可见事件线仅表示阅读顺序。</p>}
    {ui.perspective==='character'&&!hasKnowledge&&<p className="view-notice">尚未录入人物知情状态；仅显示已记录的亲历，不推断隐藏答案。</p>}
  </div>
}
