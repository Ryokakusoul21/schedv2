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
 if(n==='floors')data=[{id:'f1',building_id:'b1',level:1,name:'Ground Floor'},{id:'f2',building_id:'b1',level:2,name:'Second Floor'},{id:'f3',building_id:'b2',level:1,name:'Ground Floor'},{id:'f4',building_id:'b2',level:2,name:'Second Floor'}]
 if(n==='rooms')data=[25,30,15,50,50,50,50,50,55].map((capacity,i)=>({...R,id:'r'+(i+1),capacity,building_id:i<3?'b1':'b2',code:(i<3?'ANNE':'MAIN')+'-'+(101+i)}))
 if(n==='room_status_now')data=[{room_id:'r1',name:'IT Lab 1',building:'Annex',capacity:30,status:'occupied'}]
 if(n==='room_utilization')data=[{room_id:'r1',pct:35}]
 if(n==='unread_notifications')data=0
 if(n==='room_qr_link'){if(mode==='qr-race'&&!stalledOnce){stalledOnce=true;stalledQr=r;return;}if(mode==='qr-error')return r.fulfill({status:500,json:{message:'QR unavailable'}});data='/r/ANNE-311?t='+(revoked?'b'.repeat(64):'a'.repeat(64))}
 if(n==='revoke_room_qr'){revoked=true;data=null}
 return r.fulfill({json:data})
})
await page.route('**/auth/v1/**',r=>r.fulfill({json:{}}))
await mkdir('artifacts/buildings-refined',{recursive:true})
const visit=async(path='/buildings')=>{await page.goto('http://localhost:5173'+path);if(mode!=='loading')await page.waitForLoadState('networkidle')}
const noOverflow=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)

await visit();
await page.getByRole('button',{name:'Cards',exact:true}).click();
for(const width of [320,390,430,768,1024,1280,1440,1920]){
 await page.setViewportSize({width,height:1080});await noOverflow();
 const heading=await page.locator('.directory-heading').boundingBox(), summary=await page.locator('.directory-overview').boundingBox();assert(summary.y-heading.y-heading.height>=15,'separate heading and overview with a deliberate gap');
 assert.deepEqual(await page.locator('.directory-summary dd').allTextContents(),['2','4','9','375']);
 const annex=page.getByRole('article',{name:'Annex building',exact:true});
 assert.deepEqual(await annex.locator('.directory-counts dd').allTextContents(),['2','3','70 seats']);
 const main=page.getByRole('article',{name:'Main Building building',exact:true});
 assert.deepEqual(await main.locator('.directory-counts dd').allTextContents(),['2','6','305 seats']);
 const heights=await page.locator('.directory-toolbar input,.directory-toolbar select,.directory-toolbar summary,.directory-sort select').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().height));assert(heights.every(h=>h===44),'consistent control heights');
 await annex.getByLabel('Actions for Annex').click();await page.getByRole('button',{name:'Edit building',exact:true}).filter({visible:true}).click();await page.getByRole('dialog',{name:'Edit Annex'}).waitFor();await page.keyboard.press('Escape');
 await page.getByRole('heading',{name:'Buildings',exact:true}).click();
 await page.screenshot({path:'artifacts/buildings-refined/cards-'+width+'.png',fullPage:true,animations:'disabled'});
 console.log('PASS cards, sample totals, metrics, control alignment, and editing '+width+'px');
}
await page.getByLabel('Sort buildings').selectOption('seats');assert.equal(await page.locator('.directory-card').first().getByRole('link',{name:'Main Building',exact:true}).count(),1);
await page.getByLabel('Filter by purpose').selectOption('academic');assert.equal(await page.locator('.directory-card').count(),2);
await page.getByLabel('Search buildings').fill('MAIN-104');assert.equal(await page.locator('.directory-card').count(),1);await page.getByRole('button',{name:'Clear filters',exact:true}).click();
await page.getByRole('article',{name:'Annex building',exact:true}).getByRole('link',{name:'View floors & rooms in Annex',exact:true}).click();await page.waitForURL('**/buildings/b1');console.log('PASS sorting, purpose filter, room search/reset, direct building navigation');
await visit();await page.setViewportSize({width:320,height:1080});mode='long';await visit();await noOverflow();await page.screenshot({path:'artifacts/buildings-refined/long-name.png',fullPage:true,animations:'disabled'});
assert.equal(await page.getByRole('article').count(),1);console.log('PASS long card content at 320px');
mode='normal';buildings[0].location='';await visit();const annex=page.getByRole('article',{name:'Annex building',exact:true});await annex.getByRole('button',{name:'Add location for Annex'}).click();await page.getByRole('dialog',{name:'Edit Annex'}).waitFor();await page.keyboard.press('Escape');
await page.emulateMedia({media:'print'});assert.equal(await page.locator('.directory-toolbar').isVisible(),false);await page.emulateMedia({media:'screen'});
assert.deepEqual(errors,[]);console.log('PASS missing location editing, card print controls, and no runtime errors; isolated fixtures only');
}finally{await browser.close()}
