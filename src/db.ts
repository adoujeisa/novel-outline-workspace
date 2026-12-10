import Dexie, { type EntityTable } from 'dexie'
import type { ProjectData } from './types'

export interface ProjectRecord {
  id: string
  data: ProjectData
  updatedAt: string
  revision?: number
}

export interface SnapshotRecord {
  id: string
  projectId: string
  createdAt: string
  reason: string
  data: ProjectData
  separateStorage?: {ideasRaw:string|null;railLayoutsRaw:string|null;topologyLayoutsRaw:string|null}
}

class NarrativeDB extends Dexie {
  projects!: EntityTable<ProjectRecord, 'id'>
  snapshots!: EntityTable<SnapshotRecord, 'id'>

  constructor() {
    super('novel-outline-workspace')
    this.version(1).stores({
      projects: 'id, updatedAt',
      snapshots: 'id, projectId, createdAt',
    })
    // v2 deliberately keeps the same stores. Data conversion happens in the
    // application after a pre-migration snapshot, so Dexie never replaces a
    // user's project during an IndexedDB schema upgrade.
    this.version(2).stores({
      projects: 'id, updatedAt',
      snapshots: 'id, projectId, createdAt',
    })
  }
}

export const db = new NarrativeDB()
const knownRevisions = new Map<string, number>()

export async function loadProject(projectId: string): Promise<ProjectData | undefined> {
  const record = await db.projects.get(projectId)
  if (record) knownRevisions.set(projectId, record.revision ?? 0)
  return record?.data
}

export async function addProject(project: ProjectData) {
  await db.projects.add({id: project.id, data: project, updatedAt: project.updatedAt, revision: 0})
  knownRevisions.set(project.id, 0)
}

export async function persistProject(data: ProjectData): Promise<void> {
  const nextRevision = await db.transaction('rw', db.projects, async () => {
    const record = await db.projects.get(data.id)
    const revision = record?.revision ?? 0
    if (!record || revision !== knownRevisions.get(data.id)) {
      throw Error('该作品已在另一个窗口更新。请先导出当前改动再重新打开。')
    }
    await db.projects.put({ id: data.id, data, updatedAt: data.updatedAt, revision: revision + 1 })
    return revision + 1
  })
  knownRevisions.set(data.id, nextRevision)
}

export async function createSnapshot(data: ProjectData, reason = '自动快照'): Promise<void> {
  const createdAt = new Date().toISOString()
  await db.snapshots.put({
    id: `${data.id}-${createdAt}-${crypto.randomUUID()}`,
    projectId: data.id,
    createdAt,
    reason,
    data: structuredClone(data),
  })
  const all = await db.snapshots.where('projectId').equals(data.id).sortBy('createdAt')
  const ordinary = all.filter(item=>!item.reason.startsWith('内容整合前'))
  const overflow = ordinary.slice(0, Math.max(0, ordinary.length - 30))
  if (overflow.length) await db.snapshots.bulkDelete(overflow.map((item) => item.id))
}
