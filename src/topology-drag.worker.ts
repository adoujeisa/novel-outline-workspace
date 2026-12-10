import {moveTopologyNode} from './topology-model'
import type {TopologyGeometry} from './topology-layout'

let geometry:TopologyGeometry|null=null,session=0
self.onmessage=({data})=>{
 if(data.type==='start'){geometry=data.geometry;session=data.session;return}
 if(!geometry||data.session!==session)return
 const before=geometry
 geometry=moveTopologyNode(geometry,data.id,data.center,{stable:true})
 self.postMessage({session,sequence:data.sequence,tracks:geometry.tracks.filter((track,i)=>track!==before.tracks[i]).map(({id,path,routing})=>({id,path,routing}))})
}
