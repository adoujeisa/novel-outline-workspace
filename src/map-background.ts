import type {TopologyPreferences} from './topology-layout.ts'
export const defaultModuleBackground={light:'#e8ebe5',dark:'#202b25'}
export function moduleBackground(prefs:Pick<TopologyPreferences,'backgroundColor'|'chapterBackgrounds'|'stageBackgrounds'>,volumeId?:string,stageId?:string,theme:'light'|'dark'='light'){
 return (stageId&&prefs.stageBackgrounds?.[stageId])||(volumeId&&prefs.chapterBackgrounds?.[volumeId])||prefs.backgroundColor||defaultModuleBackground[theme]
}
export function validateBackgroundOverrides(value:unknown){
 if(value===undefined)return
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.entries(value).some(([id,color])=>!id||typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color)))throw Error('模块颜色无效')
}
export function backgroundIsDark(color:string){
 const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
 return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]<.3
}
export function backgroundChannels(color:string){return [1,3,5].map(i=>parseInt(color.slice(i,i+2),16))}
export function backgroundFromChannels(channels:string[]){return channels.length===3&&channels.every(v=>/^\d{1,3}$/.test(v)&&Number(v)<=255)?'#'+channels.map(v=>Number(v).toString(16).padStart(2,'0')).join(''):null}
