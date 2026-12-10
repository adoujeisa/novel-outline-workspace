import {saveEventMark,type EventMarkInput} from './event-marks'
import {readWorkspaceSession,saveWorkspaceSession,type SelectionEntry} from './workspace-session'
import {addEcho,type EchoKind} from './information-model'
import {addForeshadowNode,applyForeshadowCell,applyForeshadowImport,previewForeshadowImport,type CellChange,type WorkbookInput} from './foreshadowing-edits'
import {makeTimelineLink,type TimelineCell} from './foreshadowing-timeline'
import {editPlanningBoard,type PlanningCommand} from './planning-board'
import {applyInformationCommand,type InformationCommand} from './event-information'
import {applyPendingQuestionCommand,type PendingQuestionCommand} from './pending-questions'
import {applyAuthoredConnection,deleteAuthoredConnection} from './authored-connections'
import {applyStructureCommand,assignEventStage,stageForEvent,type StructureCommand} from './story-structure'
import type {NarrativeRelation,PresenceMode} from './narrative'
import { create } from 'zustand'
import { loadProject } from './db'
import { activeWorkId } from './local-workspace'
import { emptyWork } from './work-templates'
import { eventEvidence, narrativeEvidence, withEventEvidence, withNarrativeEvidence, validateNarrativeRelations, type NarrativeEvidence } from './narrative'
import { auditProject, type HealthReport } from './data-health'
import {emptyEvent,emptyEntity,uid,volumeForX} from './project-records'
import {insertOnConnection} from './insert-on-connection'
import {insertExistingSafely,type ExistingInsertion} from './insert-existing-event'
import {buildTopology,defaultTopologyPreferences} from './topology-layout'
import {applyRouteSequence,type RouteSequence} from './route-composer'
import { deleteEventCascade,deleteEntityCascade } from './project-ops'
import { mergeAuthorProject } from './merge-author-project'
import { loadAuthorProject } from './load-author-project'
import { applyEventLineMembership, applyEventPatch, type EventLineChange } from './line-membership'
import {editProject,type EditScope} from './project-edits'
import {applySettingCommand,canNestSetting,type SettingCommand} from './setting-dossiers'
import {applyMapRegions,type MapRegion} from './map-region'
import {restorePendingInformation} from './pending-information'
import type { ConflictRecord, Entity, EntityType, GraphEdge, ProjectData, RelationType, RouteMode, SavedView, StoryEvent, VolumeBoundary } from './types'

export type ViewId = 'metro' | 'world' | 'orphans' | 'conflicts' | 'entities' | 'health' | 'comparison' | 'search' | 'maintenance' | 'foreshadowing'
type Selection = { kind: 'event' | 'entity' | 'edge' | 'conflict'; id: string } | null

