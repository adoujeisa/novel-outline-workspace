export interface MetroPoint {x:number;y:number}
export interface MetroRailPlan {from:string;to:string;spine:MetroPoint[];offset:number}
export interface MetroConnection {id:string;routeId:string;from:string;to:string;path:string;layer?:string;routing?:MetroRailPlan}
export interface MetroStop extends MetroPoint {id:string}
export interface MetroRoutingOptions {onlyIds?:ReadonlySet<string>;stable?:boolean}
export const metroLaneGap=22
interface Segment {a:MetroPoint;b:MetroPoint;routeId:string;trackId:string}
const epsilon=.001
const clearance=30
const cross=(a:MetroPoint,b:MetroPoint)=>a.x*b.y-a.y*b.x
const subtract=(a:MetroPoint,b:MetroPoint)=>({x:a.x-b.x,y:a.y-b.y})
const dot=(a:MetroPoint,b:MetroPoint)=>a.x*b.x+a.y*b.y
const length=(a:MetroPoint,b:MetroPoint)=>Math.hypot(b.x-a.x,b.y-a.y)

export function readMetroPath(path:string):MetroPoint[]{
 const tokens=path.match(/[MLHV]|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)??[],points:MetroPoint[]=[]
 let x=0,y=0
 for(let i=0;i<tokens.length;){
  const command=tokens[i++].toUpperCase()
  if(command==='M'||command==='L'){x=Number(tokens[i++]);y=Number(tokens[i++])}
  else if(command==='H')x=Number(tokens[i++])
  else if(command==='V')y=Number(tokens[i++])
  if(Number.isFinite(x)&&Number.isFinite(y))points.push({x,y})
 }
 return points
}

function compact(points:MetroPoint[]):MetroPoint[]{
 const output:MetroPoint[]=[]
 for(const point of points){
  if(output.length&&length(point,output.at(-1)!)<epsilon)continue
  while(output.length>1){
   const incoming=subtract(output.at(-1)!,output.at(-2)!),outgoing=subtract(point,output.at(-1)!)
   // Never erase a reversal: that can turn an obstacle detour into a false junction.
   if(Math.abs(cross(incoming,outgoing))>=epsilon||dot(incoming,outgoing)<0)break
   output.pop()
  }
  output.push(point)
 }
 return output
}
const pathString=(points:MetroPoint[])=>compact(points).map((point,index)=>`${index?'L':'M'} ${+point.x.toFixed(3)} ${+point.y.toFixed(3)}`).join(' ')
const distanceTo=(point:MetroPoint,a:MetroPoint,b:MetroPoint)=>{
 const d=subtract(b,a),p=subtract(point,a),t=Math.max(0,Math.min(1,dot(p,d)/(dot(d,d)||1)))
 return Math.hypot(p.x-t*d.x,p.y-t*d.y)
}

/** Crossings exclude shared endpoints. Collinear overlap is measured separately. */
export function metroSegmentConflict(a:MetroPoint,b:MetroPoint,c:MetroPoint,d:MetroPoint){
 if(Math.max(a.x,b.x)+epsilon<Math.min(c.x,d.x)||Math.max(c.x,d.x)+epsilon<Math.min(a.x,b.x)||Math.max(a.y,b.y)+epsilon<Math.min(c.y,d.y)||Math.max(c.y,d.y)+epsilon<Math.min(a.y,b.y))return {crossing:0,overlap:0}
 const r=subtract(b,a),s=subtract(d,c),q=subtract(c,a),den=cross(r,s),rLength=Math.hypot(r.x,r.y),sLength=Math.hypot(s.x,s.y)
 if(Math.abs(den)>epsilon*Math.max(rLength,sLength,1)){const t=cross(q,s)/den,u=cross(q,r)/den;return {crossing:t>epsilon&&t<1-epsilon&&u>epsilon&&u<1-epsilon?1:0,overlap:0}}
 if(Math.abs(cross(q,r))/Math.max(rLength,epsilon)>.01)return {crossing:0,overlap:0}
 const magnitude=Math.hypot(r.x,r.y);if(!magnitude)return {crossing:0,overlap:0}
 const project=(p:MetroPoint)=>dot(subtract(p,a),r)/magnitude
 return {crossing:0,overlap:Math.max(0,Math.min(magnitude,Math.max(project(c),project(d)))-Math.max(0,Math.min(project(c),project(d))))}
}

/** Minimum-bend eight-direction paths, including steep and vertical connections. */
function directCandidates(a:MetroPoint,b:MetroPoint):MetroPoint[][]{
 const dx=b.x-a.x,dy=b.y-a.y,ax=Math.abs(dx),ay=Math.abs(dy),sx=Math.sign(dx),sy=Math.sign(dy)
 if(ax<epsilon||ay<epsilon||Math.abs(ax-ay)<epsilon)return [[a,b]]
 const middleDiagonal=[.5,0,1,.25,.75].map(fraction=>{
  if(ax>=ay){const lead=(ax-ay)*fraction;return compact([a,{x:a.x+sx*lead,y:a.y},{x:a.x+sx*(lead+ay),y:b.y},b])}
  const lead=(ay-ax)*fraction
  return compact([a,{x:a.x,y:a.y+sy*lead},{x:b.x,y:a.y+sy*(lead+ax)},b])
 })
 const diagonalEnds=[.5,.25,.75].map(fraction=>{
  const diagonal=Math.min(ax,ay),first=diagonal*fraction,last=diagonal-first
  return compact([a,{x:a.x+sx*first,y:a.y+sy*first},{x:b.x-sx*last,y:b.y-sy*last},b])
 })
 return [...middleDiagonal,...diagonalEnds]
}
export function octilinearMetroPath(a:MetroPoint,b:MetroPoint){return pathString(directCandidates(a,b)[0])}

