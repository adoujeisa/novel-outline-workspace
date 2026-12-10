import {ConnectionOverlay} from './components/TopologyLinkEditor'
import {StoryStructureManager} from './components/StoryStructureManager'
import {storyStages} from './story-structure'
import './author.css'
import './components/editor-refinements.css'
import {useKeyboardScope} from './components/useKeyboardScope'
import { useEffect, useRef, useState } from 'react'
import {
  Boxes,
  CirclePlus,
  Download,
  Filter,
  Focus,
  GitBranch,
  Import,
  LayoutDashboard,
  Map,
  Maximize2,
  Menu,
  Minimize2,
  Moon,
  Network,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  Search,
  Settings2,
  Workflow,
  Sun,
  Undo2,
  X,
} from 'lucide-react'
import { createSnapshot } from './db'
import { DataHealthPanel, ComparisonPanel } from './components/Panels'
import { Inspector } from './components/Inspector'
import { ForeshadowingWorkbench } from './components/ForeshadowingWorkbench'
import { StoryWorkspace } from './components/StoryWorkspace'
import { AuthorFilterPanel, SettingLibrary, InspirationBook, PendingVersions, AuthorSearch, PerspectiveDetails } from './components/AuthorPanels'
import { useAuthorUI } from './author-ui'
import { useRailUI } from './rail-ui'
import { cn } from './author-view'
import { exportWorkBackup } from './backup'
import { flushBufferedEditors, goToWork } from './local-workspace'
import { saveCurrentWork } from './save-work'
import { BookOpen, Library } from 'lucide-react'
import { useAppStore } from './store'
import { countNarrativeLines, countSettingEntities } from './setting-categories'
import type { EntityType, ThreadType } from './types'

const navItems = [
  { id: 'metro' as const, label: '故事地图', icon: GitBranch },
  { id: 'foreshadowing' as const, label: '叙事线编排', icon: Workflow },
  { id: 'entities' as const, label: '设定集', icon: Boxes },
  { id: 'orphans' as const, label: '灵感簿', icon: LayoutDashboard },
  { id: 'conflicts' as const, label: '待定与版本', icon: Network },
  { id: 'search' as const, label: '搜索', icon: Search },
]


