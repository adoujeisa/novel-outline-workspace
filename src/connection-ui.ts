import {create} from 'zustand'
export interface ConnectionRequest {from:string;to?:string;relationId?:string;routeId?:string;trackId?:string;mapPoint?:{x:number;y:number};cardPoint?:{x:number;y:number};mapOrder?:'story'|'reading';region?:'light'|'dark';volumeId?:string|null;stageId?:string|null;insertExisting?:(id:string)=>void}
interface ConnectionUI {request:ConnectionRequest|null;open:(request:ConnectionRequest)=>void;pick:(id:string)=>void;close:()=>void}
export const useConnectionUI=create<ConnectionUI>((set,get)=>({request:null,open:request=>set({request}),pick:id=>{const request=get().request;if(request&&request.from!==id)set({request:{...request,to:id}})},close:()=>set({request:null})}))
