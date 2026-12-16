'use strict';
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const html = readFileSync(process.env.FYNX_CALENDAR_FIXTURE || path.join(__dirname,'../tools/calendar-alerts.html'), 'utf8');
(async () => {
  const browser = await chromium.launch(process.env.FYNX_CHROMIUM_PATH ? {executablePath: process.env.FYNX_CHROMIUM_PATH} : {});
  try {
    for (const width of [1365, 390, 320]) {
      const context = await browser.newContext({viewport:{width,height:850},hasTouch:width<500,isMobile:width<500,timezoneId:'America/Boise',serviceWorkers:'block'});
      try {
        await context.routeWebSocket('**/*',socket=>socket.close());
        await context.route('**/*', route => route.request().url() === 'https://fixture.invalid/tools/calendar-alerts' ?
          route.fulfill({status:200,contentType:'text/html',body:html}) : route.abort());
        const page = await context.newPage();
        page.setDefaultTimeout(4500);
        await page.clock.install({time:new Date('2026-12-15T01:00:00Z')});
        await page.goto('https://fixture.invalid/tools/calendar-alerts');
        const save = page.getByRole('button',{name:'Save browser alert'});
        const name = page.getByLabel('Event Name');
        const feedback = page.getByRole('status').and(page.locator('#saveAlertStatus'));
        await name.fill('');
        await save.press('Enter');
        assert.match(await feedback.innerText(),/Enter an event name, date, and time/);
        await name.fill('Synthetic CPI');
        await page.getByLabel('Event Date',{exact:true}).fill('2027-03-14');
        await page.getByLabel('Event Time (device time zone)',{exact:true}).fill('02:30');
        await save.press('Enter');
        assert.match(await feedback.innerText(),/does not exist/);
        assert.equal(await page.getByRole('button',{name:'Delete Synthetic CPI alert'}).count(),0);
        await page.getByLabel('Event Date',{exact:true}).fill('2026-12-17');
        await page.getByLabel('Event Time (device time zone)',{exact:true}).fill('13:30');
        if (width < 500) await save.tap(); else await save.press('Enter');
        assert.equal(await feedback.innerText(),'Browser alert saved.');
        assert.equal(await page.getByRole('button',{name:'Delete Synthetic CPI alert'}).count(),1);
        await page.clock.fastForward(21000);
        assert.equal(await feedback.innerText(),'Browser alert saved.');
        await page.getByRole('button',{name:'Clear browser alerts'}).click();
        assert.equal(await feedback.innerText(),'');
        assert.equal(await page.getByRole('button',{name:'Delete Synthetic CPI alert'}).count(),0);
        console.log(width,'missing and invalid input announced; valid save persists through overview refresh');
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
})().catch(error=>{ console.error(error); process.exitCode=1; });
