export type ShortcutInput = {
  key: string; repeat?: boolean; isComposing?: boolean; keyCode?: number
  ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean
  editing?: boolean
}
export type MapShortcut = 'delete' | 'confirm' | 'cancel' | 'left' | 'right' | 'up' | 'down'

/** Text fields and IME own their keys; held keys may only repeat camera movement. */
export function mapShortcut(input: ShortcutInput): MapShortcut | null {
  if (input.editing || input.isComposing || input.keyCode === 229 || input.ctrlKey || input.metaKey || input.altKey) return null
  const arrows: Record<string, MapShortcut> = {ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}
  if (arrows[input.key]) return arrows[input.key]
  if (input.repeat || input.shiftKey) return null
  if (input.key === 'Delete' || input.key === 'Backspace') return 'delete'
  if (input.key === ' ' || input.key === 'Enter') return 'confirm'
  if (input.key === 'Escape') return 'cancel'
  return null
}

export function keyboardPan(direction: MapShortcut, fast = false) {
  const distance = fast ? 180 : 60
  return {x:direction === 'left' ? distance : direction === 'right' ? -distance : 0,
    y:direction === 'up' ? distance : direction === 'down' ? -distance : 0}
}
