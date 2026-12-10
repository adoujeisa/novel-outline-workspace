import type {SettingInternalReference,SettingRelationGraph} from './setting-content-types.ts'
import type {PlanningBoard} from './planning-board.ts'

export type CanonStatus = 'confirmed' | 'draft' | 'speculative' | 'conflict' | 'deprecated'
export type EntityType = 'Character' | 'Faction' | 'Location' | 'WorldRule' | 'AppConstraint' | 'Ability' | 'Artifact' | 'Secret' | 'Thread' | 'Lore'
export type SettingModule = Exclude<EntityType,'Lore'|'AppConstraint'>
export type CharacterTier = 'core' | 'supporting'
export type LegacyEntityType = EntityType | 'Rule'
export type Granularity = 'moment' | 'scene' | 'sequence' | 'arc' | 'volume'
export type ExistenceStatus = 'confirmed' | 'candidate' | 'speculative' | 'rejected'
export type PlacementStatus = 'fixed' | 'movable' | 'conflict' | 'unplaced'
export type WritingStatus = 'unwritten' | 'note' | 'fragment' | 'draft' | 'written' | 'revised'
export type DetailStability = 'low' | 'medium' | 'high'
export type Intensity = 'minor' | 'medium' | 'major' | 'climax'
export type Prominence = 'foreground' | 'midground' | 'background' | 'dormant'
export type ThreadLifecycleStage = 'sleeping' | 'seeded' | 'activated' | 'complicated' | 'converging' | 'paidOff' | 'aftershock'
export type ThreadType = 'plot' | 'mystery' | 'relationship' | 'theme' | 'world' | 'faction' | 'characterArc'
export type DevelopmentTechnique = 'foreshadow' | 'clue' | 'reinforce' | 'misdirect' | 'turn' | 'converge' | 'reveal' | 'payoff'
export type KnowledgeState = 'unknown' | 'suspects' | 'misunderstands' | 'knowsPartially' | 'knowsConfirmed'
export type RelationType = 'memberOf' | 'leaderOf' | 'enemyOf' | 'alliedWith' | 'siblingOf' | 'parentOf' | 'teacherOf' | 'studentOf' | 'trusts' | 'betrayed' | 'protects' | 'controls' | 'holds' | 'locatedIn' | 'dependsOn' | 'causedBy' | 'knows' | 'uses' | 'setup' | 'payoff'
export type ParticipantRole = 'pov' | 'actor' | 'instigator' | 'target' | 'victim' | 'observer' | 'helper' | 'opponent' | 'beneficiary' | 'mentioned' | 'memory' | 'remains' | 'unspecified'
export type Significance = 'primary' | 'secondary' | 'background'
export type RouteMode = 'character' | 'faction' | 'thread' | 'location' | 'rule' | 'artifact' | 'secret'

export interface Position { x: number; y: number }

export interface VolumeBoundary { id: string; x: number; locked: boolean; label: string }

export interface SourceRef {
  file: string
  anchor?: string
  lineStart?: number
  lineEnd?: number
  note?: string
  evidenceType: 'explicit' | 'inference' | 'userConfirmed'
  legacyPath?: string
}

export interface AbilityStage {
  id: string
  name: string
  description: string
  understandingByOwner: string | null
  manifestations: string[]
  limits: string[]
  costs: string[]
  bodyEffects: string[]
  validFromEventId: string | null
  validToEventId: string | null
  sourceRefs: SourceRef[]
  canonStatus: CanonStatus
}

export interface ArtifactHistoryEntry {
  holderId: string | null
  locationId: string | null
  fromEventId: string | null
  toEventId: string | null
  note: string
  sourceRefs: SourceRef[]
}

export interface Entity {
  id: string
  type: EntityType
  name: string
  aliases: string[]
  canonStatus: CanonStatus
  description: string | null
  stableTraits: string[]
  invariants?: string[]
  sourceRefs: SourceRef[]
  tags: string[]
  notes: string[]
  legacyData?: unknown
  positions?: Record<string, Position>
  affiliations?: string[]
  relationships?: string[]
  currentStateSummary?: string | null
  lifeStatus?: string | null
  characterTier?: CharacterTier
  maturity?: 'low' | 'medium' | 'high'
  publicFace?: string | null
  worldview?: string | null
  ultimateGoal?: string | null
  currentGoal?: string | null
  governance?: string | null
  recruitment?: string | null
  resources?: string[]
  methods?: string[]
  taboos?: string[]
  internalFactions?: string[]
  currentFear?: string | null
  knownSecrets?: string[]
  storyPressures?: string[]
  pressures?: string[]
  relationsSummary?: string[]
  enemies?: string[]
  allies?: string[]
  internalFractures?: string[]
  currentActions?: string[]
  baseHistory?: string | null
  operatingRules?: string[]
  currentCondition?: string | null
  politicalConsequences?: string[]
  everydayConsequences?: string[]
  risks?: string[]
  opportunities?: string[]
  localFactions?: string[]
  storyInterfaces?: string[]
  beneficiaries?: string[]
  victims?: string[]
  localActors?: string[]
  unresolvedPotential?: string[]
  statement?: string | null
  scope?: string | null
  limits?: string[]
  consequences?: string[]
  exploitableBy?: string[]
  harmedBy?: string[]
  storySeeds?: string[]
  ownerIds?: string[]
  stages?: AbilityStage[]
  baseConcept?: string | null
  manifestations?: string[]
  knownLimits?: string[]
  costs?: string[]
  userUnderstanding?: string | null
  unknownAspects?: string[]
  artifactKind?: string | null
  holderHistory?: ArtifactHistoryEntry[]
  firstAppearanceEventId?: string | null
  plannedPayoffEventId?: string | null
  importantEventIds?: string[]
  truthStatus?: 'authorConfirmed' | 'authorDraft' | 'authorUnknown' | 'deliberatelyAmbiguous'
  truthSummary?: string | null
  informationNotes?: string
  informationMilestones?: Array<{id:string;eventId:string|null;stage:'introduced'|'progressed'|'partial'|'resolved';technique?:DevelopmentTechnique;summary:string;completion?:'planned'|'written'}>
  informationKind?: 'mystery' | 'foreshadow' | 'offstage'
  foreshadowing?: boolean
  onstageFromEventId?: string | null
  mysteryCategory?: 'identity' | 'conspiracy' | 'world' | 'mechanism' | 'other'
  threadType?: ThreadType
  secondaryTypes?: ThreadType[]
  defaultColor?: string
  settingParentId?: string | null
  documentKind?: 'folder' | 'article' | 'graph'
  /** Optional authoring content; absent fields leave legacy documents untouched. */
  relationGraph?: SettingRelationGraph
  internalReferences?: SettingInternalReference[]
  /** Optional form sections; identity, category and routes still use type. */
  documentModules?: SettingModule[]
  settingSections?: Array<{id:string;title:string;body:string}>
  relatedSettingIds?: string[]
}

