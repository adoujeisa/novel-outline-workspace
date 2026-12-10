export const EVENT_SECTION_ORDER = [
  'time',
  'characters',
  'lines',
  'relations',
  'settings',
  'causes',
  'changes',
  'knowledge',
  'truth',
  'foreshadow',
  'notes',
  'pending',
  'advanced',
] as const

export type EventSectionId = typeof EVENT_SECTION_ORDER[number]

export function normalizeEventSectionOrder(value: unknown): EventSectionId[] {
  const known = new Set<EventSectionId>(EVENT_SECTION_ORDER)
  const incoming = Array.isArray(value)
    ? value.filter((item): item is EventSectionId => typeof item === 'string' && known.has(item as EventSectionId))
    : []
  return [...new Set(incoming), ...EVENT_SECTION_ORDER.filter((item) => !incoming.includes(item))]
}

export function moveEventSection(order: EventSectionId[], source: EventSectionId, target: EventSectionId, after = false): EventSectionId[] {
  const normalized = normalizeEventSectionOrder(order)
  if (source === target) return normalized
  const next = normalized.filter((item) => item !== source)
  const targetIndex = next.indexOf(target)
  next.splice(Math.max(0, targetIndex + (after ? 1 : 0)), 0, source)
  return normalizeEventSectionOrder(next)
}
