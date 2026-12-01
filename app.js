/* F2L Trainer — UI: 3D cube (three.js / WebGL), animation, controls, layout. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

(function () {
  "use strict";
  const F = window.F2L;
  const { COLORS, HOMES, outerDirs, LAYER, vkey, isTracked } = F;
  const $ = id => document.getElementById(id);
  const cssVar = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  /* ---------- Piece shape (all sizes relative to the 1.0 lattice spacing) ----------
     Each piece is a rounded "dice" body with inset, rounded-corner stickers. */
  const PIECE   = 0.97;   // body size (gap between pieces = 1 - PIECE)
  const BEVEL   = 0.10;   // body edge/corner radius
  const STICKER = 0.84;   // sticker size
  const ST_ROUND = 0.09;  // sticker corner radius
  const LIFT = 0.004;     // sticker height above the body face

  /* ---------- Scene ---------- */
  const sceneEl = $('scene');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true });
  } catch (e) {
    sceneEl.textContent = 'The 3D cube needs WebGL, which this browser has turned off.';
    throw e;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  sceneEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 9.9);
  // The camera never moves (the cube rotates), so these lights stay on the
  // viewer's side and the visible faces keep their true colours.
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa0aa, 2.4));
  const key = new THREE.DirectionalLight(0xffffff, 1.3);
  key.position.set(2, 5, 8);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.6);
  fill.position.set(6, -1, 3);
  scene.add(fill);

  const root = new THREE.Group();          // whole cube; rotated by the view
  scene.add(root);

  const bodyGeo = new RoundedBoxGeometry(PIECE, PIECE, PIECE, 4, BEVEL);
  const bodyMat = new THREE.MeshStandardMaterial({ roughness:0.55, metalness:0 });

  function roundedSquare(size, r){
    const h = size / 2, s = new THREE.Shape();
    s.moveTo(-h + r, -h);
    s.lineTo(h - r, -h);  s.absarc(h - r, -h + r, r, -Math.PI/2, 0);
    s.lineTo(h, h - r);   s.absarc(h - r, h - r, r, 0, Math.PI/2);
    s.lineTo(-h + r, h);  s.absarc(-h + r, h - r, r, Math.PI/2, Math.PI);
    s.lineTo(-h, -h + r); s.absarc(-h + r, -h + r, r, Math.PI, Math.PI*1.5);
    return new THREE.ShapeGeometry(s, 8);
  }
  const stickerGeo = roundedSquare(STICKER, ST_ROUND);
  const FACE_OUT = PIECE / 2 + LIFT;
  // where a sticker sits on its piece, and how it is turned to face outwards
  const STICKER_POSE = {
    '+x': [[ FACE_OUT,0,0], [0,  Math.PI/2, 0]], '-x': [[-FACE_OUT,0,0], [0, -Math.PI/2, 0]],
    '+y': [[0, FACE_OUT,0], [-Math.PI/2, 0, 0]], '-y': [[0,-FACE_OUT,0], [ Math.PI/2, 0, 0]],
    '+z': [[0,0, FACE_OUT], [0, 0, 0]],          '-z': [[0,0,-FACE_OUT], [0, Math.PI, 0]],
  };

  const cubies = HOMES.map(p => {
    const obj = new THREE.Group();
    obj.position.set(p[0], p[1], p[2]);
    obj.add(new THREE.Mesh(bodyGeo, bodyMat));
    const faces = {};
    outerDirs(p).forEach(d => {
      const mat = new THREE.MeshStandardMaterial({
        roughness:0.4, metalness:0, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2,
      });
      const m = new THREE.Mesh(stickerGeo, mat);
      const [pos, rot] = STICKER_POSE[d];
      m.position.set(...pos); m.rotation.set(...rot);
      obj.add(m);
      faces[d] = mat;
    });
    root.add(obj);
    return { pos: p, key: vkey(p), obj, faces };
  });

  let frameQueued = false;
  function draw(){
    if (frameQueued) return;
    frameQueued = true;
    requestAnimationFrame(() => { frameQueued = false; renderer.render(scene, camera); });
  }

  let lastState = null;
  function render(state){
    lastState = state;
    const dim = cssVar('--dim-piece');
    for (const c of cubies){
      const f = state[c.key];
      const shown = isTracked(f);
      for (const d in c.faces) c.faces[d].color.set(shown ? COLORS[f[d]] : dim);
    }
    draw();
  }
  // called when the theme changes: body and dimmed colours come from CSS
  function refreshCubeTheme(){
    bodyMat.color.set(cssVar('--cube-core') || '#0a0c10');
    if (lastState) render(lastState); else draw();
  }

  /* ---------- View (rotate + responsive size) ---------- */
  let viewX = -30, viewY = -38, mirror = false;
  const VIEWS = { topfront:[-30,-38], cross:[34,-38] };
  const rad = d => d * Math.PI / 180;
  function applyView(){
    // same angles as the old CSS view: tilt to show the top, turn to show the right
    root.rotation.set(rad(-viewX), rad(viewY), 0, 'XYZ');
    root.scale.x = mirror ? -1 : 1;
    draw();
  }
  // The canvas overhangs the layout box (see .scene canvas in the CSS) so the
  // cube can be drawn at the old size and still never clip mid-turn or mid-drag.
  const OVERHANG = 1.36;
  function fitCube(){
    const size = Math.max(1, Math.round(sceneEl.clientWidth * OVERHANG));
    renderer.setSize(size, size, false);
    camera.aspect = 1;
    camera.updateProjectionMatrix();
    applyView();
  }
  window.addEventListener('resize', fitCube);

  document.querySelectorAll('[data-view]').forEach(b =>
    b.onclick = () => { [viewX, viewY] = VIEWS[b.dataset.view]; applyView(); });

  let drag = null;
  sceneEl.addEventListener('pointerdown', e => {
    drag = { x:e.clientX, y:e.clientY, vx:viewX, vy:viewY };
    sceneEl.setPointerCapture(e.pointerId);
  });
  sceneEl.addEventListener('pointermove', e => {
    if (!drag) return;
    viewY = drag.vy + (e.clientX - drag.x) * 0.5 * (mirror ? -1 : 1);
    viewX = Math.max(-89, Math.min(89, drag.vx - (e.clientY - drag.y) * 0.5));
    applyView();
  });
  const endDrag = () => { drag = null; };
  sceneEl.addEventListener('pointerup', endDrag);
  sceneEl.addEventListener('pointercancel', endDrag);
  // Keep touch drags from scrolling the page.
  sceneEl.addEventListener('touchmove', e => e.preventDefault(), { passive:false });

  /* ---------- Move animation ---------- */
  // Clockwise face turns, as rotations about the model axes (y up, z to the front).
  const TURN = { R:['x',-90], L:['x',90], U:['y',-90], D:['y',90], F:['z',-90], B:['z',90] };
  const animSpec = tok => {
    let [axis, ang] = TURN[tok[0]];
    if (tok.endsWith("'")) ang = -ang;
    else if (tok.endsWith("2")) ang = 180;
    return { axis, ang: rad(ang), letter: tok[0] };
  };
  const ease = t => t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2;
  let animDur = 620;
  // Turn the 9 pieces of a layer as one rigid group, then put them back at their
  // home spots; render() then recolours them, so the end of the turn is seamless.
  function animateMove(tok, dur = animDur){
    const { axis, ang, letter } = animSpec(tok);
    const pivot = new THREE.Group();
    root.add(pivot);
    const moving = cubies.filter(c => LAYER[letter](c.pos));
    moving.forEach(c => pivot.add(c.obj));         // pivot has no transform yet
    return new Promise(res => {
      const t0 = performance.now();
      function frame(now){
        const t = Math.min(1, (now - t0) / dur);
        pivot.rotation[axis] = ang * ease(t);
        renderer.render(scene, camera);
        if (t < 1) { requestAnimationFrame(frame); return; }
        moving.forEach(c => { root.add(c.obj); c.obj.position.set(...c.pos); c.obj.rotation.set(0,0,0); });
        root.remove(pivot);
        res();
      }
      requestAnimationFrame(frame);
    });
  }

  /* ---------- Trainer state ---------- */
  let current = null, state = null, idx = 0, busy = false, playing = false;
  let pendingCase = null;   // case picked while a move was animating

  // End of an animated step. If a case was picked mid-move, load it now
  // (never apply the finished move to the new case). Returns true if it did.
  function endBusy(){
    busy = false;
    if (pendingCase){ const c = pendingCase; pendingCase = null; loadCase(c); return true; }
    updateProgress();
    return false;
  }

  // Left-right mirror of a move (for display only; the engine is unchanged —
  // the cube is flipped with scaleX(-1) so an R turn reads as the mirrored move).
  const LRMAP = { R:'L', L:'R', U:'U', D:'D', F:'F', B:'B' };
  const mirrorTok = t => LRMAP[t[0]] + (t.slice(1)==='2' ? '2' : t.slice(1)==="'" ? '' : "'");
  const swapLR = s => s.replace(/\b(right|left)\b/g, m => m === 'right' ? 'left' : 'right');
  function refreshCaseText(){
    $('caseDesc').textContent = mirror ? swapLR(current.desc) : current.desc;
    renderAlgline();
  }

  function loadCase(c){
    stopPlay();
    if (busy){ pendingCase = c; return; }
    current = c;
    state = F.solvedState();
    F.invertAlg(c.toks).forEach(t => state = F.applyToken(state, t));
    idx = 0;
    render(state);
    $('caseTitle').textContent = `Case ${c.num} · ${c.group}`;
    $('casesLabel').textContent = `Case ${c.num}`;
    refreshCaseText();
    updateProgress();
    document.querySelectorAll('.case').forEach(el =>
      el.classList.toggle('active', +el.dataset.num === c.num));
  }
  function renderAlgline(){
    const line = $('algline'); line.innerHTML = '';
    current.toks.forEach((t, i) => {
      const s = document.createElement('span');
      s.className = 'mv' + (i < idx ? ' done' : '') + (i === idx ? ' next' : '');
      s.textContent = mirror ? mirrorTok(t) : t;
      line.appendChild(s);
    });
  }
  function updateProgress(){
    $('progress').textContent = `${idx} / ${current.toks.length}`;
    $('back').disabled = busy || idx === 0;
    $('fwd').disabled  = busy || idx === current.toks.length;
    $('play').innerHTML = playing
      ? '<i class="ph-fill ph-pause"></i>'
      : '<i class="ph-fill ph-play"></i>';
  }

  async function stepForward(){
    if (busy || idx >= current.toks.length) return false;
    busy = true; updateProgress();
    const tok = current.toks[idx];
    await animateMove(tok);
    state = F.applyToken(state, tok); idx++;
    render(state); renderAlgline();
    return !endBusy();
  }
  async function stepBack(){
    if (busy || idx <= 0) return;
    stopPlay();
    busy = true; updateProgress();
    const inv = F.invertTok(current.toks[idx - 1]);
    await animateMove(inv);
    state = F.applyToken(state, inv); idx--;
    render(state); renderAlgline();
    endBusy();
  }
  // Rewind: run the algorithm backwards quickly to the start position.
  async function reset(){
    if (busy) return;
    stopPlay();
    const fast = 150;
    while (idx > 0){
      busy = true; updateProgress();
      const inv = F.invertTok(current.toks[idx - 1]);
      await animateMove(inv, fast);
      state = F.applyToken(state, inv); idx--;
      render(state); renderAlgline();
      if (endBusy()) return;
    }
  }
  async function play(){
    if (playing){ stopPlay(); return; }
    if (idx >= current.toks.length) loadCase(current);
    playing = true; updateProgress();
    while (playing && idx < current.toks.length){
      if (!await stepForward()) break;
      await new Promise(r => setTimeout(r, Math.max(80, animDur * 0.35)));
    }
    playing = false; updateProgress();
  }
  function stopPlay(){ playing = false; if (current) updateProgress(); }

  /* ---------- Case drawer ---------- */
  function buildList(filter=''){
    const list = $('caselist'); list.innerHTML = '';
    const f = filter.trim().toLowerCase();
    let lastGroup = null;
    F.CASES.forEach(c => {
      const hay = (c.alg+' '+c.desc+' '+c.group+' case '+c.num).toLowerCase();
      if (f && !hay.includes(f)) return;
      if (c.group !== lastGroup){
        const h = document.createElement('div');
        h.className = 'grouphdr'; h.textContent = c.group;
        list.appendChild(h); lastGroup = c.group;
      }
      const el = document.createElement('div');
      el.className = 'case' + (current && current.num === c.num ? ' active' : '');
      el.dataset.num = c.num;
      el.innerHTML =
        `<div class="name"><span>Case ${c.num}</span><span>${c.toks.length} moves</span></div>`
        + `<div class="alg">${c.alg}</div>`
        + `<div class="cdesc">${c.desc}</div>`;
      el.onclick = () => { loadCase(c); closeDrawer(); };
      list.appendChild(el);
    });
  }
  const drawer = $('drawer'), backdrop = $('backdrop');
  function openDrawer(){ drawer.classList.add('open'); backdrop.classList.add('show'); }
  function closeDrawer(){ drawer.classList.remove('open'); backdrop.classList.remove('show'); }
  function toggleDrawer(){ drawer.classList.contains('open') ? closeDrawer() : openDrawer(); }

  /* ---------- Settings popover ---------- */
  const settings = $('settings'), settingsBtn = $('settingsBtn');
  const closeSettings = () => settings.classList.remove('open');
  settingsBtn.onclick = e => { e.stopPropagation(); settings.classList.toggle('open'); };
  document.addEventListener('pointerdown', e => {
    if (settings.classList.contains('open') &&
        !settings.contains(e.target) && !settingsBtn.contains(e.target))
      closeSettings();
  });

  /* ---------- Wire up ---------- */
  $('casesBtn').onclick   = toggleDrawer;
  $('drawerClose').onclick = closeDrawer;
  backdrop.onclick        = closeDrawer;
  $('fwd').onclick        = () => { stopPlay(); stepForward(); };
  $('back').onclick       = stepBack;
  $('reset').onclick      = reset;
  $('play').onclick       = play;
  $('speed').oninput      = e => { animDur = 1480 - (+e.target.value); };
  $('search').oninput     = e => buildList(e.target.value);
  animDur = 1480 - (+$('speed').value);

  $('mirrorBtn').onclick = () => {
    mirror = !mirror;
    $('mirrorBtn').classList.toggle('on', mirror);
    applyView();
    if (current) refreshCaseText();
  };

  /* ---------- Theme ---------- */
  const THEME_KEY = 'f2l-theme';
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const resolveTheme = pref => pref === 'system' ? (mq.matches ? 'dark' : 'light') : pref;
  function applyTheme(){
    const pref = localStorage.getItem(THEME_KEY) || 'system';
    document.documentElement.dataset.theme = resolveTheme(pref);
    document.querySelectorAll('#themeSeg button').forEach(b =>
      b.classList.toggle('on', b.dataset.themeChoice === pref));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = cssVar('--bg');
    refreshCubeTheme();
  }
  document.querySelectorAll('#themeSeg button').forEach(b =>
    b.onclick = () => { localStorage.setItem(THEME_KEY, b.dataset.themeChoice); applyTheme(); });
  mq.addEventListener('change', () => {
    if ((localStorage.getItem(THEME_KEY) || 'system') === 'system') applyTheme();
  });
  applyTheme();

  document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') {
      if (e.key === 'Escape'){ closeDrawer(); closeSettings(); }
      return;
    }
    if (e.key === 'ArrowRight'){ e.preventDefault(); stopPlay(); stepForward(); }
    else if (e.key === 'ArrowLeft'){ e.preventDefault(); stepBack(); }
    else if (e.key === ' '){ e.preventDefault(); play(); }
    else if (e.key === 'Escape'){ closeDrawer(); closeSettings(); }
  });

  buildList();
  fitCube();
  if (F.CASES.length) loadCase(F.CASES[0]);
  else $('caseTitle').textContent = 'No cases generated — check console.';
})();
