// Drives the actual compiled SPA + Express stack without opening a live server or contacting third parties.
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { root, harness, phones, origin, secret, order } = require('./harness.cjs');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const path = require('node:path');
const captures = process.env.TEST_SHOTS;
if(captures) fs.mkdirSync(captures,{recursive:true});
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
async function snap(page,name) {
  if (captures) await page.screenshot({path:path.join(captures,name+'.png'),animations:'disabled',timeout:3500});
}
async function createBrowser(t, h) {
  const browser = await chromium.launch({ executablePath:process.env.CHROME_PATH, headless:true,args:['--disable-dev-shm-usage','--disable-gpu'] });
  t.after(()=>browser.close());
  const errors=[];
  async function site(key, mobile = true, allowSW = false) {
    const ctx = await browser.newContext({ viewport: mobile ? {width:390,height:844} : {width:1366,height:768}, isMobile:mobile, hasTouch:mobile,
      locale:'fa-IR', timezoneId:'Asia/Tehran', serviceWorkers:allowSW ? 'allow' : 'block',reducedMotion:'reduce' });

    await ctx.route('**/*', async route => {
      const r = route.request(), u=new URL(r.url());
      if (u.pathname === '/api/state' && h.options.stateDelay) await h.options.stateDelay;
      if (h.options.disconnected) return route.abort('internetdisconnected');
      if(u.origin === 'https://gateway.zibal.ir' && u.pathname.startsWith('/start/')) {
        const tid = u.pathname.split('/').pop();const tx=h.transactions.get(tid);
        if (!tx) {errors.push('unmapped gateway');return route.abort();}
        // Emulate the bank returning the browser, not a successful response from the application.
        const back = tx.callbackUrl + '?trackId=' + tid + '&success=1&orderId='+tx.orderId;
        return route.fulfill({contentType:'text/html',body:`<a id="back" href="${back}">Return</a>`});
      }
      if (u.origin !== origin || u.pathname.startsWith('/api/map-tile/')) return route.fulfill({contentType:'image/png',body:png});
      if (u.pathname.startsWith('/api/reverse-geocode')) return route.fulfill({json:{ok:true,display_name:'چابهار، بلوار آزمایشی، ورودی دوم'}});
      try {
        const headers=await r.allHeaders();delete headers['content-length'];
        const response=await h.raw(u.pathname + u.search, { method:r.method(), headers, payload:r.postData() || undefined });
        const out=Object.fromEntries(Object.entries(response.headers).map(([k,v])=>[k,String(v)]));
        // Playwright routes are not re-entered for HTTP redirects; follow the real server Location via a fresh navigation.
        if(response.statusCode===303 && /^\/(app\/)?#\/pay\?/.test(out.location)) {
          return route.fulfill({contentType:'text/html',body:`<script>location.replace(${JSON.stringify(out.location)})</script>`});
        }
        if(response.statusCode>=400) errors.push([key,u.pathname.split('/').slice(0,3).join('/'),response.statusCode].join(':'));
        await route.fulfill({status:response.statusCode,headers:out,body:response.rawPayload});
      } catch (e) { if(!r.failure()) errors.push(String(e.message).slice(0,120));await route.abort().catch(()=>{}); }
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(5500);
    page.on('pageerror', e=>{errors.push(key+': '+e.message);});
    page.on('console',m=>{if(m.type()==='error' && /Content Security|Uncaught|TypeError|ReferenceError/i.test(m.text())) errors.push(key+': '+m.text().slice(0,110));});
    const goto=async route=>{ await page.goto(origin+'/#/'+route);await page.locator('#root > :not(.secure-loading)').first().waitFor({state:'attached'}); };
    const button = text=>page.getByRole('button',{name:text}).first();
    const login=async role=>{
      const form = page.locator('.secure-card form');
      await form.locator('input[type=tel]').fill(phones[role]);
      if (role!=='customer') await form.locator('input[type=password]').fill(h.passwords[role]);
      await form.locator('button[type=submit]').click();
      await form.locator('.otp-field').waitFor();
      await form.locator('.otp-field').fill(h.sms.get(phones[role]));
      if (role==='customer') await form.locator('input[autocomplete=name]').fill('مشتری آزمایشی');
      await form.locator('button[type=submit]').click();
      await page.locator('.secure-card').waitFor({state:'detached'});
    };
    const pay=async()=>{
      await button(/پرداخت از طریق زیبال/).click();
      await page.locator('#back').click({noWaitAfter:true});
      await page.locator('.gw-success').waitFor();
      await button('مشاهده رسید').click();
    };
    t.after(async()=>{if(errors.length)console.log('browser errors',errors.slice(0,5));});
    return { page,ctx,login,goto,button,pay };
  }
  return { browser,site,errors };
}

test('mobile: shop, guest checkout, bank return and readback; form, customer, rescue, staff, dispatch and final payment', {timeout:90000},async t=>{
  const h=harness(t);
  const {site,errors}=await createBrowser(t,h);
  const guest=await site('guest');
  let page = guest.page;
  try {
    await guest.goto('batteries');
    await guest.button('خرید فوری').waitFor();
    assert.equal(await page.locator('.battery-actions').count(),12);
    await snap(page,'shop');
    await guest.button('خرید فوری').click();
    await page.getByPlaceholder(/مثلاً: محمد/).fill('خریدار آزمایشی');
    await page.getByPlaceholder('0915 123 4567').fill(phones.second);
    await page.getByPlaceholder(/چابهار، منطقه آزاد/).fill('چابهار، بلوار آزمایشی، ورودی دوم');
    await guest.button(/ثبت سفارش و پرداخت/).click();
    await guest.button(/پرداخت از طریق زیبال/).waitFor();
    assert.equal(h.db().orders.length,1);
    await guest.pay();assert.equal(h.db().payments.length,1);
    await page.reload();await page.locator('.dcc-status-pill').waitFor();
    await snap(page,'guest-receipt');
    await guest.ctx.close();
    const m=await site('admin',false);page=m.page;
    await m.goto('admin');await m.login('admin');
    await page.locator('.admin-shell').waitFor();
    await snap(page,'management');
    await m.goto('admin/technicians');await m.button('افزودن مورد جدید').click();
    const form = page.locator('.modal .form-grid');
    await form.locator('input').first().fill('همکار آزمایشی');
    await form.locator('input').nth(1).fill(phones.tech);
    await form.locator('input[type=password]').fill(h.passwords.tech);
    await m.button('ذخیره').click();
    await page.locator('td').filter({hasText:'همکار آزمایشی'}).first().waitFor();
    assert.equal(h.db().technicians.length,1);
    const u=await site('customer');page=u.page;
    await u.goto('emergency');await page.locator('.secure-card').waitFor();await snap(page,'auth');
    await u.login('customer');
    await u.button(/داخل چابهار/).click();
    await snap(page,'choose-zone');
    await chooseCar(u);
    await u.button('مرکز شهر چابهار').click();
    await page.locator('.drive-estimate strong').filter({hasText:'۵۰۰,۰۰۰'}).waitFor();
    await page.getByPlaceholder(/کمربندی منطقه آزاد/).fill('چابهار، بلوار ملت، خیابان آزمون کنار میدان');
    await u.button('مرحله بعد').click();
    await page.locator('.summary-box').waitFor();
    await page.locator('.drive-estimate strong').filter({hasText:'۵۰۰,۰۰۰'}).waitFor();
    await snap(page, 'rescue-summary');
    await u.button(/پرداخت بیعانه اعزام/).click();
    await u.button(/پرداخت از طریق زیبال/).waitFor();
    assert.equal(h.db().requests.length,1);
    const code = h.db().requests[0].code;
    assert.equal(h.db().requests[0].deposit.amount,500000);
    assert.equal(h.drives.length,1, 'editing the street or confirming the quote must not reroute');
    await u.pay();assert.equal(h.db().requests[0].status,'assigned');
    const worker=await site('tech');page=worker.page;
    await worker.goto('tech');await worker.login('tech');
    await worker.button(/تغییر وضعیت به/).click();
    await worker.button('رسیدم به محل').click();
    await worker.button('ثبت قیمت نهایی و پایان کار').click();
    await page.locator('.modal select').first().selectOption('none');
    await page.locator('.modal select').nth(1).selectOption({index:2});
    await page.locator('.modal input[type=number]').fill('770000');
    await worker.button('ثبت نهایی قیمت و بستن پرونده').click();
    await page.locator('.modal').waitFor({state:'detached'});
    assert.equal(h.db().requests[0].status,'done');
    page=u.page;
    await u.goto('track/'+code);await page.reload();
    await page.locator('a[href*="/pay?req="]').first().click();
    await u.button(/پرداخت از طریق زیبال/).waitFor();
    await u.pay();
    assert.equal(h.db().requests[0].invoicePaid,true);
    assert.equal(h.db().payments[0].amount,270000);
    await u.goto('account');await u.button('خروج').click();await page.locator('.secure-card').waitFor();
    assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>/^chb_(customer|store|admin|tech)/.test(k))),false);
    assert.deepEqual(errors,[]);
  } catch (e) {
    if(!page.isClosed()) {
      await snap(page,'error').catch(()=>{});
      console.error('Route:',page.url().split('#')[1]?.split('?')[0],'errors:',errors.slice(-4));
      console.error('Buttons:',await page.locator('button:visible').allTextContents().then(x=>x.slice(-12).map(v=>v.slice(0,32))).catch(()=>{}));
    }
    throw e;
  }
});

