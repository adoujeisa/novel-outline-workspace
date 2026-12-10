import type { CharacterTier, Entity, ProjectData } from './types.ts'

export const DEFAULT_CORE_CHARACTER_IDS = ['LEGACY-PERSON-A', 'LEGACY-PERSON-B', 'LEGACY-PERSON-C', 'LEGACY-PERSON-D'] as const

export function characterTier(entity: Entity): CharacterTier {
  if (entity.type !== 'Character') return 'supporting'
  if (entity.characterTier) return entity.characterTier
  return DEFAULT_CORE_CHARACTER_IDS.includes(entity.id as typeof DEFAULT_CORE_CHARACTER_IDS[number]) ? 'core' : 'supporting'
}

export function isCoreCharacter(project: ProjectData, entityId: string): boolean {
  const entity = project.entities.find((item) => item.id === entityId)
  return Boolean(entity && characterTier(entity) === 'core')
}

export function coreCharacters(project: ProjectData): Entity[] {
  return project.entities.filter((entity) => entity.type === 'Character' && characterTier(entity) === 'core')
}
