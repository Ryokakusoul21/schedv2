// Run against npm run dev. Use PLAYWRIGHT_MODULE for an external Playwright installation.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
import assert from 'node:assert/strict'
import { mkdir,readFile } from 'node:fs/promises'
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome',headless:true})
try{
const page=await browser.newPage();page.setDefaultTimeout(12000);let mode='normal',revoked=false,stalledQr=null,stalledOnce=false;const errors=[];page.on('pageerror',e=>errors.push(e.message))
const B=(id,code,name,extra={})=>({id,code,name,location:'Main campus',purpose:'academic',status:'operational',opens_at:'07:00:00',closes_at:'19:00:00',photo_path:null,active:true,...extra})
const buildings=[B('b1','ANNE','Annex'),B('b2','MAIN','Main Building')]
const R={id:'r1',code:'ANNE-311',short_code:'ABCDE',name:'IT Lab 1',building_id:'b1',floor_id:'f1',floor:1,capacity:30,equipment:[],accessible:true,owner_department_id:null,designation:'shared',status:'available',under_maintenance:false,active:true,room_type:'computer_lab',reference_photo_path:null}
await page.route(/\/src\/lib\/auth\.tsx(\?.*)?$/,r=>r.fulfill({contentType:'application/javascript',body:`export const AuthProvider=({children})=>children;export const useAuth=()=>({profile:{id:'fixture',full_name:'Prof. Reyes',department_id:'d1',roles:['registrar'],active:true},loading:false,signedIn:true,has:r=>r==='registrar',profileError:null});`}))
await page.addInitScript(()=>{
 window.print=()=>{window.__printedDirectory=true}
 new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(n=>{if(n instanceof HTMLIFrameElement){n.contentWindow.print=()=>{window.__printedSign={text:n.contentDocument.body.textContent,images:n.contentDocument.images.length,src:n.contentDocument.images[0]?.src};};}}))).observe(document,{childList:true,subtree:true})
})
await page.route('**/rest/v1/**',async r=>{
 const u=new URL(r.request().url()),n=u.pathname.split('/').pop();let data=[]
 if(n==='buildings'){
  if(mode==='loading')await new Promise(r=>setTimeout(r,2000))
  if(mode==='error')return r.fulfill({status:500,json:{message:'Directory unavailable'}})
  data=mode==='empty'?[]:mode==='long'?[B('b1','SCI','Science, Technology and Engineering Academic Building With A Long Name',{location:'North campus, beside the engineering laboratories and student services'})]:buildings
 }
 if(n==='floors')data=[{id:'f1',building_id:'b1',level:1,name:'Ground Floor'}]
 if(n==='rooms')data=u.searchParams.get('select')==='short_code'?{short_code:revoked?'FGHIJ':'ABCDE'}:[R]
 if(n==='room_status_now')data=[{room_id:'r1',name:'IT Lab 1',building:'Annex',capacity:30,status:'occupied'}]
 if(n==='room_utilization')data=[{room_id:'r1',pct:35}]
 if(n==='unread_notifications')data=0
 if(n==='room_qr_link'){if(mode==='qr-race'&&!stalledOnce){stalledOnce=true;stalledQr=r;return;}if(mode==='qr-error')return r.fulfill({status:500,json:{message:'QR unavailable'}});data='/r/ANNE-311?t='+(revoked?'b'.repeat(64):'a'.repeat(64))}
 if(n==='revoke_room_qr'){revoked=true;data=null}
 return r.fulfill({json:data})
})
await page.route('**/auth/v1/**',r=>r.fulfill({json:{}}))
await mkdir('artifacts/buildings-directory',{recursive:true})
const visit=async(path='/buildings')=>{await page.goto('http://127.0.0.1:5173'+path);if(mode!=='loading')await page.waitForLoadState('networkidle')}
const noOverflow=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
for(const width of [320,390,430,768,1024,1280,1920]){
 await page.setViewportSize({width,height:960});await visit();await page.getByRole('link',{name:'Annex',exact:true}).filter({visible:true}).waitFor();await noOverflow()
 assert.equal(await page.getByRole('button',{name:'List',exact:true}).getAttribute('aria-pressed'),'true')
 assert.equal(await page.locator('.directory-card-photo').count(),0)
 await page.screenshot({path:`artifacts/buildings-directory/${width}.png`,fullPage:true,animations:'disabled'});console.log(`PASS list layout ${width}px`)
}
await page.getByRole('searchbox',{name:'Search buildings'}).fill('IT Lab');await page.getByRole('status').filter({hasText:'1 building found'}).waitFor();assert.equal(await page.getByRole('link',{name:'Main Building',exact:true}).filter({visible:true}).count(),0)
await page.getByRole('searchbox',{name:'Search buildings'}).fill('not-a-building');await page.getByText('No buildings match',{exact:true}).waitFor();await page.getByRole('button',{name:'Clear filters',exact:true}).click();await page.getByRole('link',{name:'Annex',exact:true}).filter({visible:true}).waitFor()
await page.getByLabel('Filter by status').selectOption('closed');await page.getByText('No buildings match',{exact:true}).waitFor();await page.getByRole('button',{name:'Clear filters'}).click()
const more=page.locator('.directory-toolbar summary');await more.focus();await page.keyboard.press('Enter');await page.getByRole('button',{name:'Import rooms',exact:true}).waitFor();await page.keyboard.press('Escape');assert.equal(await more.evaluate(el=>el===document.activeElement),true)
await more.click();const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export spreadsheet'}).click();const csv=await readFile(await (await download).path(),'utf8');assert(csv.includes('Annex')&&csv.includes('Main Building'))
await more.click();await page.getByRole('button',{name:'Print or save as PDF'}).click();assert.equal(await page.evaluate(()=>window.__printedDirectory),true)
await more.click();await page.getByRole('button',{name:'Import rooms',exact:true}).click();await page.getByRole('dialog',{name:'Import rooms'}).waitFor();await page.keyboard.press('Escape')
await page.getByRole('button',{name:'Add building',exact:true}).click();await page.getByRole('dialog',{name:'Add building'}).waitFor();await page.keyboard.press('Escape')
await page.getByRole('group',{name:'View',exact:true}).getByRole('button',{name:'Cards',exact:true}).click();assert.equal(await page.locator('.directory-card').count(),2);assert.equal(await page.locator('.directory-card-photo').count(),0);await page.reload();await page.waitForLoadState('networkidle');assert.equal(await page.getByRole('button',{name:'Cards',exact:true}).getAttribute('aria-pressed'),'true')
await page.getByRole('button',{name:'List',exact:true}).click();const rowMenu=page.getByLabel('Actions for Annex').filter({visible:true});await rowMenu.click();await page.getByRole('button',{name:'Edit building',exact:true}).filter({visible:true}).click();await page.getByRole('dialog',{name:'Edit Annex'}).waitFor();await page.keyboard.press('Escape')
await page.emulateMedia({media:'print'});assert.equal(await page.locator('.directory-toolbar').isVisible(),false);assert.equal(await page.locator('.directory-table').isVisible(),true);await page.emulateMedia({media:'screen'})
console.log('PASS room search, filters/reset, keyboard disclosure, CSV export, print, import/add/edit dialogs, saved card preference, print stylesheet')
for(mode of ['empty','error','loading','long']){
 await page.setViewportSize({width:320,height:960});await visit()
 if(mode==='empty')await page.getByText('No buildings yet',{exact:true}).waitFor()
 if(mode==='error')await page.getByText('Directory unavailable',{exact:true}).waitFor()
 if(mode==='loading')await page.getByRole('status',{name:'Loading directory'}).waitFor()
 if(mode==='long')await page.getByRole('link',{name:/^Science, Technology/}).filter({visible:true}).waitFor()
 await noOverflow();console.log(`PASS ${mode} state`)
}
mode='normal';await visit('/buildings/b1');await page.getByRole('button',{name:'View / Print QR code',exact:true}).click();await page.getByRole('dialog',{name:/Room QR code/}).waitFor();await page.getByRole('img',{name:'QR code for IT Lab 1'}).waitFor();await noOverflow()
const decoded=await page.evaluate(async()=>{const {default:QrScanner}=await import('/node_modules/qr-scanner/qr-scanner.min.js');return (await QrScanner.scanImage(document.querySelector('img[alt="QR code for IT Lab 1"]').src,{returnDetailedScanResult:true})).data})
assert.equal(decoded,'http://127.0.0.1:5173/r/ANNE-311?t='+'a'.repeat(64))
await page.getByRole('button',{name:'Print room QR',exact:true}).click();await page.waitForFunction(()=>window.__printedSign);let sign=await page.evaluate(()=>window.__printedSign);assert(sign.text.includes('ANNE-311')&&sign.text.includes('ABCDE'));assert(!sign.text.includes('Revoke'));assert.equal(sign.images,1)
await page.screenshot({path:'artifacts/buildings-directory/room-qr.png',fullPage:true,animations:'disabled'})
await page.getByRole('button',{name:'Revoke and regenerate',exact:true}).click();await page.getByRole('button',{name:'Tap again to confirm',exact:true}).click();await page.getByText('FGHIJ',{exact:true}).waitFor();await page.getByRole('button',{name:'Print room QR',exact:true}).click();await page.waitForFunction(()=>window.__printedSign.text.includes('FGHIJ'));await page.keyboard.press('Escape')
mode='qr-error';await page.getByRole('button',{name:'View / Print QR code'}).click();await page.getByText('QR unavailable',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Print room QR'}).isDisabled(),true);mode='normal';await page.getByRole('button',{name:'Retry QR code'}).click();await page.getByRole('img',{name:'QR code for IT Lab 1'}).waitFor()
await page.keyboard.press('Escape');revoked=false;mode='qr-race'
await page.getByRole('button',{name:'View / Print QR code'}).click();await page.getByRole('img',{name:'QR code for IT Lab 1'}).waitFor()
assert(stalledQr,'one initial QR request is held while a newer request completes')
await page.getByRole('button',{name:'Revoke and regenerate',exact:true}).click();await page.getByRole('button',{name:'Tap again to confirm',exact:true}).click();await page.getByText('FGHIJ',{exact:true}).waitFor()
const newImage=await page.getByRole('img',{name:'QR code for IT Lab 1'}).getAttribute('src')
const oldResponse=stalledQr.request().response();await stalledQr.fulfill({json:'/r/ANNE-311?t='+'a'.repeat(64)});await (await oldResponse).finished()
await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
assert.equal(await page.getByRole('img',{name:'QR code for IT Lab 1'}).getAttribute('src'),newImage)
console.log('PASS delayed QR response cannot replace a regenerated code')
assert.deepEqual(errors,[]);console.log('PASS direct room QR, image decoding, isolated sign printing, revoke/refresh typed code, QR error/retry, no browser runtime errors. Isolated fixtures; no live writes or physical printer/camera tests.')
}finally{await browser.close()}