async function chooseCar(user) {
  const p = user.page;
  await p.locator('[role=radiogroup] button').first().click();
  for (const name of ['پژو','پارس']) await p.getByRole('button',{name,exact:true}).click();
  await user.button('مرحله بعد').click();
  await p.locator('.real-leaflet-canvas').waitFor();
}
function estimate(p, zone, amount) {
  return p.locator(`.drive-estimate[data-zone=${zone}] strong`).filter({hasText:amount}).waitFor();
}

test('rescue: GPS, manual disagreement, moved pin, delayed results, retry, reload, border quote and payment', {timeout:70000}, async t=>{
  const h = harness(t);
  const {site,errors} = await createBrowser(t,h);
  const u = await site('route');
  const p = u.page;
  const edited = 'چابهار، بلوار ملت، روبروی ورودی ساختمان';
  try {
    await u.ctx.grantPermissions(['geolocation'],{origin});
    await u.ctx.setGeolocation({latitude:25.2919,longitude:60.643,accuracy:8});
    let release;
    const waitForEdit = new Promise(resolve => {release = resolve;});
    await p.route('**/api/reverse-geocode?*',async route=>{
      await waitForEdit;
      await route.fulfill({json:{ok:true,display_name:'چابهار، نشانی قدیمی'}});
    });
    await u.goto('emergency');await u.login('customer');
    await u.button('بیرون شهر').click();await chooseCar(u);
    h.options.driveSeconds=600;
    await p.locator('.rmap-gps-trigger').click();await p.locator('.rmap-allow-btn').click();
    await p.locator('.rmap-resolving').waitFor();
    await p.getByPlaceholder(/کمربندی منطقه آزاد/).fill(edited);release();
    await p.locator('.rmap-resolving').waitFor({state:'detached'});
    assert.equal(await p.locator('.rmap-confirm-textarea').inputValue(),edited);
    await estimate(p,'city','۶۵۰,۰۰۰');
    await p.locator('.drive-estimate .route-info').filter({hasText:'۱۰ دقیقه'}).waitFor();
    await p.locator('.rmap-approve-btn').click();
    assert.equal(await p.locator('.wiz-card .summary-box').count(),0,'conflict must be acknowledged');
    await p.locator('.zone-conflict').scrollIntoViewIfNeeded();await snap(p,'gps-conflict');
    await u.button(/تأیید محدوده نقشه: داخل چابهار/).click();
    await p.locator('.rmap-approve-btn').click();await p.locator('.summary-box').filter({hasText:edited}).waitFor();
    await estimate(p,'city','۶۵۰,۰۰۰');
    await u.button('مرحله قبل').click();
    h.options.drive=()=>Response.json({code:'NoRoute'});
    await u.button('اسکله شهید بهشتی').click();
    await u.button('بررسی دوباره مسیر').waitFor();assert.equal(await p.getByText('بدون بیعانه').count(),0);
    delete h.options.drive;h.options.driveSeconds=1320;
    await u.button('بررسی دوباره مسیر').click();await estimate(p,'city','۱,۰۰۰,۰۰۰');
    await u.button('حذف پین نقشه').click();
    assert.equal(await p.locator('.rmap-coord-readout,.drive-estimate strong').count(),0);
    assert.equal(await p.getByPlaceholder(/کمربندی منطقه آزاد/).inputValue(),'');
    // Hold the old city response until after a new selection outside the city.
    let resume;
    const hold = new Promise(resolve=>{resume=resolve;});
    h.options.drive=async ()=>{
      await hold;
      return Response.json({code:'Ok',routes:[{duration:900,distance:4100}],waypoints:[{distance:8},{distance:9}]});
    };
    const oldRoute = p.waitForResponse(r=>r.url().endsWith('/api/rescue-quote') && r.request().postDataJSON().location.lat===25.3235);
    const start = p.waitForRequest(r=>r.url().endsWith('/api/rescue-quote') && r.postDataJSON().location.lat===25.3235);
    await u.button('منطقه آزاد و کمربندی').click();await start;
    await u.button('جاده و مرز ریمدان').click();await estimate(p,'rimdan','۷,۰۰۰,۰۰۰');
    resume();await oldRoute;await u.button(/تأیید محدوده نقشه: مرز ریمدان/).click();
    await p.locator('.rmap-approve-btn').click();await p.locator('.summary-box').filter({hasText:'پایانه مرزی ریمدان'}).waitFor();
    await estimate(p,'rimdan','۷,۰۰۰,۰۰۰');
    await p.reload();await estimate(p,'rimdan','۷,۰۰۰,۰۰۰');
    await p.locator('.drive-estimate').scrollIntoViewIfNeeded();await snap(p,'border-summary');
    await u.button(/پرداخت بیعانه اعزام/).click();await u.button(/پرداخت از طریق زیبال.*۷,۰۰۰,۰۰۰/).waitFor();
    assert.equal(h.db().requests[0].deposit.zone,'rimdan');
    assert.equal(h.db().requests[0].location.lat,25.4125);
    assert.equal(await p.evaluate(()=>Object.keys(sessionStorage).some(k=>/^chb_(prefill_loc|em_draft)/.test(k))),false);
    await u.pay();assert.equal(h.db().payments[0].amount,7000000);
    assert.equal([...h.transactions.values()][0].amount,70000000);
    assert.deepEqual(errors,[]);
  } catch (e) { await snap(p,'error-route').catch(()=>{});throw e; }
});