/** Adjust segment lengths while retaining their eight-direction headings. */
export function stretchMetroSpine(previous:MetroPoint[],a:MetroPoint,b:MetroPoint):MetroPoint[]|undefined{
 if(previous.length<2)return undefined
 const vectors=previous.slice(1).map((p,i)=>subtract(p,previous[i])),sizes=vectors.map(v=>Math.hypot(v.x,v.y))
 if(sizes.some(size=>size<epsilon))return undefined
 const directions=vectors.map((v,i)=>({x:v.x/sizes[i],y:v.y/sizes[i]})),weights=sizes.map(size=>Math.max(12,size))
 const old=subtract(previous.at(-1)!,previous[0]),next=subtract(b,a),delta=subtract(next,old)
 let xx=0,xy=0,yy=0
 directions.forEach((u,i)=>{xx+=weights[i]*u.x*u.x;xy+=weights[i]*u.x*u.y;yy+=weights[i]*u.y*u.y})
 const det=xx*yy-xy*xy
 let lx:number,ly:number
 if(Math.abs(det)<epsilon){const u=directions[0];if(Math.abs(cross(delta,u))>.001)return undefined;const amount=dot(delta,u)/weights.reduce((n,w)=>n+w,0);lx=u.x*amount;ly=u.y*amount}
 else{lx=(yy*delta.x-xy*delta.y)/det;ly=(xx*delta.y-xy*delta.x)/det}
 const out:MetroPoint[]=[a]
 for(let i=0;i<directions.length;i++){const u=directions[i],size=sizes[i]+weights[i]*(u.x*lx+u.y*ly);if(size<epsilon)return undefined;out.push({x:out.at(-1)!.x+u.x*size,y:out.at(-1)!.y+u.y*size})}
 if(length(out.at(-1)!,b)>.01)return undefined
 out[out.length-1]=b
 return compact(out)
}

const shapeDirections=(points:MetroPoint[])=>points.slice(1).map((p,i)=>Math.round(Math.atan2(p.y-points[i].y,p.x-points[i].x)/(Math.PI/4)))
function shapeChange(points:MetroPoint[],previous:MetroPoint[]){
 const a=shapeDirections(points),b=shapeDirections(previous)
 return Math.abs(a.length-b.length)*8+a.reduce((n,value,i)=>n+(value===b[i]?0:8),0)
}

/** Cut square corners into real 45-degree segments, not cosmetic SVG rounding. */
function bevel(points:MetroPoint[],size:number):MetroPoint[]{
 const clean=compact(points),out:MetroPoint[]=[clean[0]]
 for(let i=1;i<clean.length-1;i++){
  const a=clean[i-1],b=clean[i],c=clean[i+1],incoming=subtract(b,a),outgoing=subtract(c,b),l1=length(a,b),l2=length(b,c)
  if(Math.abs(dot(incoming,outgoing))>epsilon||l1<epsilon||l2<epsilon){out.push(b);continue}
  const cut=Math.min(size,l1*.45,l2*.45)
  out.push({x:b.x-incoming.x/l1*cut,y:b.y-incoming.y/l1*cut},{x:b.x+outgoing.x/l2*cut,y:b.y+outgoing.y/l2*cut})
 }
 out.push(clean.at(-1)!)
 return compact(out)
}
function clearOf(points:MetroPoint[],obstacles:MetroPoint[],padding=clearance){
 const minX=Math.min(...points.map(p=>p.x))-padding,maxX=Math.max(...points.map(p=>p.x))+padding,minY=Math.min(...points.map(p=>p.y))-padding,maxY=Math.max(...points.map(p=>p.y))+padding
 for(const stop of obstacles){
  if(stop.x<minX||stop.x>maxX||stop.y<minY||stop.y>maxY)continue
  // Existing coincident/overlapping nodes must not disable avoidance of every other
  // station. Keep IDs and positions intact, and use the attainable endpoint clearance.
  const required=Math.min(padding,length(stop,points[0]),length(stop,points.at(-1)!))
  if(required<epsilon)continue
  for(let i=1;i<points.length;i++)if(distanceTo(stop,points[i-1],points[i])<required-epsilon)return false
 }
 return true
}

