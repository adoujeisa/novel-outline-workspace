import {useEffect,useRef,type RefObject} from 'react'
import {mapShortcut,keyboardPan} from '../map-shortcuts'

type Actions = {
  dialog?: boolean; enabled?: boolean
  onDelete?: () => void; onConfirm?: () => void; onCancel?: () => void
  onPan?: (offset: {x:number;y:number}) => void
}
const dialogSelector = '[role="dialog"],[role="alertdialog"],.modal-backdrop'
const editingSelector = 'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="combobox"],[role="slider"],[role="spinbutton"]'

/** Only the front dialog or the focused map handles a key, never a background selection. */
export function useKeyboardScope(root: RefObject<HTMLElement | null>, actions: Actions) {
  const latest = useRef(actions)
  latest.current = actions
  useEffect(() => {
    const element = root.current
    if (!element || !latest.current.dialog) return
    const previous = document.activeElement
    if (!element.contains(previous)) element.focus({preventScroll:true})
    return () => {
      if ((document.activeElement === document.body || element.contains(document.activeElement)) && previous instanceof HTMLElement && previous.isConnected) previous.focus({preventScroll:true})
    }
  }, [root,actions.enabled])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const element = root.current, current = latest.current
      if (!element || current.enabled === false || event.defaultPrevented) return
      const target = event.target instanceof Element ? event.target : document.activeElement
      const front = Array.from(document.querySelectorAll<HTMLElement>(dialogSelector)).filter(item => item.getClientRects().length > 0).at(-1)
      if (current.dialog ? front !== element : !!front) return
      if (!current.dialog && target && target !== document.body && !element.contains(target)) return
      if (current.dialog && element.getAttribute('aria-modal') === 'true' && event.key === 'Tab') {
        const buttons = Array.from(element.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href],[tabindex]')).filter(item=>!item.hasAttribute('disabled')&&item.tabIndex>=0&&item.getClientRects().length>0)
        const first=buttons[0],last=buttons.at(-1)
        if (!first || !element.contains(target) || target===element || (event.shiftKey?target===first:target===last)) {
          event.preventDefault();event.stopImmediatePropagation();(event.shiftKey?last:first)?.focus();return
        }
      }
      const editing = !!target?.closest(editingSelector)
      const action = mapShortcut({key:event.key,repeat:event.repeat,isComposing:event.isComposing,keyCode:event.keyCode,ctrlKey:event.ctrlKey,metaKey:event.metaKey,altKey:event.altKey,shiftKey:event.shiftKey,editing})
      if (!action) return
      // Space on a focused button/checkbox keeps its normal action (especially Cancel).
      if (action === 'confirm' && target && element.contains(target) && target.closest('button,[role="button"],summary,a[href]')) return
      let run: (() => void) | undefined
      if (action === 'delete') run = current.onDelete ?? (current.dialog ? () => {} : undefined)
      else if (action === 'confirm') run = current.onConfirm
      else if (action === 'cancel') run = current.onCancel
      else if (current.onPan) run = () => current.onPan!(keyboardPan(action,event.shiftKey))
      if (!run) return
      event.preventDefault()
      event.stopImmediatePropagation()
      run()
    }
    document.addEventListener('keydown',onKey,true)
    return () => document.removeEventListener('keydown',onKey,true)
  }, [root])
}
