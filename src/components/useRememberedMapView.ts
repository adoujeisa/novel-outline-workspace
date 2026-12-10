import {useEffect,useRef} from 'react'
import {useReactFlow} from '@xyflow/react'
import {readMapViewport,saveMapViewport,type MapViewport} from '../workspace-session'
import {useAppStore} from '../store'
export function useRememberedMapView(key:string,ready:boolean,focusRequest:number,fit:()=>unknown,preferFit=false){
 const flow=useReactFlow(),fitRef=useRef(fit),current=useRef(key),restoring=useRef(true),request=useRef(focusRequest)
 fitRef.current=fit
 useEffect(()=>{
  const sameKey=current.current===key;current.current=key;restoring.current=true
  if(!ready)return
  let cancelled=false
  const force=preferFit||focusRequest!==request.current;request.current=focusRequest
  const initialOrigin=useAppStore.getState().selectionOrigin,createdHere=initialOrigin==='new'||initialOrigin==='new-positioned'
  const timer=setTimeout(async()=>{
   const origin=useAppStore.getState().selectionOrigin
   if(sameKey&&!force&&(createdHere||origin==='new'||origin==='new-positioned')){if(!cancelled){restoring.current=false;saveMapViewport(key,flow.getViewport())}return}
   const saved=!force?readMapViewport(key):undefined
   await (saved?flow.setViewport(saved,{duration:0}):fitRef.current())
   if(!cancelled){restoring.current=false;saveMapViewport(key,flow.getViewport())}
  },180)
  return()=>{cancelled=true;clearTimeout(timer)}
 },[key,ready,focusRequest,flow,preferFit])
 return (_event:unknown,viewport:MapViewport)=>{if(!restoring.current)saveMapViewport(current.current,viewport)}
}