function QuickCreate() {
  const keyboardRoot = useRef<HTMLDivElement>(null)
  const { quickCreateOpen, setQuickCreateOpen, addEvent, addStageEvent, addEntity, updateEntity, project } = useAppStore()
  const [mode, setMode] = useState<'event' | 'entity'>('event')
  const [name, setName] = useState('')
  const rail=useRailUI()
  const [volumeId, setVolumeId] = useState<string | null>(null),[stageId,setStageId]=useState('')
  useEffect(()=>{if(quickCreateOpen){setVolumeId(rail.scope==='first'?project.volumes[0]?.id??null:rail.scope==='all'?null:rail.scope);setStageId(rail.focusStage)}},[quickCreateOpen])
  const [type, setType] = useState<EntityType>('Character')
  const [threadType, setThreadType] = useState<ThreadType>('plot')
  const submit = () => {
    if (!name.trim()) return
    if (mode === 'event') {if(stageId)addStageEvent(name.trim(),stageId);else addEvent({ title: name.trim(), volumeId,placementStatus:volumeId?'movable':'unplaced' })}
    else {
      const id = addEntity({ name: name.trim(), type })
      if (type === 'Thread') updateEntity(id, { threadType })
    }
    setName('')
    setQuickCreateOpen(false)
  }
  useKeyboardScope(keyboardRoot,{dialog:true,enabled:quickCreateOpen,onConfirm:submit,onCancel:()=>setQuickCreateOpen(false)})
  if (!quickCreateOpen) return null
  return <div className="modal-backdrop" onMouseDown={() => setQuickCreateOpen(false)}>
    <div ref={keyboardRoot} tabIndex={-1} role="dialog" aria-modal="true" aria-label="快速记录" className="quick-modal" onMouseDown={(event) => event.stopPropagation()}>
      <div className="modal-title"><div><span className="eyebrow">快速记录</span><h2>先抓住场景，再补因果</h2></div><button onClick={() => setQuickCreateOpen(false)}><X size={18} /></button></div>
      <div className="segmented"><button className={mode === 'event' ? 'active' : ''} onClick={() => setMode('event')}>新事件</button><button className={mode === 'entity' ? 'active' : ''} onClick={() => setMode('entity')}>新设定</button></div>
      <label className="field modal-main-field"><span>{mode === 'event' ? '场景标题' : '设定名称'}</span><input autoFocus value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229 && !event.repeat) submit() }} placeholder={mode === 'event' ? '输入场景标题' : '输入名称'} /></label>
      {mode === 'event' ? <><label className="field"><span>所属篇章</span><select value={volumeId ?? ''} onChange={(event) => {setVolumeId(event.target.value || null);setStageId('')}}><option value="">未定篇章（进入灵感簿）</option>{project.volumes.map((volume) => <option key={volume.id} value={volume.id}>{volume.title}</option>)}</select></label>{volumeId&&<label className="field"><span>放入阶段</span><select aria-label="新事件所属阶段" value={stageId} onChange={e=>setStageId(e.target.value)}><option value="">暂不分阶段</option>{storyStages(project,volumeId).map(stage=><option key={stage.id} value={stage.id}>{stage.title}</option>)}</select></label>}</>
        : <><label className="field"><span>设定类型</span><select value={type} onChange={(event) => setType(event.target.value as EntityType)}>{['Character','Faction','Location','WorldRule','Lore','Ability','Artifact','Secret','Thread'].map((item) => <option key={item} value={item}>{cn(item)}</option>)}</select></label>{type === 'Thread' && <label className="field"><span>叙事线分类</span><select value={threadType} onChange={(event) => setThreadType(event.target.value as ThreadType)}>{['plot','characterArc','faction','mystery','relationship','theme','world'].map((item) => <option key={item} value={item}>{cn(item)}</option>)}</select></label>}</>}
      <div className="modal-actions"><button className="secondary-button" onClick={() => setQuickCreateOpen(false)}>取消</button><button className="primary-button" onClick={submit}><CirclePlus size={16} /> 创建并编辑</button></div>
    </div>
  </div>
}

