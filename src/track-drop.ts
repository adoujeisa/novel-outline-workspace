import {pathPoints,type TopologyTrack} from './topology-layout.ts'
/** Nearest point on the drawn line, in map coordinates. */
export function closestPointOnTrack(track:Pick<TopologyTrack,'path'>,point:{x:number;y:number}){
 const points=pathPoints(track.path);let best:{x:number;y:number;distance:number}|undefined
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/(dx*dx+dy*dy||1))),x=a.x+t*dx,y=a.y+t*dy,distance=Math.hypot(point.x-x,point.y-y);if(!best||distance<best.distance)best={x,y,distance}}
 return best
}
export function tracksAtDrop(tracks:TopologyTrack[],id:string,point:{x:number;y:number},zoom:number){
 return tracks.filter(t=>t.from!==id&&t.to!==id&&!t.projected&&/^(character|plot|faction|secret):/.test(t.routeId)).map(track=>({track,point:closestPointOnTrack(track,point)})).filter((item):item is {track:TopologyTrack;point:{x:number;y:number;distance:number}}=>!!item.point&&item.point.distance<=14/Math.max(.018,zoom)).sort((a,b)=>a.point.distance-b.point.distance)
}
