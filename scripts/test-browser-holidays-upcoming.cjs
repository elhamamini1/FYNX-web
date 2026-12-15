'use strict';
const fs = require('node:fs'), assert = require('node:assert/strict'), path = require('node:path');
const { chromium } = require('playwright');
const pagePath = '/tools/market-holidays', origin = 'https://holiday-fixture.invalid';
const read = file => fs.readFileSync(path.resolve(__dirname,'..',file), 'utf8');
(async () => {
  const browser = await chromium.launch(process.env.FYNX_CHROMIUM_PATH ? {executablePath: process.env.FYNX_CHROMIUM_PATH} : {});
  try {
    for (const [width, timezoneId] of [[1365,'America/Boise'],[390,'Asia/Tokyo'],[320,'America/Los_Angeles']]) {
      const ctx = await browser.newContext({viewport:{width,height:900},timezoneId,hasTouch:width<500,isMobile:width<500,acceptDownloads:true,serviceWorkers:'block'});
      try {
        await ctx.routeWebSocket('**/*', socket => socket.close());
        await ctx.route('**/*', route => {
          const u = new URL(route.request().url());
          if (u.origin !== origin) return route.abort();
          if (u.pathname === pagePath) return route.fulfill({contentType:'text/html',body:read(process.env.HOLIDAY_BASELINE || 'tools/market-holidays.html')});
          if (/^\/assets\/js\/(exchange-holidays|holiday-calendar-export)\.js$/.test(u.pathname)) return route.fulfill({contentType:'text/javascript',body:read(u.pathname.slice(1))});
          return route.abort();
        });
        const page = await ctx.newPage(), errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.setDefaultTimeout(5000);
        await page.clock.setFixedTime(new Date('2026-12-25T12:00:00Z'));
        await page.goto(origin+pagePath+'?year=2026');
        const upcoming = page.getByRole('button',{name:'Upcoming only',exact:true});
        const count = async () => Number(await page.locator('#count').textContent());
        const all = await count();
        const dates = async (selector, re) => {
          const [download] = await Promise.all([page.waitForEvent('download'),page.locator(selector).click()]);
          return Array.from(fs.readFileSync(await download.path(),'utf8').matchAll(re),m=>m[1].replaceAll('-',''));
        };
        if(width<500) await upcoming.tap(); else await upcoming.press('Enter');
        const filtered = await count();
        assert.ok(filtered > 0 && filtered < all);
        assert.equal(await upcoming.getAttribute('aria-pressed'),'true');
        const csv = await dates('#downloadHolidaysCsv', /(?:^|\n)"?(2026-\d\d-\d\d)"?,/g);
        const ics = await dates('#downloadHolidays', /DTSTART;VALUE=DATE:(2026\d{4})/g);
        assert.equal(csv.length,filtered);
        assert.deepEqual(csv,ics);
        assert.equal(csv[0],'20261225');
        assert.ok(csv.every(d=>d >= '20261225'));
        const link=await page.locator('#holidayFilterLink').getAttribute('href');
        assert.equal(link,pagePath+'?year=2026&upcoming=1');
        await page.goto(origin+link);
        assert.equal(await count(),filtered);
        await page.getByRole('button',{name:'Timeline',exact:true}).click();
        assert.match(await page.locator('#timelineTitle').textContent(),/December 2026/);
        await page.getByRole('button',{name:'Heatmap',exact:true}).click();
        const cells = page.locator('#secHeatmap tbody tr').first().locator('td');
        assert.equal(await cells.first().textContent(),'0');
        assert.ok(Number(await cells.last().textContent())>0);
        assert.equal(await count(),filtered);
        const lookup=page.locator('#holidayDateLookup');
        await lookup.fill('2026-01-01');
        assert.match(await page.locator('#holidayDateStatus').textContent(),/\b[1-9]\d* matching/);
        assert.equal(await count(),filtered);
        await page.locator('#yearSel').selectOption('2025');
        assert.equal(await count(),0);
        assert.ok(await page.locator('#downloadHolidaysCsv').isDisabled());
        await page.getByRole('button',{name:'Clear market filters'}).click();
        assert.equal(await page.locator('#yearSel').inputValue(),'2025');
        assert.ok(await count()>0);
        assert.equal(await upcoming.getAttribute('aria-pressed'),'false');
        await page.goto(origin+pagePath+'?year=2026&upcoming=1&upcoming=1');
        assert.equal(await count(),all);
        assert.deepEqual(errors,[]);
        console.log(width,timezoneId,'upcoming, today boundary, CSV/ICS, deep link, historical lookup and reset passed');
      } finally { await ctx.close(); }
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
