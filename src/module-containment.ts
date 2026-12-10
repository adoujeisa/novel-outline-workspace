import type {ModuleFrame} from './module-layout.ts'

export function pointInsideModule(point:{x:number;y:number},frame:ModuleFrame,vertical=true){
 const padX=Math.min(60,frame.width/2),padY=Math.min(60,frame.height/2)
 return {x:Math.max(frame.x+padX,Math.min(frame.x+frame.width-padX,point.x)),y:vertical?Math.max(frame.y+padY,Math.min(frame.y+frame.height-padY,point.y)):point.y}
}
function modulePointRows(points:Map<string,{x:number;y:number}>){
 const rows:Array<Array<[string,{x:number;y:number}]>>=[]
 for(const entry of [...points].sort((a,b)=>a[1].y-b[1].y)){const row=rows.find(row=>Math.abs(row[0][1].y-entry[1].y)<60);if(row)row.push(entry);else rows.push([entry])}
 return rows.map(row=>row.sort((a,b)=>a[1].x-b[1].x))
}
export function minimumModuleWidth(points:Map<string,{x:number;y:number}>){return Math.max(200,...modulePointRows(points).map(row=>120+(row.length-1)*96))}
export function keepModulePointsInside(points:Map<string,{x:number;y:number}>,frame:ModuleFrame){
 const output=new Map<string,{x:number;y:number}>()
 for(const row of modulePointRows(points)){
  const xs=row.map(([,p])=>pointInsideModule(p,frame,false).x)
  for(let i=1;i<xs.length;i++)xs[i]=Math.max(xs[i],xs[i-1]+96)
  xs[xs.length-1]=Math.min(xs.at(-1)!,frame.x+frame.width-60)
  for(let i=xs.length-2;i>=0;i--)xs[i]=Math.min(xs[i],xs[i+1]-96)
  row.forEach(([id,p],i)=>output.set(id,{x:xs[i],y:p.y}))
 }
 return output
}