function candidates(a:MetroPoint,b:MetroPoint,obstacles:MetroPoint[],detours=false):MetroPoint[][]{
 const dx=b.x-a.x,dy=b.y-a.y,horizontal=Math.abs(dx)>=Math.abs(dy)
 const span=Math.abs(horizontal?dx:dy),start=a,end=b,paths=directCandidates(a,b),all:MetroPoint[][]=[...paths]
 if(!detours)return paths.filter(points=>clearOf(points,obstacles))
 const add=(points:MetroPoint[])=>{const cleaned=compact(points);if(cleaned.length>=2)all.push(cleaned)}
 const wrap=add
 const lead=Math.min(48,Math.max(16,span/4)),minY=Math.min(a.y,b.y),maxY=Math.max(a.y,b.y),minX=Math.min(a.x,b.x),maxX=Math.max(a.x,b.x)
 const local=obstacles.filter(stop=>stop.x>=minX-100&&stop.x<=maxX+100&&stop.y>=minY-180&&stop.y<=maxY+180)
 const ys=[...new Set([minY-52,maxY+52,minY-104,maxY+104,minY-192,maxY+192,...local.slice(0,12).flatMap(stop=>[stop.y-46,stop.y+46])])]
 const xs=[...new Set([minX-52,maxX+52,minX-104,maxX+104,minX-192,maxX+192])]
 // Outer corridors are a safety fallback; length costs prevent gratuitous loops.
 if(local.length)ys.push(Math.min(...local.map(s=>s.y),minY)-80,Math.max(...local.map(s=>s.y),maxY)+80)
 for(const y of ys){
  const sign=Math.sign(end.x-start.x)||1
  const enter=start.x+sign*Math.abs(y-start.y),leave=end.x-sign*Math.abs(y-end.y)
  if((leave-enter)*sign>=0)wrap([start,{x:enter,y},{x:leave,y},end])
  const points=[start,{x:start.x+sign*lead,y:start.y},{x:start.x+sign*lead,y},{x:end.x-sign*lead,y},{x:end.x-sign*lead,y:end.y},end]
  wrap(bevel(points,48));wrap(bevel(points,96))
 }
 for(const x of xs){
  const sign=Math.sign(end.y-start.y)||1
  const enter=start.y+sign*Math.abs(x-start.x),leave=end.y-sign*Math.abs(x-end.x)
  if((leave-enter)*sign>=0)wrap([start,{x,y:enter},{x,y:leave},end])
  const points=[start,{x:start.x,y:start.y+sign*lead},{x,y:start.y+sign*lead},{x,y:end.y-sign*lead},{x:end.x,y:end.y-sign*lead},end]
  wrap(bevel(points,48))
 }
 if(!all.length)for(const x of xs)for(const points of directCandidates(a,{x,y:(a.y+b.y)/2}))for(const tail of directCandidates({x,y:(a.y+b.y)/2},b))add(bevel([...points,...tail],40))
 return [...new Map(all.map(points=>[pathString(points),points])).values()].filter(points=>clearOf(points,obstacles))
}

function geometryCost(points:MetroPoint[],a:MetroPoint,b:MetroPoint){
 let score=(points.length-2)*7
 const progress=subtract(b,a)
 for(let i=1;i<points.length;i++){
  const vector=subtract(points[i],points[i-1]),magnitude=length(points[i-1],points[i])
  score+=magnitude*.04
  if(dot(vector,progress)<-epsilon)score+=90+magnitude*.2
  if(i>1){const before=subtract(points[i-1],points[i-2]),cosine=dot(before,vector)/(Math.hypot(before.x,before.y)*magnitude||1);if(cosine<.1)score+=35}
 }
 return score
}

interface Corridor<T extends MetroConnection> {id:string;tracks:T[];a:MetroStop;b:MetroStop;chain?:SharedChain<T>}
interface SharedChain<T extends MetroConnection> {id:string;corridors:Corridor<T>[];stops:MetroStop[];routes:string[];order:string[];preferences:Map<string,number>}
const unit=(a:MetroPoint,b:MetroPoint)=>{const size=length(a,b)||1;return {x:(b.x-a.x)/size,y:(b.y-a.y)/size}}
const normal=(direction:MetroPoint)=>({x:-direction.y,y:direction.x})
const shifted=(point:MetroPoint,direction:MetroPoint,amount:number)=>({x:point.x+direction.x*amount,y:point.y+direction.y*amount})
const pairKey=(a:string,b:string)=>JSON.stringify([a,b].sort())
const spatialOrder=(a:MetroStop,b:MetroStop)=>a.x-b.x||a.y-b.y||a.id.localeCompare(b.id)

/** Offset ONE spine along its normals. All rails retain the spine's bends and gap.
 * Short 45-degree fans touch the original station centers; they do not reroute rails.
 * An undefined result means the corridor is too short for this spacing. */
function parallelRail(spine:MetroPoint[],offset:number):MetroPoint[]|undefined{
 if(!offset)return spine
 const directions=spine.slice(1).map((p,i)=>unit(spine[i],p)),fan=Math.abs(offset)
 const start=shifted(shifted(spine[0],directions[0],fan),normal(directions[0]),offset)
 const end=shifted(shifted(spine.at(-1)!,directions.at(-1)!,-fan),normal(directions.at(-1)!),offset)
 const rail:MetroPoint[]=[start]
 for(let i=1;i<spine.length-1;i++){
  const before=directions[i-1],after=directions[i],p=shifted(spine[i],normal(before),offset),q=shifted(spine[i],normal(after),offset),den=cross(before,after)
  if(Math.abs(den)<epsilon)return undefined
  rail.push(shifted(p,before,cross(subtract(q,p),after)/den))
 }
 rail.push(end)
 // Offset corners must not reverse a short segment and make a decorative loop.
 for(let i=1;i<rail.length;i++)if(dot(subtract(rail[i],rail[i-1]),directions[i-1])<=epsilon)return undefined
 return compact([spine[0],...rail,spine.at(-1)!])
}

