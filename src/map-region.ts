import type {ProjectData} from './types.ts'

export type MapRegion='light'|'dark'
export function applyMapRegions(project:ProjectData,regions:Record<string,MapRegion>){
 for(const event of project.events){const region=regions[event.id];if(!region)continue;const next=region==='dark'?'offstage':'onstage';if((event.narrativeExposure??'onstage')!==next)event.narrativeExposure=next}
}
