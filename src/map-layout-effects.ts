import {defaultTopologyPreferences,type TopologyPreferences} from './topology-layout.ts'
import {useTopologyPreferences} from './topology-preferences.ts'

type Key=keyof TopologyPreferences
type Change={key:Key;before:unknown;after:unknown;isMap:boolean;members?:string[]}
const maps=new Set<Key>(['positions','eventRegions','moduleFrames','annotations','darkNodePositions','cardPositions','boundaryPositions','hiddenTracks'])
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)

/** Undo only the touched layout keys, leaving later unrelated layout edits alone. */
export function mapLayoutEffects(projectId:string,before:TopologyPreferences,patch:Partial<TopologyPreferences>){
 const changes:Change[]=[]
 for(const key of Object.keys(patch) as Key[]){
  const a=before[key],b=patch[key]
  if(maps.has(key)){
   const old=(a??{}) as Record<string,unknown>,next=(b??{}) as Record<string,unknown>,members=[...new Set([...Object.keys(old),...Object.keys(next)])].filter(id=>!equal(old[id],next[id]))
   if(members.length)changes.push({key,before:a===undefined?undefined:old,after:b===undefined?undefined:next,isMap:true,members})
  }else if(!equal(a,b))changes.push({key,before:a,after:b,isMap:false})
 }
 const update=(side:'before'|'after',history:boolean|'preserve')=>{
  if(!changes.length)return
  const store=useTopologyPreferences.getState(),current=store.entries[projectId]?.current??defaultTopologyPreferences(),next:Partial<TopologyPreferences>={}
  for(const change of changes){
   if(change.isMap){const value={...((current[change.key]??{}) as Record<string,unknown>)},snapshot=change[side] as Record<string,unknown>|undefined;for(const id of change.members!){if(snapshot&&Object.hasOwn(snapshot,id))value[id]=structuredClone(snapshot[id]);else delete value[id]}Object.assign(next,{[change.key]:!snapshot&&!Object.keys(value).length?undefined:value})}
   else Object.assign(next,{[change.key]:structuredClone(change[side])})
  }
  store.commit(projectId,next,history)
 }
 return {apply:(joint:boolean)=>update('after',joint?'preserve':true),undo:()=>update('before','preserve'),redo:()=>update('after','preserve')}
}
