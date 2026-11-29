// Dashboard composition and calendar behavior with isolated authenticated fixtures.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome'})
const base = process.env.BASE_URL || 'http://localhost:5173'
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(12000)
  let role = 'faculty', calendarError = false, emptyCalendar = false
  const errors = [], calls = []
  page.on('pageerror', e => errors.push(e.message))
  const time_range = '[2026-11-23T09:00:00+08:00,2026-11-23T10:00:00+08:00)'
  const buildings = [{id:'b1',name:'Main Building',code:'MAIN',active:true,status:'operational',opens_at:'07:00',closes_at:'19:00'}]
  const rooms = [{id:'r1',room_id:'r1',name:'Room 311',code:'MAIN-311',building:'Main Building',building_id:'b1',floor_id:'f1',floor:3,capacity:30,status:'available',active:true,equipment:['Projector'],designation:'shared'}]
  await page.clock.setFixedTime(new Date('2026-11-22T06:30:00Z'))
  await page.route(/\/src\/lib\/auth\.tsx(\?.*)?$/, route => route.fulfill({contentType:'application/javascript',body:`export const AuthProvider=({children})=>children;export const useAuth=()=>({profile:{id:'fixture',full_name:'Cecilia Reyes',department_id:'d1',active:true,roles:['${role}']},loading:false,signedIn:true,has:r=>r==='${role}'});`}))
  await page.route('**/auth/v1/**', route => route.fulfill({json:{}}))
  await page.route('**/rest/v1/**', route => {
    const url = new URL(route.request().url()), name=url.pathname.split('/').pop()
    calls.push(name)
    let data=[]
    if(name==='faculty_dashboard') data={bookings_count:2,awaiting_approval:1,checkin_rate:96,last_photo:'clean',next_booking:{id:'booking1',room_name:'Room 311',status:'confirmed',time_range}}
    if(name==='admin_dashboard') data={active_users:124,awaiting_role:2,by_role:{admin:2,registrar:3,dept_head:8,faculty:112},recent:[{action:'user_created',detail:{name:'Marco Reyes'},at:'2026-11-22T01:00:00Z'}]}
    if(name==='head_dashboard') data={department:'Computer Science',rooms:1,approvals_waiting:1,utilization_pct:64,no_show_pct:4,flags:0,util_by_day:[0,65,40,55,70,25,0],schedule:{classes:48,last_import:'2026-11-20T00:00:00Z'}}
    if(name==='registrar_dashboard') data={buildings:1,rooms:1,departments:1,shared_rooms:1,peak_hours:Array.from({length:24},(_,i)=>i===9?12:0),util_by_building:[{name:'Main Building',pct:64}],attention:{maintenance:0,overdue_approvals:0,shared_flags:0}}
    if(name==='academic_calendar') {
      if(calendarError) return route.fulfill({status:500,json:{message:'Calendar unavailable'}})
      data=emptyCalendar?[]:[{id:'holiday1',kind:'holiday',label:'Bonifacio Day',start_date:'2026-11-30',end_date:'2026-11-30'}]
    }
    if(name==='buildings') data=buildings
    if(name==='rooms') data=rooms
    if(name==='departments') data=[{id:'d1',name:'Computer Science'}]
    if(name==='room_status_now') data=rooms
    if(name==='room_utilization') data=[{room_id:'r1',pct:64}]
    if(name==='bookings' && url.searchParams.get('select')?.startsWith('rooms(')) data=[{rooms:{floor:3,buildings:{name:'Main Building'}}}]
    if(name==='approval_requests') data=[{id:'a1',respond_by:'2026-11-24T00:00:00Z',bookings:{id:'booking1',status:'pending',created_at:'2026-11-21T01:00:00Z',time_range,title:'Research seminar',rooms:{name:'Room 311'},profiles:{full_name:'Marco Reyes'}}}]
    if(name==='unread_notifications') data=0
    return route.fulfill({json:data})
  })
  await mkdir('artifacts/shared-dashboard',{recursive:true})
  for(role of ['admin','registrar','dept_head','faculty']) {
    calls.length=0
    for(const width of [320,390,430,768,1024,1440,1920]) {
      await page.setViewportSize({width,height:960})
      await page.goto(base)
      await page.getByRole('heading',{name:'Good afternoon, Cecilia.'}).waitFor()
      await page.getByRole('heading',{name:'Bonifacio Day',exact:true}).waitFor()
      assert.equal(await page.locator('.campus-metrics').locator('.campus-tile,.dh-stat').count(),4)
      if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) {
        console.log(await page.evaluate(()=>[...document.querySelectorAll('main *')].filter(el=>el.getBoundingClientRect().right>innerWidth+1).map(el=>({tag:el.tagName,cls:el.className,right:el.getBoundingClientRect().right})).slice(0,15)))
      }
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),role+' overflow '+width)
      if([390,1440].includes(width)) await page.screenshot({path:`artifacts/shared-dashboard/${role}-${width}.png`,fullPage:width===1440})
    }
    const roleRpc={admin:'admin_dashboard',registrar:'registrar_dashboard',dept_head:'head_dashboard',faculty:'faculty_dashboard'}
    assert.ok(calls.includes(roleRpc[role]))
    for(const [other,rpc] of Object.entries(roleRpc)) if(other!==role) assert.ok(!calls.includes(rpc),'Unexpected role dashboard read')
    await page.getByRole('button',{name:'Nov 30, 2026',exact:true}).click()
    await page.getByRole('heading',{name:'Nov 30, 2026',exact:false}).waitFor()
    await page.getByRole('button',{name:'Next month'}).click()
    await page.getByText('No upcoming activities for this month.',{exact:true}).waitFor()
    await page.getByRole('button',{name:'Previous month'}).click()
    await page.getByRole('heading',{name:'Bonifacio Day',exact:true}).waitFor()
    await page.getByRole('button',{name:'Today',exact:true}).click()
    await page.getByText('No activities on this date.',{exact:true}).waitFor()
    console.log('PASS '+role+' shared dashboard, calendar and role reads')
  }
  await page.getByRole('searchbox',{name:'Search workspace pages'}).fill('bookings')
  await page.locator('.workspace-search-results').getByRole('link',{name:'My Bookings'}).click()
  await page.waitForURL('**/bookings')
  emptyCalendar=true
  await page.goto(base)
  await page.getByText('No upcoming activities for this month.',{exact:true}).waitFor()
  emptyCalendar=false
  calendarError=true
  await page.goto(base)
  await page.getByText('Activities could not be loaded.',{exact:true}).waitFor()
  calendarError=false
  await page.locator('.campus-calendar').getByRole('button',{name:'Retry',exact:true}).click()
  await page.getByRole('heading',{name:'Bonifacio Day',exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('PASS workspace search, empty calendar, error and retry; no runtime errors')
} finally {await browser.close()}