function makeCorridors<T extends MetroConnection>(connections:T[],byId:Map<string,MetroStop>){
 const pairs=new Map<string,Corridor<T>>()
 for(const track of [...connections].sort((a,b)=>a.id.localeCompare(b.id))){
  const from=byId.get(track.from),to=byId.get(track.to);if(!from||!to)continue
  // Equal coordinates or adjacent times are NOT evidence of a shared experience.
  // Light and dark anchors also remain independent even when their event IDs match.
  const id=JSON.stringify([track.layer??'light',...([from.id,to.id].sort())])
  let corridor=pairs.get(id)
  if(!corridor){const [a,b]=[from,to].sort(spatialOrder);corridor={id,tracks:[],a,b};pairs.set(id,corridor)}
  corridor.tracks.push(track)
 }
 return [...pairs.values()].sort((a,b)=>a.id.localeCompare(b.id))
}

/** Maximal common chains keep one lane order, rather than alphabetizing every edge. */
function makeSharedChains<T extends MetroConnection>(corridors:Corridor<T>[]):SharedChain<T>[]{
 const signatures=new Map<string,Corridor<T>[]>(),chains:SharedChain<T>[]=[]
 for(const corridor of corridors.filter(c=>c.tracks.length>1)){
  const routes=[...new Set(corridor.tracks.map(t=>t.routeId))].sort(),signature=JSON.stringify([corridor.tracks[0].layer??'light',routes])
  const group=signatures.get(signature)??[];group.push(corridor);signatures.set(signature,group)
 }
 for(const group of signatures.values()){
  const incident=new Map<string,Corridor<T>[]>()
  for(const c of group)for(const stop of [c.a,c.b]){const list=incident.get(stop.id)??[];list.push(c);incident.set(stop.id,list)}
  const used=new Set<string>()
  const walk=(first:Corridor<T>,start:MetroStop)=>{
   const chain:SharedChain<T>={id:first.id,corridors:[],stops:[start],routes:[...new Set(first.tracks.map(t=>t.routeId))].sort(),order:[],preferences:new Map()}
   let edge=first,at=start
   while(!used.has(edge.id)){
    used.add(edge.id);const next=edge.a.id===at.id?edge.b:edge.a
    edge.a=at;edge.b=next;edge.chain=chain;chain.corridors.push(edge);chain.stops.push(next)
    const neighbors=incident.get(next.id)!
    if(neighbors.length!==2)break
    const continuation=neighbors.find(c=>!used.has(c.id));if(!continuation)break
    at=next;edge=continuation
   }
   chain.order=[...chain.routes];chains.push(chain)
  }
  const ends=[...incident.values()].filter(list=>list.length!==2).flatMap(list=>list.flatMap(c=>[c.a,c.b]).filter(s=>incident.get(s.id)!.length!==2)).sort(spatialOrder)
  for(const stop of ends)for(const edge of incident.get(stop.id)!)if(!used.has(edge.id))walk(edge,stop)
  for(const edge of group)if(!used.has(edge.id))walk(edge,edge.a) // Closed common chains.
 }
 return chains
}

