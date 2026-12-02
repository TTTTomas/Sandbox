/* Desktop app glue for the Artifact build (inlined by tools/build-artifact.js;
   not used by the GitHub Pages site).

   The Artifact declares the `desktop` capability, so the Claude desktop app
   can install it as an app with its own window and icon. The trainer needs
   none of the desktop permissions (files, commands, overlay...).
     - In the Claude desktop app's main window: an "Install app" / "Open app"
       button in the header, when claude.use("desktop").install says so.
     - In the installed app's window: its icon, a hidden-inset title bar
       (the header drags the window), and on macOS a menu bar that drives the
       page's own buttons and keys.
     - Anywhere else (browser, phone, GitHub Pages): nothing. */
const desktop = await Promise.resolve(window.claude?.use?.('desktop')).catch(() => null);
const $ = id => document.getElementById(id);

if (desktop?.window) inAppWindow(desktop);
else if (desktop?.install) offerInstall(desktop.install);

function offerInstall(install){
  const btn = $('installBtn'), label = btn.querySelector('span');
  async function refresh(){
    const state = await install.state().catch(() => 'unavailable');
    const open = state === 'installed' && !!install.open;
    btn.hidden = !(open || state === 'available');
    label.textContent = open ? 'Open app' : 'Install app';
    btn.title = open ? 'Open the Cube Trainer app' : 'Install Cube Trainer as an app on this computer';
    btn.onclick = () => (open ? install.open() : install.request())
      .then(r => { if (r !== 'cancelled') refresh(); }, () => refresh());
  }
  refresh();
}

async function inAppWindow(d){
  document.documentElement.classList.add('desktop-app');
  d.app.dock.setIcon(drawIcon()).catch(() => {});
  // the same options on every load, so the window is rebuilt at most once
  d.window.setOptions({ titleBarStyle:'hiddenInset', width:1000, height:780, minWidth:380, minHeight:600 }).catch(() => {});
  const platform = await d.os.platform().catch(() => '');
  if (platform === 'darwin'){
    document.documentElement.classList.add('desktop-mac');
    d.Menu.setApplicationMenu(menu()).catch(() => {});
  }
}

const click = sel => () => document.querySelector(sel)?.click();
const key = k => () => document.dispatchEvent(new KeyboardEvent('keydown', { key:k, bubbles:true }));
function menu(){
  return [
    { label:'Trainer', submenu:[
      { label:'Choose case…', accelerator:'CmdOrCtrl+K', click:click('#casesBtn') },
      { label:'Random case', accelerator:'CmdOrCtrl+D', click:click('#diceBtn') },
      { label:'Previous case', accelerator:'CmdOrCtrl+Up', click:key('ArrowUp') },
      { label:'Next case', accelerator:'CmdOrCtrl+Down', click:key('ArrowDown') },
      { type:'separator' },
      { label:'Learn', accelerator:'CmdOrCtrl+1', click:click('#modeSeg [data-mode="learn"]') },
      { label:'Practice', accelerator:'CmdOrCtrl+2', click:click('#modeSeg [data-mode="practice"]') },
      { type:'separator' },
      { label:'Hint', click:key('h') },
      { label:'Show algorithm', click:key('Enter') },
    ]},
    { role:'editMenu' },
    { label:'View', submenu:[
      { label:'Change view', accelerator:'CmdOrCtrl+L', click:click('#viewBtn') },
      { type:'separator' },
      { label:'Theme', submenu:['System', 'Light', 'Dark'].map(t =>
        ({ label:t, click:click(`[data-theme-choice="${t.toLowerCase()}"]`) })) },
      { label:'Look…', click:click('#settingsBtn') },
    ]},
    { role:'windowMenu' },
    { label:'Help', submenu:[
      { label:'Cube Trainer on the web', href:'https://ttttomas.github.io/Sandbox/' },
    ]},
  ];
}

/* The app icon: an isometric 3x3 cube (white top, green and red sides) on a
   dark tile, drawn on a 256 px canvas. */
function drawIcon(){
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#0e1116';
  g.beginPath(); g.roundRect(16, 16, S - 32, S - 32, 52); g.fill();
  const cx = 128, top = 46, w = 76, h = 44, depth = 86;     // cube corners
  const P = (x, y) => [x, y];
  const T = P(cx, top), R = P(cx + w, top + h), C = P(cx, top + 2*h), L = P(cx - w, top + h);
  const down = ([x, y]) => [x, y + depth];
  g.fillStyle = '#15181d';                                  // the cube's body
  g.beginPath(); [T, R, down(R), down(C), down(L), L].forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill();
  // one face: origin o, edges u and v (each 3 stickers long)
  function face(o, u, v, colour){
    const gap = 0.12;
    g.fillStyle = colour;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++){
      const pt = (a, b) => [o[0] + u[0]*a/3 + v[0]*b/3, o[1] + u[1]*a/3 + v[1]*b/3];
      const a0 = i + gap, a1 = i + 1 - gap, b0 = j + gap, b1 = j + 1 - gap;
      g.beginPath();
      [pt(a0, b0), pt(a1, b0), pt(a1, b1), pt(a0, b1)].forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y));
      g.closePath(); g.fill();
    }
  }
  const vec = (a, b) => [b[0] - a[0], b[1] - a[1]];
  face(L, vec(L, T), vec(L, C), '#f4f5f7');                 // top
  face(L, vec(L, C), [0, depth], '#16a34a');                // left side
  face(C, vec(C, R), [0, depth], '#dc2626');                // right side
  return c.toDataURL('image/png');
}