interface AppState {
  project: ProjectData
  past: ProjectData[]
  future: ProjectData[]
  hydrated: boolean
  loadError: string
  saveState: 'saved' | 'saving' | 'error'
  activeView: ViewId
  selection: Selection
  selectionHistory:SelectionEntry[]
  selectionOrigin:'direct'|'back'|'new'|'new-positioned'
  backSelection:()=>void
  routeMode: RouteMode
  filterIds: string[]
  search: string
  inspectorOpen: boolean
  quickCreateOpen: boolean
  filterOpen: boolean
  showRelationEdges: boolean
  healthReport: HealthReport
  operationBusy:boolean
  updateNarrativeData:(patch:Partial<NarrativeEvidence>)=>void
  initialize: () => Promise<void>
  markSaving: () => void
  markSaved: () => void
  markSaveError: () => void
  setView: (view: ViewId) => void
  renameWork: (title: string) => void
  select: (selection: Selection) => void
  setRouteMode: (mode: RouteMode) => void
  toggleFilter: (id: string) => void
  clearFilters: () => void
  setSearch: (value: string) => void
  setInspectorOpen: (open: boolean) => void
  setQuickCreateOpen: (open: boolean) => void
  setFilterOpen: (open: boolean) => void
  setShowRelationEdges: (show: boolean) => void
  toggleEventCollapsed: (id: string) => void
  refreshHealth: () => void
  addInformationEcho:(from:string,to:string,kind:EchoKind,entityId?:string)=>void
  editForeshadowing:(command:CellChange|{lineId:string;eventId:string}|{workbook:WorkbookInput;expected:ProjectData})=>void
  connectTimeline:(from:TimelineCell,to:TimelineCell)=>boolean
  editPlanning:(command:PlanningCommand)=>void
  editInformation:(command:InformationCommand)=>void
  editPendingQuestion:(command:PendingQuestionCommand)=>void
  saveEventMark:(eventId:string,input:EventMarkInput,id?:string)=>void
  updateEvent: (id: string, patch: Partial<StoryEvent>) => void
  saveNarrativeRelation:(relation:NarrativeRelation,previousId?:string,presence?:PresenceMode)=>void
  deleteNarrativeRelation:(id:string)=>void
  editStoryStructure:(command:StructureCommand)=>void
  assignEventStage:(eventId:string,stageId:string|null)=>void
  moveEventToStageOnMap:(eventId:string,stageId:string|null,volumeId:string,effects:{apply:()=>void;undo:()=>void;redo:()=>void},region?:MapRegion)=>void
  setEventMapRegions:(regions:Record<string,MapRegion>,effects:{apply:(joint:boolean)=>void;undo:()=>void;redo:()=>void})=>void
  assignEventVolume:(eventId:string,volumeId:string|null)=>void
  addStageEvent:(title:string,stageId:string)=>string
  placeNewEvent:(id:string,effects:{apply:(joint:boolean)=>void;undo:()=>void;redo:()=>void})=>void
  createMapEvent:(target:{volumeId:string|null;stageId?:string|null;region?:MapRegion},effects:(id:string)=>{apply:(joint:boolean)=>void;undo:()=>void;redo:()=>void})=>string
  placePendingEvent:(id:string,target:{volumeId:string|null;stageId?:string|null;region?:MapRegion},effects:{apply:(joint:boolean)=>void;undo:()=>void;redo:()=>void})=>void
  saveRouteSequence:(sequence:RouteSequence)=>void
  setEventLineMembership: (eventId: string, entityId: string, change: EventLineChange) => void
  restorePendingInformation:(eventId:string,pendingId:string,entityId:string)=>void
  setEventParent: (id: string, parentId: string | null) => void
  moveEventOnTimeline: (id: string, position: { x: number; y: number }) => void
  addEvent: (input: Partial<StoryEvent> & Pick<StoryEvent, 'title'>) => string
  insertConnectionEvent:(request:{from:string;to:string;relationId?:string;routeId?:string;volumeId?:string|null;stageId?:string|null;region:'light'|'dark'},title:string,effects:(id:string)=>{apply:(joint:boolean)=>void;undo:()=>void;redo:()=>void})=>void
  insertExistingOnMap:(request:ExistingInsertion,effects:{apply:(joint:boolean)=>void;undo:()=>void;redo:()=>void})=>void
  deleteEvent: (id: string) => void
  updateEntity: (id: string, patch: Partial<Entity>) => void
  addEntity: (input: { name: string; type: EntityType; description?: string; notes?: string[]; informationKind?: Entity['informationKind']; foreshadowing?:boolean; settingParentId?:string|null;documentKind?:Entity['documentKind'];threadType?:Entity['threadType'] }) => string
  editSetting: (command:SettingCommand)=>void
  deleteEntity: (id: string) => void
  addEdge: (input: { sourceId: string; targetId: string; relationType?: RelationType; label?: string }) => string
  updateEdge: (id: string, patch: Partial<GraphEdge>) => void
  deleteEdge: (id: string) => void
  updateConflict: (id: string, patch: Partial<ConflictRecord>) => void
  addConflict: (input?: Partial<ConflictRecord>) => string
  deleteConflict: (id: string) => void
  saveCurrentView: (name: string) => void
  applySavedView: (view: SavedView) => void
  deleteSavedView: (id: string) => void
  moveVolumeBoundary: (id: string, x: number, reassignVolumes: boolean) => void
  updateVolumeBoundary: (id: string, patch: Partial<VolumeBoundary>) => void
  mergeProject: (project: unknown) => void
  undo: () => void
  redo: () => void
}

