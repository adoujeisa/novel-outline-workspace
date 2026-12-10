import {useMemo,type RefObject} from 'react'
import {buildTopology,type TopologyGeometry,type TopologyOptions,type TopologyPreferences} from '../topology-layout'
import {topologyShapeKey} from '../topology-model'
import type {ProjectData,StoryEvent} from '../types'

export function useTopologyModel(project:ProjectData,visible:StoryEvent[],prefs:TopologyPreferences,options:TopologyOptions,routeCache?:RefObject<TopologyGeometry|null>){
  const key=useMemo(()=>topologyShapeKey(project,visible,prefs,options),[project,visible,prefs,options.scope,options.order,options.perspective,options.coreOnly,options.relationship,options.artifactId,options.legacyRelations,options.locateEventId])
  const geometry=useMemo(()=>{const next=buildTopology(project,visible,prefs,options,routeCache?.current??undefined);if(routeCache)routeCache.current=next;return next},[key])
  return useMemo(()=>{
    const events=new Map(visible.map(event=>[event.id,event]))
    return {...geometry,stations:geometry.stations.map(station=>station.event===events.get(station.id)?station:{...station,event:events.get(station.id)??station.event}),darkNodes:geometry.darkNodes.map(node=>({...node,eventTitle:events.get(node.eventId)?.title??node.eventTitle}))}
  },[geometry,visible])
}