test('rescue: Areas guest pin survives authentication, written city address waits, admin confirms minutes, customer sees payable amount', {timeout:60000},async t=>{
  const h=harness(t);
  const {site,errors}=await createBrowser(t,h);
  const u=await site('area');let p=u.page;
  try {
    await u.goto('areas');await u.button('تیس و کنارک').click();await p.locator('.rmap-approve-btn').click();
    await u.login('customer');await p.locator('.zone-choice.selected').filter({hasText:'بیرون شهر'}).waitFor();
    await chooseCar(u);await estimate(p,'outside','۷,۰۰۰,۰۰۰');
    assert.match(await p.locator('.rmap-coord-readout').textContent(),/25\.36040, 60\.40010/);
    await u.button('مرحله بعد').click();await p.locator('.summary-box').filter({hasText:'تیس به کنارک'}).waitFor();
    await estimate(p,'outside','۷,۰۰۰,۰۰۰');await u.button('مرحله قبل').click();
    await u.button('حذف پین نقشه').click();await u.button('داخل چابهار').click();
    await p.getByPlaceholder(/کمربندی منطقه آزاد/).fill('چابهار، بلوار ملت، ایستگاه تاکسی');
    await u.button('مرحله بعد').click();await u.button('ثبت برای بررسی مسیر').click();
    await p.getByText('در انتظار بررسی مسیر',{exact:true}).waitFor();
    const job=h.db().requests[0];
    assert.equal(job.location.lat,null);assert.equal(job.deposit.amount,null);assert.equal(h.drives.length,0);
    assert.equal(await p.locator('a[href*="/pay?req="]').count(),0);
    await u.goto('pay?kind=deposit&req='+job.code);await p.getByRole('heading',{name:'در انتظار بررسی مسیر'}).waitFor();
    assert.equal(await u.button(/پرداخت از طریق زیبال/).count(),0);assert.equal(h.transactions.size,0);
    const m=await site('dispatch',false);p=m.page;
    await m.goto('admin');await m.login('admin');await m.goto('admin/dispatch?open='+job.id);
    const field=p.getByPlaceholder('زمان مسیر به دقیقه');await field.fill('۱۵');
    await snap(p,'confirm-time');await m.button(/ثبت بیعانه.*۸۵۰,۰۰۰/).click();
    await field.waitFor({state:'detached'});assert.equal(h.db().requests[0].deposit.minutes,15);
    p=u.page;await u.goto('track/'+job.code);await p.reload();
    await p.locator('.deposit-note').filter({hasText:'۸۵۰,۰۰۰'}).filter({hasText:'۱۵ دقیقه'}).waitFor();
    await snap(p,'approved-time');await p.locator('.deposit-card a').click();
    await u.button(/پرداخت از طریق زیبال.*۸۵۰,۰۰۰/).waitFor();await u.pay();
    assert.equal(h.db().payments[0].amount,850000);assert.deepEqual(errors,[]);
  } catch(e) {await snap(p,'error-area').catch(()=>{});throw e;}
});

test('rescue: map tap alone selects the zone; an expired quote requires a second confirmation of the new price', {timeout:40000},async t=>{
  const h = harness(t);
  const {site,errors} = await createBrowser(t,h);
  const u = await site('expires');
  const p = u.page;
  try {
    await u.goto('emergency');await u.login('customer');await chooseCar(u);
    h.options.driveSeconds=12*60+25;
    await p.locator('.real-leaflet-canvas').click({position:{x:130,y:180}});
    await estimate(p,'city','۷۳۰,۰۰۰');
    await p.locator('.rmap-approve-btn').click();await p.locator('.summary-box').waitFor();
    await estimate(p,'city','۷۳۰,۰۰۰');
    h.advance(11*60*1000);h.options.driveSeconds=900;
    await u.button(/پرداخت بیعانه اعزام/).click();await estimate(p,'city','۸۵۰,۰۰۰');
    assert.equal(h.db().requests.length,0);assert.equal(h.transactions.size,0);
    assert.deepEqual(errors.splice(0),['expires:/api/customer-record:409']);
    await u.button(/پرداخت بیعانه اعزام/).click();await u.button(/پرداخت از طریق زیبال.*۸۵۰,۰۰۰/).waitFor();
    assert.equal(h.db().requests.length,1);assert.equal(h.db().requests[0].deposit.minutes,15);
    assert.equal(h.drives.length,2);assert.deepEqual(errors,[]);
  } catch(e) {await snap(p,'error-expiry').catch(()=>{});throw e;}
});

test('rescue: administrator can move the shop on the map and the next quote uses that origin', {timeout:40000},async t=>{
  const h=harness(t);
  const {site,errors}=await createBrowser(t,h);
  const m=await site('origin',false);const p=m.page;
  try {
    await m.goto('admin');await m.login('admin');await m.goto('admin/settings');
    const address='چابهار، کمربندی، بریدگی دوم، ورودی آزمایشی';
    await p.getByLabel('آدرس دفتر / فروشگاه').fill(address);
    await m.button('تعیین جای مغازه روی نقشه').click();
    await p.locator('.real-leaflet-canvas').click({position:{x:140,y:180}});
    const [lat,lng]=(await p.locator('.rmap-coord-readout').textContent()).split(',').map(Number);
    assert.notEqual(lng,h.db().settings.shopLocation.lng);
    await snap(p,'select-shop');await m.button('تأیید جای مغازه').click();await m.button('ذخیره تنظیمات').click();
    await p.getByText(/تنظیمات روی سرور ذخیره شد/).waitFor();
    assert.deepEqual(h.db().settings.shopLocation,{lat,lng});assert.equal(h.db().settings.address,address);
    const member=await h.client();await member.login();
    await member.quote({location:{lat:25.2919,lng:60.643}});
    assert.ok(h.drives[0].pathname.includes(`/driving/${lng.toFixed(5)},${lat.toFixed(5)};`));
    assert.deepEqual(errors,[]);
  } catch(e) { await snap(p,'error-shop').catch(()=>{});throw e; }
});