function orderSharedChains<T extends MetroConnection>(chains:SharedChain<T>[],corridors:Corridor<T>[]){
 const incidence=new Map<string,Corridor<T>[]>()
 for(const c of corridors)for(const stop of [c.a,c.b]){const key=JSON.stringify([c.tracks[0].layer??'light',stop.id]),list=incidence.get(key)??[];list.push(c);incidence.set(key,list)}
 // Each route pair is ordered over its ENTIRE common section, including where a
 // third route joins/leaves. Entry and exit branches contribute equally.
 const pairs=new Map<string,SharedChain<T>[]>()
 for(const chain of chains){
  const local=new Map<string,number>()
  for(let i=0;i<chain.stops.length;i++){
   const stop=chain.stops[i],before=chain.stops[Math.max(0,i-1)],after=chain.stops[Math.min(chain.stops.length-1,i+1)]
   const n=normal(unit(before,after)),branches=incidence.get(JSON.stringify([chain.corridors[0].tracks[0].layer??'light',stop.id]))??[]
   const sides=new Map(chain.routes.map(route=>[route,0]))
   for(const route of chain.routes){
    const outside=branches.filter(c=>c.chain!==chain&&c.tracks.some(t=>t.routeId===route)).map(c=>c.a.id===stop.id?c.b:c.a)
    if(outside.length)sides.set(route,outside.reduce((sum,p)=>sum+dot(unit(stop,p),n),0)/outside.length)
   }
   for(let a=0;a<chain.routes.length;a++)for(let b=a+1;b<chain.routes.length;b++){
    const left=chain.routes[a],right=chain.routes[b];if(!sides.has(left)||!sides.has(right))continue
    const key=pairKey(left,right);local.set(key,(local.get(key)??0)+sides.get(right)!-sides.get(left)!)
   }
  }
  chain.preferences=local
  for(let a=0;a<chain.routes.length;a++)for(let b=a+1;b<chain.routes.length;b++){
   const key=pairKey(chain.routes[a],chain.routes[b]),list=pairs.get(key)??[];list.push(chain);pairs.set(key,list)
  }
 }
 for(const [key,members]of pairs){
  const at=new Map<string,Array<{chain:SharedChain<T>;end:number}>>()
  for(const chain of members)for(const [end,stop]of [[-1,chain.stops[0]],[1,chain.stops.at(-1)!]] as const){
   const anchor=JSON.stringify([chain.corridors[0].tracks[0].layer??'light',stop.id]),list=at.get(anchor)??[];list.push({chain,end});at.set(anchor,list)
  }
  const neighbors=new Map<SharedChain<T>,Array<{chain:SharedChain<T>;sign:number}>>()
  for(const entries of at.values())if(entries.length===2&&entries[0].chain!==entries[1].chain){
   const [a,b]=entries,sign=-a.end*b.end
   for(const [from,to]of [[a,b],[b,a]]){const list=neighbors.get(from.chain)??[];list.push({chain:to.chain,sign});neighbors.set(from.chain,list)}
  }
  const visited=new Set<SharedChain<T>>()
  for(const root of members){
   if(visited.has(root))continue
   const orientations=new Map<SharedChain<T>,number>([[root,1]]),queue=[root]
   for(let i=0;i<queue.length;i++)for(const next of neighbors.get(queue[i])??[])if(!orientations.has(next.chain)){orientations.set(next.chain,orientations.get(queue[i])!*next.sign);queue.push(next.chain)}
   const preference=queue.reduce((sum,c)=>sum+(c.preferences.get(key)??0)*orientations.get(c)!,0)
   // A deterministic tie is transported along the chain too: reversed traversal
   // reverses lane indices, not the physical order of the colored rails.
   for(const chain of queue){visited.add(chain);chain.preferences.set(key,(Math.abs(preference)>epsilon?preference:.001)*orientations.get(chain)!)}
  }
 }
 for(const chain of chains){
  const cost=(order:string[])=>{let value=0;for(let i=0;i<order.length;i++)for(let j=i+1;j<order.length;j++){const p=chain.preferences.get(pairKey(order[i],order[j]))??0;value+=Math.max(0,order[i]<order[j]?-p:p)}return value}
  let best=Infinity,order=[...chain.routes]
  if(chain.routes.length<=6){
   const visit=(prefix:string[],remaining:string[])=>{if(!remaining.length){const value=cost(prefix);if(value<best-epsilon*.01){best=value;order=prefix}return}for(const route of remaining)visit([...prefix,route],remaining.filter(r=>r!==route))}
   visit([],chain.routes)
  }else{
   const rank=(r:string)=>chain.routes.reduce((sum,s)=>sum+(r===s?0:(r<s?1:-1)*(chain.preferences.get(pairKey(r,s))??0)),0)
   order.sort((a,b)=>rank(b)-rank(a)||a.localeCompare(b))
   for(let pass=0;pass<order.length;pass++)for(let i=0;i<order.length-1;i++){const next=[...order];[next[i],next[i+1]]=[next[i+1],next[i]];if(cost(next)<cost(order)-epsilon*.01)order=next}
  }
  chain.order=order
  for(const c of chain.corridors)c.tracks.sort((a,b)=>order.indexOf(a.routeId)-order.indexOf(b.routeId)||a.id.localeCompare(b.id))
 }
}

function routingScope<T extends MetroConnection>(corridors:Corridor<T>[],onlyIds?:ReadonlySet<string>){
 if(!onlyIds)return undefined
 const affected=new Set(onlyIds),anchors=new Set<string>(),chains=new Set<SharedChain<T>>()
 for(const c of corridors)if(c.tracks.some(t=>affected.has(t.id)))for(const stop of [c.a,c.b])anchors.add(JSON.stringify([c.tracks[0].layer??'light',stop.id]))
 for(const c of corridors)if(c.chain&&(c.tracks.some(t=>affected.has(t.id))||[c.a,c.b].some(s=>anchors.has(JSON.stringify([c.tracks[0].layer??'light',s.id])))))chains.add(c.chain)
 // A changed branch can alter the lane order beyond one edge. Expand only through
 // shared route pairs, never through every solo track in the map.
 let changed=true
 while(changed){changed=false;for(const c of corridors){if(!c.chain||chains.has(c.chain))continue
  if([...chains].some(chain=>chain.routes.filter(r=>c.chain!.routes.includes(r)).length>=2&&chain.stops.some(s=>c.chain!.stops.some(t=>s.id===t.id))&&(chain.corridors[0].tracks[0].layer??'light')===(c.tracks[0].layer??'light'))){chains.add(c.chain);changed=true}
 }}
 for(const chain of chains)for(const c of chain.corridors)for(const track of c.tracks)affected.add(track.id)
 return affected
}

