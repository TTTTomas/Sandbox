#!/usr/bin/env node
/* Makes the app icons in assets/ (home screen, manifest, favicon) from the
   trainer's own solved 3x3, on the dark background.

   Usage: serve the site (python3 -m http.server 8765), then
          node tools/make-icons.cjs [site url]
   Needs Playwright with Chromium. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const D = path.join(__dirname, '..', 'assets') + '/';
const URL0 = process.argv[2] || 'http://127.0.0.1:8765/';
const BG = '#10141b';
(async () => {
  const b = await chromium.launch({ args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:3 });
  await p.addInitScript(() => { sessionStorage.setItem('trainer-visited','1'); localStorage.setItem('trainer-mode','learn'); localStorage.setItem('f2l-theme','dark'); localStorage.removeItem('trainer-lights'); });
  await p.goto(URL0 + '?puzzle=cube3OLL2&case=1&move=6'); await p.waitForTimeout(1500);
  await p.addStyleTag({ content: `body *{visibility:hidden!important} #scene, #scene canvas{visibility:visible!important}
    body::before{display:none!important} html,body{background:${BG}!important}` });
  await p.waitForTimeout(300);
  const box = await p.locator('#scene canvas').boundingBox();
  const src = 'data:image/png;base64,' + (await p.screenshot({ clip: box })).toString('base64');
  for (const [name, sz] of [['icon-512', 512], ['icon-192', 192], ['icon-180', 180], ['favicon-32', 32]]){
    const q = await b.newPage({ viewport:{width:sz,height:sz}, deviceScaleFactor:1 });
    await q.setContent(`<html><body style="margin:0;background:${BG}"><canvas id="c" width="${sz}" height="${sz}"></canvas></body></html>`);
    await q.evaluate(async ({ src, sz, BG, pad }) => {
      const img = new Image(); img.src = src; await img.decode();
      const t = document.createElement('canvas'); t.width = img.width; t.height = img.height;
      const tx = t.getContext('2d'); tx.drawImage(img, 0, 0);
      const d = tx.getImageData(0, 0, t.width, t.height).data, bg = [16, 20, 27];
      let x0 = t.width, y0 = t.height, x1 = 0, y1 = 0;
      for (let y = 0; y < t.height; y++) for (let x = 0; x < t.width; x++){
        const i = (y * t.width + x) * 4;
        if (Math.abs(d[i]-bg[0]) + Math.abs(d[i+1]-bg[1]) + Math.abs(d[i+2]-bg[2]) > 24){ if (x<x0)x0=x; if (x>x1)x1=x; if (y<y0)y0=y; if (y>y1)y1=y; }
      }
      const w = x1 - x0, h = y1 - y0, s = sz * (1 - 2 * pad) / Math.max(w, h);
      const c = document.getElementById('c').getContext('2d');
      c.fillStyle = BG; c.fillRect(0, 0, sz, sz);
      c.imageSmoothingQuality = 'high';
      c.drawImage(t, x0, y0, w, h, (sz - w * s) / 2, (sz - h * s) / 2, w * s, h * s);
    }, { src, sz, BG, pad: sz <= 32 ? 0.04 : 0.12 });
    await q.locator('#c').screenshot({ path: D+name+'.png' });
    await q.close();
  }
  await b.close();
})();