test('authenticated cart, stock, account receipt, staff dispatch and chat, review publication and customer isolation', {timeout:90000},async t=>{
  const h=harness(t);
  const {site,errors}=await createBrowser(t,h);
  const c=await site('member');
  let p=c.page;
  try {
    await c.goto('account');await c.login('customer');
    await c.goto('batteries');
    await p.locator('.battery-card').last().waitFor();
    const visible=await p.locator('.battery-card .new-price-brand').allTextContents();
    const expected=h.db().batteries.sort((a,b)=>a.capacity-b.capacity).map(b=>b.price);
    const nums = text => Number(text.replace(/[۰-۹]/g,n=>String(n.charCodeAt(0)&15)).replace(/\D/g,''));
    assert.deepEqual(visible.map(nums),expected);
    assert.equal(await p.locator('.battery-card s, .battery-card del').count(),0);
    await c.button(/سنگین، تریلی/).click();assert.equal(await p.locator('.battery-card').count(),1);
    assert.equal(nums(await p.locator('.new-price-brand').innerText()),26300000);
    await c.button('همه باتری‌ها').click();
    const cards=p.locator('.battery-card');
    await cards.first().getByRole('button',{name:'+ صندوق باتری'}).click();
    await cards.first().getByRole('button',{name:'افزایش'}).click();
    await cards.last().getByRole('button',{name:'+ صندوق باتری'}).click();
    await p.reload();await p.locator('.cart-header-btn').click();
    await c.button('ادامه و تکمیل آدرس ارسال').click();
    await p.getByPlaceholder(/چابهار، منطقه آزاد/).fill('چابهار، بلوار آزمایشی، ورودی دوم');
    await c.button('ثبت نهایی و انتقال به درگاه زیبال').click();
    await c.button(/پرداخت از طریق زیبال/).waitFor();
    assert.equal(h.db().orders[0].price,37000000);
    await c.pay();assert.equal(h.db().payments[0].amount,37000000);
    await c.goto('account');await c.button(/پرداخت‌ها/).click();await p.getByRole('link',{name:'مشاهده رسید'}).click();
    await p.locator('.dcc-status-pill').waitFor();
    await c.goto('reviews');await p.locator('.page textarea').first().fill('از نحوه پاسخگویی و توضیحات کامل شما متشکرم');
    await p.locator('.terms-check-row input').check();
    await c.button('ثبت دیدگاه جهت تایید').click();
    await p.getByText(/سپاسگزاریم! دیدگاه/).waitFor();
    assert.equal(h.db().reviews[0].approved,false);
    await c.goto('contact');await p.locator('.page textarea').first().fill('پیام آزمایشی جهت بررسی تماس');
    await c.button('ارسال پیام').click();await p.getByText(/با تأیید سرور ثبت شد/).first().waitFor();
    assert.equal(h.db().messages.length,1);
    const m=await site('manager',false);p=m.page;
    await m.goto('admin');await m.login('admin');
    await m.goto('admin/reviews');await m.button('تأیید').click();
    await p.getByRole('heading',{name:'در انتظار تأیید'}).waitFor({state:'detached'});
    assert.equal(h.db().reviews[0].approved,true);
    await m.goto('admin/pricing');await p.locator('.stock-line select').first().selectOption('low');
    await p.getByText(/موجودی به‌روز شد/).waitFor();assert.equal(h.db().batteries[0].stock,'low');
    assert.equal(await p.locator('.stock-line').count(),12);
    await m.goto('admin/settings');await m.button('ذخیره تنظیمات').click();
    await p.getByText(/تنظیمات روی سرور ذخیره شد/).waitFor();
    await m.goto('admin/payments');await p.getByRole('combobox',{name:'مسئول تحویل'}).waitFor();
    // Set up one new rescue via the same authenticated JSON protocol, not a disk edit.
    h.advance(61000);
    const member=await h.client();await member.login();
    const r=await member.request();
    await m.goto('admin/dispatch?open='+r.id);await p.reload();
    await p.getByPlaceholder(/یادداشت داخلی/).fill('پیام داخلی محرمانه');
    await p.locator('.modal').getByRole('button',{name:'افزودن',exact:true}).click();
    await p.getByText('پیام داخلی محرمانه',{exact:true}).waitFor();
    assert.equal(h.db().requests[0].internalNotes.length,1);
    const owner=await site('owner',false);p=owner.page;
    await owner.goto('owner');await owner.login('owner');
    await p.locator('.owner-shell').waitFor();
    assert.equal(await p.getByText('پیام داخلی محرمانه').count(),0);
    const message=p.getByPlaceholder('پیام به مشتری…').first();
    await message.pressSequentially('در صف اعزام');await message.press('Enter');
    await p.locator('.mini-chat').getByText(/در صف اعزام/).waitFor();
    p=c.page;
    await c.goto('track/'+r.code);await p.reload();await c.button('گفتگو با پشتیبانی').click();
    await p.locator('.chat-body').getByText(/در صف اعزام/).waitFor();
    const reply=p.locator('.chat-input input');await reply.fill('خیلی ممنون');await reply.press('Enter');
    await p.locator('.chat-body').getByText(/خیلی ممنون/).waitFor();
    assert.deepEqual(h.db().requests[0].chat.map(x=>x.from),['agent','customer']);
    const stranger=await site('stranger');p=stranger.page;
    await stranger.goto('track/'+r.code);await p.getByText(/با شمارهٔ ثبت‌کننده/).waitFor();
    assert.equal(await p.getByText(/در صف اعزام|پیام داخلی محرمانه/).count(),0);
    await stranger.goto('reviews');await p.getByText(/توضیحات کامل شما/).first().waitFor();
    await stranger.goto('pay?order='+h.db().orders[0].id);await p.getByRole('link',{name:'ورود با پیامک'}).waitFor();
    assert.equal(await p.locator('.dcc-status-pill').count(),0);
    assert.deepEqual(errors,[]);
  } catch (err) {
    await snap(p,'second-error').catch(()=>{});
    console.error('View',p.url().split('#')[1]?.split('?')[0], 'errors',errors.slice(-4));
    console.error('UI',await p.locator('.field-error:visible, .toast:visible, button:visible').allTextContents().then(xs=>xs.slice(-9).map(v=>v.slice(0,36))).catch(()=>{}));
    throw err;
  }
});

test('fresh navigation: public pages, receipt recovery after a session restart, pending bank inquiry and admin routes', {timeout:70000},async t=>{
  const h=harness(t);const {site,errors}=await createBrowser(t,h);
  const member=await h.client();await member.login();
  const o=await member.record('order',order());const tx=await member.pay('order',o.id,o.price);
  h.transactions.get(tx.trackId).mode='pending';h.restart();
  const u=await site('return');const p=u.page;
  await u.goto('');await p.locator('.live-pulse').waitFor();
  for (const path of ['services','offers','areas','about','gallery','terms','faq']) {
    await u.goto(path);await p.locator('.page h1').first().waitFor();
  }
  await u.goto('pay?kind=order&order='+o.id+'&result=approved');
  await p.getByRole('link',{name:'ورود با پیامک'}).click();await u.login('customer');
  await u.button('استعلام پرداخت').click();await p.getByText(/هنوز تأیید نهایی/).waitFor();
  assert.equal(h.db().payments.length,0);assert.equal(await p.locator('.gw-success').count(),0);
  h.transactions.get(tx.trackId).mode='already';await u.button('استعلام پرداخت').click();
  await p.locator('.dcc-status-pill').waitFor();assert.equal(h.transactions.size,1);assert.equal(h.db().payments.length,1);
  const admin=await site('admin-routes',false);await admin.goto('admin');await admin.login('admin');
  for (const path of ['customers','home-content','services','offers','banners','slides','gallery','areas','faq','phones']) {
    await admin.goto('admin/'+path);await admin.page.locator('.admin-panel').first().waitFor();
  }
  assert.deepEqual(errors,[]);
});