/** Choose the shared spine with BOTH its approach and departure headings in mind. */
function continuationCost<T extends MetroConnection>(corridor:Corridor<T>,spine:MetroPoint[],incidence:Map<string,Corridor<T>[]>){
 if(corridor.tracks.length<2)return 0
 let score=0,count=0
 for(const [stop,tangent,entering]of [[corridor.a,unit(spine[0],spine[1]),true],[corridor.b,unit(spine.at(-2)!,spine.at(-1)!),false]] as const){
  for(const track of corridor.tracks)for(const neighbor of incidence.get(JSON.stringify([track.layer??'light',stop.id]))??[]){
   if(neighbor===corridor||!neighbor.tracks.some(t=>t.routeId===track.routeId))continue
   const other=neighbor.a.id===stop.id?neighbor.b:neighbor.a,direction=entering?unit(other,stop):unit(stop,other)
   score+=(1-dot(tangent,direction))*32;count++
  }
 }
 return count?score*2/count:0
}

/** Fixed anchors and recorded edges only. Shared rails are routed atomically. */
export function routeMetroConnections<T extends MetroConnection>(connections:T[],stops:MetroStop[],options:MetroRoutingOptions={}):T[]{
 const byId=new Map(stops.map(({id,x,y})=>[id,{id,x,y}])),corridors=makeCorridors(connections,byId),chains=makeSharedChains(corridors)
 orderSharedChains(chains,corridors)
 if(options.stable)for(const c of corridors)retainLaneOrder(c)
 const scope=routingScope(corridors,options.onlyIds),paths=new Map<string,{path:string;routing:MetroRailPlan}>()
 const incidence=new Map<string,Corridor<T>[]>()
 for(const c of corridors)for(const stop of [c.a,c.b]){const key=JSON.stringify([c.tracks[0].layer??'light',stop.id]),list=incidence.get(key)??[];list.push(c);incidence.set(key,list)}
 // Static references make full and incremental passes agree, without greedy cascades.
 const references:Segment[]=corridors.flatMap(c=>c.tracks.flatMap((track,i)=>{
  const spine=directCandidates(c.a,c.b)[0],offset=(i-(c.tracks.length-1)/2)*metroLaneGap
  const points=parallelRail(spine,offset)??spine
  return points.slice(1).map((b,j)=>({a:points[j],b,routeId:track.routeId,trackId:track.id}))
 }))
 for(const corridor of corridors){
  const {a,b,tracks}=corridor;if(scope&&!tracks.some(track=>scope.has(track.id)))continue
  const obstacles=stops.filter(stop=>stop.id!==a.id&&stop.id!==b.id),ownIds=new Set(tracks.map(t=>t.id))
  const nearby=references.filter(segment=>!ownIds.has(segment.trackId))
  const previous=options.stable?tracks.find(track=>track.routing)?.routing:undefined
  const retained=previous?stretchMetroSpine(previous.spine,a,b):undefined
  let best=Infinity,winner:MetroPoint[][]|undefined,winnerSpine:MetroPoint[]|undefined,winnerGap=metroLaneGap,winnerBias=0
  const consider=(spine:MetroPoint[],gap:number,keep=false,bias=0)=>{
   const rails=tracks.map((_,i)=>parallelRail(spine,bias+(i-(tracks.length-1)/2)*gap))
   if(rails.some(rail=>!rail||!clearOf(rail,obstacles)))return
   const valid=rails as MetroPoint[][]
   let score=geometryCost(spine,a,b)+continuationCost(corridor,spine,incidence)+(metroLaneGap-gap)*2+(previous&&!keep?14+shapeChange(spine,previous.spine):0)
   if(score>=best)return
   for(let r=0;r<valid.length;r++)for(let i=1;i<valid[r].length;i++)for(const segment of nearby){
    const conflict=metroSegmentConflict(valid[r][i-1],valid[r][i],segment.a,segment.b),same=segment.routeId===tracks[r].routeId
    score+=(conflict.crossing*(same?2:8)+conflict.overlap*(same?.015:.24))/tracks.length
    if(score>=best)return
   }
   best=score;winner=valid;winnerSpine=spine;winnerGap=gap;winnerBias=bias
  }
  if(retained){const offsets=tracks.map(t=>t.routing?.offset??0);consider(retained,tracks.length>1?(Math.max(...offsets)-Math.min(...offsets))/(tracks.length-1):metroLaneGap,true,offsets.reduce((n,v)=>n+v,0)/offsets.length)}
  let choices=candidates(a,b,obstacles),straight=tracks.length===1&&choices.some(p=>p.length===2)
  if(straight)choices=choices.filter(p=>p.length===2)
  choices.forEach(p=>consider(p,metroLaneGap))
  const directCost=Math.min(...choices.map(p=>geometryCost(p,a,b)))
  if(!straight&&(!winner||best>directCost+18)){
   const detours=candidates(a,b,obstacles,true);detours.forEach(p=>consider(p,metroLaneGap));choices=detours
  }
  // Compress a genuinely tight bundle as a unit; never send one rail on a new detour.
  if(!winner&&tracks.length>1)for(const gap of [11,5.5,2.75,.5,.05]){choices.forEach(p=>consider(p,gap));if(winner)break}
  if(!winner){
   const spine=directCandidates(a,b)[0]
   if(tracks.length===1){const old=readMetroPath(tracks[0].path),reverse=tracks[0].from!==a.id;winner=[old.length>1&&length(old[0],reverse?b:a)<epsilon&&length(old.at(-1)!,reverse?a:b)<epsilon&&clearOf(old,obstacles)?(reverse?[...old].reverse():old):spine]}
   else{let gap=Math.min(metroLaneGap,length(a,b)/Math.max(4,tracks.length*4));for(let attempt=0;attempt<12;attempt++,gap/=2){const rails=tracks.map((_,i)=>parallelRail(spine,(i-(tracks.length-1)/2)*gap));if(rails.every(Boolean)){winner=rails as MetroPoint[][];winnerGap=gap;break}}winner??=tracks.map(()=>spine)}
   winnerSpine=tracks.length===1?winner[0]:spine
  }
  tracks.forEach((track,i)=>paths.set(track.id,{path:pathString(track.from===a.id?winner![i]:[...winner![i]].reverse()),routing:{from:a.id,to:b.id,spine:winnerSpine!,offset:winnerBias+(i-(tracks.length-1)/2)*winnerGap}}))
 }
 const routed=connections.map(track=>{const next=paths.get(track.id);return next?{...track,...next}:track})
 return separateStationFans(separateOccupiedCorridors(routed,stops,scope),stops,scope)
}

