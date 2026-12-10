import {create} from 'zustand'
interface StructureUI {visible:boolean;volumeId?:string;sizeStageId?:string;addStage?:boolean;open:(volumeId?:string,sizeStageId?:string,addStage?:boolean)=>void;close:()=>void}
export const useStructureUI=create<StructureUI>(set=>({visible:false,open:(volumeId,sizeStageId,addStage=false)=>set({visible:true,volumeId,sizeStageId,addStage}),close:()=>set({visible:false})}))
