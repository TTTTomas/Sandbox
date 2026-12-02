#!/usr/bin/env node
/* Builds the trainer as one self-contained HTML page for a Claude Artifact.

   Usage:  node tools/build-artifact.js [out]      (default: build/cube-trainer.html)

   An Artifact page may load scripts only from a few CDNs (three.js from unpkg
   is fine) and stylesheets only from Google Fonts, so this inlines the rest:
     - styles.css, puzzles/*.js (in index.html's order), models.js + app.js
       (joined into one module; the three.js importmap stays);
     - assets/logo.svg as a data: URI;
     - the Phosphor icons as CSS masks (data: SVGs fetched from
       @phosphor-icons/core at the same version), so <i class="ph ph-x"> markup
       in index.html and app.js keeps working without the icon font.
   It also adapts two things to the Artifact frame:
     - "System" theme follows the viewer's Claude theme when the host sets
       data-theme on <html>, and form controls get a matching color-scheme;
     - the ?puzzle=&case=&move= address is not written (the frame's address
       isn't the viewer's to share, and history steps there would hijack Back).
   And it adds tools/artifact-desktop.js, which makes it installable as a
   desktop app from the Claude desktop app (publish with
   capabilities: {desktop: {}}): an Install app button, the app's icon, and
   a macOS menu bar.
   Every patch checks that its target text is still there and stops otherwise,
   so a site change that breaks one is caught here rather than in the page. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'build', 'cube-trainer.html'));
const PHOSPHOR = '2.1.1';
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function patch(src, from, to, what){
  if (!src.includes(from)) throw new Error(`build-artifact: can't find ${what} (${JSON.stringify(from.slice(0, 60))})`);
  return src.split(from).join(to);
}
function between(src, a, b, what){
  const i = src.indexOf(a), j = src.indexOf(b, i + a.length);
  if (i < 0 || j < 0) throw new Error(`build-artifact: can't find ${what}`);
  return src.slice(i + a.length, j);
}
// inlined text must not close its own <script>/<style> element
const safeJs = s => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const safeCss = s => s.replace(/<\/style/gi, '<\\/style');
const svgUri = svg => 'data:image/svg+xml,' + encodeURIComponent(svg.replace(/\s+/g, ' ').trim());

async function iconCss(names){
  const rules = await Promise.all(names.map(async n => {
    const url = `https://unpkg.com/@phosphor-icons/core@${PHOSPHOR}/assets/regular/${n}.svg`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`build-artifact: icon ${n}: HTTP ${res.status} from ${url}`);
    return `.ph-${n}{--ph:url("${svgUri(await res.text())}")}`;
  }));
  return [
    '/* Phosphor ' + PHOSPHOR + ' icons as masks (built by tools/build-artifact.js) */',
    '.ph{display:inline-block; width:1em; height:1em; line-height:1; vertical-align:-0.125em; flex:none;',
    '  background-color:currentColor; -webkit-mask:var(--ph) center/contain no-repeat; mask:var(--ph) center/contain no-repeat}',
    ...rules,
  ].join('\n');
}

