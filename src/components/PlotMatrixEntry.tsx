import {lazy, Suspense, useState} from 'react'
import {Table2} from 'lucide-react'

// Closed matrices have no project subscriptions or effects. The existing map
// stays mounted; rail.mode and map session restoration are untouched.
const PlotMatrix = lazy(() => import('./PlotMatrix'))

export function PlotMatrixEntry() {
  const [open, setOpen] = useState(false)
  return <>
    <button className="map-tool-button" aria-label="打开剧情矩阵" onClick={() => setOpen(true)}><Table2 size={14}/><span>剧情矩阵</span></button>
    {open && <Suspense fallback={<span role="status">正在打开剧情矩阵…</span>}><PlotMatrix onClose={() => setOpen(false)}/></Suspense>}
  </>
}
