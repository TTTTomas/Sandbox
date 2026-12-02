#!/usr/bin/env node
/* Makes the app icons in assets/ (home screen, manifest, favicon): the logo
   from the white centre (assets/logo.svg), turned light on a near-black
   background. iOS darkens home screen web app icons itself in its dark
   icon mode (a web page can't give a dark variant); a dark icon stays
   readable there and in the normal mode.

   Usage: node tools/make-icons.cjs
   Needs Playwright with Chromium. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const A = path.join(__dirname, '..', 'assets');
const BG = '#15181d', INK = '#f2f3f5';   // background: the logo's own dark ink; the 20 in near-white

(async () => {
  const logo = fs.readFileSync(path.join(A, 'logo.svg'), 'utf8').replace(/fill="#15181D"/i, `fill="${INK}"`);
  const svg = 'data:image/svg+xml;base64,' + Buffer.from(logo).toString('base64');
  const b = await chromium.launch();
  for (const [name, sz] of [['icon-512', 512], ['icon-192', 192], ['icon-180', 180], ['favicon-32', 32]]){
    const pad = sz <= 32 ? 0.06 : 0.14;    // the small favicon uses nearly all of its pixels
    const p = await b.newPage({ viewport: { width: sz, height: sz }, deviceScaleFactor: 1 });
    await p.setContent(`<html><body style="margin:0;background:${BG};width:${sz}px;height:${sz}px;display:grid;place-items:center">
      <img src="${svg}" style="width:${Math.round(sz * (1 - 2 * pad))}px;height:${Math.round(sz * (1 - 2 * pad))}px"></body></html>`);
    await p.waitForTimeout(100);
    await p.screenshot({ path: path.join(A, name + '.png') });
    await p.close();
  }
  await b.close();
})();