async function main(){
  let html = read('index.html');
  const app0 = read('app.js'), models0 = read('models.js'), css0 = read('styles.css');
  const desktopJs = read('tools/artifact-desktop.js');
  // the desktop app's install button (shown by artifact-desktop.js when Claude offers it)
  html = patch(html, '  <button id="settingsBtn"',
    '  <button id="installBtn" hidden><i class="ph ph-download-simple"></i><span>Install app</span></button>\n  <button id="settingsBtn"',
    'settings button in index.html');

  /* ---- icons used anywhere ---- */
  const names = [...new Set([html, app0, models0, css0, desktopJs].join('\n').match(/\bph-[a-z0-9-]+/g) || [])]
    .map(c => c.slice(3)).filter(n => n !== 'fill' && n !== 'bold').sort();

  /* ---- head ---- */
  let head = between(html, '<head>', '</head>', '<head>');
  head = head
    .replace(/<meta charset[^>]*>\s*/i, '')
    .replace(/<meta name="viewport"[^>]*>\s*/i, '')
    .replace(/<link rel="stylesheet" href="https:\/\/unpkg\.com\/@phosphor-icons[^>]*>\s*/g, '');
  // pre-paint theme: remember the host's theme, and let "System" follow it
  head = patch(head,
    "(function(){try{var p=localStorage.getItem('f2l-theme')||'system';",
    "(function(){var h=document.documentElement.dataset.theme;if(h==='dark'||h==='light')document.documentElement.dataset.hostTheme=h;" +
    "var p='system';try{p=localStorage.getItem('f2l-theme')||'system';}catch(e){}try{",
    'pre-paint theme script');
  head = patch(head,
    "var d=p==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):p;",
    "var d=p==='system'?(document.documentElement.dataset.hostTheme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')):p;",
    'pre-paint theme resolve');
  const cssLink = /<link rel="stylesheet" href="styles\.css[^"]*">/;
  if (!cssLink.test(head)) throw new Error('build-artifact: styles.css link not found');
  const extraCss = [
    '/* Artifact frame: form controls follow the page theme; the wrapper defaults to light */',
    ':root[data-theme="dark"]{color-scheme:dark} :root[data-theme="light"]{color-scheme:light}',
    '/* Desktop app (tools/artifact-desktop.js): install button; in the app window the header drags it */',
    '#installBtn{flex:0 0 auto; align-self:stretch; display:flex; align-items:center; gap:6px; padding:0 12px; border-radius:9px;',
    '  background:var(--panel2); color:var(--txt); border:1px solid var(--line); font:inherit; font-size:14px; cursor:pointer; white-space:nowrap}',
    '#installBtn i{font-size:17px}',
    '@media (hover:hover){ #installBtn:hover{border-color:var(--accent2)} }',
    '@media (max-width:560px){ #installBtn span{display:none} }',
    '.desktop-app header{-webkit-app-region:drag; app-region:drag}',
    '.desktop-app header button, .desktop-app header a{-webkit-app-region:no-drag; app-region:no-drag}',
    '.desktop-mac header{padding-left:84px}',
  ].join('\n');
  const icons = await iconCss(names);
  head = head.replace(cssLink, () => `<style>\n${safeCss([css0, extraCss, icons].join('\n\n'))}\n</style>`);

  /* ---- body ---- */
  let body = between(html, '<body>', '</body>', '<body>');
  const scripts = [...body.matchAll(/<script src="(puzzles\/[^"?]+)(?:\?[^"]*)?"><\/script>/g)].map(m => m[1]);
  if (!scripts.length) throw new Error('build-artifact: no puzzle scripts found in index.html');
  body = body.replace(/<script src="puzzles\/[^"]*"><\/script>\s*/g, '');
  if (!/<script type="module" src="app\.js[^"]*"><\/script>/.test(body)) throw new Error('build-artifact: app.js script tag not found');

  /* ---- models.js + app.js as one module ---- */
  const logo = read('assets/logo.svg');
  let models = patch(models0, "new URL('./assets/logo.svg', import.meta.url).href",
    JSON.stringify(svgUri(logo)), 'logo URL in models.js');
  const imports = [];
  models = models.replace(/^import [^;]+;\s*$/gm, m => { imports.push(m.trim()); return ''; });
  models = models.replace(/^export (const|function|let|class) /gm, '$1 ');
  if (/^export /m.test(models)) throw new Error('build-artifact: unhandled export form in models.js');
  let app = app0.replace(/^import \* as THREE from 'three';\s*$/m, '');
  app = patch(app, app.match(/^import \{ buildModel, DESIGNS \} from '\.\/models\.js[^']*';.*$/m)?.[0] || '\u0000',
    '', 'models import in app.js');
  if (/^import /m.test(app)) throw new Error('build-artifact: unhandled import in app.js');
  // no address writes inside the frame
  app = patch(app, '  function syncUrl(newStep = false){\n    if (!current) return;',
    '  function syncUrl(newStep = false){\n    return;   // Artifact build: the frame address is not shared\n    if (!current) return;',
    'syncUrl in app.js');
  // "System" follows the host's theme when it gave one
  app = patch(app, "pref === 'system' ? (mq.matches ? 'dark' : 'light') : pref",
    "pref === 'system' ? (document.documentElement.dataset.hostTheme || (mq.matches ? 'dark' : 'light')) : pref",
    'resolveTheme in app.js');
  const module = [...new Set(imports)].join('\n') + '\n\n/* ---- models.js ---- */\n' + models + '\n/* ---- app.js ---- */\n' + app;

  const puzzleJs = scripts.map(f => `<script>/* ${f} */\n${safeJs(read(f))}\n</script>`).join('\n');
  body = body.replace(/<script type="module" src="app\.js[^"]*"><\/script>/,
    () => `${puzzleJs}\n<script type="module">\n${safeJs(module)}\n</script>\n` +
          `<script type="module">\n${safeJs(desktopJs)}\n</script>`);
  // desktop permissions the page uses: none (it installs and runs without asking)
  head = '<script type="application/json" id="claude-artifacts-manifest">{"permissions": []}</script>\n' + head;

  const out = `<!-- Generated by tools/build-artifact.js from index.html; edit the site, not this file. -->\n${head.trim()}\n${body.trim()}\n`;
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, out);
  console.log(`build-artifact: ${path.relative(process.cwd(), OUT)} (${(out.length / 1024).toFixed(0)} KB; ${scripts.length} puzzles; ${names.length} icons)`);
}
main().catch(e => { console.error(e.message || e); process.exit(1); });
