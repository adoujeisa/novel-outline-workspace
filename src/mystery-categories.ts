import type {Entity} from './types.ts'

export type MysteryCategory='identity'|'conspiracy'|'world'|'mechanism'|'other'

export const mysteryCategoryLabels:Record<MysteryCategory,string>={
 identity:'身份与身世',
 conspiracy:'势力与阴谋',
 world:'世界真相',
 mechanism:'规则与机制',
 other:'其他待归类',
}

export const mysteryCategoryOrder:MysteryCategory[]=['identity','conspiracy','world','mechanism','other']

export function mysteryCategoryFor(entity:Pick<Entity,'name'|'tags'|'mysteryCategory'>):MysteryCategory{
 if(entity.mysteryCategory)return entity.mysteryCategory
 const text=[entity.name,...entity.tags].join(' ')
 if(/身份|来源|身世|血统|亲缘|过去|真实关系|体验|虚无/.test(text))return 'identity'
 if(/内线|干预|传送|权柄|回收|执行|阴谋|消息|信息|尾声|落点/.test(text))return 'conspiracy'
 if(/族群|同源|起源|古老器物|世界/.test(text))return 'world'
 if(/机制|规则|能力|原理/.test(text))return 'mechanism'
 return 'other'
}
