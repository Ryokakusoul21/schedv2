const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
import assert from 'node:assert/strict'
import { mkdir,readFile } from 'node:fs/promises'
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome',headless:true})
try{
const page=await browser.newPage();page.setDefaultTimeout(12000);let mode='normal',pending=0,maxPending=0,attempt=0,roomFetches=0;const errors=[];page.on('pageerror',e=>errors.push(e.message))
const B={id:'b1',code:'MAIN',name:'Main Building',location:'Campus',purpose:'academic',status:'operational',opens_at:'07:00:00',closes_at:'19:00:00',photo_path:null,active:true}
const rooms=Array.from({length:9},(_,i)=>({id:`r${i}`,code:`MAIN-${i+101}`,short_code:`CODE${i}`,name:`Room ${i+101}`,building_id:'b1',floor_id:i<4?'f1':'f2',floor:i<4?1:2,capacity:30,equipment:[],accessible:true,owner_department_id:null,designation:'shared',status:i===0?'maintenance':'available',under_maintenance:i===0,active:true,room_type:'classroom',reference_photo_path:null}))
await page.route(/\/src\/lib\/auth\.tsx(\?.*)?$/,r=>r.fulfill({contentType:'application/javascript',body:`export const AuthProvider=({children})=>children;export const useAuth=()=>({profile:{id:'fixture',roles:['registrar'],active:true},loading:false,signedIn:true,has:r=>r==='registrar',profileError:null});`}))
await page.addInitScript(()=>{
new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(n=>{if(n instanceof HTMLIFrameElement)n.contentWindow.print=()=>{window.__sheet={text:n.contentDocument.body.textContent,count:n.contentDocument.images.length,styles:n.contentDocument.head.textContent}}}))).observe(document,{childList:true,subtree:true})
})
await page.route('**/rest/v1/**',async r=>{
 const u=new URL(r.request().url()),n=u.pathname.split('/').pop();let data=[]
 if(n==='buildings')data=[B]
 if(n==='rooms'){
  if(u.searchParams.has('building_id')&&u.searchParams.get('select').includes('short_code')){
   assert.equal(u.searchParams.get('building_id'),'eq.b1');assert.equal(u.searchParams.get('active'),'eq.true')
   if(mode==='fetch-error')return r.fulfill({status:500,json:{message:'Rooms unavailable'}})
   roomFetches++;const offset=Number(u.searchParams.get('offset')||0),all=mode==='empty'?[]:rooms;const batch=all.slice(offset,offset+3);return r.fulfill({json:batch,headers:{'content-range':`${offset}-${offset+batch.length-1}/${all.length}`,'access-control-allow-origin':'*','access-control-expose-headers':'content-range'}})
  }else data=rooms
 }
 if(n==='floors')data=[{id:'f1',building_id:'b1',level:1,name:'Ground Floor'},{id:'f2',building_id:'b1',level:2,name:'Second Floor'}]
 if(n==='unread_notifications')data=0
 if(n==='room_qr_link'){
  const {p_room}=r.request().postDataJSON();assert(rooms.some(x=>x.id===p_room));pending++;maxPending=Math.max(maxPending,pending);attempt++
  await new Promise(resolve=>setTimeout(resolve,150))
  pending--
  if(mode==='partial'&&p_room==='r2')return r.fulfill({status:500,json:{message:'Room QR unavailable'}})
  data=`/r/${rooms.find(x=>x.id===p_room).code}?t=${'a'.repeat(64)}`
 }
 return r.fulfill({json:data})
})
await page.route('**/auth/v1/**',r=>r.fulfill({json:{}}))
await mkdir('artifacts/bulk-room-qr',{recursive:true})
await page.setViewportSize({width:1440,height:1000});await page.goto('http://127.0.0.1:5173/buildings/b1');await page.getByLabel('Export rooms').waitFor()
// A restrictive page search must not reduce the building-level QR sheet.
await page.getByRole('searchbox',{name:'Search rooms'}).fill('101')
const open=async()=>{await page.getByLabel('Export rooms').click();await page.getByText('Room QR codes',{exact:true}).click();await page.getByRole('dialog',{name:/Export room QR codes/}).waitFor()}
const generate=async()=>{await page.getByRole('button',{name:/Generate QR sheet|Generate again/}).click()}
await open();assert.equal(await page.getByRole('button',{name:'Download QR sheet',exact:true}).isDisabled(),true);await generate();await page.getByRole('progressbar',{name:'QR preparation progress'}).waitFor();await page.getByText('9 of 9 room codes prepared.',{exact:false}).waitFor();assert(maxPending<=4);assert.equal(attempt,9);assert.equal(roomFetches,3)
assert.equal(await page.getByRole('dialog').locator('img').count(),9)
const download=page.waitForEvent('download');await page.getByRole('button',{name:'Download QR sheet',exact:true}).click();const file=await download;assert.equal(file.suggestedFilename(),'MAIN-room-qr-codes.html');const html=await readFile(await file.path(),'utf8');assert(html.startsWith('<!doctype html>'));assert(!html.includes('<script'));assert(!html.includes('<link'))
const exported=await browser.newPage();await exported.setContent(html);await exported.evaluate(()=>Promise.all(Array.from(document.images,img=>img.decode())));assert.equal(await exported.locator('article.label').count(),9);assert((await exported.textContent('body')).includes('CODE8'));assert((await exported.textContent('body')).includes('Second Floor'))
const images=await exported.locator('img').evaluateAll(els=>els.map(el=>el.src));const decoded=await page.evaluate(async images=>{const {default:Q}=await import('/node_modules/qr-scanner/qr-scanner.min.js');const results=[];for(const image of images)results.push((await Q.scanImage(image,{returnDetailedScanResult:true})).data);return results},images);assert.equal(new Set(decoded).size,9);rooms.forEach(r=>assert(decoded.includes(`http://127.0.0.1:5173/r/${r.code}?t=${'a'.repeat(64)}`)))
await exported.emulateMedia({media:'print'});await exported.pdf({path:'artifacts/bulk-room-qr/test-sheet.pdf',preferCSSPageSize:true,printBackground:true});await exported.close()
await page.getByRole('button',{name:'Print / Save PDF',exact:true}).click();await page.waitForFunction(()=>window.__sheet?.count===9);const printed=await page.evaluate(()=>window.__sheet);assert(printed.text.includes('Main Building')&&printed.text.includes('Ground Floor'));assert(!printed.text.includes('Generate QR sheet'));assert(printed.styles.includes('A4'));assert.equal(await page.getByRole('button',{name:'Print / Save PDF',exact:true}).evaluate(el=>el===document.activeElement),true)
for(const width of [320,390,430,768,1440]){await page.setViewportSize({width,height:1000});assert.equal(await page.getByRole('dialog').evaluate(el=>el.scrollWidth>el.clientWidth),false);await page.screenshot({path:`artifacts/bulk-room-qr/${width}.png`,fullPage:true,animations:'disabled'})}
console.log('PASS paginated building scope, page-filter independence, 9 labels, concurrency <=4, all QR images decoded, standalone HTML download, A4 PDF rendering, isolated print, focus, and responsive preview')
await page.keyboard.press('Escape');mode='partial';await open();await generate();await page.getByText('The sheet is incomplete.',{exact:false}).waitFor();assert.equal(await page.getByRole('button',{name:'Download QR sheet',exact:true}).isDisabled(),true);assert.equal(await page.getByRole('button',{name:'Print / Save PDF',exact:true}).isDisabled(),true);assert((await page.getByRole('alert').textContent()).includes('MAIN-103'))
mode='normal';await generate();await page.getByText('9 of 9 room codes prepared.',{exact:false}).waitFor();assert.equal(await page.getByRole('button',{name:'Download QR sheet',exact:true}).isEnabled(),true);await page.keyboard.press('Escape')
mode='empty';await open();await generate();await page.getByText('No active rooms in this building.',{exact:false}).waitFor();assert.equal(await page.getByRole('button',{name:'Download QR sheet',exact:true}).isDisabled(),true);await page.keyboard.press('Escape')
mode='fetch-error';await open();await generate();await page.getByText('Rooms unavailable',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Download QR sheet',exact:true}).isDisabled(),true);await page.keyboard.press('Escape')
mode='normal';await open();await generate();await page.keyboard.press('Escape');await page.waitForLoadState('networkidle');await open();assert.equal(await page.getByRole('dialog').locator('img').count(),0)
assert.deepEqual(errors,[]);console.log('PASS partial failure blocks exports, retry completes, empty/API error states, close during generation discards results, no runtime errors. Browser fixtures; no live service writes or hardware tests.')
}finally{await browser.close()}
