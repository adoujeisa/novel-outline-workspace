import type { Entity, ProjectData } from './types'

export const settingCategoryGroups = [
  { label: '角色', categories: ['人物', '势力与组织'] },
  { label: '世界', categories: ['地点', '历史与时代', '世界规则', '背景专题'] },
  { label: '要素', categories: ['能力', '器物', '谜团与真相'] },
] as const

export type SettingCategory = (typeof settingCategoryGroups)[number]['categories'][number]

export const settingCategories = settingCategoryGroups.flatMap((group) => [...group.categories])

/** Historical dossiers share the existing thread record but are settings, not plot lines. */
export function isHistorySetting(entity:Entity):boolean {
  return entity.type === 'Thread' && entity.threadType === 'world'
}

export function settingCategory(entity: Entity): SettingCategory | null {
  if (entity.type === 'Character') return '人物'
  if (entity.type === 'Faction') return '势力与组织'
  if (entity.type === 'Location') return '地点'
  if (entity.type === 'WorldRule') return '世界规则'
  if (entity.type === 'Lore') return '背景专题'
  if (entity.type === 'Ability') return '能力'
  if (entity.type === 'Artifact') return '器物'
  if (entity.type === 'Secret') return '谜团与真相'
  if (isHistorySetting(entity)) return '历史与时代'
  return null
}

export function isSettingEntity(entity: Entity): boolean {
  return settingCategory(entity) !== null
}

export function settingCategoryCounts(project: ProjectData): Record<SettingCategory, number> {
  const counts = Object.fromEntries(settingCategories.map((category) => [category, 0])) as Record<SettingCategory, number>
  project.entities.forEach((entity) => {
    const category = settingCategory(entity)
    if (category) counts[category] += 1
  })
  return counts
}

export function countSettingEntities(project: ProjectData): number {
  return project.entities.filter(isSettingEntity).length
}

export function countNarrativeLines(project: ProjectData): number {
  return project.entities.filter((entity) => entity.type === 'Thread' && entity.threadType !== 'world').length
}
