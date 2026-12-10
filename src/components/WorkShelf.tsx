import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowUpRight, BookOpen, Plus, Upload } from 'lucide-react'
import { addProject, db, type ProjectRecord } from '../db'
import { importWorkBackup } from '../backup'
import { goToWork } from '../local-workspace'
import { emptyWork, exampleWork } from '../work-templates'
import './work-shelf.css'

export function WorkShelf() {
  const [works, setWorks] = useState<ProjectRecord[]>([])
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    let mounted = true
    db.projects.orderBy('updatedAt').reverse().toArray()
      .then(records => { if (mounted) { setWorks(records); setReady(true) } })
      .catch(() => { if (mounted) setError('此浏览器暂时无法打开作品存储。') })
    return () => { mounted = false }
  }, [])

  async function open(action: () => Promise<string>) {
    setBusy(true)
    setError('')
    try { goToWork(await action()) }
    catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
      setBusy(false)
    }
  }

  function create(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) return
    void open(async () => {
      const project = emptyWork(crypto.randomUUID(), title.trim())
      await addProject(project)
      return project.id
    })
  }

  return <main className="work-shelf">
    <header><BookOpen size={25}/><h1>小说大纲工作台</h1></header>
    <section className="work-shelf-start" aria-label="新建或导入作品">
      <form onSubmit={create}>
        <label htmlFor="work-title">作品名称</label>
        <div><input id="work-title" maxLength={120} value={title} onChange={event => setTitle(event.target.value)} placeholder="为你的新作品取个名字"/>
          <button className="primary-button" disabled={!ready || busy || !title.trim()}><Plus size={16}/>新建作品</button></div>
      </form>
      <div className="work-shelf-actions">
        <button disabled={!ready || busy} onClick={() => void open(async () => {
          const example = exampleWork(crypto.randomUUID())
          await addProject(example)
          return example.id
        })}><BookOpen size={16}/>创建示例副本</button>
        <button disabled={!ready || busy} onClick={() => file.current?.click()}><Upload size={16}/>导入作品备份</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={event => {
          const selected = event.target.files?.[0]
          event.target.value = ''
          if (selected) void open(async () => (await importWorkBackup(selected)).id)
        }}/>
      </div>
    </section>
    {error && <p role="alert">{error}</p>}
    <section aria-labelledby="work-shelf-title">
      <h2 id="work-shelf-title">我的作品</h2>
      {!ready && !error && <p>正在读取此浏览器的作品…</p>}
      {ready && !works.length && <p>这里还没有作品。</p>}
      <ul>{works.map(({id,data,updatedAt}) => <li key={id}>
        <button type="button" disabled={busy} onClick={() => goToWork(id)}>
          <span><strong>{data.title}</strong><small>{data.events.length} 个事件 · {data.volumes.length} 个篇章 · {new Date(updatedAt).toLocaleDateString('zh-CN')}</small></span>
          <ArrowUpRight size={17}/>
        </button>
      </li>)}</ul>
    </section>
    <footer>作品保存在此浏览器，可从作品内导出完整备份。</footer>
  </main>
}
