import ExcelJS from 'exceljs'
import { cn } from './author-view.ts'
import { buildForeshadowing, developmentTechniques, lineStatuses, milestoneCompletion, milestoneStages, progressLabel, sameEventChanges, secretCategories, threadCategories, threadProminence, threadStages, truthStatuses, type DevelopmentNode, type ForeshadowingRow } from './foreshadowing.ts'
import { nodeFields, overviewFields, workbookRows, type WorkbookInput, type WorkbookRow } from './foreshadowing-edits.ts'
import type { ProjectData } from './types.ts'

const format = 'wasteland-foreshadowing-v1'
const specs = {
  overview: { name: '伏笔总表', baseline: '_总表基线', fields: overviewFields,
    display: ['记录类型', '首次出现', '计划回收', '已有回收节点', '相关人物', '相关组织', '关联暗线', '进度', '待检查'] },
  development: { name: '伏笔发展节点表', baseline: '_节点基线', fields: nodeFields,
    display: ['所属伏笔', '所在卷', '事件', '事件正文呈现', '同事件关联线', '该事件作者记录', '该事件人物知情变化', '该事件读者知情变化'] },
}
const optionNotes: Record<string, Record<string, string>> = {
  category: { ...threadCategories, ...secretCategories }, canonStatus: lineStatuses, truthStatus: truthStatuses,
  stage: { ...milestoneStages, ...threadStages }, technique: developmentTechniques, prominence: threadProminence,
  completion: milestoneCompletion,
}

export async function exportForeshadowWorkbook(project: ProjectData) {
  const workbook = new ExcelJS.Workbook()
  const model = buildForeshadowing(project)
  const base = workbookRows(project)
  const eventTitles = new Map(project.events.map(event => [event.id, event.title]))
  const volumeTitles = new Map(project.volumes.map(volume => [volume.id, volume.title]))
  const names = (ids: Iterable<string>) => [...ids].map(id => model.entities.get(id)?.name ?? id).join('、')
  const eventTitle = (id: string | null) => id ? eventTitles.get(id) ?? id : ''
  const lines = new Map(model.rows.map(row => [row.entity.id, row]))
  const nodes = new Map(model.rows.flatMap(row => row.nodes.map(node => [node.key, node] as const)))
  const describeNode = (node: DevelopmentNode, row: ForeshadowingRow) => {
    const event = node.eventId ? model.events.get(node.eventId) : undefined
    const changes = event ? sameEventChanges(event, row.attachedSecretIds) : []
    const author = changes.filter(change => change.subjectId === 'AUTHOR').map(change => `${names([change.secretId])} · ${change.evidence}`)
    const character = changes.filter(change => !['AUTHOR', 'READER'].includes(change.subjectId))
      .map(change => `${names([change.subjectId, change.secretId])} · ${cn(change.before)} → ${cn(change.after)} · ${change.evidence}`)
    const reader = event?.narrativeExposure === 'offstage' ? [] : changes.filter(change => change.subjectId === 'READER')
      .map(change => `${names([change.secretId])} · ${cn(change.before)} → ${cn(change.after)} · ${change.evidence}`)
    return [row.entity.name, volumeTitles.get(event?.volumeId ?? '') ?? '', eventTitle(node.eventId),
      event ? event.narrativeExposure === 'offstage' ? '暗线' : '明线' : '', names(row.intersections.get(node.eventId ?? '') ?? []),
      author.join('\n'), character.join('\n'), reader.join('\n')]
  }
  const display = {
    overview: base.overview.map(record => {
      const row = lines.get(record.key)!
      return [row.entity.type, eventTitle(row.appearance), row.plannedIds.map(eventTitle).join('、'), row.payoffIds.filter(id => !row.plannedIds.includes(id)).map(eventTitle).join('、'),
        names(row.characterIds), names(row.factionIds), names(new Set([...row.relatedLineIds, ...[...row.intersections.values()].flat()])),
        progressLabel(row), [!row.developed ? '缺少发展过程' : '', row.unprepared.length ? '回收缺少前置铺垫' : '', row.missingRefs.length ? '事件引用缺失' : ''].filter(Boolean).join('；')]
    }),
    development: base.development.map(record => {
      const node = nodes.get(record.key)!
      return describeNode(node, lines.get(node.lineId)!)
    }),
  }
  const references = model.rows.flatMap(row => row.nodes.filter(node => node.source === 'event' || node.source === 'plan').map(node => {
    return { key: '', cells: { eventId: node.eventId ?? '', stage: node.stage, technique: node.technique, note: node.note }, display: describeNode(node, row) }
  }))
  for (const key of ['overview', 'development'] as const) {
    const spec = specs[key], fields = Object.keys(spec.fields)
    const sheet = workbook.addWorksheet(spec.name, { views: [{ state: 'frozen', ySplit: 1 }] })
    const baseline = workbook.addWorksheet(spec.baseline, { state: 'veryHidden' })
    const headings = ['记录键（保留）', ...Object.values(spec.fields)]
    baseline.addRow([format, project.id])
    baseline.addRow(headings)
    sheet.addRow([...headings, ...spec.display])
    const addRow = (record: WorkbookRow, derived: string[]) => {
      const values = [record.key, ...fields.map(field => record.cells[field] ?? '')]
      if ([...values, ...derived].some(text => text.length > 32767)) throw Error('工作簿包含超过 Excel 单元格长度上限的内容。')
      if (record.key) baseline.addRow(values)
      sheet.addRow([...values, ...derived])
    }
    base[key].forEach((record, index) => addRow(record, display[key][index]))
    if (key === 'development') for (const record of references) addRow(record, record.display!)
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: sheet.rowCount, column: headings.length + spec.display.length } }
    sheet.columns.forEach((column, index) => { column.width = index === 0 ? 40 : ['note', 'truthSummary', 'relatedSettingIds'].includes(fields[index - 1]) ? 42 : 22 })
    sheet.getRow(1).eachCell((cell, index) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: index <= headings.length && index > 1 ? 'FF3D635D' : 'FF555B63' } }
      const options = optionNotes[fields[index - 2]]
      if (options) cell.note = Object.entries(options).map(([value, label]) => `${value} · ${label}`).join('\n')
    })
  }
  return workbook.xlsx.writeBuffer()
}

