import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Search } from 'lucide-react'
import type { StoryEvent, Volume } from '../types'
import './arrangement-event-picker.css'

const resultLimit = 16
const searchText = (value: string) => value.normalize('NFKC').toLocaleLowerCase()

export function ArrangementEventPicker({ events, volumes, exclude, onPick }: {
  events: StoryEvent[]; volumes: Volume[]; exclude: ReadonlySet<string>; onPick: (id: string) => void
}) {
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const composing = useRef(false)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [activeId, setActiveId] = useState<string>()
  const index = useMemo(() => {
    const volumeTitles = new Map(volumes.map(volume => [volume.id, volume.title]))
    return events.map(({ id, title, volumeId }) => ({
      id, title, volume: volumeTitles.get(volumeId ?? '') ?? '未归卷', normalizedTitle: searchText(title),
    }))
  }, [events, volumes])
  const matches = useMemo(() => {
    const words = searchText(query.trim()).split(/\s+/)
    return index.filter(event => !exclude.has(event.id) && words.every(word => event.normalizedTitle.includes(word)))
  }, [query, index, exclude])
  const options = matches.slice(0, resultLimit)
  const active = options.findIndex(option => option.id === activeId)

  useEffect(() => {
    if (open && active >= 0) list.current?.children[active]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [open, active])

  function close() {
    setOpen(false)
    setActiveId(undefined)
  }

  function pick(id: string) {
    if (exclude.has(id)) return
    onPick(id)
    setQuery('')
    input.current?.focus({ preventScroll: true })
    close()
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
      event.stopPropagation()
      return
    }
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      close()
    } else if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      const option = options[active >= 0 ? active : 0]
      if (open && option) pick(option.id)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      const next = event.key === 'ArrowDown'
        ? Math.min(active + 1, options.length - 1)
        : active === -1 ? options.length - 1 : Math.max(active - 1, 0)
      setActiveId(options[next]?.id)
    }
  }

  return <div className="arrangement-event-picker">
    <div className="arrangement-event-search">
      <Search size={14} aria-hidden="true" />
      <input ref={input} role="combobox" aria-label="搜索关联事件" aria-autocomplete="list"
        aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? listId + '-' + active : undefined}
        autoComplete="off" placeholder="输入事件标题" value={query}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={close}
        onChange={event => { setQuery(event.target.value); setActiveId(undefined); setOpen(true) }}
        onCompositionStart={() => { composing.current = true }}
        onCompositionEnd={() => { composing.current = false }}
        onKeyDown={keyDown} />
    </div>
    {open && <div className="arrangement-event-results">
      <div ref={list} id={listId} role="listbox" aria-label="可关联事件">
        {options.map((option, offset) => <div key={option.id} id={listId + '-' + offset} role="option"
          aria-selected={active === offset} onMouseDown={event => event.preventDefault()} onClick={() => pick(option.id)}>
          <span>{option.title}</span><small>{option.volume}</small>
        </div>)}
      </div>
      {matches.length === 0 && <p role="status">没有匹配的事件</p>}
      {matches.length > resultLimit && <p role="status">输入更多标题文字可缩小范围</p>}
    </div>}
  </div>
}