async function offlineForm(browser, errors, width) {
  const page = await browser.newPage({offline:true, viewport:{width,height:844}});
  page.on('request', req => { if (!req.url().startsWith('file:')) errors.push('external request from setup'); });
  page.on('pageerror', () => errors.push('offline script error'));
  const file = path.join(root, process.env.TEST_PACKAGE ? '' : 'scripts', 'panel-pin.html');
  const original = fs.readFileSync(file);
  if (process.env.TEST_PACKAGE) {
    const {version} = require(path.join(root, 'package.json'));
    const separate = path.join(__dirname,'..','releases',`panel-pin-v${version}.html`);
    assert.ok(original.equals(fs.readFileSync(separate)), 'separate form and bundled form must be identical');
  }
  await page.goto(pathToFileURL(file).href);
  await page.locator('form').waitFor({timeout:3000});
  // Never write even synthetic credentials to the host clipboard.
  await page.evaluate(() => Object.defineProperty(navigator,'clipboard', {
    value: { writeText(value) { window.copied = value; } }
  }));
  const copied = async id => {
    await page.click(`[data-copy=${id}]`);
    return page.evaluate(() => window.copied);
  };
  async function close() {
    await page.close();
    assert.ok(original.equals(fs.readFileSync(file)), 'generating a code must not edit the form');
  }
  return { page, close, copied };
}

test('offline one-code setup: no network or storage; both SMS logins and payment from the same code', {timeout:45000}, async t=>{
  const h = harness(t,{emptyConfig:true});
  const { browser, site, errors } = await createBrowser(t,h);
  const before = await site('unconfigured');
  await before.goto('admin');
  await before.page.locator('.login-services').waitFor();
  assert.deepEqual(await before.page.locator('.login-services strong').allTextContents(),['تنظیم نشده','تنظیم نشده']);
  await before.ctx.close();
  const pin = String(require('node:crypto').randomInt(100000)).padStart(6,'0');
  const persian = pin.replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const { page, close, copied } = await offlineForm(browser, errors, 390);
  await page.check('#withSms');
  assert.equal(await page.locator('#password-fields input:visible').count(),0);
  await snap(page,'pin-setup');
  const generate = async (first, second) => {
    await page.fill('#pin', first);
    await page.fill('#confirm', second);
    await page.click('button[type=submit]');
  };
  await page.click('#business');
  assert.equal(await page.inputValue('#phone'),'09378330096');
  await page.fill('#phone', phones.admin);
  await page.locator('form summary').first().click();
  await page.fill('#ownerPhone', phones.owner);
  await generate(pin.slice(1),pin.slice(1));
  assert.ok(await page.isVisible('#status.error'));
  await generate(persian,'1'+pin.slice(1));
  assert.ok(await page.isVisible('#status.error'));
  assert.ok(await page.isHidden('#results'));
  h.options.expectedServices = { KAVENEGAR_API_KEY:secret(), KAVENEGAR_TEMPLATE:'example-login', ZIBAL_MERCHANT:secret() };
  await page.fill('#sms',h.options.expectedServices.KAVENEGAR_API_KEY);
  await page.locator('form summary').last().click();
  await page.fill('#template',h.options.expectedServices.KAVENEGAR_TEMPLATE);
  await page.fill('#merchant',h.options.expectedServices.ZIBAL_MERCHANT);
  for (const badOrigin of ['', 'http://shop.example.test', origin+'/checkout']) {
    await page.fill('#origin',badOrigin);
    await generate(persian,pin);
    assert.ok(await page.isVisible('#status.error'));
    assert.ok(await page.isHidden('#results'));
  }
  await page.fill('#origin', origin+'/');
  await generate(persian,pin);
  await page.locator('#results').waitFor({timeout:18000});
  assert.ok(await page.evaluate(() => !localStorage.length && !sessionStorage.length && !location.search && !location.hash));
  for (const field of ['#pin','#confirm','#phone','#ownerPhone','#sms','#template','#merchant','#origin']) assert.ok(!(await page.inputValue(field)));
  assert.ok((await page.locator('#results').innerText()).includes('همان ZIP اصلی'));
  assert.equal(await copied('setting'),'EMDAD_SETUP');
  h.env.EMDAD_SETUP = await copied('setup');
  assert.ok(h.env.EMDAD_SETUP.startsWith('e1.'));
  const values = JSON.parse(Buffer.from(h.env.EMDAD_SETUP.slice(3),'base64url'));
  assert.deepEqual(Object.keys(values).sort(),['ADMIN_PASSWORD_HASH','ADMIN_PHONE','APP_ORIGIN','KAVENEGAR_API_KEY','KAVENEGAR_TEMPLATE','OWNER_PASSWORD_HASH','OWNER_PHONE','ZIBAL_MERCHANT']);
  assert.equal(await page.locator('#setup').getAttribute('type'),'password');
  await page.click('#results summary');
  for (const role of ['admin','owner']) assert.ok(await copied(role) === values[`${role.toUpperCase()}_PASSWORD_HASH`]);
  await page.click('#clear');
  assert.ok(await page.isEnabled('button[type=submit]'));
  assert.ok(await page.isHidden('#results'));
  for (const field of ['#setup','#admin','#owner']) assert.ok(!(await page.inputValue(field)));
  await close();
  h.passwords.admin = pin;
  h.passwords.owner = persian;
  h.restart();
  assert.equal((await h.raw('/panel-pin.html')).statusCode,404);
  for (const role of ['admin','owner']) {
    const client = await site('pin-'+role);
    await client.goto(role);
    await client.page.locator('.login-services').waitFor();
    assert.deepEqual(await client.page.locator('.login-services strong').allTextContents(),['کلید وارد شده','اطلاعات وارد شده']);
    await client.login(role);
    await client.page.locator('.'+role+'-shell').waitFor();
    assert.ok(h.sms.has(phones[role]));
  }
  const guest = await h.client();
  const item = await guest.record('order',order());
  const {trackId} = await guest.pay('order',item.id,item.price);
  await h.callback(trackId);
  assert.equal(h.db().orders[0].paid,true);
  assert.deepEqual(errors,[]);
});

