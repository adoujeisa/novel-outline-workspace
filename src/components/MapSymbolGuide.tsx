import {useEffect,useId,useRef,useState} from 'react'
import {topologySymbolLegend} from '../topology-symbols'
import {useKeyboardScope} from './useKeyboardScope'
import {watchOutsideClick} from './outside-click'
import './map-symbol-guide.css'

const compactSymbols=[{symbol:'▲',short:'能力'},{symbol:'◇',short:'身份'},{symbol:'?',short:'信息'},{symbol:'⇄',short:'关系'}]

export function MapSymbolGuide(){
 const [open,setOpen]=useState(false),root=useRef<HTMLDivElement>(null),panel=useRef<HTMLDivElement>(null),id=useId()
 useKeyboardScope(panel,{dialog:true,enabled:open,onCancel:()=>setOpen(false)})
 useEffect(()=>{
  if(!open)return
  const outside=(target:EventTarget|null)=>target instanceof Node&&!root.current?.contains(target)
  return watchOutsideClick(outside,()=>setOpen(false))
 },[open])
 return <div ref={root} className="map-symbol-guide" aria-label="地图符号速查">
  <div className="map-symbol-strip">{compactSymbols.map(item=><span key={item.symbol} title={topologySymbolLegend.find(entry=>entry.symbol===item.symbol)!.label}><b aria-hidden="true">{item.symbol}</b>{item.short}</span>)}<button aria-expanded={open} aria-controls={id} aria-haspopup="dialog" onClick={()=>setOpen(!open)}>更多图例</button></div>
  {open&&<div ref={panel} id={id} role="dialog" aria-label="地图图例" tabIndex={-1} className="map-symbol-panel">
   <header><h3>地图图例</h3><button aria-label="关闭地图图例" onClick={()=>setOpen(false)}>×</button></header>
   <div className="map-station-symbol-legend">{topologySymbolLegend.map(item=><span key={item.symbol}><b aria-hidden="true">{item.symbol}</b>{item.label}</span>)}</div>
   <p>符号可叠加。✕ 标记事件中的死亡／重大失去，不代表该线路的人物死亡。</p>
   <h4>圆环与颜色</h4><p>圆点代表事件。同心圆由内向外：现实在场人物 → 故事／势力线 → 伏笔／关联线索。空层保留原有间距并留白，外层不向内补位；颜色代表线路。无圆点的交叉不表示相遇。</p>
   <h4>连线</h4><dl><dt><i className="symbol-line solid"/>实线</dt><dd>已确定的关系</dd><dt><i className="symbol-line dashed"/>虚线</dt><dd>待定的关系</dd><dt><i className="symbol-line faded"/>淡色</dt><dd>休眠的线路</dd></dl>
   <p>明暗、伏笔见连线详情；跨区拖动不改变关系是否确定。</p>
  </div>}
 </div>
}