/** Give crowded station entrances separate short ports. This touches only the
 * first/last few units; parallel rails keep their common middle spine. */
function separateStationFans<T extends MetroConnection>(tracks:T[],stops:MetroStop[],scope?:ReadonlySet<string>):T[]{
 const paths=new Map(tracks.map(t=>[t.id,readMetroPath(t.path)]))
 const conflict=(points:MetroPoint[],track:T)=>{
  let cost=0
  for(const other of tracks){if(other.id===track.id)continue;const p=paths.get(other.id)!
   for(let i=1;i<points.length;i++)for(let j=1;j<p.length;j++){
    const amount=metroSegmentConflict(points[i-1],points[i],p[j-1],p[j]).overlap
    if(amount<=.01)continue
    const anchors=stops.filter(s=>(s.id===track.from||s.id===track.to)&&(s.id===other.from||s.id===other.to))
    if(anchors.some(s=>Math.max(length(s,points[i-1]),length(s,points[i]))<4||Math.max(length(s,p[j-1]),length(s,p[j]))<4))continue
    cost+=amount
   }
  }
  return cost
 }
 for(const track of [...tracks].sort((a,b)=>a.id.localeCompare(b.id))){
  if(scope&&!scope.has(track.id))continue
  let points=paths.get(track.id)!,best=conflict(points,track)
  if(best<.01)continue
  for(const reverse of [false,true]){
   const directed=reverse?[...points].reverse():points,a=directed[0],end=directed[1]
   if(!end)continue
   const segmentLength=length(a,end),u=unit(a,end),n=normal(u),b=shifted(a,u,Math.min(48,segmentLength)),l=length(a,b)
   for(const side of [-1,1])for(const offset of [3,6,9])for(const lead of [0,3]){
    const cut=Math.min(offset,(l-lead)/3);if(cut<=.1)continue
    const start=shifted(a,u,lead),first=shifted(shifted(start,u,cut),n,side*cut),last=shifted(shifted(b,u,-cut),n,side*cut)
    const path=compact([a,start,first,last,b,...directed.slice(1)]),candidate=reverse?[...path].reverse():path
    if(!clearOf(candidate,stops.filter(s=>s.id!==track.from&&s.id!==track.to)))continue
    const score=conflict(candidate,track)
    if(score<best-.01){best=score;points=candidate;paths.set(track.id,points)}
   }
  }
 }
 return tracks.map(t=>{if(scope&&!scope.has(t.id))return t;const path=pathString(paths.get(t.id)!);return path===t.path?t:{...t,path}})
}

/** Audit final paths, not just ideal direct references. Move a whole bundle along
 * its normals, retaining its bend sequence, endpoints and internal lane order. */