test('offline password-only mode: three single-field staff logins, admin provisions a technician, customer still uses OTP', {timeout:55000}, async t => {
  const h = harness(t,{emptyConfig:true});
  const { browser, site, errors } = await createBrowser(t,h);
  const { page, copied, close } = await offlineForm(browser,errors,320);
  await snap(page,'setup-choice');
  assert.ok(await page.isHidden('button[type=submit]'));
  await page.check('#withSms');
  await page.fill('#phone',phones.admin);
  await page.check('#direct');
  assert.equal(await page.locator('input[type=tel]:visible').count(),0);
  assert.ok(await page.isDisabled('#phone') && !await page.inputValue('#phone'));
  await page.click('#domain');
  assert.equal(await page.inputValue('#origin'),'https://emdadbatteryiranian.ir');
  await page.fill('#origin',''); // No provider or other setting required for staff.
  for (const width of [320,390,1366]) {
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    if(captures) await page.screenshot({path:path.join(captures,`setup-password-${width}.png`),fullPage:true});
  }
  const setPassword = async (role,value,repeat=value) => {
    await page.fill('#'+role+'Secret',value);
    await page.fill('#'+role+'Repeat',repeat);
  };
  const submit = () => page.click('button[type=submit]');
  h.passwords.admin = 'مدیر'+secret();
  await setPassword('owner',h.passwords.owner);
  for (const [value,repeat] of [[secret().slice(0,6)], [h.passwords.admin,secret()], [h.passwords.owner]]) {
    await setPassword('admin',value,repeat);
    await submit();
    assert.ok(await page.isVisible('#status.error') && await page.isHidden('#results'));
  }
  await setPassword('admin',h.passwords.admin);
  await submit();
  await page.locator('#results').waitFor({timeout:18000});
  assert.ok(await page.isHidden('#legacy'));
  assert.equal(await page.locator('#setup').getAttribute('type'),'password');
  assert.ok(await page.evaluate(() => !localStorage.length && !sessionStorage.length && !location.search && !location.hash));
  for (const field of ['adminSecret','adminRepeat','ownerSecret','ownerRepeat','phone','ownerPhone']) assert.ok(!(await page.inputValue('#'+field)));
  h.env.EMDAD_SETUP = await copied('setup');
  assert.ok(h.env.EMDAD_SETUP.startsWith('e2.'));
  const decoded = Buffer.from(h.env.EMDAD_SETUP.slice(3),'base64url').toString('utf8');
  assert.deepEqual(Object.keys(JSON.parse(decoded)).sort(),['ADMIN_PASSWORD_HASH','OWNER_PASSWORD_HASH']);
  assert.ok(!decoded.includes(h.passwords.admin) && !decoded.includes(h.passwords.owner));
  await page.setViewportSize({width:320,height:844});
  await snap(page,'setup-password-result');
  await page.click('#clear');
  assert.ok(await page.isHidden('#results') && !(await page.inputValue('#setup')));
  await close();
  h.restart();
  const enter = async (role,route) => {
    const client = await site('direct-'+role,role !== 'admin');
    const p = client.page;
    await client.goto(route);
    const form = p.locator('.secure-card form');
    await form.locator('input[type=password]').waitFor();
    assert.equal(await form.locator('input').count(),1);
    await snap(p,'password-login-'+role);
    const otherTab = role === 'admin' ? await client.ctx.newPage() : null;
    if (otherTab) {
      await otherTab.goto(origin+'/#/admin');
      await otherTab.locator('.secure-card input[type=password]').waitFor();
    }
    await form.locator('input[type=password]').fill(h.passwords[role]);
    const sent = p.waitForRequest('**/api/auth/password');
    await client.button('ورود با رمز').click();
    assert.deepEqual(Object.keys((await sent).postDataJSON()).sort(),['password','role']);
    await p.locator('.'+role+'-shell').waitFor();
    if (otherTab) {
      await otherTab.locator('.admin-shell').waitFor({timeout:4000});
      await otherTab.close();
    }
    return client;
  };
  const manager = await enter('admin','admin');
  await manager.goto('admin/technicians');
  await manager.button('افزودن مورد جدید').click();
  const fields = manager.page.locator('.modal .form-grid');
  await fields.locator('input').first().fill('امدادگر نمونه');
  await fields.locator('input').nth(1).fill(phones.tech);
  await manager.button('ذخیره').click();
  assert.ok(await fields.locator('input[type=password].err').isVisible());
  await fields.locator('input[type=password]').fill(h.passwords.tech);
  await manager.button('ذخیره').click();
  await manager.page.locator('td').filter({hasText:'امدادگر نمونه'}).first().waitFor();
  await manager.ctx.close();
  const worker = await enter('tech','tech/login');
  await worker.page.locator('.tech-top').getByText('امدادگر نمونه').first().waitFor();
  await worker.ctx.close();
  const owner = await enter('owner','owner');
  await owner.ctx.close();
  assert.equal(h.sms.size,0);
  h.env.KAVENEGAR_API_KEY = secret();
  h.restart();
  const customer = await site('otp-customer');
  await customer.goto('auth');
  await customer.login('customer');
  assert.deepEqual([...h.sms.keys()],[phones.customer]);
  assert.deepEqual(errors,[]);
});

test('homepage sign: correct call target, no cropping across the breakpoint, matching admin previews', {timeout:45000}, async t => {
  const h = harness(t);
  const {site,errors} = await createBrowser(t,h);
  const hotline = '09378330096';
  for (const isMobile of [true,false]) {
    const screen = await site('sign', isMobile);
    const p = screen.page;
    await screen.goto('');
    await p.locator('.hero-sign').waitFor();
    for (const [width,height] of (isMobile ? [[390,844],[320,700],[360,800],[430,900],[640,910],[760,1010],[761,1010],[900,1100]] : [[1366,768],[901,760],[1179,768],[1180,780],[1280,780],[1360,768],[1536,860],[1920,1080]])) {
      await p.setViewportSize({width,height});
      const kind = width<=900 ? 'mobile' : 'desktop';
      await p.waitForFunction(k => {
        const image = document.querySelector('.sign-live img');
        return image.complete && image.naturalWidth && image.currentSrc.includes(`hero-sign-${k}.webp`);
      },kind);
      await p.evaluate(() => document.fonts.ready);
      const art = p.locator('.sign-live');
      const link = art.locator('a:visible');
      assert.equal(await link.count(),1);
      assert.equal(await link.getAttribute('href'),'tel:'+hotline);
      assert.ok((await link.getAttribute('aria-label')).includes(hotline));
      assert.equal(await link.locator('svg').count(),0, 'use the actual printed number, not a painted rectangle');
      assert.equal(await art.locator('.sign-caption,.sign-digits').count(),0);
      assert.ok(await art.locator('img').evaluate((img,kind) => {
        const r = img.getBoundingClientRect();
        const hit = (x,y) => document.elementFromPoint(r.left+r.width*x,r.top+r.height*y)?.closest('.sign-call');
        return (kind==='mobile' ? hit(.74,.668) && hit(.675,.66) : hit(.77,.708) && hit(.707,.696))
          && !hit(.9,.68) && !hit(.72,.50);
      },kind), 'only the phone field in this perspective is a call target');
      assert.ok(await p.evaluate(kind => {
        const box = selector => document.querySelector(selector).getBoundingClientRect();
        const [art,badge,title,copy,actions] = ['.sign-live img','.hero-badge','.hero h1','.hero-sub','.hero-cta'].map(box);
        const style=getComputedStyle(document.querySelector('.hero h1'));
        const controls=Array.from(document.querySelectorAll('.header-logo-link,.main-nav a,.header-cta>*'))
          .map(el=>el.getBoundingClientRect()).filter(r=>r.width);
        return controls.length>=4 && controls.every((r,i)=>r.left>=0 && r.right<=innerWidth && r.width>=44 && r.height>=44 &&
          (i===0 || controls[i-1].left>=r.right-1)) && Number(style.fontWeight)>=900 && parseFloat(style.fontSize)>23 &&
          art.left>=-1 && art.right<=innerWidth+1 && (kind==='mobile' ? art.bottom<=badge.top : art.right<=title.left) &&
          badge.bottom<=title.top && title.bottom<=copy.top && copy.bottom<=actions.top &&
          getComputedStyle(document.querySelector('.hero-floating-copy')).backgroundColor==='rgba(0, 0, 0, 0)' &&
          !document.querySelector('.hero').innerText.includes('09378330096');
      },kind), 'header, sign and copy layout at '+width);
      assert.ok(await art.locator('img').evaluate(img => Math.abs(img.clientHeight - img.clientWidth * img.naturalHeight/img.naturalWidth)<1));
      assert.ok(await link.evaluate(a => {
        const box = a.getBoundingClientRect();
        return document.elementFromPoint(box.x+box.width/2, box.y+box.height/2)?.closest('a') === a;
      }));
      await snap(p,`home-${width}`);
    }
    await screen.ctx.close();
  }
  const manager = await site('previews',false);
  await manager.goto('admin');
  await manager.login('admin');
  await manager.goto('admin/home-content');
  const previews = manager.page.locator('.admin-panel .hero-sign');
  await previews.first().waitFor();
  assert.equal(await previews.count(),2);
  for (const layout of ['desktop','mobile']) {
    const preview = manager.page.locator('.sign-preview-'+layout);
    assert.equal(await preview.locator('a').getAttribute('href'),'tel:'+hotline);
    assert.ok((await preview.locator('img').getAttribute('src')).includes('hero-sign-'+layout+'.webp'));
  }
  // The number printed on the downloadable sign must not override later admin edits.
  await manager.goto('admin/phones');
  await manager.page.locator('.admin-panel input').first().fill(phones.second);
  const saved = manager.page.waitForResponse(r => r.url().endsWith('/api/actions') && r.ok());
  await manager.button('ذخیره شماره‌ها').click();
  await saved;
  const viewer = await site('custom-line');
  await viewer.goto('');
  const updated = viewer.page.locator('.sign-live a:visible');
  assert.equal(await updated.getAttribute('href'),'tel:'+phones.second);
  assert.equal(await updated.locator('.sign-digits').count(),0);
  assert.equal(await updated.locator('svg text').textContent(),phones.second);
  await snap(viewer.page,'sign-changed-mobile');
  const wide = await site('custom-line-desktop',false);
  await wide.goto('');
  assert.equal(await wide.page.locator('.sign-live a:visible svg text').textContent(),phones.second);
  await snap(wide.page,'sign-changed-desktop');
  assert.deepEqual(errors,[]);
});

