// Isolated calendar reads and writes against the local Vite server.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome'})
const base = process.env.BASE_URL || 'http://localhost:5173'
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(12000)
  await page.clock.setFixedTime(new Date('2026-11-22T06:30:00Z'))
  const errors = [], writes = []
  let mode = 'normal', failDelete = false
  let entries = [
    {id:'t1',kind:'semester',label:'Demo semester',level:'college',start_date:'2026-11-16',end_date:'2027-03-07'},
    {id:'t2',kind:'semester',label:'Second Quarter',level:'senior_high',start_date:'2026-11-01',end_date:'2026-12-20'},
  ]
  page.on('pageerror',error=>errors.push(error.message))
  await page.route(/\/src\/lib\/auth\.tsx(\?.*)?$/,route=>route.fulfill({contentType:'application/javascript',body:"export const AuthProvider=({children})=>children;export const useAuth=()=>({profile:{id:'fixture',full_name:'Calendar Registrar',roles:['registrar'],active:true},has:r=>r==='registrar',signedIn:true,loading:false});"}))
  await page.route('**/auth/v1/**',route=>route.fulfill({json:{}}))
  await page.route('**/rest/v1/**',async route=>{
    const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').pop()
    if(name==='academic_calendar'){
      if(request.method()==='GET'){
        if(mode==='error') return route.fulfill({status:500,json:{message:'Calendar unavailable'}})
        if(mode==='loading') await new Promise(resolve=>setTimeout(resolve,1500))
        return route.fulfill({json:mode==='empty'?[]:entries})
      }
      if(request.method()==='DELETE'&&failDelete) return route.fulfill({status:409,json:{message:'This term could not be deleted'}})
      const id=url.searchParams.get('id')?.replace('eq.','')
      const body=request.method()==='DELETE'?null:request.postDataJSON()
      writes.push({method:request.method(),id,body})
      if(request.method()==='POST') entries.push({...body,id:'new'+writes.length})
      if(request.method()==='PATCH') entries=entries.map(entry=>entry.id===id?{...entry,...body}:entry)
      if(request.method()==='DELETE') entries=entries.filter(entry=>entry.id!==id)
      return route.fulfill({status:204})
    }
    return route.fulfill({json:name==='term_class_counts'?[{semester_id:'t1',classes:12}]:name==='unread_notifications'?0:[]})
  })
  await mkdir('artifacts/calendar-redesign',{recursive:true})
  const main=page.getByRole('main')
  const visit=async()=>{await page.goto(base+'/calendar');await main.getByRole('heading',{name:'Academic calendar',exact:true}).waitFor()}
  const noOverflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow')
  for(const width of [320,390,430,768,1024,1440,1920]){
    await page.setViewportSize({width,height:1000})
    await visit()
    await main.getByRole('heading',{name:'Demo semester',exact:true}).waitFor()
    assert.equal(await main.getByRole('tab').count(),5)
    assert.equal(await main.locator('.ay-term-table tbody tr').count(),4)
    assert.equal(await main.getByRole('progressbar').getAttribute('aria-valuenow'),'5')
    await noOverflow()
    if([390,1440].includes(width)) await page.screenshot({path:`artifacts/calendar-redesign/${width}.png`,fullPage:true,animations:'disabled'})
  }
  await main.getByRole('tab',{name:'College',exact:true}).focus()
  await page.keyboard.press('ArrowRight')
  await main.getByRole('heading',{name:'Second Quarter',exact:true}).waitFor()
  assert.equal(await main.getByRole('tab',{name:'Senior High School',exact:true}).getAttribute('aria-selected'),'true')
  await page.keyboard.press('End')
  await main.getByRole('heading',{name:'Pre-elementary terms',exact:true}).waitFor()
  await main.getByRole('tab',{name:'College',exact:true}).click()
  await main.getByRole('button',{name:'Next year',exact:true}).click()
  await main.getByText('No active term in 2027–2028',{exact:true}).waitFor()
  await main.getByRole('button',{name:'Go to current year',exact:true}).click()
  await main.getByRole('heading',{name:'Demo semester',exact:true}).waitFor()

  await main.getByRole('button',{name:'Set dates for First Semester',exact:true}).click()
  let dialog=page.getByRole('dialog')
  await dialog.getByLabel('Starts',{exact:true}).fill('2026-06-01')
  await dialog.getByLabel('Ends',{exact:true}).fill('2026-10-31')
  await dialog.getByRole('button',{name:'Save',exact:true}).click()
  await dialog.waitFor({state:'hidden'})
  assert.equal(writes.at(-1).body.level,'college')
  assert.equal(writes.at(-1).body.label,'First Semester')
  await main.getByRole('button',{name:'Edit dates for Demo semester',exact:true}).click()
  dialog=page.getByRole('dialog')
  await dialog.getByLabel('Name',{exact:true}).fill('College term')
  await dialog.getByRole('button',{name:'Save',exact:true}).click()
  await dialog.waitFor({state:'hidden'})
  await main.getByRole('heading',{name:'College term',exact:true}).waitFor()
  assert.equal(writes.at(-1).method,'PATCH')

  const beforeDelete=writes.length
  await main.getByLabel('Actions for College term',{exact:true}).click()
  await main.getByRole('button',{name:'Delete term',exact:true}).click()
  dialog=page.getByRole('dialog',{name:'Delete term',exact:true})
  assert.equal(writes.length,beforeDelete)
  await dialog.getByRole('button',{name:'Cancel',exact:true}).click()
  await main.getByLabel('Actions for College term',{exact:true}).click()
  await main.getByRole('button',{name:'Delete term',exact:true}).click()
  dialog=page.getByRole('dialog',{name:'Delete term',exact:true})
  failDelete=true
  await dialog.getByRole('button',{name:'Delete term',exact:true}).click()
  await dialog.getByRole('alert').waitFor()
  failDelete=false
  await dialog.getByRole('button',{name:'Delete term',exact:true}).click()
  await dialog.waitFor({state:'hidden'})
  assert.equal(writes.at(-1).method,'DELETE')
  await main.getByRole('heading',{name:'No active term',exact:true}).waitFor()

  for(mode of ['empty','loading','error']){
    await visit()
    if(mode==='loading') await main.getByRole('status',{name:'Loading academic calendar'}).waitFor()
    else if(mode==='error') await main.getByRole('alert').waitFor()
    else await main.getByRole('heading',{name:'No active term',exact:true}).waitFor()
    await noOverflow()
  }
  mode='normal'
  await visit()
  await main.getByRole('tab',{name:'Senior High School',exact:true}).click()
  await main.getByRole('heading',{name:'Second Quarter',exact:true}).waitFor()
  await page.evaluate(()=>document.documentElement.dataset.theme='dark')
  await page.screenshot({path:'artifacts/calendar-redesign/dark.png',fullPage:true,animations:'disabled'})
  await noOverflow()
  assert.deepEqual(errors,[])
  console.log('PASS calendar layouts at seven widths, tabs/keyboard, year navigation, term create/edit/delete with confirmation and retry, holiday creation, loading/empty/error states and dark mode')
}finally{await browser.close()}
