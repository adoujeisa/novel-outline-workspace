import { create } from 'zustand'
import { projectStorage } from './local-workspace.ts'
import type { LineKind, Perspective } from './author-view'

export interface Idea { id: string; title: string; text: string; group: string; converted?: { kind: 'event' | 'entity' | 'conflict'; id: string }; createdAt: string }
export const IDEAS_KEY = 'wasteland-author-ideas-v3'
export const ideaGroups = ['未归位场景', '台词与意象', '设定火花', '人物关系', '待补逻辑', '暂不使用']
function loadIdeas(): Idea[] { try { const value = JSON.parse(projectStorage.getItem(IDEAS_KEY) ?? '[]'); return Array.isArray(value) ? value : [] } catch { return [] } }
interface AuthorUI {
  perspective: Perspective; cursorId: string; characterId: string; lines: LineKind[]; routeIds: string[];
  grid: boolean; settings: boolean; growth: boolean; themes: boolean; relationship: boolean; artifactId: string; highlightId: string;
  ideas: Idea[]; ideasError: string; ideaPast: Idea[][];
  change: (patch: Partial<Pick<AuthorUI, 'perspective'|'cursorId'|'characterId'|'lines'|'routeIds'|'grid'|'settings'|'growth'|'themes'|'relationship'|'artifactId'|'highlightId'>>) => void;
  saveIdeas: (ideas: Idea[]) => void; undoIdeas: () => void;
}
export const useAuthorUI = create<AuthorUI>((set, get) => ({
  perspective: 'author', cursorId: '', characterId: '', lines: ['plot', 'character', 'mystery'], routeIds: [], grid: false, settings: false, growth: true, themes: true, relationship: false, artifactId: '', highlightId: '',
  ideas: loadIdeas(), ideasError: '', ideaPast: [],
  change: patch => set(patch),
  saveIdeas: ideas => {
    try { projectStorage.setItem(IDEAS_KEY, JSON.stringify(ideas)); set(s=>({ ideas, ideaPast: [...s.ideaPast.slice(-29), s.ideas], ideasError: '' })) }
    catch { set({ ideasError: '灵感保存失败：本机存储可能已满，请先导出备份。' }) }
  },
  undoIdeas: () => { const previous = get().ideaPast.at(-1); if (!previous) return; try { projectStorage.setItem(IDEAS_KEY, JSON.stringify(previous)); set(s=>({ ideas: previous, ideaPast: s.ideaPast.slice(0,-1), ideasError: '' })) } catch { set({ ideasError: '恢复灵感失败，请先导出备份。' }) } },
}))
