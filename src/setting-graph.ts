import type {Entity,Position} from './types.ts'
import type {SettingGraphNode,SettingRelationGraph} from './setting-content-types.ts'

export const isSettingGraph=(entity:Entity)=>entity.type==='Lore'&&entity.documentKind==='graph'
export const emptySettingGraph=():SettingRelationGraph=>({version:1,layout:'free',nodes:[],edges:[],timeSections:[]})
/** No defaults are written just by opening an old document or graph. */
export function readSettingGraph(entity:Entity):SettingRelationGraph{
 const graph=entity.relationGraph
 if(!graph)return emptySettingGraph()
 if(graph.version!==1||!['free','time'].includes(graph.layout)||!Array.isArray(graph.nodes)||!Array.isArray(graph.edges)||!Array.isArray(graph.timeSections))throw Error('此关系图的格式暂不支持，原始资料已保留。')
 return graph
}
export function graphNodePosition(graph:SettingRelationGraph,node:SettingGraphNode):Position{
 if(node.positions?.[graph.layout])return {...node.positions[graph.layout]!}
 const index=Math.max(0,graph.nodes.findIndex(item=>item.id===node.id))
 if(graph.layout==='free')return {x:index%3*290,y:Math.floor(index/3)*180+65}
 const section=graph.timeSections.findIndex(item=>item.id===node.timeSectionId)
 const peers=graph.nodes.filter(item=>item.timeSectionId===node.timeSectionId),row=Math.max(0,peers.findIndex(item=>item.id===node.id))
 return {x:section<0?0:(section+1)*310,y:row*180+65}
}
/** Commands only receive the graph. They cannot edit entities, story time or canon edges. */
export function changeSettingGraph(entity:Entity,change:(graph:SettingRelationGraph)=>void):Partial<Entity>{
 if(!isSettingGraph(entity))throw Error('请选择关系图文档。')
 const next=structuredClone(readSettingGraph(entity));change(next)
 return {relationGraph:next}
}
export function removeGraphNode(graph:SettingRelationGraph,id:string){graph.nodes=graph.nodes.filter(node=>node.id!==id);graph.edges=graph.edges.filter(edge=>edge.source!==id&&edge.target!==id)}
