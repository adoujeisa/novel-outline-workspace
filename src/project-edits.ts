import type {ProjectData} from './types.ts'

type Collection = 'events'|'entities'|'edges'|'conflicts'|'volumes'|'volumeBoundaries'|'savedViews'
export type EditScope = Partial<Record<Collection, readonly string[]>>

/** Recipes may only mutate the named records; unlisted records retain their identity. */
export function editProject(project:ProjectData,recipe:(draft:ProjectData)=>void,scope?:EditScope):ProjectData {
  const draft=scope?{...project}:structuredClone(project)
  if(scope)for(const key of Object.keys(scope) as Collection[]){
    const ids=new Set(scope[key])
    ;(draft[key] as Array<{id:string}>)=(project[key] as Array<{id:string}>).map(item=>ids.has(item.id)?structuredClone(item):item)
  }
  recipe(draft)
  if(scope){
    for(const key of Object.keys(scope) as Collection[]){
      const previous=project[key] as Array<{id:string}>,next=draft[key] as Array<{id:string}>
      for(let index=0;index<next.length;index++)if(next[index]!==previous[index]&&JSON.stringify(next[index])===JSON.stringify(previous[index]))next[index]=previous[index]
      if(next.length===previous.length&&next.every((item,index)=>item===previous[index]))(draft[key] as Array<{id:string}>)=previous
    }
    if(Object.keys(draft).every(key=>draft[key as keyof ProjectData]===project[key as keyof ProjectData]))return project
  }else if(JSON.stringify(draft)===JSON.stringify(project))return project
  return draft
}
