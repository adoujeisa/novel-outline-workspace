import { db } from './db.ts'
import { loadAuthorProject } from './load-author-project.ts'
import { readWorkspaceFiles, writeWorkspaceFiles } from './local-workspace.ts'
import { auditProject } from './data-health.ts'
import type { ProjectData } from './types.ts'

export function downloadJson(data: unknown, name: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export async function exportWorkBackup(project: ProjectData) {
  const snapshots = await db.snapshots.where('projectId').equals(project.id).toArray()
  const base = project.title.replace(/[<>:"/\\|?*\p{Cc}]/gu, '_').slice(0, 80) || '作品'
  downloadJson({
    format: 'novel-outline-work-v1',
    project,
    snapshots,
    workspace: readWorkspaceFiles(project.id),
  }, base + '-完整备份.json')
}

function remapKey(key: string, from: string, to: string) {
  if (key === from) return to
  if (key.startsWith('[')) {
    try {
      const parts: unknown = JSON.parse(key)
      if (Array.isArray(parts) && parts[0] === from) return JSON.stringify([to, ...parts.slice(1)])
    } catch { /* Treat ordinary keys as text. */ }
  }
  return key.split(':').map(part => part === from ? to : part).join(':')
}

function remapWorkspace(workspace: unknown, from: string, to: string): Record<string, string> {
  if (workspace === undefined) return {}
  if (!workspace || typeof workspace !== 'object' || Array.isArray(workspace)) throw Error('工作位置和布局格式无效。')
  const entries = Object.entries(workspace).map(([key, raw]) => {
    if (typeof raw !== 'string') throw Error('工作位置和布局格式无效。')
    let value: unknown
    try { value = JSON.parse(raw) } catch { return [remapKey(key, from, to), raw] as const }
    const updated = value && typeof value === 'object' && !Array.isArray(value)
      ? JSON.stringify(Object.fromEntries(Object.entries(value).map(([id, entry]) => [remapKey(id, from, to), entry])))
      : raw
    return [remapKey(key, from, to), updated] as const
  })
  return Object.fromEntries(entries)
}

export async function importWorkBackup(file: File) {
  const raw = JSON.parse(await file.text())
  const isBackup = raw?.format === 'novel-outline-work-v1'
  const project = loadAuthorProject(isBackup ? raw.project : raw, undefined)
  auditProject(project)
  const oldId = project.id
  project.id = crypto.randomUUID()
  const workspace = remapWorkspace(isBackup ? raw.workspace : undefined, oldId, project.id)
  const rawSnapshots: unknown = isBackup ? raw.snapshots : []
  if (!Array.isArray(rawSnapshots)) throw Error('历史快照格式无效。')
  const snapshots = rawSnapshots.map(snapshot => {
    if (snapshot?.projectId !== oldId || typeof snapshot.createdAt !== 'string' || typeof snapshot.reason !== 'string') {
      throw Error('历史快照与作品不匹配。')
    }
    const data = loadAuthorProject(snapshot.data, undefined)
    data.id = project.id
    return {id:crypto.randomUUID(), projectId:project.id, createdAt:snapshot.createdAt, reason:snapshot.reason, data}
  })
  const rollbackWorkspace = writeWorkspaceFiles(project.id, workspace)
  try {
    await db.transaction('rw', db.projects, db.snapshots, async () => {
      await db.projects.add({id:project.id, data:project, updatedAt:project.updatedAt, revision:0})
      if (snapshots.length) await db.snapshots.bulkAdd(snapshots)
    })
  } catch (error) {
    rollbackWorkspace()
    throw error
  }
  return project
}
