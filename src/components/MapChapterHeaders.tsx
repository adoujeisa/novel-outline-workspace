import type {KeyboardEvent} from 'react'
import type {TopologyGeometry} from '../topology-layout'
import {useStructureUI} from '../structure-ui'

export function MapChapterHeaders({volumes,zoom,author}:{volumes:TopologyGeometry['volumes'];zoom:number;author:boolean}){
 const scale=Math.max(.25,zoom),font=13/scale
 const key=(action:()=>void)=>(e:KeyboardEvent<SVGGElement>)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();action()}}
 return <>{volumes.filter(v=>v.width>0).map(v=>{
  const y=v.y??40,titleWidth=Math.max(100,v.width-(author?108:10)/scale),maxChars=Math.max(3,Math.floor(titleWidth/font)),title=v.title.length>maxChars?v.title.slice(0,maxChars)+'…':v.title
  const manage=()=>useStructureUI.getState().open(v.id),add=()=>useStructureUI.getState().open(v.id,undefined,true)
  return <g className="map-chapter-header" key={v.id} data-chapter-id={v.id}>
   <g role={author?'button':undefined} tabIndex={author?0:undefined} aria-label={`管理地图篇章：${v.title}`} onClick={e=>{e.stopPropagation();if(author)manage()}} onKeyDown={author?key(manage):undefined}>
    <title>{v.title}</title><text x={v.x+8/scale} y={y} fontSize={font} fontWeight="600">{title}</text>
   </g>
   {author&&<g role="button" tabIndex={0} aria-label={`新增阶段：${v.title}`} onClick={e=>{e.stopPropagation();add()}} onKeyDown={key(add)}>
    <rect x={v.x+v.width-96/scale} y={y-20/scale} width={92/scale} height={28/scale} rx={5/scale} fill="transparent"/>
    <text x={v.x+v.width-90/scale} y={y} fontSize={12/scale}>＋ 新阶段</text>
   </g>}
  </g>
 })}</>
}