function textCell(cell: ExcelJS.Cell) {
  if (cell.value === null || cell.value === undefined) return ''
  if (typeof cell.value !== 'string' || cell.value.length > 32767) throw Error(`只允许普通文本单元格（${cell.worksheet.name} ${cell.address}）。`)
  return cell.value
}

function readRows(sheet: ExcelJS.Worksheet, fields: Record<string, string>, header: number) {
  if (sheet.rowCount > 20001 || sheet.columnCount > 30) throw Error('工作表范围超出导入上限。')
  const headings = ['记录键（保留）', ...Object.values(fields)]
  if (!headings.every((heading, i) => textCell(sheet.getCell(header, i + 1)) === heading)) throw Error(`工作表列结构已改动（${sheet.name}）。`)
  const keys = new Set<string>(), result: WorkbookRow[] = []
  for (let row = header + 1; row <= sheet.rowCount; row++) {
    const key = textCell(sheet.getCell(row, 1))
    if (!key) continue
    if (keys.has(key)) throw Error(`工作簿包含重复记录键（${sheet.name} 第 ${row} 行）。`)
    keys.add(key)
    result.push({ key, cells: Object.fromEntries(Object.keys(fields).map((field, i) => [field, textCell(sheet.getCell(row, i + 2))])) })
  }
  return result
}

