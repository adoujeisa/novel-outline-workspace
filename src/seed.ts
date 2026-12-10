// Historical seed data is private and is not distributed in the source repository.
// 作品由作者在作品库中创建或导入。
const seeds = import.meta.glob('../data/project.json', { eager: true, import: 'default' })

// project.json may be a legacy-shaped seed. It is always normalized through the
// idempotent migration before the application treats it as ProjectData.
export const seedProject: unknown = seeds['../data/project.json'] ?? null

export function cloneSeed(): unknown {
  if (!seedProject) throw new Error('历史种子为私有资料，未随源码提供。请明确选择自己的备份，不会创建或替换项目。')
  return structuredClone(seedProject)
}
