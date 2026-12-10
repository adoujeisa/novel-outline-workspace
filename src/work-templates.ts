import { emptyEntity, emptyEvent } from './project-records.ts'
import { applyStructureCommand } from './story-structure.ts'
import { chapterColumnId, newPlanningNode } from './planning-board.ts'
import type { PlanningNode } from './planning-board.ts'
import type { ProjectData } from './types.ts'

export function emptyWork(id: string, title: string): ProjectData {
  return {
    id, title, schemaVersion: 2, schemaRevision: '2.0.0-temporal',
    updatedAt: new Date().toISOString(), volumes: [], volumeBoundaries: [],
    entities: [], events: [], edges: [], conflicts: [], savedViews: [], collapsedEventIds: [],
  }
}

export function exampleWork(id: string): ProjectData {
  const project = emptyWork(id, '潮汐邮局 · 示例')
  const person = emptyEntity('林栗', 'Character')
  person.description = '在岛上接手一间停业多年的邮局。'
  const clue = emptyEntity('没有寄出的信', 'Secret')
  clue.description = '信封上的灯塔邮戳比邮局开门早了一天。'
  project.entities.push(person, clue)
  const volumes = [{id:'chapter-one',title:'第一章 · 值夜'}, {id:'chapter-two',title:'第二章 · 退潮'}]
  for (const volume of volumes) applyStructureCommand(project,{type:'addVolume',...volume},emptyEvent)
  const first = emptyEvent('柜台下捡到信封'), second = emptyEvent('灯塔重新亮起')
  first.volumeId = volumes[0].id
  first.timelinePosition = 220
  first.positions = {metro:{x:220,y:170}}
  first.observableOutcome = '林栗捡到一个盖着灯塔邮戳的空信封。'
  first.hidesSecretIds = [clue.id]
  second.volumeId = volumes[1].id
  second.timelinePosition = (project.volumeBoundaries[1]?.x ?? 1400) + 220
  second.positions = {metro:{x:second.timelinePosition,y:170}}
  second.observableOutcome = '林栗发现邮戳是用来通知岛民退潮时间的暗号。'
  second.revealsSecretIds = [clue.id]
  first.payoffTo = [second.id]
  second.setupFrom = [first.id]
  for (const event of [first,second]) {
    event.participants = [{entityId:person.id, role:'actor', significance:'primary'}]
    project.events.push(event)
  }
  const row = {id:'envelope',title:'邮戳暗号',kind:'foreshadow' as const}
  function card(id: string, title: string, columnId: string, eventId?: string): PlanningNode {
    return {...newPlanningNode(id,{x:0,y:0}),title,placement:{rowId:row.id,columnId},
      links:eventId?[{id:id+'-event',kind:'internal',target:{kind:'event',id:eventId}}]:[]}
  }
  project.foreshadowBoard = {
    periods:[{id:'period:before',title:'故事开始前'}], rows:[row],
    nodes:[
      card('plan-before','旧站长约定用邮戳报潮','period:before'),
      card('plan-clue','埋下线索：过早出现的邮戳',chapterColumnId(volumes[0].id),first.id),
      card('plan-payoff','揭晓：邮戳是报潮暗号',chapterColumnId(volumes[1].id),second.id),
    ],
    edges:[{id:'edge-before',from:'plan-before',to:'plan-clue',kind:'before',label:''},
      {id:'edge-payoff',from:'plan-clue',to:'plan-payoff',kind:'setup',label:'伏笔回收'}],
  }
  return project
}
