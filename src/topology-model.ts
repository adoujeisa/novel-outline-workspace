import {eventEvidence,isMacro,narrativeEvidence} from './narrative.ts'
import {pathTouches,rerouteTopologyTracks,type TopologyGeometry,type TopologyOptions,type TopologyPreferences} from './topology-layout.ts'
import type {ProjectData,StoryEvent} from './types.ts'

/** Text edits, annotations and hidden-path toggles do not invalidate route geometry. */
export function topologyShapeKey(project:ProjectData,visible:StoryEvent[],prefs:TopologyPreferences,options:TopologyOptions){
  const evidence=narrativeEvidence(project)
  return JSON.stringify({
    options,visible:visible.map(event=>event.id),collapsed:project.collapsedEventIds,
    volumes:project.volumes,volumeBoundaries:project.volumeBoundaries,
    events:project.events.map(event=>{const meta=eventEvidence(event);return [event.id,isMacro(event)?event.title:null,event.granularity,event.parentEventId,event.childEventIds,event.volumeId,event.narrativeExposure,event.timelinePosition,event.orderInVolume,event.placementStatus,event.existenceStatus,event.writingStatus,event.intensity,event.structuralRoles,event.participants,event.factions,event.threads,event.revealsSecretIds,event.hidesSecretIds,event.knowledgeChanges.map(change=>[change.secretId,change.subjectId,change.before,change.after]),event.artifactsUsed,event.stateChanges.map(change=>[change.entityId,change.fieldPath,change.before,change.after]),meta?[meta.stageOrder,meta.timeStatus,meta.readingOrder,meta.presence,meta.coPresent,meta.deathOf,meta.badges]:null]}),
    entities:project.entities.map(entity=>[entity.id,entity.type,entity.name,entity.defaultColor,entity.characterTier,entity.threadType,entity.importantEventIds,entity.holderHistory,entity.mysteryCategory,entity.informationKind,entity.legacyData]),
    edges:project.edges,mapConnections:evidence.mapConnections,explicitAssociations:evidence.explicitAssociations,relations:evidence.relations.map(({id,type,from,to,status,mapCreated,routeId,displayStyle,editedAt,mapPresentation,mapTrackId,informationRole})=>({id,type,from,to,status,mapCreated,routeId,displayStyle,editedAt,mapPresentation,mapTrackId,informationRole})),routeBreaks:evidence.routeBreaks,
    spacing:prefs.spacing,positions:prefs.positions,moduleFrames:prefs.moduleFrames,darkNodePositions:prefs.darkNodePositions,darkBoundaryY:prefs.darkBoundaryY,darkAreaHeight:prefs.darkAreaSize?.height,eventRegions:prefs.eventRegions,routeOrder:prefs.routeOrder,
  })
}

/** Reuse the committed path engine, without rebuilding chronology or moving other nodes. */
export function moveTopologyNode(geometry:TopologyGeometry,id:string,center:{x:number;y:number},options:{stable?:boolean;preview?:boolean}={}):TopologyGeometry {
  if(id.startsWith('dark:')){
    const key=id.slice(5),moving=geometry.darkNodes.find(node=>node.id===key);if(!moving)return geometry
    const darkNodes=geometry.darkNodes.map(node=>node.id===key?{...node,...center}:node)
    const affected=new Set(geometry.tracks.filter(track=>track.projected&&(track.routeId===moving.routeId&&(track.from===moving.eventId||track.to===moving.eventId)||!options.preview&&pathTouches(track.path,center,38))).map(track=>track.id))
    const tracks=rerouteTopologyTracks(geometry.tracks,geometry.stations,darkNodes,'projections',affected,options.stable,options.preview)
    return {...geometry,darkNodes,tracks}
  }
  if(!geometry.stations.some(station=>station.id===id))return geometry
  const stations=geometry.stations.map(station=>station.id===id?{...station,...center}:station)
  const affected=new Set(geometry.tracks.filter(track=>!track.projected&&(track.from===id||track.to===id||!options.preview&&pathTouches(track.path,center,38))).map(track=>track.id))
  const tracks=rerouteTopologyTracks(geometry.tracks,stations,geometry.darkNodes,'stations',affected,options.stable,options.preview)
  return {...geometry,stations,tracks}
}
