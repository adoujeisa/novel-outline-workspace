import {makeEventId} from './schema-v2.ts'
import type {Entity,EntityType,ProjectData,StoryEvent} from './types.ts'

export const uid = (prefix: string) => `${prefix}-${crypto.randomUUID()}`

export function emptyEvent(title: string): StoryEvent {
  return {
    id: makeEventId(), title, granularity: 'scene', parentEventId: null, childEventIds: [], volumeId: null,
    timelinePosition: 0, orderInVolume: null, timeLabel: null, existenceStatus: 'candidate', placementStatus: 'unplaced',
    writingStatus: 'note', detailStability: 'low', structuralRoles: ['orphanAnchor'], dramaticFunctions: [], intensity: 'minor',
    povEntityIds: [], participants: [], factions: [], locations: [], rulesUsed: [], abilitiesUsed: [], artifactsUsed: [], threads: [],
    setupFrom: [], payoffTo: [], revealsSecretIds: [], hidesSecretIds: [], knowledgeChanges: [], stateChanges: [], observableOutcome: null,
    authorTruth: null, publicInterpretations: [], changesSummary: [], unresolvedQuestions: [], sourceRefs: [], notes: [], tags: [], volumeLocked: false,
  }
}

export function emptyEntity(name: string, type: EntityType): Entity {
  return { id: uid(type.toLowerCase()), type, name, aliases: [], canonStatus: 'draft', description: null, stableTraits: [], sourceRefs: [], tags: [], notes: [] }
}

export function volumeForX(project: ProjectData, x: number): string | null {
  const ordered = [...project.volumeBoundaries].sort((a, b) => a.x - b.x)
  for (let index = 0; index < ordered.length - 1; index += 1) if (x >= ordered[index].x && x < ordered[index + 1].x) return project.volumes[index]?.id ?? null
  if (ordered.length > 1 && x === ordered.at(-1)?.x) return project.volumes.at(-1)?.id ?? null
  return null
}
