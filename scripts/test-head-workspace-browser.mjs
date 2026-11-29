// Department dashboard workflows with isolated authenticated reads and decisions.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome'})
const base = process.env.BASE_URL || 'http://localhost:5173'
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(12000)
  await page.clock.setFixedTime(new Date('2026-11-22T06:30:00Z'))
  const errors = [], decisions = []
  let mode='empty', approved=false
  page.on('pageerror',error=>errors.push(error.message))
  const time_range='[2026-11-23T09:00:00+08:00,2026-11-23T10:00:00+08:00)'
  await page.route(/\/src\/lib\/auth\.tsx(\?.*)?$/,route=>route.fulfill({contentType:'application/javascript',body:"export const AuthProvider=({children})=>children;export const useAuth=()=>({profile:{id:'fixture',full_name:'Elena Cruz',department_id:'d1',active:true,roles:['dept_head']},signedIn:true,loading:false,has:r=>r==='dept_head'});"}))
  await page.route('**/auth/v1/**',route=>route.fulfill({json:{}}))
  await page.route('**/rest/v1/**',async route=>{
    const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').pop()
    let data=[]
    if(name==='head_dashboard'){
      if(mode==='loading') await new Promise(resolve=>setTimeout(resolve,1800))
      if(mode==='dash-error') return route.fulfill({status:500,json:{message:'Department unavailable'}})
      data={department:'Computer Science',rooms:mode==='no-rooms'?0:3,approvals_waiting:mode==='active'&&!approved?1:0,utilization_pct:mode==='active'?64:0,no_show_pct:mode==='active'?4:null,flags:mode==='active'?1:0,util_by_day:mode==='invalid'?[0,20]:mode==='active'?[0,50,65,80,70,40,0]:Array(7).fill(0),schedule:{classes:mode==='active'?18:0,last_import:mode==='empty'?null:'2026-11-20T01:00:00Z'}}
    }
    if(name==='approval_requests'){
      if(mode==='queue-error') return route.fulfill({status:500,json:{message:'Requests unavailable'}})
      data=mode==='active'&&!approved?[{id:'a1',respond_by:'2026-11-22T20:00:00Z',bookings:{id:'booking1',created_at:'2026-11-21T00:00:00Z',status:'pending',title:'Research seminar',time_range,rooms:{name:'Room 311'},profiles:{full_name:'Marco Reyes'}}}]:[]
    }
    if(name==='bookings'&&url.searchParams.get('status')!=='eq.provisional') data=['active','future'].includes(mode)?[{id:'b1',kind:'class',time_range,rooms:{name:'Room 311',owner_department_id:'d1'}}]:[]
    if(name==='notifications') data=mode==='active'?Array.from({length:7},(_,i)=>({id:String(i),type:'approved',title:'Room request '+(i+1),body:'Room 311 reservation confirmed',read_at:null,created_at:'2026-11-22T01:00:00Z'})):[]
    if(name==='decide_booking'){decisions.push(request.postDataJSON());approved=true;data=null}
    if(name==='unread_notifications') data=0
    return route.fulfill({json:data})
  })
  await mkdir('artifacts/head-workspace',{recursive:true})
  const main=page.getByRole('main')
  const work=page.locator('.dh-workspace')
  const capture=async path=>{
    const style=await page.addStyleTag({content:'.shell-topbar{position:static!important}.pb-safe.fixed{position:static!important}'})
    await work.screenshot({path,animations:'disabled'})
    await style.evaluate(element=>element.remove())
  }
  const visit=async()=>{await page.goto(base);await main.getByRole('heading',{name:/Good afternoon/}).waitFor()}
  const noOverflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow')
  for(const width of [320,390,430,768,1024,1440,1920]){
    await page.setViewportSize({width,height:1000})
    await visit()
    await work.getByRole('link',{name:'Upload schedule',exact:true}).waitFor()
    await work.getByText('No pending requests or room issues.',{exact:true}).waitFor()
    assert.equal(await work.locator('#dh-pending-section').count(),0)
    assert.equal(await work.locator('.dh-activity-strip dl>div').count(),3)
    assert.equal(await work.locator('.dh-util').getByText('0%',{exact:true}).count(),1)
    assert.ok(await work.locator('.dh-util').evaluate(el=>el.getBoundingClientRect().height)<240)
    await noOverflow()
    if([390,1440].includes(width)) await capture(`artifacts/head-workspace/empty-${width}.png`)
  }
  await work.getByRole('link',{name:'Upload schedule',exact:true}).click()
  await page.waitForURL('**/schedule')
  mode='active'
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:1000})
    await visit()
    await work.getByRole('button',{name:'Approve',exact:true}).waitFor()
    await work.getByText('Department schedule imported',{exact:true}).waitFor()
    assert.equal(await work.locator('.dh-timeline>li').count(),5)
    assert.equal(await work.getByRole('list',{name:'Average room utilization by day of week, last 30 days'}).locator('li').count(),7)
    await noOverflow()
    if(width===1440) await capture('artifacts/head-workspace/active-1440.png')
  }
  await work.getByRole('button',{name:'Approve',exact:true}).click()
  await work.getByRole('status').filter({hasText:'Approved request for Room 311.'}).waitFor()
  assert.deepEqual(decisions.at(-1),{p_booking:'booking1',p_approve:true,p_note:null})
  assert.equal(await work.getByRole('button',{name:'Approve',exact:true}).count(),0)
  mode='future'
  await visit()
  await work.getByText('No room usage recorded yet',{exact:true}).waitFor()
  await work.getByRole('list',{name:'Confirmed bookings per department room, next 7 days'}).waitFor()
  mode='no-rooms'
  await visit()
  await work.locator('.dh-util').getByText('No department rooms assigned',{exact:true}).waitFor()
  assert.equal(await work.locator('.dh-util-total').count(),0)
  mode='invalid'
  await visit()
  await work.getByText('Room usage is unavailable',{exact:true}).waitFor()
  mode='active'
  await work.getByRole('button',{name:'Retry usage',exact:true}).click()
  await work.getByRole('list',{name:'Average room utilization by day of week, last 30 days'}).waitFor()
  for(mode of ['queue-error','dash-error']){
    await visit()
    await work.getByRole('alert').waitFor()
    assert.equal(await work.locator('.dh-work-clear').count(),0)
    await noOverflow()
  }
  mode='loading'
  await visit()
  await work.getByRole('status',{name:'Checking department tasks',exact:true}).waitFor()
  assert.equal(await work.locator('.dh-work-clear').count(),0)
  mode='empty'
  await visit()
  await work.getByRole('link',{name:'Upload schedule',exact:true}).waitFor()
  await page.evaluate(()=>document.documentElement.dataset.theme='dark')
  await capture('artifacts/head-workspace/dark.png')
  await noOverflow()
  assert.deepEqual(errors,[])
  console.log('PASS seven widths, compact empty states, setup navigation, active charts, five recent events, approval decision, future bookings, missing rooms, unavailable usage retry, query failures/loading and dark mode')
}finally{await browser.close()}
