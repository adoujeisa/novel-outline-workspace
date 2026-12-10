export const activeWorkId = new URLSearchParams(location.search).get('work') ?? ''
const prefix = 'novel-outline/work/'

function workPrefix(id: string) {
  return prefix + encodeURIComponent(id) + '/'
}

export function goToWork(id = '') {
  const url = new URL(location.href)
  url.search = id ? new URLSearchParams({ work: id }).toString() : ''
  location.assign(url)
}

export function projectStorageKey(key: string) {
  return workPrefix(activeWorkId) + key
}

export const projectStorage = {
  getItem: (key: string) => localStorage.getItem(projectStorageKey(key)),
  setItem: (key: string, value: string) => localStorage.setItem(projectStorageKey(key), value),
}

export function readWorkspaceFiles(id: string) {
  const base = workPrefix(id)
  const entries = Object.keys(localStorage).filter(key => key.startsWith(base))
    .map(key => [key.slice(base.length), localStorage.getItem(key)] as const)
  return Object.fromEntries(entries.filter((entry): entry is readonly [string, string] => entry[1] !== null))
}

export function writeWorkspaceFiles(id: string, files: Record<string, string>) {
  const touched: string[] = []
  try {
    for (const [key, value] of Object.entries(files)) {
      const path = workPrefix(id) + key
      localStorage.setItem(path, value)
      touched.push(path)
    }
  } catch (error) {
    touched.forEach(key => localStorage.removeItem(key))
    throw error
  }
  return () => touched.forEach(key => localStorage.removeItem(key))
}

const bufferedEditors = new Set<() => void>()
export function registerBufferedEditor(flush: () => void) {
  bufferedEditors.add(flush)
  return () => { bufferedEditors.delete(flush) }
}
export function flushBufferedEditors() {
  bufferedEditors.forEach(flush => flush())
}
