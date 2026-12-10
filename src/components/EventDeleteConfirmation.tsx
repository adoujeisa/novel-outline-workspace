import {useRef} from 'react'
import {createPortal} from 'react-dom'
import {useAppStore} from '../store'
import {useKeyboardScope} from './useKeyboardScope'
import './keyboard-shortcuts.css'

export function EventDeleteConfirmation({eventId,onClose}:{eventId:string;onClose:()=>void}) {
  const event = useAppStore(state => state.project.events.find(item => item.id === eventId))
  const root = useRef<HTMLDivElement>(null)
  const confirm = () => {
    if (useAppStore.getState().project.events.some(item => item.id === eventId)) useAppStore.getState().deleteEvent(eventId)
    onClose()
  }
  useKeyboardScope(root,{dialog:true,onConfirm:confirm,onCancel:onClose})
  if (!event) return null
  return createPortal(<div className="keyboard-confirm-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
    <div ref={root} className="keyboard-confirm" role="alertdialog" aria-modal="true" aria-labelledby="event-delete-title" aria-describedby="event-delete-description" tabIndex={-1}>
      <h3 id="event-delete-title">删除这个事件？</h3>
      <p className="keyboard-confirm-name">{event.title}</p>
      <p id="event-delete-description">事件及相关连线会一起删除，前后事件不会自动补线；可用 Ctrl＋Z 撤销。当前地图视角保持不变。</p>
      <footer><button onClick={onClose}>取消 <kbd>Esc</kbd></button><button className="danger-button" onClick={confirm}>确认删除 <kbd>Space</kbd></button></footer>
    </div>
  </div>,document.body)
}