/** Check ZIP structure and count the actual inflated bytes before handing input to the workbook parser. */
async function checkXlsx(data: ArrayBuffer) {
  const badZip = () => Error('请使用有效的 .xlsx 工作簿（最大 8 MB，展开后最大 40 MB）。')
  const bytes = new DataView(data), limit = 40 * 1024 * 1024
  if (bytes.byteLength < 22 || bytes.byteLength > 8 * 1024 * 1024) throw badZip()
  let end = bytes.byteLength - 22
  while (end >= Math.max(0, bytes.byteLength - 65557) && (bytes.getUint32(end, true) !== 0x06054b50 || end + 22 + bytes.getUint16(end + 20, true) !== bytes.byteLength)) end--
  if (end < Math.max(0, bytes.byteLength - 65557)) throw badZip()
  const count = bytes.getUint16(end + 10, true), central = bytes.getUint32(end + 16, true)
  if (!count || count > 150 || bytes.getUint32(end + 4, true) || bytes.getUint16(end + 8, true) !== count || central + bytes.getUint32(end + 12, true) !== end) throw badZip()
  let cursor = central, total = 0
  const paths = new Set<string>()
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > end || bytes.getUint32(cursor, true) !== 0x02014b50) throw badZip()
    const flags = bytes.getUint16(cursor + 8, true), method = bytes.getUint16(cursor + 10, true)
    const compressed = bytes.getUint32(cursor + 20, true), size = bytes.getUint32(cursor + 24, true)
    const length = bytes.getUint16(cursor + 28, true), offset = bytes.getUint32(cursor + 42, true)
    const entry = cursor + 46
    cursor = entry + length + bytes.getUint16(cursor + 30, true) + bytes.getUint16(cursor + 32, true)
    if (cursor > end || flags & 1 || method !== 0 && method !== 8 || total + size > limit || offset + 30 > central || bytes.getUint32(offset, true) !== 0x04034b50) throw badZip()
    const path = new TextDecoder().decode(data.slice(entry, entry + length))
    const localLength = bytes.getUint16(offset + 26, true)
    const start = offset + 30 + localLength + bytes.getUint16(offset + 28, true)
    if (start + compressed > central || new TextDecoder().decode(data.slice(offset + 30, offset + 30 + localLength)) !== path ||
      !/^[\w./\[\]-]+$/.test(path) || path.startsWith('/') || path.split('/').includes('..') ||
      /externalLinks|vbaProject|\.bin$/i.test(path) || paths.has(path)) throw badZip()
    paths.add(path)
    if (method === 0 && size !== compressed) throw badZip()
    if (method === 8) {
      const reader = new Blob([data.slice(start, start + compressed)]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
      let inflated = 0
      for (;;) {
        const chunk = await reader.read()
        if (chunk.done) break
        inflated += chunk.value.byteLength
        if (inflated > size) { await reader.cancel(); throw badZip() }
      }
      if (inflated !== size) throw badZip()
    }
    total += size
  }
  if (cursor !== end || !paths.has('[Content_Types].xml') || !paths.has('xl/workbook.xml')) throw badZip()
}

export async function readForeshadowWorkbook(data: ArrayBuffer): Promise<WorkbookInput> {
  await checkXlsx(data)
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(data)
  const base = { overview: [] as WorkbookRow[], development: [] as WorkbookRow[] }
  const incoming = { overview: [] as WorkbookRow[], development: [] as WorkbookRow[] }
  let projectId = ''
  for (const key of ['overview', 'development'] as const) {
    const spec = specs[key], source = workbook.getWorksheet(spec.name), baseline = workbook.getWorksheet(spec.baseline)
    if (!source || !baseline || textCell(baseline.getCell('A1')) !== format) throw Error('请选择本工作台导出的 .xlsx 文件，并保留基线工作表。')
    const id = textCell(baseline.getCell('B1'))
    if (!id || projectId && projectId !== id) throw Error('工作簿的项目 ID 不一致。')
    projectId = id
    base[key] = readRows(baseline, spec.fields, 2)
    incoming[key] = readRows(source, spec.fields, 1)
  }
  return { projectId, base, incoming }
}
