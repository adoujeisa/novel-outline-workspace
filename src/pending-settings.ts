import type { Entity } from './types'

export function pendingItems(entity: Entity): string[] {
  return entity.unknownAspects ?? []
}

export function pendingCount(entity: Entity): number {
  return pendingItems(entity).length
}
