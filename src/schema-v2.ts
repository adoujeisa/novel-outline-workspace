import type { Entity, EntityType, ProjectData, SourceRef, StoryEvent } from './types.ts'

export const SCHEMA_VERSION = 2 as const
export const SCHEMA_REVISION = '2.0.0-temporal' as const
export const ENTITY_TYPES: EntityType[] = ['Character', 'Faction', 'Location', 'WorldRule', 'AppConstraint', 'Ability', 'Artifact', 'Secret', 'Thread', 'Lore']

export function isTemporalProject(value: unknown): value is ProjectData {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<ProjectData>
  return item.schemaVersion === 2 && item.schemaRevision === SCHEMA_REVISION && Array.isArray(item.events) && item.events.every((event) => event && typeof event === 'object' && typeof event.id === 'string' && 'granularity' in event)
}

export function sourceRefLabel(source: SourceRef): string {
  const anchor = source.anchor ? ` · ${source.anchor}` : ''
  const lines = source.lineStart ? `:${source.lineStart}${source.lineEnd && source.lineEnd !== source.lineStart ? `-${source.lineEnd}` : ''}` : ''
  return `${source.file}${lines}${anchor}`
}

export function entityIds(refs: Array<{ entityId: string }>): string[] {
  return refs.map((ref) => ref.entityId)
}

export function eventInvolves(event: StoryEvent, entity: Entity, mode: 'character' | 'faction' | 'thread' | 'location' | 'rule' | 'artifact' | 'secret'): boolean {
  if (mode === 'character') return event.participants.some((ref) => ref.entityId === entity.id)
  if (mode === 'faction') return event.factions.some((ref) => ref.entityId === entity.id)
  if (mode === 'thread') return event.threads.some((ref) => ref.threadId === entity.id)
  if (mode === 'location') return event.locations.some((ref) => ref.entityId === entity.id)
  if (mode === 'rule') return event.rulesUsed.some((ref) => ref.entityId === entity.id)
  if (mode === 'artifact') return event.artifactsUsed.some((ref) => ref.entityId === entity.id)
  return event.revealsSecretIds.includes(entity.id) || event.hidesSecretIds.includes(entity.id) || event.knowledgeChanges.some((change) => change.secretId === entity.id)
}

export function makeEventId(): string {
  return `EV-${crypto.randomUUID()}`
}

