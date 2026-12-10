import type {PresenceMode} from './narrative'
import {create} from 'zustand'
import type {RouteSequence} from './route-composer'
interface RouteEditUI {draft:RouteSequence|null;history:string[][];message:string;start:(routeId:string)=>void;load:(sequence:RouteSequence)=>void;append:(id:string)=>void;setOrder:(ids:string[])=>void;setPresence:(presence:PresenceMode)=>void;back:()=>void;close:()=>void}
export const useRouteEdit=create<RouteEditUI>((set,get)=>({draft:null,history:[],message:'',
 start:routeId=>set({draft:{routeId,eventIds:[],original:[]},history:[],message:''}),
 load:draft=>set({draft:structuredClone(draft),history:[],message:''}),
 append:id=>{const {draft}=get();if(!draft)return;if(draft.eventIds.includes(id)){set({message:'这个节点已在序列中，可以在下方拖动调整顺序。'});return}get().setOrder([...draft.eventIds,id])},
 setPresence:newPresence=>set(s=>s.draft?{draft:{...s.draft,newPresence}}:{}),
 setOrder:eventIds=>set(s=>s.draft?{draft:{...s.draft,eventIds},history:[...s.history,s.draft.eventIds],message:''}:{}),
 back:()=>set(s=>s.draft&&s.history.length?{draft:{...s.draft,eventIds:s.history.at(-1)!},history:s.history.slice(0,-1),message:''}:{}),
 close:()=>set({draft:null,history:[],message:''}),
}))