test('SMS mobile: admin activation, weak-network offer, rejection, reassignment, live tracking and technician invoice without a login', {timeout:50000},async t=>{
  const h = harness(t);
  const {site,errors} = await createBrowser(t,h);
  const m = await site('operator',false);
  await m.goto('admin');await m.login('admin');await m.goto('admin/settings');
  const patterns = m.page.locator('.mission-settings');
  await patterns.locator('summary').click();
  assert.equal(await patterns.locator('pre').count(),4);
  assert.ok((await patterns.locator('pre').first().textContent()).includes(origin+'/t/#%token'));
  await patterns.getByRole('checkbox').check();
  await m.button('ذخیره تنظیمات').click();
  await m.page.getByText(/تنظیمات روی سرور ذخیره شد/).waitFor();
  assert.equal(h.db().settings.missionSms,true);
  const admin = await h.client();h.advance(61000);await admin.login('admin');
  await h.technician(admin);
  const c = await h.client();await c.login();
  const job = await c.request();
  const paid = await c.pay('deposit',job.code,job.deposit.amount); await h.callback(paid.trackId);
  const latest = name => h.notices.filter(n=>n.template==='emdad-'+name).at(-1);
  const sms = await site('sms');const p = sms.page;
  const requests = [];
  p.on('request',r=>requests.push(r));
  const open = async msg => {
    const token = msg.token;
    await p.goto(origin+'/t/#'+token);
    await p.locator('h1').waitFor();
    assert.equal(p.url(),origin+'/t/');
    assert.ok(!await p.evaluate(t=>document.documentElement.innerHTML.includes(t),token));
    assert.equal(await p.evaluate(()=>localStorage.length+sessionStorage.length),0);
  };
  await open(latest('job'));
  assert.equal(await p.locator('button:visible').count(),5);
  assert.equal(await p.locator('a[href^="tel:"]').count(),0);
  assert.ok(await p.evaluate(()=>[...document.querySelectorAll('button:not([hidden])')].every(b=>b.offsetHeight>=48)));
  await snap(p,'mission-offer');
  await sms.button('در دسترس نیستم').click();
  await p.locator('.closed').waitFor();
  assert.ok(!h.db().requests[0].technicianId);
  assert.equal(latest('reassign').token2,'عدم‌دسترسی');
  await m.goto('admin/dispatch?open='+job.id);await m.page.reload();
  const detail = m.page.locator('.modal');
  await detail.getByText(/امدادگر در دسترس نیست/).waitFor();
  await detail.getByRole('combobox').first().selectOption({index:1});
  await detail.getByText(/منتظر پاسخ امدادگر/).waitFor();
  await detail.getByRole('button',{name:/ارسال لینک تازه/}).waitFor();
  await open(latest('job'));
  await sms.button(/در حال حرکت/).click();
  await p.locator('.closed').waitFor();
  assert.equal(latest('moving').receptor,phones.customer);
  await open(latest('finish'));
  assert.equal(await p.locator('a[href^="tel:"]').getAttribute('href'),'tel:'+phones.customer);
  assert.match(await p.getByText('مسیریابی').getAttribute('href'),/25\.31,60\.64/);
  const battery = p.locator('form select').first();
  await battery.selectOption('bt-azar-50');
  const price = p.locator('form input');
  assert.equal(await price.isEditable(),false);
  assert.match(await p.locator('output').innerText(),/۴٬۸۵۰٬۰۰۰/);
  await battery.selectOption('');
  await price.fill('۷۷۰۰۰۰');
  await p.locator('form select').last().selectOption({index:2});
  assert.match(await p.locator('output').innerText(),/۲۷۰٬۰۰۰/);
  await p.setViewportSize({width:390,height:1060});
  await snap(p,'mission-invoice');
  p.once('dialog', d=>d.accept());
  await sms.button(/ثبت فاکتور و پایان کار/).click();
  await p.locator('.closed').waitFor();
  assert.equal(h.db().requests[0].report.price,770000);
  assert.equal(h.db().requests[0].status,'done');
  assert.deepEqual(await sms.ctx.cookies(),[]);
  assert.ok(requests.every(r=>['/t/','/api/mission'].includes(new URL(r.url()).pathname)), 'no SPA, maps, fonts, providers or tracking on job page');
  assert.ok(requests.every(r=>!r.headers().cookie && !r.headers().referer));
  assert.deepEqual(errors,[]);
});