export interface ParticipantRef { entityId: string; role: ParticipantRole; significance: Significance; note?: string }
export interface InvolvementRef { entityId: string; role: string; significance: Significance; note?: string }
export type RuleUseRef = InvolvementRef
export type AbilityUseRef = InvolvementRef
export type ArtifactUseRef = InvolvementRef
export interface ThreadUseRef { threadId: string; prominence: Prominence; lifecycleStage: ThreadLifecycleStage; technique?: DevelopmentTechnique; note?: string }

export interface StateChange {
  /** Stable identifier for records authored through the event mark editor. */
  id?: string
  entityId: string
  fieldPath: string
  before: unknown
  after: unknown
  certainty: 'confirmed' | 'draft' | 'speculative'
  causeSummary: string
  sourceRefs: SourceRef[]
}

export interface KnowledgeChange {
  secretId: string
  subjectId: string
  before: KnowledgeState
  after: KnowledgeState
  evidence: string
  sourceRefs: SourceRef[]
}

export interface StoryEvent {
  narrativeExposure?: 'onstage' | 'offstage'
  id: string
  legacyId?: string
  title: string
  granularity: Granularity
  parentEventId: string | null
  childEventIds: string[]
  volumeId: string | null
  timelinePosition: number
  orderInVolume: number | null
  timeLabel: string | null
  existenceStatus: ExistenceStatus
  placementStatus: PlacementStatus
  writingStatus: WritingStatus
  detailStability: DetailStability
  structuralRoles: string[]
  dramaticFunctions: string[]
  intensity: Intensity
  povEntityIds: string[]
  participants: ParticipantRef[]
  factions: InvolvementRef[]
  locations: InvolvementRef[]
  rulesUsed: RuleUseRef[]
  abilitiesUsed: AbilityUseRef[]
  artifactsUsed: ArtifactUseRef[]
  threads: ThreadUseRef[]
  setupFrom: string[]
  payoffTo: string[]
  revealsSecretIds: string[]
  hidesSecretIds: string[]
  knowledgeChanges: KnowledgeChange[]
  stateChanges: StateChange[]
  observableOutcome: string | null
  authorTruth: string | null
  publicInterpretations: string[]
  changesSummary: string[]
  unresolvedQuestions: string[]
  resolvedQuestions?: string[]
  sourceRefs: SourceRef[]
  notes: string[]
  tags: string[]
  volumeLocked?: boolean
  positions?: Record<string, Position>
  legacyData?: unknown
}

export interface GraphEdge {
  id: string
  sourceId: string
  targetId: string
  relationType: RelationType
  label: string
  validFromEventId: string | null
  validToEventId: string | null
  confidence: CanonStatus
  sourceRefs: SourceRef[]
  notes: string[]
  affiliationKind?: 'member' | 'leader' | 'former' | 'undercover' | 'ally'
  legacyData?: unknown
}

export interface ConflictOption { id: string; label: string; description: string; sourceRefs: SourceRef[] }
export interface ConflictRecord {
  id: string
  title: string
  relatedEntityIds: string[]
  relatedEventIds: string[]
  relatedBoundaryIds: string[]
  relatedFields: string[]
  options: ConflictOption[]
  currentLeaning: string | null
  resolved: boolean
  resolutionNote: string | null
  sourceRefs: SourceRef[]
  legacyData?: unknown
}

export interface SavedView { id: string; name: string; routeMode: RouteMode; filterIds: string[] }
export interface Volume { id: string; legacyId?: number; title: string; theme: string; color: string }

export interface MigrationAudit {
  migratedAt: string
  sourceSchema: string
  targetSchema: string
  sourceUpdatedAt: string
  eventIdMap: Record<string, string>
  warnings: string[]
  preservedUserData: string[]
}

export interface ProjectData {
  id: string
  title: string
  schemaVersion: 2
  schemaRevision: '2.0.0-temporal'
  updatedAt: string
  volumes: Volume[]
  volumeBoundaries: VolumeBoundary[]
  entities: Entity[]
  events: StoryEvent[]
  edges: GraphEdge[]
  conflicts: ConflictRecord[]
  savedViews: SavedView[]
  collapsedEventIds: string[]
  foreshadowBoard?: PlanningBoard
  migrationAudit?: MigrationAudit
  legacyData?: unknown
}
