import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import path from 'node:path'
import { chromium } from 'playwright-core'

const root = path.resolve(import.meta.dirname,'../dist')
const server = createServer(async (request,response) => {
  try {
    const pathname = new URL(request.url,'http://localhost').pathname
    const asset = path.resolve(root,'.'+(pathname === '/' ? '/index.html' : pathname))
    if (!asset.startsWith(root+path.sep)) throw Error('Bad asset path')
    response.setHeader('Content-Type', {'.html':'text/html','.js':'text/javascript','.css':'text/css'}[path.extname(asset)] ?? 'application/octet-stream')
    response.end(await readFile(asset))
  } catch { response.statusCode=404;response.end() }
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const base='http://127.0.0.1:'+server.address().port
const executablePath=process.env.BROWSER_EXE ?? (process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/google-chrome')
let browser
try {
  browser=await chromium.launch({executablePath})
  const context=await browser.newContext({viewport:{width:1500,height:960}})
  const page=await context.newPage()
  const errors=[], requests=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('request',request=>requests.push(request.url()))
  page.setDefaultTimeout(9000)
  const button=(name)=>page.getByRole('button',{name,exact:true})
  const text=(name)=>page.getByRole('textbox',{name,exact:true})
  const board=page.getByRole('region',{name:'叙事线编排表'})
  const editor=page.getByRole('complementary',{name:'编排编辑'})
  const nav=page.getByRole('navigation',{name:'编排时间'})
  const saved=()=>page.getByText('已保存',{exact:true}).waitFor()
  async function chapter(title) {
    const modal=page.getByRole('dialog',{name:'篇章管理'})
    await button('篇章管理').first().click()
    await modal.locator('.structure-volumes').getByRole('button',{name:'新篇章',exact:true}).click()
    await modal.getByRole('textbox',{name:'新篇章名称',exact:true}).fill(title)
    await modal.getByRole('textbox',{name:'新篇章名称',exact:true}).press('Enter')
    await modal.getByRole('button',{name:'管理篇章：'+title,exact:true}).waitFor()
    await modal.getByRole('button',{name:'完成',exact:true}).click()
  }
  async function start(title) {
    await text('作品名称').fill(title)
    await button('新建作品').click()
    await button('故事地图').waitFor()
    await saved()
    return page.url()
  }
  async function addCard(column,title,event) {
    await button('在渡口暗线 · '+column+'添加节点').click()
    await text('节点标题').fill(title)
    if(event){
      await editor.getByRole('combobox',{name:'搜索关联事件'}).fill(event)
      await editor.getByRole('option').filter({hasText:event}).click()
    }
    await button('保存节点').click()
    await button(title).waitFor()
  }

  await page.goto(base)
  assert.equal(await page.getByRole('heading',{name:'小说大纲工作台'}).count(),1)
  const short=await start('渡口短篇')
  await chapter('归船')
  await button('故事地图').click()
  await page.locator('button.quick-add').click()
  await page.getByPlaceholder('输入场景标题').fill('灯火转向')
  await button('创建并编辑').click()
  await saved()
  await button('叙事线编排').click()
  await board.waitFor()
  assert.deepEqual((await nav.getByRole('button').allTextContents()).map(label=>label.trim()),['归船','待定'])
  await page.getByText('管理故事时间',{exact:true}).click()
  await text('新时间段名称').fill('十年前')
  await button('添加时间段').click()
  await text('新时间段名称').fill('前一晚')
  await button('添加时间段').click()
  await button('上移 前一晚').click()
  await text('时间段 前一晚').fill('暴雨夜')
  await text('时间段 前一晚').press('Enter')
  assert.deepEqual((await nav.getByRole('button').allTextContents()).map(label=>label.trim()),['暴雨夜','十年前','归船','待定'])
  await button('添加一条线').click()
  await text('线路名称').fill('渡口暗线')
  await button('保存线路').click()
  await addCard('十年前','约好用灯火发信','灯火转向')
  await addCard('归船','灯火的意思被认出','灯火转向')
  await button('约好用灯火发信').click()
  await button('连接到…').click()
  await button('灯火的意思被认出').click()
  await editor.getByRole('button',{name:'灯火转向',exact:true}).click()
  await button('在编排表定位').click()
  await board.waitFor()
  await saved()
  await page.reload()
  await board.waitFor()
  await button('约好用灯火发信').waitFor()

  const downloadPromise=page.waitForEvent('download')
  await page.getByTitle('数据与维护',{exact:true}).click()
  await button('导出完整备份').click()
  const download=await downloadPromise
  const file=await download.path()
  const backup=JSON.parse(await readFile(file,'utf8'))
  assert.equal(backup.project.events[0].title,'灯火转向')
  assert.equal(backup.project.foreshadowBoard.edges.length,1)
  assert.ok(Object.keys(backup.workspace).some(key=>key.includes('map-viewports')))
  await button('作品库').click()
  const long=await start('群岛系列')
  assert.notEqual(short,long)
  for (const title of ['卷一 · 初潮','卷二 · 深海','卷三 · 靠岸']) await chapter(title)
  await button('叙事线编排').click()
  await board.waitFor()
  assert.deepEqual((await nav.getByRole('button').allTextContents()).map(label=>label.trim()),['卷一 · 初潮','卷二 · 深海','卷三 · 靠岸','待定'])
  assert.equal(await button('约好用灯火发信').count(),0)
  await button('作品库').click()
  await button('创建示例副本').click()
  await page.locator('.view-identity').getByText('潮汐邮局 · 示例',{exact:true}).waitFor()
  await button('叙事线编排').click()
  await button('揭晓：邮戳是报潮暗号').waitFor()
  await button('作品库').click()
  await page.locator('input[type=file]').setInputFiles({name:'完整备份.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))})
  await board.waitFor()
  assert.notEqual(page.url(),short)
  await button('约好用灯火发信').waitFor()
  assert.equal((await nav.getByRole('button').allTextContents()).map(label=>label.trim()).join('、'),'暴雨夜、十年前、归船、待定')
  await page.goto(short)
  await board.waitFor()
  await button('灯火的意思被认出').waitFor()
  await page.goto(long)
  await board.waitFor()
  assert.equal(await button('灯火的意思被认出').count(),0)
  assert.deepEqual(errors,[])
  assert.ok(requests.every(url=>url.startsWith(base) && !new URL(url).pathname.startsWith('/api/')))
  console.log('Browser workflow passed: empty work, independent chapters and periods, links, restore on refresh, separate example, export/import as new work.')
} finally {
  await browser?.close()
  await new Promise(resolve=>server.close(resolve))
}