const stamp = (project: ProjectData): ProjectData => ({ ...project, updatedAt: new Date().toISOString() })
let initializing=false

function defaultBoundaries(project: ProjectData): VolumeBoundary[] {
  return Array.from({ length: project.volumes.length + 1 }, (_, index) => ({ id: `B${index}`, x: index * 1400, locked: index === 0, label: index === 0 ? '全书起点' : index === project.volumes.length ? '全书终点' : `V${index}｜V${index + 1}` }))
}

function ensureProjectShape(project: ProjectData): ProjectData {
  const next = structuredClone(project)
  if (!Array.isArray(next.volumeBoundaries) || next.volumeBoundaries.length !== next.volumes.length + 1) next.volumeBoundaries = defaultBoundaries(next)
  next.collapsedEventIds ??= []
  next.events = next.events.map((event) => ({ ...event, volumeLocked: Boolean(event.volumeLocked) }))
  return next
}

export const useAppStore = create<AppState>((set, get) => {
  const initial = emptyWork(activeWorkId, '')
  let previousEdit={key:'',at:0}
  const mapDropEffects=new WeakMap<ProjectData,{undo:()=>void;redo:()=>void}>()
  const historyStamp=(source:ProjectData)=>{const project=stamp(source),effects=mapDropEffects.get(source);if(effects)mapDropEffects.set(project,effects);return project}
  const commit = (recipe: (draft: ProjectData) => void,scope?:EditScope,historyKey='') => {
    set((state) => {
      if (state.loadError || !state.hydrated || state.operationBusy) return state
      const next = editProject(state.project,recipe,scope)
      if(next===state.project)return state
      const stamped = stamp(next)
      const at=Date.now(),grouped=!!historyKey&&previousEdit.key===historyKey&&at-previousEdit.at<850&&!state.future.length
      previousEdit={key:historyKey,at}
      return { project: stamped, healthReport: auditProject(stamped), past: grouped?state.past:[...state.past.slice(-79),state.project], future: [], saveState: 'saving' as const }
    })
  }

  return {
    project: initial, past: [], future: [], hydrated: false, loadError: '', saveState: 'saved', activeView: 'metro', selection: null, selectionHistory:[],selectionOrigin:'direct',
    routeMode: 'character', filterIds: [], search: '', inspectorOpen: false, quickCreateOpen: false, filterOpen: false,
    showRelationEdges: false, healthReport: auditProject(initial),
    operationBusy:false,
    updateNarrativeData:patch=>{
      if(patch.relations){const errors=validateNarrativeRelations(get().project.events,patch.relations);if(errors.length)throw Error(errors.join('；'))}
      commit(draft=>{draft.legacyData=withNarrativeEvidence(draft,patch)},{})
    },

    initialize: async () => {
      if(initializing)return
      initializing=true
      try {
        const record = await loadProject(activeWorkId)
        if (!record) throw Error('这部作品在当前浏览器中不存在。')
        const project = loadAuthorProject(record, undefined)
        const session=readWorkspaceSession(project.id),valid=(selection:Selection)=>!!selection&&({event:project.events,entity:project.entities,edge:project.edges,conflict:project.conflicts}[selection.kind]??[]).some(item=>item.id===selection.id)
        const activeView=session&&['metro','entities','orphans','conflicts','search','health','comparison','world','maintenance','foreshadowing'].includes(session.activeView)?session.activeView as ViewId:'metro'
        set({ project, healthReport: auditProject(project), hydrated: true, loadError: '', saveState: 'saved',activeView,selection:valid(session?.selection??null)?session!.selection:null,inspectorOpen:!!session?.inspectorOpen,selectionHistory:(session?.selectionHistory??[]).filter(entry=>valid(entry.selection)),selectionOrigin:'back' })
      } catch (error) {
        console.error('项目初始化失败', error)
        set({ hydrated: true, saveState: 'error', loadError: error instanceof Error ? error.message : '读取失败，请先备份。' })
      }
    },
    markSaving: () => set({ saveState: 'saving' }), markSaved: () => set({ saveState: 'saved' }), markSaveError: () => set({ saveState: 'error' }),
    setView: (activeView) => set({ activeView, selection: null,selectionHistory:[],selectionOrigin:'direct' }),
    renameWork: title => {
      const name=title.trim()
      if(name)commit(draft=>{draft.title=name})
    },
    select: (selection) => set(state=>({selection,selectionOrigin:'direct',selectionHistory:selection?.kind==='entity'&&state.selection&&selection.id!==state.selection.id?[...state.selectionHistory.slice(-19),{selection:state.selection,inspectorOpen:state.inspectorOpen}]:selection?.kind==='entity'?state.selectionHistory:[],inspectorOpen:selection?state.activeView!=='entities':state.inspectorOpen})),
    backSelection:()=>set(state=>{const previous=state.selectionHistory.at(-1);return previous?{selection:previous.selection,inspectorOpen:previous.inspectorOpen,selectionHistory:state.selectionHistory.slice(0,-1),selectionOrigin:'back'}:{selection:null,inspectorOpen:false,selectionHistory:[],selectionOrigin:'back'}}),
    setRouteMode: (routeMode) => set({ routeMode, filterIds: [] }),
    toggleFilter: (id) => set((state) => ({ filterIds: state.filterIds.includes(id) ? state.filterIds.filter((item) => item !== id) : [...state.filterIds, id] })),
    clearFilters: () => set({ filterIds: [] }), setSearch: (search) => set({ search }),
    setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }), setQuickCreateOpen: (quickCreateOpen) => set({ quickCreateOpen }), setFilterOpen: (filterOpen) => set({ filterOpen }),
    setShowRelationEdges: (showRelationEdges) => set({ showRelationEdges }),
    toggleEventCollapsed: (id) => commit((draft) => { draft.collapsedEventIds = draft.collapsedEventIds.includes(id) ? draft.collapsedEventIds.filter((item) => item !== id) : [...draft.collapsedEventIds, id] }),
    refreshHealth: () => set((state) => ({ healthReport: auditProject(state.project) })),

    saveEventMark:(eventId,input,id)=>commit(draft=>saveEventMark(draft,eventId,input,id),{events:[eventId]}),
    updateEvent: (id, patch) => commit((draft) => applyEventPatch(draft,id,patch),{events:[id]},Object.keys(patch).length===1?'event:'+id+':'+Object.keys(patch)[0]:''),
    editInformation:command=>commit(draft=>applyInformationCommand(draft,command),undefined,command.type==='update'&&'summary' in command.patch?'information-summary:'+command.entityId+':'+command.milestoneId:''),
    editPendingQuestion:command=>commit(draft=>applyPendingQuestionCommand(draft,command),{events:[command.eventId]},command.type==='update'?'pending-question:'+command.eventId+':'+command.resolved+':'+command.index:''),
    saveNarrativeRelation:(relation,previousId,presence)=>commit(draft=>applyAuthoredConnection(draft,relation,previousId,presence)),
    deleteNarrativeRelation:id=>commit(draft=>deleteAuthoredConnection(draft,id)),
    editStoryStructure:command=>{
      commit(draft=>applyStructureCommand(draft,command,emptyEvent))
      if(command.type==='removeVolume'||command.type==='removeStage'){
        const {selection,project}=get()
        if(selection&&(selection.kind==='event'&&!project.events.some(e=>e.id===selection.id)||selection.kind==='edge'&&!project.edges.some(e=>e.id===selection.id)))set({selection:null,inspectorOpen:false})
      }
    },
    assignEventStage:(id,stageId)=>commit(draft=>assignEventStage(draft,id,stageId)),
    moveEventToStageOnMap:(id,stageId,volumeId,effects,region)=>{const before=get().project;commit(draft=>{assignEventStage(draft,id,stageId);if(!stageId){const event=draft.events.find(e=>e.id===id)!;event.volumeId=volumeId;event.placementStatus='movable'}if(region)applyMapRegions(draft,{[id]:region})});const after=get().project;if(after!==before){effects.apply();mapDropEffects.set(after,effects)}},
    setEventMapRegions:(regions,effects)=>{const state=get(),ids=Object.keys(regions).filter(id=>state.project.events.some(event=>event.id===id));if(state.loadError||!state.hydrated||state.operationBusy||ids.length!==Object.keys(regions).length)return;const before=state.project;commit(draft=>applyMapRegions(draft,regions),{events:ids});const after=get().project;if(after!==before){effects.apply(true);mapDropEffects.set(after,effects)}else effects.apply(false)},
    assignEventVolume:(id,volumeId)=>commit(draft=>{if(volumeId&&!draft.volumes.some(v=>v.id===volumeId))throw Error('未找到这卷。');assignEventStage(draft,id,null);const event=draft.events.find(e=>e.id===id)!;event.volumeId=volumeId;event.placementStatus=volumeId?'movable':'unplaced'}),
    addStageEvent:(title,stageId)=>{const event=emptyEvent(title),onMap=get().activeView==='metro';commit(draft=>{draft.events.push(event);assignEventStage(draft,event.id,stageId)});set({selection:{kind:'event',id:event.id},selectionOrigin:onMap?'new':'direct',inspectorOpen:true});return event.id},
    placeNewEvent:(id,effects)=>{const state=get();if(state.selectionOrigin!=='new'||state.selection?.kind!=='event'||state.selection.id!==id||!state.project.events.some(event=>event.id===id))return;effects.apply(true);mapDropEffects.set(state.project,{undo:()=>{effects.undo();const selected=get().selection;if(selected?.kind==='event'&&selected.id===id)set({selection:null,inspectorOpen:false})},redo:effects.redo});set({selectionOrigin:'back'})},
    createMapEvent:(target,makeEffects)=>{const event=emptyEvent('未命名事件'),before=get().project;commit(draft=>{draft.events.push(event);if(target.stageId){assignEventStage(draft,event.id,target.stageId);event.placementStatus='unplaced'}else event.volumeId=target.volumeId;if(target.region)applyMapRegions(draft,{[event.id]:target.region})});const after=get().project;if(after===before)throw Error('当前不能保存，请检查本机保存状态。');const effects=makeEffects(event.id);effects.apply(true);mapDropEffects.set(after,{undo:()=>{effects.undo();if(get().selection?.id===event.id)set({selection:null,inspectorOpen:false})},redo:effects.redo});set({selection:{kind:'event',id:event.id},selectionHistory:[],selectionOrigin:'new-positioned',inspectorOpen:false});return event.id},
    placePendingEvent:(id,target,effects)=>{const state=get();if(state.loadError||!state.hydrated||state.operationBusy)throw Error('当前不能保存，请检查本机保存状态。');const before=state.project,existing=before.events.find(event=>event.id===id);if(!existing)throw Error('事件已不存在。');if(existing.volumeLocked&&target.volumeId!==existing.volumeId)throw Error('此事件已锁定篇章，不能移入其他篇章。');commit(draft=>{const event=draft.events.find(item=>item.id===id)!;const placement=event.placementStatus;if(target.stageId&&stageForEvent(draft,event)?.id!==target.stageId)assignEventStage(draft,id,target.stageId);else if(!target.stageId&&target.volumeId!==event.volumeId){assignEventStage(draft,id,null);event.volumeId=target.volumeId}event.placementStatus=placement;if(target.region)applyMapRegions(draft,{[id]:target.region})});const after=get().project;if(after!==before){effects.apply(true);mapDropEffects.set(after,effects)}else effects.apply(false);set({selection:{kind:'event',id},selectionHistory:[],selectionOrigin:'back',inspectorOpen:false})},
    saveRouteSequence:sequence=>commit(draft=>applyRouteSequence(draft,sequence)),
    addInformationEcho:(from,to,kind,entityId)=>commit(draft=>addEcho(draft,{from,to,kind,entityId,id:uid('ECHO')})),
    connectTimeline:(from,to)=>{
      const state=get(),relation=makeTimelineLink(state.project,from,to,uid('REL'))
      if(!relation)return false
      state.saveNarrativeRelation(relation)
      if(get().project===state.project)throw Error('当前不能保存连线，请检查本机保存状态。')
      return true
    },
    editPlanning:command=>{
      const state=get()
      if(!state.hydrated||state.loadError||state.operationBusy||state.saveState==='error')throw Error('当前不能保存草图，请检查本机保存状态。')
      const board=editPlanningBoard(state.project.foreshadowBoard,command)
      if(JSON.stringify(board)===JSON.stringify(state.project.foreshadowBoard))return
      commit(draft=>{draft.foreshadowBoard=board},{})
    },
    editForeshadowing:command=>{
      const state=get()
      if(state.operationBusy||state.loadError||state.saveState==='error')throw Error('当前保存已暂停，请检查顶部保存状态。')
      if('workbook' in command){
        if(state.project!==command.expected||state.saveState!=='saved')throw Error('项目或保存状态已变化，请刷新导入预览。')
        const differences=previewForeshadowImport(state.project,command.workbook)
        commit(draft=>applyForeshadowImport(draft,differences))
      }else if('key' in command){
        const [source,lineId,eventId]=command.key.startsWith('[')?JSON.parse(command.key) as string[]:['overview',command.key,'']
        commit(draft=>applyForeshadowCell(draft,command),source==='thread'?{events:[eventId]}:{entities:[lineId]})
      }else{
        commit(draft=>addForeshadowNode(draft,command.lineId,command.eventId,uid('MILESTONE')),{entities:[command.lineId],events:[command.eventId]})
      }
    },
    setEventLineMembership: (eventId, entityId, change) => commit((draft) => applyEventLineMembership(draft, eventId, entityId, change),{events:[eventId],entities:[entityId]}),
    restorePendingInformation:(eventId,pendingId,entityId)=>commit(draft=>restorePendingInformation(draft,eventId,pendingId,entityId)),
    setEventParent: (id, parentId) => commit((draft) => {
      const event = draft.events.find((item) => item.id === id)
      if (!event || parentId === id) return
      const parent = parentId ? draft.events.find((item) => item.id === parentId) : undefined
      if (parentId && !parent) return
      draft.events.forEach((item) => { if (item.childEventIds.includes(id)) item.childEventIds = item.childEventIds.filter((childId) => childId !== id) })
      event.parentEventId = parent?.id ?? null
      if (!parent) return
      if (!parent.childEventIds.includes(id)) parent.childEventIds.push(id)
      event.volumeId = parent.volumeId ?? event.volumeId
      let stage:StoryEvent|undefined=parent,guard=0
      while(stage&&guard++<draft.events.length){
        const meta=eventEvidence(stage)
        if(meta?.stageOrder!==undefined){event.legacyData=withEventEvidence(event,{stageOrder:meta.stageOrder,stageId:meta.stageId});break}
        stage=stage.parentEventId?draft.events.find((item)=>item.id===stage!.parentEventId):undefined
      }
    }),
    moveEventOnTimeline: (id, position) => commit((draft) => {
      const event = draft.events.find((item) => item.id === id); if (!event) return
      event.timelinePosition = position.x; event.positions = { ...(event.positions ?? {}), metro: position }
      const nextVolumeId = volumeForX(draft, position.x)
      if (event.volumeLocked && nextVolumeId !== event.volumeId) return
      event.volumeId = nextVolumeId; event.placementStatus = nextVolumeId ? event.placementStatus === 'conflict' ? 'conflict' : 'movable' : 'unplaced'
      if (nextVolumeId) draft.events.filter((item) => item.volumeId === nextVolumeId).sort((a, b) => a.timelinePosition - b.timelinePosition).forEach((item, index) => { item.orderInVolume = (index + 1) * 10 })
    }),
    addEvent: (input) => {
      const event = { ...emptyEvent(input.title), ...input }
      const onMap=get().activeView==='metro';commit((draft) => { draft.events.push(event) }); set({ selection: { kind: 'event', id: event.id },selectionOrigin:onMap?(input.positions?'new-positioned':'new'):'direct', inspectorOpen: true }); return event.id
    },
    insertConnectionEvent:(request,title,makeEffects)=>{const name=title.trim();if(!name)throw Error('请先填写事件名称。');const event=emptyEvent(name),before=get().project;commit(draft=>insertOnConnection(draft,request,event));const after=get().project;if(after===before)throw Error('当前不能保存，请检查本机保存状态。');const effects=makeEffects(event.id);effects.apply(true);mapDropEffects.set(after,{undo:()=>{effects.undo();const selected=get().selection;if(selected?.kind==='event'&&selected.id===event.id)set({selection:null,inspectorOpen:false})},redo:effects.redo});set({selection:{kind:'event',id:event.id},selectionOrigin:'new-positioned',inspectorOpen:true})},
    insertExistingOnMap:(request,effects)=>{const before=get().project;commit(draft=>insertExistingSafely(draft,request));const after=get().project;if(after===before)throw Error('当前不能保存，请检查本机保存状态。');effects.apply(true);mapDropEffects.set(after,effects)},
    deleteEvent: (id) => {
      const project=get().project,expanded={...project,collapsedEventIds:[]},segments=buildTopology(expanded,expanded.events,defaultTopologyPreferences(),{scope:'all',order:'story',perspective:'author',coreOnly:false,realDarkEvents:true,legacyRelations:true}).tracks.filter(t=>!t.projected&&(t.from===id||t.to===id)).map(t=>({from:t.from,to:t.to,routeId:t.routeId}))
      commit((draft) => deleteEventCascade(draft, id,segments)); set({ selection: null })
    },
    updateEntity: (id, patch) => commit((draft) => { const index = draft.entities.findIndex((item) => item.id === id); if (index >= 0) draft.entities[index] = { ...draft.entities[index], ...structuredClone(patch) } },{entities:[id]},Object.keys(patch).length===1?'entity:'+id+':'+Object.keys(patch)[0]:''),
    addEntity: ({ name, type, description, notes, informationKind, foreshadowing,settingParentId,documentKind,threadType }) => { const entity = { ...emptyEntity(name, type), ...(description !== undefined ? { description } : {}), ...(notes ? { notes } : {}), ...(informationKind ? { informationKind } : {}),...(foreshadowing?{foreshadowing}:{}),...(settingParentId?{settingParentId}:{}),...(documentKind?{documentKind}:{}),...(threadType?{threadType}:{}) }; commit((draft) => {if(settingParentId&&!canNestSetting(draft,entity.id,settingParentId))throw Error('无效的上级档案');draft.entities.push(entity) }); set({ selection: { kind: 'entity', id: entity.id }, inspectorOpen: get().activeView!=='entities' }); return entity.id },
    editSetting:command=>commit(draft=>applySettingCommand(draft,command),undefined,command.type==='section-update'?'setting-section:'+command.id+':'+command.sectionId+':'+Object.keys(command.patch).join(','):''),
    deleteEntity: (id) => {
      commit(draft=>deleteEntityCascade(draft,id)); set({ selection: null })
    },
    addEdge: ({ sourceId, targetId, relationType = 'causedBy', label = '导致' }) => {
      const id = uid('EDGE'); commit((draft) => draft.edges.push({ id, sourceId, targetId, relationType, label, validFromEventId: null, validToEventId: null, confidence: 'draft', sourceRefs: [], notes: [] })); set({ selection: { kind: 'edge', id }, inspectorOpen: true }); return id
    },
    updateEdge: (id, patch) => commit((draft) => { const index = draft.edges.findIndex((item) => item.id === id); if (index >= 0) draft.edges[index] = { ...draft.edges[index], ...patch } },{edges:[id]}),
    deleteEdge: (id) => { commit((draft) => { draft.edges = draft.edges.filter((item) => item.id !== id) }); set({ selection: null }) },
    updateConflict: (id, patch) => commit((draft) => { const index = draft.conflicts.findIndex((item) => item.id === id); if (index >= 0) draft.conflicts[index] = { ...draft.conflicts[index], ...structuredClone(patch) } },{conflicts:[id]},'conflict:'+id+':'+Object.keys(patch).join(',')),
    addConflict: (input = {}) => { const id = uid('CON'); commit((draft) => draft.conflicts.push({ title: '未命名待定事项', relatedEntityIds: [], relatedEventIds: [], relatedBoundaryIds: [], relatedFields: [], options: [], currentLeaning: null, resolved: false, resolutionNote: null, sourceRefs: [], ...input, id })); set({ selection: { kind: 'conflict', id }, inspectorOpen: true }); return id },
    deleteConflict: (id) => { commit((draft) => { draft.conflicts = draft.conflicts.filter((item) => item.id !== id) }); set({ selection: null }) },
    saveCurrentView: (name) => commit((draft) => draft.savedViews.push({ id: uid('view'), name, routeMode: get().routeMode, filterIds: [...get().filterIds] })),
    applySavedView: (view) => set({ routeMode: view.routeMode, filterIds: [...view.filterIds] }), deleteSavedView: (id) => commit((draft) => { draft.savedViews = draft.savedViews.filter((item) => item.id !== id) }),
    moveVolumeBoundary: (id, x, reassignVolumes) => commit((draft) => {
      const boundary = draft.volumeBoundaries.find((item) => item.id === id); if (!boundary || boundary.locked) return
      boundary.x = x; if (!reassignVolumes) return
      draft.events.forEach((event) => { if (!event.volumeLocked) { const next = volumeForX(draft, event.timelinePosition); event.volumeId = next; if (!next) event.placementStatus = 'unplaced' } })
      draft.volumes.forEach((volume) => draft.events.filter((event) => event.volumeId === volume.id).sort((a, b) => a.timelinePosition - b.timelinePosition).forEach((event, index) => { event.orderInVolume = (index + 1) * 10 }))
    }),
    updateVolumeBoundary: (id, patch) => commit((draft) => { const boundary = draft.volumeBoundaries.find((item) => item.id === id); if (boundary) Object.assign(boundary, patch) }),
    mergeProject: (incoming) => {
      const merged = mergeAuthorProject(get().project, incoming)
      commit(draft=>Object.assign(draft,merged))
    },
    undo: () => {const effects=get().past.length?mapDropEffects.get(get().project):undefined;set((state) => { const previous = state.past.at(-1); if (!previous) return state; previousEdit={key:'',at:0}; const project = historyStamp(previous); return { project, healthReport: auditProject(project), past: state.past.slice(0, -1), future: [state.project, ...state.future].slice(0, 80), saveState: 'saving' } });effects?.undo()},
    redo: () => {const next=get().future[0],effects=next?mapDropEffects.get(next):undefined;set((state) => { const next = state.future[0]; if (!next) return state; previousEdit={key:'',at:0}; const project = historyStamp(next); return { project, healthReport: auditProject(project), past: [...state.past.slice(-79),state.project], future: state.future.slice(1), saveState: 'saving' } });effects?.redo()},
  }
})

useAppStore.subscribe((state,previous)=>{if(state.hydrated&&!state.loadError&&(state.activeView!==previous.activeView||state.selection!==previous.selection||state.inspectorOpen!==previous.inspectorOpen||state.hydrated!==previous.hydrated))saveWorkspaceSession(state.project.id,{activeView:state.activeView,selection:state.selection,inspectorOpen:state.inspectorOpen,selectionHistory:state.selectionHistory})})