export default function App() {
  const {
    project, hydrated, loadError, healthReport, saveState, activeView, setView, initialize, selection,
    search, setSearch, filterOpen, setFilterOpen, inspectorOpen, setInspectorOpen,
    setQuickCreateOpen, past, future, undo, redo,
  } = useAppStore()
  const ui = useAuthorUI()
  const railUi = useRailUI()
  const author = ui.perspective === 'author'
  const settingCount = countSettingEntities(project)
  const narrativeLineCount = countNarrativeLines(project)
  const changeView = (view: typeof activeView) => { ui.change({perspective:'author'}); setView(view); setInspectorOpen(false); setFilterOpen(false) }
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [dataMenuOpen, setDataMenuOpen] = useState(false)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => localStorage.getItem('novel-outline/theme') === 'dark' ? 'dark' : 'light')
  const [workspaceFullscreen, setWorkspaceFullscreen] = useState(false)
  const metroFocus = activeView === 'metro' && railUi.focusMode

  const toggleMetroFocus = () => {
    const next = !railUi.focusMode
    railUi.change({ focusMode: next })
    if (next) {
      setSidebarOpen(false)
      setInspectorOpen(false)
      setFilterOpen(false)
      ui.change({ settings: false })
    }
  }

  useEffect(() => { void initialize() }, [initialize])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('novel-outline/theme', theme)
  }, [theme])

  useEffect(() => {
    const onFullscreenChange = () => setWorkspaceFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])

  useEffect(() => {
    if (!hydrated || loadError || saveState !== 'saving') return
    const timer = window.setTimeout(() => { void saveCurrentWork().catch(() => {}) }, 350)
    return () => window.clearTimeout(timer)
  }, [project, hydrated, loadError, saveState])

  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => {
      if (useAppStore.getState().saveState === 'saved') return
      void saveCurrentWork().catch(() => {})
      event.preventDefault()
    }
    if (hydrated && !loadError) window.addEventListener('beforeunload',guard)
    return () => window.removeEventListener('beforeunload',guard)
  }, [hydrated,loadError])

  useEffect(() => {
    if (!hydrated || loadError) return
    const timer = window.setInterval(() => { void createSnapshot(useAppStore.getState().project).catch(console.error) }, 5 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [hydrated, loadError])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || document.querySelector('[role="dialog"],[role="alertdialog"],.modal-backdrop')) return
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement || (event.target instanceof HTMLElement && event.target.isContentEditable)) return
      if (!author) return
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); event.shiftKey ? redo() : undo() }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') { event.preventDefault(); redo() }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setQuickCreateOpen(true) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [redo, setQuickCreateOpen, undo, author])

  const returnToShelf = async () => {
    try {
      await saveCurrentWork()
      goToWork()
    } catch (error) {
      window.alert(String(error))
    }
  }
  const exportBackup = () => {
    flushBufferedEditors()
    void exportWorkBackup(useAppStore.getState().project).catch(error => window.alert(String(error)))
    setDataMenuOpen(false)
  }

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
        setSidebarOpen(true)
        setInspectorOpen(true)
        return
      }
      if (workspaceFullscreen) {
        setWorkspaceFullscreen(false)
        setSidebarOpen(true)
        setInspectorOpen(true)
        return
      }
      setSidebarOpen(false)
      setInspectorOpen(false)
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    } catch {
      setWorkspaceFullscreen((value) => !value)
      setSidebarOpen(false)
      setInspectorOpen(false)
    }
  }

  if (!hydrated) return <div className="loading-screen"><div className="loader-mark"><BookOpen /></div><p>正在载入作品…</p></div>

  if (loadError) return <div className="loading-screen"><h2>无法打开作品</h2><p>{loadError}</p><button onClick={() => goToWork()}>返回作品库</button></div>

  return <div className={`app-shell view-${activeView} ${sidebarOpen ? '' : 'sidebar-collapsed'} ${inspectorOpen ? '' : 'inspector-collapsed'} ${workspaceFullscreen ? 'workspace-fullscreen' : ''} ${metroFocus ? 'metro-focus' : ''}`}>
    <aside className="sidebar" onMouseLeave={() => { if (metroFocus) setSidebarOpen(false) }}>
      <div className="brand"><div className="brand-mark" title="小说大纲工作台"><BookOpen /></div><div><strong>小说大纲</strong><span>作者工作台</span></div><button aria-label={sidebarOpen?'收起导航':'展开导航'} onClick={() => setSidebarOpen(!sidebarOpen)}><Menu size={17} /></button></div>
      <nav>
        <button type="button" aria-label="作品库" title="返回作品库" onClick={() => void returnToShelf()}><Library size={18}/><span>作品库</span></button>
        <span className="nav-label">工作台</span>
        {navItems.map((item) => <button key={item.id} className={activeView === item.id ? 'active' : ''} onClick={() => changeView(item.id)} aria-label={item.label} title={item.label}><item.icon size={18} /><span>{item.label}</span></button>)}
      </nav>
      <div className="sidebar-project"><button className="health-compact" onClick={()=>changeView('health')}>{healthReport.counts.error ? `有 ${healthReport.counts.error} 项待检查` : '无严重问题'}</button>
        <div className="project-chip"><i /><div><strong>{project.title}</strong><span>{project.events.length} 事件 · {settingCount} 设定 · {narrativeLineCount} 叙事线</span></div></div>
      </div>
      <div className="sidebar-footer"><span className={`save-indicator ${saveState}`}><i />{saveState === 'saved' ? '已保存到此浏览器' : saveState === 'saving' ? '正在保存…' : '保存遇到问题'}</span></div>
    </aside>

    <main className="workspace">
      <div className="workspace-chrome">
      <header className="topbar">
        {activeView==='entities'&&<button className="document-mobile-nav" aria-label="打开工作台导航" onClick={()=>setSidebarOpen(true)}><Menu size={18}/></button>}
        <div className="view-identity"><span>{navItems.find((item) => item.id === activeView)?.label ?? ({health:'完整性检查',comparison:'版本更新记录'} as Record<string,string>)[activeView]}</span><small>{project.title}</small></div><small aria-live="polite">{saveState === "saved" ? "已保存" : saveState === "saving" ? "保存中…" : "保存失败，请导出备份"}</small>
        <div className="search-box"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索事件、人物、标签…" />{search && <button onClick={() => setSearch('')}><X size={14} /></button>}</div>
        <div className="top-actions">
          <button className="icon-button" disabled={!author || !past.length} onClick={undo} title="撤销 Ctrl+Z"><Undo2 size={17} /></button>
          <button className="icon-button" disabled={!author || !future.length} onClick={redo} title="重做 Ctrl+Y"><Redo2 size={17} /></button>


          <button className="icon-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title={theme === 'dark' ? '切换到白天模式' : '切换到夜间模式'}>{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</button>
          <button className="icon-button" onClick={() => void toggleFullscreen()} title={workspaceFullscreen ? '退出全屏' : '全屏工作区'}>{workspaceFullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}</button>
          {activeView === 'metro' && <button className={`map-focus-button ${metroFocus ? 'active' : ''}`} onClick={(event)=>{toggleMetroFocus();event.currentTarget.blur()}} title={metroFocus ? '恢复固定面板' : '面板悬浮，扩大地图'}><Focus size={16}/><span>{metroFocus ? '固定面板' : '悬浮面板'}</span></button>}
          <div className="menu-wrap"><button className="icon-button" onClick={()=>setDataMenuOpen(!dataMenuOpen)} title="数据与维护"><Settings2 size={17}/></button>{dataMenuOpen&&<div className="data-menu">
            <button onClick={exportBackup}>导出完整备份</button>
            <button onClick={()=>{
              const title=window.prompt('作品名称',project.title)
              if(title?.trim())useAppStore.getState().renameWork(title.slice(0,120))
              setDataMenuOpen(false)
            }}>修改作品名称</button>
            <button onClick={()=>{changeView('health');setDataMenuOpen(false)}}>完整性检查</button>
            <button onClick={()=>{changeView('comparison');setDataMenuOpen(false)}}>本机版本记录</button>
            <label><input type="checkbox" checked={ui.grid} onChange={e=>ui.change({grid:e.target.checked})}/>辅助网格</label>
          </div>}</div>
          <button className="primary-button quick-add" disabled={!author} onClick={() => setQuickCreateOpen(true)}><CirclePlus size={17} /> 新增 <kbd>Ctrl K</kbd></button>
          <button className="icon-button" onClick={() => setInspectorOpen(!inspectorOpen)} title="切换详情栏">{inspectorOpen ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}</button>
        </div>
      </header>



      {metroFocus && <div className="chrome-reveal-hint">移到顶部显示全局工具</div>}
      </div>
      {activeView === 'metro' && <div className={`metro-layout ${filterOpen ? '' : 'filters-hidden'}`}>
        {filterOpen && <AuthorFilterPanel onMouseLeave={() => { if (metroFocus) setFilterOpen(false) }}/>}
        <StoryWorkspace/>
      </div>}
      {activeView === 'orphans' && <InspirationBook/>}
      {activeView === 'conflicts' && <PendingVersions/>}
      {activeView === 'entities' && <SettingLibrary/>}
      {activeView === 'foreshadowing' && author && <ForeshadowingWorkbench/>}
      {activeView === 'search' && <AuthorSearch/>}
      {activeView === 'health' && <DataHealthPanel/>}
      {activeView === 'comparison' && <ComparisonPanel/>}
    </main>

    {metroFocus && <div className="focus-edge-controls" aria-label="悬浮面板入口">
      <button className="focus-edge-button focus-menu" onClick={() => setSidebarOpen(true)}>菜单</button>
      <button className={`focus-edge-button focus-lines ${filterOpen ? 'active' : ''}`} onClick={() => setFilterOpen(!filterOpen)}>线路</button>
      <button className="focus-edge-button focus-details" disabled={!selection} onClick={() => { if (selection) setInspectorOpen(true) }}>详情</button>
      <button className="focus-pin-button" onClick={toggleMetroFocus}><Focus size={15}/> 固定面板</button>
    </div>}
    {activeView!=='entities'&&<div className="inspector-hover-zone">{author ? <Inspector/> : <PerspectiveDetails/>}</div>}
    {author && <>{activeView!=='entities'&&<QuickCreate/>}<ConnectionOverlay/><StoryStructureManager/></>}
  </div>
}
