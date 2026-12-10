export interface DarkAreaFrame {x:number;y:number;width:number;height:number}
export type DarkAreaEdge='left'|'right'|'bottom'
export interface DarkAreaBounds {left:number;right:number;bottom:number}

/** Keep the opposite edge in place and never exclude an existing dark point. */
export function resizeDarkArea(frame:DarkAreaFrame,edge:DarkAreaEdge,dx:number,dy:number,bounds:DarkAreaBounds):DarkAreaFrame{
 if(edge==='left'){
  const right=frame.x+frame.width,maxLeft=Math.min(right-200,bounds.left)
  const x=Math.max(-1e7,right-1e7,Math.min(maxLeft,frame.x+dx))
  return {...frame,x,width:right-x}
 }
 if(edge==='right'){
  const right=Math.min(frame.x+1e7,Math.max(frame.x+200,bounds.right,frame.x+frame.width+dx))
  return {...frame,width:right-frame.x}
 }
 const bottom=Math.min(frame.y+1e6,Math.max(frame.y+160,bounds.bottom,frame.y+frame.height+dy))
 return {...frame,height:bottom-frame.y}
}
