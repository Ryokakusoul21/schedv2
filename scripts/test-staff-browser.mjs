// Isolated staff workflow fixtures. Requires a local Vite server.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.BASE_URL || 'http://localhost:5173'
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  let role = 'admin', decision
  const departments = [{ id:'d1', name:'Computer Science', head_id:'head', deputy_id:null }]
  const users = [
    { id:'head', full_name:'Dr. Elena Cruz', email:'elena@college.edu', active:true, roles:['dept_head'], department_id:'d1' },
    { id:'faculty', full_name:'Marco Reyes', email:'marco@college.edu', active:true, roles:[], department_id:'d1' },
  ]
  const range = '[2030-01-07T09:00:00+08:00,2030-01-07T10:00:00+08:00)'
  await page.route(/\/src\/lib\/auth\.tsx(\?.*)?$/, route => route.fulfill({ contentType:'application/javascript', body:`export const AuthProvider=({children})=>children; export const useAuth=()=>({profile:{id:'fixture',full_name:'Elena Cruz',department_id:'d1',roles:['${role}'],active:true},loading:false,signedIn:true,has:r=>r==='${role}'});` }))
  await page.route('**/auth/v1/**', route => route.fulfill({ json:{} }))
  await page.route('**/rest/v1/**', route => {
    const endpoint = new URL(route.request().url()).pathname.split('/').pop()
    let data = []
    if (endpoint === 'admin_dashboard') data = { active_users:124, awaiting_role:1, by_role:{admin:2,registrar:3,dept_head:8,faculty:112},recent:[
      {action:'user_created',detail:{name:'Marco Reyes'},at:'2026-11-22T01:00:00Z'},
      {action:'role_changed',detail:{name:'Dr. Elena Cruz',to:['dept_head']},at:'2026-11-21T08:00:00Z'},
      {action:'user_deactivated',detail:{name:'Anna Lim'},at:'2026-11-20T03:00:00Z'},
    ] }
    if (endpoint === 'admin_users' || endpoint === 'profiles') data = users
    if (endpoint === 'departments') data = departments
    if (endpoint === 'head_dashboard') data = {department:'Computer Science', rooms:12, approvals_waiting:2, utilization_pct:64,no_show_pct:4,flags:1,util_by_day:[0,60,45,75,66,40,0],schedule:{classes:48,last_import:'2026-11-20T01:00:00Z'}}
    if (endpoint === 'approval_requests') data = [1,2].map(i=>({id:'request'+i,respond_by:'2030-01-08T00:00:00Z',bookings:{id:'booking'+i,created_at:`2026-11-2${i}T01:00:00Z`,title:i===1?'Research seminar':'Project presentation',status:'pending',rooms:{name:i===1?'Room 311':'Computer Lab 2'},profiles:{full_name:i===1?'Marco Reyes':'Anna Lim'},time_range:range}}))
    if (endpoint === 'decide_booking') { decision = route.request().postDataJSON(); data = null }
    if (endpoint === 'bookings') data = new URL(route.request().url()).search.includes('provisional') ? [] : [{id:'class1',title:'Introduction to Computing',rooms:{name:'Room 311'},status:'confirmed',time_range:range}]
    if (endpoint === 'unread_notifications') data = 0
    return route.fulfill({json:data})
  })
  const main = page.getByRole('main')
  await mkdir('artifacts/staff-redesign',{recursive:true})
  const widthCheck = async () => assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow')
  for (role of ['admin','dept_head']) {
    for (const width of [320,390,430,768,1440]) {
      await page.setViewportSize({width,height:960})
      await page.goto(base)
      await main.getByRole('heading',{name:role==='admin'?'Accounts & access':'Department overview',exact:true}).waitFor()
      await main.getByText(role==='admin'?'Assign access to waiting staff':'Research seminar',{exact:role==='admin'}).waitFor()
      await widthCheck()
      if ([390,1440].includes(width)) await page.screenshot({path:`artifacts/staff-redesign/${role}-${width}.png`,fullPage:width===1440})
    }
    if (role === 'admin') {
      await main.getByRole('link',{name:'Add user',exact:true}).click()
      await main.getByLabel('School email',{exact:false}).waitFor()
      await main.getByRole('button',{name:'Cancel',exact:true}).click()
      await main.getByRole('button',{name:'Edit Marco Reyes',exact:true}).click()
      await main.getByRole('checkbox',{name:'Faculty',exact:true}).check()
      await main.getByRole('button',{name:'Cancel',exact:true}).click()
      await main.getByRole('button',{name:'Awaiting role',exact:true}).click()
      assert.equal(await main.locator('.user-directory-row').count(),1)
      await page.screenshot({path:'artifacts/staff-redesign/users.png',fullPage:true})
    } else {
      await main.getByRole('link',{name:'Review approvals',exact:true}).click()
      await main.getByRole('button',{name:'Approve',exact:true}).first().click()
      assert.deepEqual(decision,{p_booking:'booking1',p_approve:true,p_note:null})
      await page.goto(base+'/schedule')
      await main.getByText('Introduction to Computing',{exact:true}).waitFor()
      await widthCheck()
    }
  }
  role = 'registrar'
  for (const width of [320,390,430,1440]) {
    await page.setViewportSize({width,height:960})
    await page.goto(base+'/departments')
    await main.getByLabel('Department head',{exact:true}).waitFor()
    await widthCheck()
  }
  assert.deepEqual(errors,[])
  console.log('PASS admin and head layouts, add user entry, role editing/filter, approval decision, schedule and department assignments')
} finally {
  await browser.close()
}
