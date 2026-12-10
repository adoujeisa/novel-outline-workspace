import {readMetroPath} from './metro-routing.ts'
/** Round the displayed polyline only; routing plans, endpoints and saved positions stay exact. */
export function roundedMetroPath(path:string,radius=8){
 const points=readMetroPath(path);if(points.length<3||radius<=0)return path
 let result=`M ${points[0].x} ${points[0].y}`
 for(let i=1;i<points.length-1;i++){
  const a=points[i-1],b=points[i],c=points[i+1],before=Math.hypot(b.x-a.x,b.y-a.y),after=Math.hypot(c.x-b.x,c.y-b.y)
  const trim=Math.min(radius,before*.25,after*.25),cross=(b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x)
  if(!trim||Math.abs(cross)<.001){result+=` L ${b.x} ${b.y}`;continue}
  const start={x:b.x+(a.x-b.x)*trim/before,y:b.y+(a.y-b.y)*trim/before},end={x:b.x+(c.x-b.x)*trim/after,y:b.y+(c.y-b.y)*trim/after}
  result+=` L ${start.x} ${start.y} Q ${b.x} ${b.y} ${end.x} ${end.y}`
 }
 const last=points.at(-1)!;return result+` L ${last.x} ${last.y}`
}