test('customer app: install sheet, independent web login, no panel on deep link, live shop changes, offline screen and recovery', {timeout:45000},async t=>{
  const h=harness(t);
  const {site,errors}=await createBrowser(t,h);
  const u=await site('client');const p=u.page;
  await u.goto('');
  await p.getByRole('button',{name:'فهرست',exact:true}).click();
  await p.locator('.drawer').getByText('نصب برنامه مشتریان').click();
  const modal = p.locator('.install-panel');
  await modal.getByText(/آیفون/).waitFor();
  await snap(p,'app-install');
  await p.locator('.modal').getByRole('button',{name:'بستن'}).click();
  await u.goto('admin');await u.login('admin');
  await p.locator('.admin-shell').waitFor();
  const requests=[];
  p.on('request',r=>requests.push(r));
  let unblock;
  h.options.stateDelay=new Promise(resolve=>{unblock=resolve;});
  await p.goto(origin+'/app/#/admin/settings',{waitUntil:'domcontentloaded'});
  await p.locator('#launch').waitFor();await snap(p,'app-launch');unblock();delete h.options.stateDelay;
  await p.locator('html.customer-app .hero-sign').waitFor();
  await p.evaluate(()=>document.fonts.ready);
  await snap(p,'app-home');
  for (const target of ['owner','tech/login','admin/login']) {
    await p.evaluate(target=>{location.hash='/'+target;},target);
    await p.waitForFunction(()=>location.hash==='#/');
    await p.locator('.hero-sign').waitFor();
  }
  assert.equal(await p.locator('a[href*="/admin"],a[href*="/tech"],a[href*="/owner"],.secure-card,.admin-shell,.install-strip').count(),0);
  assert.ok(!requests.some(r=>/StaffPages|\/map-|RealChabaharMap|\/api\/client-info/.test(r.url())));
  assert.ok(requests.filter(r=>r.url().endsWith('api/state')).every(r=>r.headers()['x-emdad-app']==='customer'));
  const initial = (await u.ctx.cookies()).map(c=>c.name);
  assert.ok(initial.includes('__Host-emdad') && initial.includes('__Host-emdad-app'));
  await p.evaluate(()=>{location.hash='/auth';});await u.login('customer');
  await p.locator('.member-card').waitFor();
  const admin=await h.client();h.advance(61000);await admin.login('admin');
  await admin.act('settings',{patch:{brandShort:'آزمایش همگام‌سازی'}});
  await u.ctx.setOffline(true);
  await p.locator('#launch.failed').waitFor();
  assert.equal(await p.locator('#urgent').getAttribute('href'),'tel:09378330096');
  await snap(p,'app-offline');
  await u.ctx.setOffline(false);
  await p.locator('#launch').waitFor({state:'hidden'});
  await p.locator('.site-header').getByText('آزمایش همگام‌سازی').waitFor();
  await p.goto(origin+'/#/admin');
  await p.locator('.admin-shell').waitFor();
  await u.ctx.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
  await p.goto(origin+'/?installed#/tech');
  await p.locator('html.customer-app .hero-sign').waitFor();
  assert.equal(await p.locator('a[href*="/tech"]').count(),0);
  assert.deepEqual(errors,[]);
});

test('customer app: real checkout round-trip, rejection and acceptance on SMS links update a live paid order and install receipt', {timeout:55000},async t=>{
  const h=harness(t);const a=await h.client();await a.login('admin');
  await a.act('settings',{patch:{missionSms:true}});
  const tech=await h.technician(a);
  const {site,errors}=await createBrowser(t,h);
  const guest=await site('shopper'), p=guest.page;
  await p.goto(origin+'/app/#/batteries');
  await guest.button('خرید فوری').click();
  await p.getByPlaceholder(/مثلاً: محمد/).fill('مشتری آزمایشی');
  await p.getByPlaceholder('0915 123 4567').fill(phones.second);
  await p.getByPlaceholder(/چابهار، منطقه آزاد/).fill('چابهار، بلوار آزمایشی، ورودی دوم');
  await guest.button(/ثبت سفارش و پرداخت/).click();
  await guest.pay();
  await p.getByText('منتظر پاسخ امدادگر').waitFor();
  assert.equal(new URL(p.url()).pathname,'/app/');
  const sms=await site('worker');
  const last=()=>origin+'/t/#'+h.notices.at(-1).token;
  await sms.page.goto(last());
  await sms.button('در مأموریت دیگری هستم').click();await sms.page.locator('.closed').waitFor();
  await p.getByText(/امدادگر در مأموریت دیگری است/).waitFor({timeout:10000});
  await snap(p,'app-declined');
  const id=h.db().orders[0].id;
  await a.act('assignOrder',{id,techId:tech.state.viewer.id});
  await sms.page.goto(last());
  await sms.button(/در حال حرکت/).click();await sms.page.locator('.closed').waitFor();
  await p.getByText(/پذیرفته شد؛ امدادگر در راه است/).waitFor({timeout:10000});
  await p.evaluate(()=>{location.hash='/';});await p.locator('.in-progress').waitFor();
  await p.evaluate(()=>document.fonts.ready);
  await p.locator('.hero-sign img').evaluate(img=>img.decode());
  await snap(p,'app-in-progress');
  await p.locator('.in-progress').click();await p.locator('.dcc-status-pill').waitFor();
  await sms.page.goto(last());sms.page.once('dialog',d=>d.accept());
  await sms.button(/تحویل و نصب انجام شد/).click();await sms.page.locator('.closed').waitFor();
  await p.getByText('تحویل و نصب انجام شد').waitFor({timeout:10000});
  assert.equal(h.db().payments.length,1);
  assert.deepEqual(errors,[]);
});

test('standalone service worker: real manifest, cold offline launch and retry without private data or queued writes', {timeout:24000},async t=>{
  const h=harness(t);const {site,errors}=await createBrowser(t,h);
  const u=await site('installed',true,true);const p=u.page;
  const cdp=await u.ctx.newCDPSession(p);
  await p.goto(origin+'/app/');
  await p.locator('.hero-sign').waitFor();
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  assert.deepEqual((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors,[]);
  const result = await cdp.send('Page.getAppManifest');
  assert.equal(result.errors.filter(e=>e.critical).length,0);
  const manifest=JSON.parse(result.data);
  assert.equal(manifest.display,'standalone');
  assert.equal(manifest.start_url,'/app/');
  assert.ok(manifest.shortcuts.every(s=>s.url.startsWith('/app/#/')));
  for (const icon of manifest.icons) {
    const size=await p.evaluate(async src=>{const img=new Image();img.src=src;await img.decode();return img.naturalWidth+'x'+img.naturalHeight;},icon.src);
    assert.equal(size,icon.sizes);
  }
  assert.deepEqual(await p.evaluate(()=>caches.keys()),[]);
  // Fail the actual navigation and all subresources even if the device
  // still reports a network (e.g. Wi-Fi without internet).
  h.options.disconnected=true;
  await p.reload();
  await p.getByText('ارتباط با مرکز برقرار نیست').waitFor();
  assert.equal(await p.locator('a').getAttribute('href'),'tel:09378330096');
  await snap(p,'app-cold-offline');
  assert.deepEqual(await p.evaluate(()=>caches.keys()),[]);
  h.options.disconnected=false;
  await u.button('تلاش دوباره').click();
  await p.locator('.hero-sign').waitFor();
  assert.deepEqual(errors,[]);
});

test('idle app limits state checks; hidden app stops checking, then refreshes on foreground', {timeout:20000}, async t=>{
  const h=harness(t);
  const {site,errors}=await createBrowser(t,h);
  const u=await site('idle');const p=u.page;
  const checks=[];
  p.on('request',r=>{if(r.url().endsWith('/api/state')) checks.push(r.headers());});
  await p.clock.install({time:new Date()});
  await p.goto(origin+'/app/#/terms');
  await p.locator('.site-header').waitFor();
  const initial=checks.length;
  await p.clock.fastForward(30000);
  assert.equal(checks.length,initial);
  const response=p.waitForResponse(r=>r.url().endsWith('/api/state'));
  await p.clock.fastForward(16000);
  assert.deepEqual(await (await response).json(),{ok:true,unchanged:true});
  assert.equal(checks.length,initial+1);
  assert.ok(checks.at(-1)['x-emdad-revision']);
  await p.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await p.clock.fastForward(180000);
  assert.equal(checks.length,initial+1);
  const foreground=p.waitForResponse(r=>r.url().endsWith('/api/state'));
  await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
  await foreground;
  assert.equal(checks.length,initial+2);
  assert.deepEqual(errors,[]);
});
