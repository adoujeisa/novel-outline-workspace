import { persistProject } from './db'
import { flushBufferedEditors } from './local-workspace'
import { useAppStore } from './store'

let activeSave: Promise<void> | undefined

export async function saveCurrentWork() {
  flushBufferedEditors()
  if (activeSave) return activeSave
  const state = useAppStore.getState()
  if (state.saveState === 'error') throw Error('请先导出当前作品备份，再返回作品库。')
  if (!state.hydrated || state.loadError || state.saveState !== 'saving') return
  activeSave = (async () => {
    while (useAppStore.getState().saveState === 'saving') {
      const current = useAppStore.getState()
      try {
        await persistProject(current.project)
        if (useAppStore.getState().project === current.project) current.markSaved()
      } catch (error) {
        current.markSaveError()
        throw error
      }
    }
  })().finally(() => { activeSave = undefined })
  return activeSave
}