function separateOccupiedCorridors<T extends MetroConnection>(tracks:T[],stops:MetroStop[],scope?:ReadonlySet<string>):T[]{
 const corridors=makeCorridors(tracks,new Map(stops.map(stop=>[stop.id,stop])))
 const result=new Map(tracks.map(t=>[t.id,t])),occupied:Array<{track:T;points:MetroPoint[]}>=[]
 const fixed=corridors.filter(c=>scope&&!c.tracks.some(t=>scope.has(t.id)))
 for(const c of fixed)for(const track of c.tracks)occupied.push({track,points:readMetroPath(track.path)})
 const overlap=(a:MetroPoint[],track:T,b:MetroPoint[],other:T)=>{
  let total=0
  for(let i=1;i<a.length;i++)for(let j=1;j<b.length;j++){
   const value=metroSegmentConflict(a[i-1],a[i],b[j-1],b[j]).overlap
   if(value<.01)continue
   // Short common entry fans are concealed by the shared station body.
   const shared=[track.from,track.to].filter(id=>id===other.from||id===other.to).map(id=>stops.find(s=>s.id===id)!).filter(Boolean)
   const hidden=shared.some(p=>Math.max(length(p,a[i-1]),length(p,a[i]))<=6.01||Math.max(length(p,b[j-1]),length(p,b[j]))<=6.01)
   if(!hidden)total+=value
  }
  return total
 }
 // Keep long through-corridors stable; shorter branches take adjacent lanes.
 const moving=corridors.filter(c=>!fixed.includes(c)).sort((a,b)=>b.tracks.length-a.tracks.length||length(b.a,b.b)-length(a.a,a.b)||a.id.localeCompare(b.id))
 for(const corridor of moving){
  retainLaneOrder(corridor)
  const initial=corridor.tracks.map(t=>readMetroPath(t.path)),plans=corridor.tracks.map(t=>t.routing)
  const conflicts=(rails:MetroPoint[][])=>rails.reduce((sum,rail,i)=>sum+occupied.reduce((n,other)=>n+overlap(rail,corridor.tracks[i],other.points,other.track),0)+rails.slice(0,i).reduce((n,other,j)=>n+overlap(rail,corridor.tracks[i],other,corridor.tracks[j]),0),0)
  let best=conflicts(initial),winner=initial,shift=0,newSpine:MetroPoint[]|undefined
  if(best>.01&&plans.every(Boolean)){
   const obstacles=stops.filter(s=>s.id!==corridor.a.id&&s.id!==corridor.b.id)
   for(let step=1;step<=6&&best>.01;step++)for(const sign of [-1,1]){
    const amount=step*metroLaneGap*sign,rails=plans.map((plan,i)=>{const rail=parallelRail(plan!.spine,plan!.offset+amount);return rail&&corridor.tracks[i].from!==plan!.from?[...rail].reverse():rail})
    if(rails.some(rail=>!rail||!clearOf(rail,obstacles)))continue
    const cost=conflicts(rails as MetroPoint[][])
    if(cost<best-.01){best=cost;winner=rails as MetroPoint[][];shift=amount}
    if(best<.01)break
   }
   // A short entrance or nearby station can make a normal offset impossible.
   // Try alternate eight-direction spines for the entire bundle in that case.
   if(best>.01){
    let bestGeometry=Infinity
    const offsets=plans.map(p=>p!.offset),center=offsets.reduce((n,v)=>n+v,0)/offsets.length
    for(const spine of candidates(corridor.a,corridor.b,obstacles,true))for(const bias of [0,-22,22,-44,44]){
     const rails=offsets.map((offset,i)=>{const rail=parallelRail(spine,offset-center+bias);return rail&&corridor.tracks[i].from!==corridor.a.id?[...rail].reverse():rail})
     if(rails.some(rail=>!rail||!clearOf(rail,obstacles)))continue
     const cost=conflicts(rails as MetroPoint[][]),geometry=geometryCost(spine,corridor.a,corridor.b)+Math.abs(bias)*.1
     if(cost<best-.01||cost<=best+.01&&geometry<bestGeometry){best=cost;bestGeometry=geometry;winner=rails as MetroPoint[][];shift=bias-center;newSpine=spine}
    }
   }
  }
  corridor.tracks.forEach((track,i)=>{
   const next=shift||newSpine?{...track,path:pathString(winner[i]),routing:{...track.routing!,...(newSpine?{from:corridor.a.id,to:corridor.b.id,spine:newSpine}:{}),offset:track.routing!.offset+shift}}:track
   result.set(track.id,next);occupied.push({track:next,points:winner[i]})
  })
 }
 return tracks.map(track=>result.get(track.id)!)
}

function retainLaneOrder<T extends MetroConnection>(corridor:Corridor<T>){
 const plan=corridor.tracks.find(track=>track.routing)?.routing
 if(!plan)return
 if(corridor.b.id===plan.from)[corridor.a,corridor.b]=[corridor.b,corridor.a]
 corridor.tracks.sort((a,b)=>(a.routing?.offset??0)-(b.routing?.offset??0)||a.id.localeCompare(b.id))
}

/** Cheap, same-frame endpoint feedback. The worker checks obstacles afterwards. */
export function previewMetroConnections<T extends MetroConnection>(connections:T[],stops:MetroStop[],options:MetroRoutingOptions={}):T[]{
 const corridors=makeCorridors(connections,new Map(stops.map(stop=>[stop.id,stop]))),patches=new Map<string,T>()
 for(const c of corridors){
  if(options.onlyIds&&!c.tracks.some(track=>options.onlyIds!.has(track.id)))continue
  retainLaneOrder(c)
  const {a,b,tracks}=c,previous=tracks.find(track=>track.routing)?.routing
  const previousSpine=previous?.spine??(tracks[0].from===a.id?readMetroPath(tracks[0].path):readMetroPath(tracks[0].path).reverse())
  const spine=stretchMetroSpine(previousSpine,a,b)??directCandidates(a,b).sort((x,y)=>shapeChange(x,previousSpine)-shapeChange(y,previousSpine))[0]
  const offsets=tracks.map((track,i)=>track.routing?.offset??(i-(tracks.length-1)/2)*metroLaneGap)
  let rails:MetroPoint[][]|undefined,factor=1
  for(let n=0;n<16;n++,factor/=2){const result=offsets.map(offset=>parallelRail(spine,offset*factor));if(result.every(Boolean)){rails=result as MetroPoint[][];break}}
  rails??=tracks.map(()=>spine)
  tracks.forEach((track,i)=>patches.set(track.id,{...track,path:pathString(track.from===a.id?rails![i]:[...rails![i]].reverse()),routing:{from:a.id,to:b.id,spine,offset:offsets[i]*factor}}))
 }
 return connections.map(track=>patches.get(track.id)??track)
}
