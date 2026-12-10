import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyWork, exampleWork } from '../src/work-templates.ts'
import { chapterColumnId, editPlanningBoard, newPlanningNode, planningColumns, validatePlanningBoard } from '../src/planning-board.ts'
import { applyStructureCommand } from '../src/story-structure.ts'
import { emptyEvent } from '../src/project-records.ts'
import { auditProject } from '../src/data-health.ts'

test('new works are blank and examples are created explicitly', () => {
  const blank = emptyWork('blank', '短篇')
  assert.deepEqual(blank.events, [])
  assert.deepEqual(blank.entities, [])
  assert.deepEqual(blank.volumes, [])
  assert.equal(blank.foreshadowBoard, undefined)
  const example = exampleWork('example')
  assert.equal(example.events.length, 2)
  assert.equal(example.foreshadowBoard.nodes.length, 3)
  validatePlanningBoard(example.foreshadowBoard)
  assert.equal(auditProject(example).counts.error, 0)
  assert.notEqual(exampleWork('second').events[0].id, example.events[0].id)
})

test('renaming and reordering story periods retain card references and deleting either axis moves cards to Pending', () => {
  const project = emptyWork('working', '长篇')
  applyStructureCommand(project, {type:'addVolume', id:'vol-a', title:'卷上'}, emptyEvent)
  const row = {id:'main', title:'主线', kind:'story'}
  let board = editPlanningBoard(undefined,{type:'save-row',row})
  for (const [id,title] of [['period:past','前史'],['period:now','现在']]) {
    board = editPlanningBoard(board,{type:'save-period',period:{id,title}})
  }
  for (const [id,columnId] of [['A','period:past'],['B',chapterColumnId('vol-a')]]) {
    board = editPlanningBoard(board,{type:'add-node',node:{...newPlanningNode(id,{x:0,y:0}),placement:{rowId:'main',columnId}}})
  }
  board = editPlanningBoard(board,{type:'save-edge',edge:{id:'a-b',from:'A',to:'B',kind:'setup',label:''}})
  board = editPlanningBoard(board,{type:'save-period',period:{id:'period:past',title:'多年前'}})
  board = editPlanningBoard(board,{type:'move-period',id:'period:now',beforeId:'period:past'})
  assert.deepEqual(planningColumns(board,project.volumes).map(column=>column.title),['现在','多年前','卷上','待定'])
  assert.equal(board.nodes[0].placement.columnId,'period:past')
  project.foreshadowBoard = editPlanningBoard(board,{type:'delete-period',id:'period:past'})
  applyStructureCommand(project,{type:'removeVolume',id:'vol-a'},emptyEvent)
  assert.deepEqual(project.foreshadowBoard.nodes.map(node=>node.placement.columnId),['pending','pending'])
  assert.equal(project.foreshadowBoard.edges.length,1)
})
