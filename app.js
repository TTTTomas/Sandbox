/* Cube Trainer — UI: puzzle plug-ins, 3D view (three.js), animation, controls.

   Puzzle plug-in API (classic scripts in puzzles/ register on window.PUZZLES):
     id, name, method, subtitle, notation?   labels
     views: [{ id, label, x, y }]           view angles (first = default)
     solvedState(), applyToken(state, tok), parseAlg(str), invertTok(tok), invertAlg(toks)
     CASES: [{ num, group, alg, toks, desc }]
   Its 3D model lives in models.js (buildModel). */
import * as THREE from 'three';
import { buildModel, DESIGNS } from './models.js?v=43';   // bump with app.js

(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const cssVar = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const store = {
    get(k){ try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v){ try { localStorage.setItem(k, v); } catch { /* private mode: not saved */ } },
  };
  const PUZZLE_ORDER = ['cube2', 'cube2Ortega', 'cube2CLL', 'cube3', 'skewbBeginner', 'skewb', 'pyraminx'].filter(id => window.PUZZLES && window.PUZZLES[id]);
  let P = window.PUZZLES[store.get('trainer-puzzle')] || window.PUZZLES.cube3 || window.PUZZLES[PUZZLE_ORDER[0]];

  /* ---------- Scene ---------- */
  const sceneEl = $('scene');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true });
  } catch (e) {
    sceneEl.textContent = 'The 3D puzzle needs WebGL, which this browser has turned off.';
    throw e;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  sceneEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 9.9);
  // The camera never moves (the puzzle rotates), so the lights sit on the viewer's
  // side: whatever faces the viewer keeps its true colour, top or bottom (the
  // Skewb is shown from below by default).
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc4c8d0, 2.2));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(1.5, 2.5, 9);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.5);
  fill.position.set(5, -2, 4);
  scene.add(fill);

  const root = new THREE.Group();          // whole puzzle; rotated by the view
  scene.add(root);
  let model = null;

  let frameQueued = false;
  function draw(){
    if (frameQueued) return;
    frameQueued = true;
    requestAnimationFrame(() => { frameQueued = false; renderer.render(scene, camera); });
  }
  function render(st){ model.render(st, current, idx); draw(); }
  window.addEventListener('puzzle-texture', draw);     // the logo texture has loaded
  function refreshCubeTheme(){ if (model){ model.setTheme(); draw(); } }

  /* ---------- View (rotate + responsive size) ---------- */
  let viewX = -30, viewY = -38, mirror = false;
  const rad = d => d * Math.PI / 180;
  function applyView(){
    root.rotation.set(rad(-viewX), rad(viewY), 0, 'XYZ');
    root.scale.x = mirror ? -1 : 1;
    draw();
  }
  // The canvas overhangs the layout box (see .scene canvas in the CSS) so the
  // puzzle can be drawn large and still never clip mid-turn or mid-drag.
  const OVERHANG = 1.36;
  function fitCube(){
    const size = Math.max(1, Math.round(sceneEl.clientWidth * OVERHANG));
    renderer.setSize(size, size, false);
    camera.aspect = 1;
    camera.updateProjectionMatrix();
    applyView();
  }
  window.addEventListener('resize', fitCube);

  // One view button (top left of the cube): after a drag it returns to the
  // current view; otherwise it moves on to the puzzle's next view.
  let viewIdx = 0, viewAnim = 0, nameTimer = 0;
  const atView = () => { const v = P.views[viewIdx]; return Math.abs(viewX - v.x) < 0.5 && Math.abs(viewY - v.y) < 0.5; };
  function updateViewBtn(){
    const back = !atView(), next = P.views[(viewIdx + 1) % P.views.length];
    const label = back ? `Back to ${P.views[viewIdx].label}` : `View: ${next.label}`;
    $('viewBtn').innerHTML = `<i class="ph ${back ? 'ph-cube-focus' : 'ph-camera-rotate'}"></i>`;
    $('viewBtn').title = label; $('viewBtn').setAttribute('aria-label', label);
    $('viewBtn').hidden = P.views.length < 2 && !back;
  }
  function showViewName(text){
    const el = $('viewName'); el.textContent = text; el.classList.add('show');
    clearTimeout(nameTimer); nameTimer = setTimeout(() => el.classList.remove('show'), 1300);
  }
  function setView(i, animate = true){
    viewIdx = i; const v = P.views[i], from = [viewX, viewY], t0 = performance.now(), id = ++viewAnim;
    let dy = v.y - from[1]; dy -= 360 * Math.round(dy / 360);          // turn the short way round
    const to = [v.x, from[1] + dy];
    const step = now => {
      if (id !== viewAnim) return;
      const k = animate ? Math.min(1, (now - t0) / 320) : 1, e = k < .5 ? 2*k*k : 1 - Math.pow(-2*k + 2, 2) / 2;
      viewX = from[0] + (to[0] - from[0]) * e; viewY = from[1] + (to[1] - from[1]) * e;
      if (k < 1) requestAnimationFrame(step); else { viewX = v.x; viewY = v.y; updateViewBtn(); }
      applyView();
    };
    step(t0);
  }
  $('viewBtn').onclick = () => {
    const i = atView() ? (viewIdx + 1) % P.views.length : viewIdx;
    setView(i); showViewName(P.views[i].label);
  };

  /* ---------- Dragging: the whole cube area, below the header down to the modes ----------
     The area is .stage, widened by its ::before (CSS). A drag starts here unless
     it begins on a button. What a drag does is decided when it starts (dragKind):
     for now always 'view' (rotate the whole puzzle); later a drag that starts on
     the puzzle itself can turn a side instead. A tap (no drag) pauses playback. */
  const stageEl = sceneEl.parentElement;
  let drag = null;
  const dragKind = e => 'view';
  stageEl.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    viewAnim++;                                   // a drag takes over from a view animation
    drag = { kind: dragKind(e), id: e.pointerId, x:e.clientX, y:e.clientY, vx:viewX, vy:viewY, t:performance.now(), moved:false };
    stageEl.setPointerCapture(e.pointerId);
  });
  stageEl.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) drag.moved = true;
    if (drag.kind === 'view'){
      viewY = drag.vy + (e.clientX - drag.x) * 0.5 * (mirror ? -1 : 1);
      viewX = Math.max(-89, Math.min(89, drag.vx - (e.clientY - drag.y) * 0.5));
      applyView();
    }
  });
  stageEl.addEventListener('pointerup', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && performance.now() - drag.t < 500 && playing) stopPlay();
    drag = null; updateViewBtn();
  });
  stageEl.addEventListener('pointercancel', () => { drag = null; updateViewBtn(); });
  // Keep touch drags in the area from scrolling the page.
  stageEl.addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, { passive:false });

  /* ---------- Move animation ---------- */
  const ease = t => t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2;
  let animDur = 620;
  // Turn the moving pieces as one rigid group, then put them back at their home
  // spots; render() then recolours them, so the end of the turn is seamless.
  function animateMove(tok, dur = animDur){
    const { axis, angle, pieces } = model.turn(tok);
    const pivot = new THREE.Group();
    model.group.add(pivot);
    pieces.forEach(o => pivot.add(o));              // pivot has no transform yet
    return new Promise(res => {
      const t0 = performance.now();
      function frame(now){
        const t = Math.min(1, (now - t0) / dur);
        pivot.quaternion.setFromAxisAngle(axis, angle * ease(t));
        renderer.render(scene, camera);
        if (t < 1) { requestAnimationFrame(frame); return; }
        pieces.forEach(o => model.group.add(o));
        model.settle(pieces);
        model.group.remove(pivot);
        res();
      }
      requestAnimationFrame(frame);
    });
  }

  /* ---------- Trainer state ---------- */
  let current = null, state = null, idx = 0, busy = false, playing = false;
  let pending = null;   // case or puzzle picked while a move was animating

  // End of an animated step. If a case or puzzle was picked mid-move, switch now
  // (never apply the finished move to the new case). Returns true if it did.
  function endBusy(){
    busy = false;
    if (pending){ const run = pending; pending = null; run(); return true; }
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

  /* ---------- Modes: learn (algorithm shown) and practice (hidden, rated) ---------- */
  // (practice was once split into practice and drill; a saved 'drill' is practice now)
  let mode = { learn:'learn', practice:'practice', drill:'practice' }[store.get('trainer-mode')] || 'learn';
  let shown = 0;                       // moves of the algorithm revealed so far
  const revealedCount = () => mode === 'learn' ? current.toks.length : Math.max(shown, idx);

  // Practice: the groups you include in the case menu; "Knew it" marks a case learned.
  // Per puzzle, saved on the device, keyed by the case's stable signature.
  const readSet = k => { try { return new Set(JSON.parse(store.get(k) || '[]')); } catch { return new Set(); } };
  const saveSet = (k, set) => store.set(k, JSON.stringify([...set]));
  let learned = new Set(), excluded = new Set();
  let skipLearned = store.get('trainer-skip-learned') !== 'false';
  const inScope = c => !excluded.has(c.group);
  const drillPool = () => P.CASES.filter(c => inScope(c) && !(skipLearned && learned.has(c.sig)));
  // After a dice roll the next case (Again / Knew it) is random too; after a
  // swipe or a pick from the list it is the next one in order.
  let shuffle = false;
  function randomCase(){
    const pool = mode === 'learn' ? P.CASES : drillPool();
    if (!pool.length){ updateModeUi(); return; }
    const others = pool.length > 1 && current ? pool.filter(c => c !== current) : pool;
    shuffle = true;
    loadCase(others[Math.floor(Math.random() * others.length)]);
  }
  function rate(knew){
    const before = browseList(), i = before.indexOf(current);
    if (knew) learned.add(current.sig); else learned.delete(current.sig);
    saveSet('trainer-learned-' + P.id, learned);
    buildList();
    if (shuffle){ randomCase(); return; }
    const pool = drillPool();
    if (!pool.length){ updateModeUi(); return; }
    // the next case in order after this one that is still in the selection
    const order = i < 0 ? before : before.slice(i + 1).concat(before.slice(0, i + 1));
    loadCase(order.find(c => c !== current && pool.includes(c)) || pool.find(c => c !== current) || pool[0]);
  }
  function updateModeUi(){
    document.body.classList.toggle('mode-learn', mode === 'learn');
    document.body.classList.toggle('mode-practice', mode === 'practice');
    document.querySelectorAll('#modeSeg button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
    if (!current) return;
    updateCasePos();
    const all = revealedCount() >= current.toks.length;
    $('revealRow').hidden = mode === 'learn' || all;
    $('rateRow').hidden = mode !== 'practice' || !all;
    const scope = P.CASES.filter(inScope), done = scope.filter(c => learned.has(c.sig)).length;
    $('drillStat').hidden = mode !== 'practice';
    $('drillStat').textContent = !drillPool().length
      ? (scope.length ? `All ${scope.length} cases in your selection are learned. Reset learned cases or include more groups in the case menu.`
                      : 'No groups selected. Include some in the case menu.')
      : `${done} / ${scope.length} learned in your selection`;
  }
  function setMode(m){
    if (m === mode){ if (m === 'practice') slideCase(1, true); return; }   // tap Practice again: a random case
    mode = m; store.set('trainer-mode', m);
    updateModeUi();
    if (current) loadCase(current);
  }

  // at: start this many moves into the algorithm (from a link)
  function loadCase(c, at = 0){
    stopPlay();
    if (busy){ pending = () => loadCase(c, at); return; }
    current = c;
    if (c.start) state = JSON.parse(JSON.stringify(c.start));   // the puzzle's own start position
    else {                                                       // or: the case is the algorithm undone
      state = P.solvedState();
      P.invertAlg(c.toks).forEach(t => state = P.applyToken(state, t));
    }
    idx = Math.max(0, Math.min(c.toks.length, at | 0));
    for (let i = 0; i < idx; i++) state = P.applyToken(state, c.toks[i]);
    shown = 0;
    render(state);
    $('caseTitle').textContent = c.title ? `${c.title}` : `Case ${c.num} · ${c.group}`;
    $('casesLabel').textContent = `${P.name} · ${c.title ? c.title.split(' · ')[0] : c.num}`;
    store.set('trainer-case-' + P.id, String(c.num));
    refreshCaseText();
    updateProgress();
    updateModeUi();
    document.querySelectorAll('.case').forEach(el =>
      el.classList.toggle('active', +el.dataset.num === c.num));
    syncUrl(true);
  }

  /* ---------- The address: ?puzzle=…&case=…&move=… ----------
     Follows what is shown, so a link opens the same puzzle, method, case and
     move. A new case or puzzle is a history step (back returns to it); moving
     through the algorithm only updates the current address. */
  let restoring = false, urlTimer = 0;
  function urlFor(){
    const q = new URLSearchParams({ puzzle: P.id, case: current.num });
    if (idx) q.set('move', idx);
    return location.pathname + '?' + q;
  }
  function syncUrl(newStep = false){
    if (!current) return;
    clearTimeout(urlTimer);
    const write = () => {
      const url = urlFor();
      if (url === location.pathname + location.search) return;
      try {
        if (newStep && !restoring) history.pushState(null, '', url);
        else history.replaceState(null, '', url);
      } catch { /* too many history updates: skip this one */ }
    };
    // moves are written a moment later, so playing an algorithm doesn't flood the history API
    if (newStep) write(); else urlTimer = setTimeout(write, 250);
  }
  function readUrl(){
    const q = new URLSearchParams(location.search), id = q.get('puzzle');
    if (!id || !window.PUZZLES[id] || !PUZZLE_ORDER.includes(id)) return null;
    return { id, num: +q.get('case') || null, move: +q.get('move') || 0 };
  }
  function openFromUrl(u){
    restoring = true;
    if (u.id !== P.id) switchPuzzle(u.id, u.num, u.move);
    else loadCase(P.CASES.find(c => c.num === u.num) || current || P.CASES[0], u.move);
    restoring = false;
    syncUrl();
  }
  window.addEventListener('popstate', () => { const u = readUrl(); if (u) openFromUrl(u); });
  function renderAlgline(){
    const line = $('algline'); line.innerHTML = '';
    const open = revealedCount();
    const rw = document.createElement('button');
    rw.className = 'mv rewind' + (idx === 0 ? ' at' : '');
    rw.title = 'Back to the start'; rw.setAttribute('aria-label', 'Back to the start');
    rw.innerHTML = '<i class="ph ph-arrow-counter-clockwise"></i>';
    rw.onclick = reset;
    line.appendChild(rw);
    current.toks.forEach((t, i) => {
      const s = document.createElement('button');
      const hidden = i >= open;
      s.className = 'mv' + (i < idx ? ' done' : '') + (i === idx ? ' next' : '') + (hidden ? ' hidden' : '');
      s.textContent = hidden ? '?' : (mirror ? mirrorTok(t) : t);
      if (hidden) s.disabled = true;
      else { s.title = 'Play to here'; s.onclick = () => goTo(i + 1); }
      line.appendChild(s);
    });
    if (mode !== 'learn') updateModeUi();
  }
  function hint(){ if (mode !== 'learn'){ shown = Math.min(current.toks.length, revealedCount() + 1); renderAlgline(); } }
  function revealAll(){ if (mode !== 'learn'){ shown = current.toks.length; renderAlgline(); } }
  function updateProgress(){
    $('back').disabled = idx === 0 && !playing;
    $('fwd').disabled  = idx === current.toks.length && !playing;
  }

  async function stepForward(){
    if (busy || idx >= current.toks.length) return false;
    busy = true; updateProgress();
    const tok = current.toks[idx];
    await animateMove(tok);
    state = P.applyToken(state, tok); idx++;
    render(state); renderAlgline(); syncUrl();
    return !endBusy();
  }
  async function stepBackOnce(dur){
    if (busy || idx <= 0) return false;
    busy = true; updateProgress();
    const inv = P.invertTok(current.toks[idx - 1]);
    await animateMove(inv, dur);
    state = P.applyToken(state, inv); idx--;
    render(state); renderAlgline(); syncUrl();
    return !endBusy();
  }
  async function stepBack(){ stopPlay(); await stepBackOnce(); }

  // Play to a position in the algorithm (0 = start), forwards or backwards.
  // Called again while it runs, it just changes where to stop.
  let target = 0, fastRun = false;
  async function goTo(t, fast = false){
    target = t; fastRun = fast;
    if (playing) return;
    if (busy) await new Promise(r => { const w = () => busy ? setTimeout(w, 20) : r(); w(); });
    playing = true; updateProgress();
    const c = current;
    while (playing && current === c && idx !== target){
      const ok = idx < target ? await stepForward() : await stepBackOnce(fastRun ? 150 : undefined);
      if (!ok) break;
      if (idx !== target && !fastRun) await new Promise(r => setTimeout(r, Math.max(80, animDur * 0.35)));
    }
    playing = false; if (current) updateProgress();
  }
  const reset = () => goTo(0, true);           // rewind quickly to the start position
  function play(){                             // space: play to the end (again from the start if there)
    if (playing){ stopPlay(); return; }
    if (idx >= current.toks.length) loadCase(current);
    goTo(current.toks.length);
  }
  function stopPlay(){ playing = false; if (current) updateProgress(); }

  /* ---------- Case drawer ---------- */
  function buildList(filter=''){
    const list = $('caselist'); list.innerHTML = '';
    // steps solved by feel: a collapsed heading with tips, no cases
    for (const st of (P.steps || []).filter(x => x.intuitive)){
      const d = document.createElement('details');
      d.className = 'intuitive';
      d.innerHTML = `<summary><span></span> <span class="tag">intuitive</span></summary><p></p>`;
      d.querySelector('summary span').textContent = st.group;
      d.querySelector('p').textContent = st.text;
      list.appendChild(d);
    }
    const f = filter.trim().toLowerCase();
    let lastGroup = null;
    P.CASES.forEach(c => {
      const hay = (c.alg+' '+c.desc+' '+c.group+' case '+c.num).toLowerCase();
      if (f && !hay.includes(f)) return;
      if (c.group !== lastGroup){
        const h = document.createElement('div'), g = c.group;
        h.className = 'grouphdr' + (excluded.has(g) ? ' off' : '');
        // in practice, tapping a group header includes/excludes it
        h.innerHTML = `<span class="incl"><i class="ph ${excluded.has(g) ? 'ph-square' : 'ph-check-square'}"></i></span><span></span>`;
        h.lastChild.textContent = g;
        h.onclick = () => {
          if (mode !== 'practice') return;
          excluded.has(g) ? excluded.delete(g) : excluded.add(g);
          saveSet('trainer-excluded-' + P.id, excluded);
          buildList(); updateModeUi();
        };
        list.appendChild(h); lastGroup = g;
      }
      const el = document.createElement('div');
      el.className = 'case' + (current && current.num === c.num ? ' active' : '') + (excluded.has(c.group) ? ' off' : '');
      el.dataset.num = c.num;
      el.innerHTML =
        `<div class="name"><span>${c.title ? c.title : 'Case ' + c.num}${learned.has(c.sig) ? ' <span class="lbadge" title="Learned">✓</span>' : ''}</span>`
        + `<span>${c.toks.length} moves</span></div>`
        + `<div class="alg">${c.alg}</div>`
        + `<div class="cdesc">${c.desc}</div>`;
      el.onclick = () => { shuffle = false; loadCase(c); closeDrawer(); };
      list.appendChild(el);
    });
  }
  // puzzle switch at the top of the case drawer
  // Two rows: the puzzle (3x3, Skewb, Pyraminx), then its method (Beginner,
  // Advanced) when it has more than one. Each puzzle remembers its last method.
  const PUZZLE_NAMES = [...new Set(PUZZLE_ORDER.map(id => window.PUZZLES[id].name))];
  const methodsOf = name => PUZZLE_ORDER.filter(id => window.PUZZLES[id].name === name);
  const methodLabel = q => !q.level ? q.method : q.level === q.method ? q.level : `${q.level} · ${q.method}`;
  function buildPuzzleSwitch(){
    const seg = $('puzzleSeg'); seg.innerHTML = '';
    for (const name of PUZZLE_NAMES){
      const b = document.createElement('button');
      b.textContent = name;
      b.classList.toggle('on', P.name === name);
      b.onclick = () => {
        if (P.name === name) return;
        const ids = methodsOf(name), saved = store.get('trainer-method-' + name);
        switchPuzzle(ids.includes(saved) ? saved : ids[0]);
      };
      seg.appendChild(b);
    }
    const mseg = $('methodSeg'), ids = methodsOf(P.name);
    mseg.innerHTML = '';
    mseg.hidden = ids.length < 2;
    for (const id of ids){
      const b = document.createElement('button');
      b.textContent = methodLabel(window.PUZZLES[id]);
      b.classList.toggle('on', P.id === id);
      b.onclick = () => switchPuzzle(id);
      mseg.appendChild(b);
    }
  }
  function switchPuzzle(id, caseNum = null, move = 0){
    stopPlay();
    if (busy){ pending = () => switchPuzzle(id, caseNum, move); return; }
    P = window.PUZZLES[id];
    store.set('trainer-puzzle', id);
    store.set('trainer-method-' + P.name, id);
    rebuildModel();
    $('puzzleSub').textContent = `${P.name} · ${P.method} · ${P.subtitle}`;
    $('notation').textContent = P.notation || '';         // same for every case of this method
    document.title = `${P.name} ${P.method} · Cube Trainer`;
    buildPuzzleSwitch();
    viewAnim++; viewIdx = 0;
    [viewX, viewY] = [P.views[0].x, P.views[0].y];
    updateViewBtn();
    current = null; shuffle = false;
    learned = readSet('trainer-learned-' + P.id);
    excluded = readSet('trainer-excluded-' + P.id);
    buildList();
    const saved = caseNum || +store.get('trainer-case-' + P.id);
    loadCase(P.CASES.find(c => c.num === saved) || P.CASES[0], move);
    applyView();
  }

  /* ---------- Design (stickers / stickerless) ---------- */
  let design = DESIGNS.some(d => d.id === store.get('trainer-design')) ? store.get('trainer-design') : 'stickers';
  // redraw: only when the state belongs to this puzzle (design change, not a puzzle switch)
  function rebuildModel(redraw = false){
    if (model) root.remove(model.root || model.group);
    model = buildModel(P, cssVar, design);
    root.add(model.root || model.group);
    model.setTheme();
    if (redraw && state) render(state);
  }
  function setDesign(id){
    if (busy){ pending = () => setDesign(id); return; }
    design = id; store.set('trainer-design', id);
    document.querySelectorAll('#designSeg button').forEach(b => b.classList.toggle('on', b.dataset.design === id));
    rebuildModel(true);
  }
  (function buildDesignSwitch(){
    const seg = $('designSeg');
    for (const d of DESIGNS){
      const b = document.createElement('button');
      b.dataset.design = d.id; b.textContent = d.label;
      b.classList.toggle('on', d.id === design);
      b.onclick = () => setDesign(d.id);
      seg.appendChild(b);
    }
  })();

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
  document.querySelectorAll('#modeSeg button').forEach(b => b.onclick = () => setMode(b.dataset.mode));
  $('diceBtn').onclick = () => slideCase(1, true);
  $('hintBtn').onclick   = hint;
  $('revealBtn').onclick = revealAll;
  $('knewBtn').onclick   = () => rate(true);
  $('againBtn').onclick  = () => rate(false);
  $('skipLearned').checked = skipLearned;
  $('skipLearned').onchange = e => {
    skipLearned = e.target.checked; store.set('trainer-skip-learned', String(skipLearned)); updateModeUi();
  };
  $('resetLearned').onclick = () => {
    if (!learned.size || !confirm(`Forget the ${learned.size} learned ${P.name} case${learned.size > 1 ? 's' : ''}?`)) return;
    learned.clear(); saveSet('trainer-learned-' + P.id, learned); buildList(); updateModeUi();
  };
  $('casesBtn').onclick   = toggleDrawer;
  $('drawerClose').onclick = closeDrawer;
  backdrop.onclick        = closeDrawer;
  $('fwd').onclick        = () => { stopPlay(); stepForward(); };
  $('back').onclick       = stepBack;
  $('speed').oninput      = e => { animDur = 1480 - (+e.target.value); };
  $('search').oninput     = e => buildList(e.target.value);
  animDur = 1480 - (+$('speed').value);


  /* ---------- Theme ---------- */
  /* ---------- Accent colour: a cube colour, or a muted one (CSS: [data-accent]) ---------- */
  const ACCENT_KEY = 'trainer-accent';
  function applyAccent(){
    let a = store.get(ACCENT_KEY) || 'green';
    if (!document.querySelector(`.swatches [data-accent="${a}"]`)) a = 'green';
    document.documentElement.dataset.accent = a;
    document.querySelectorAll('.swatches [data-accent]').forEach(b => {
      b.classList.toggle('on', b.dataset.accent === a);
      b.setAttribute('aria-pressed', String(b.dataset.accent === a));
    });
  }
  document.querySelectorAll('.swatches [data-accent]').forEach(b =>
    b.onclick = () => { store.set(ACCENT_KEY, b.dataset.accent); applyAccent(); });
  applyAccent();

  /* ---------- Lights: a random set of soft coloured glows behind the page ---------- */
  // Each press of the dice: 2-4 lights in cube colours, anywhere on the page,
  // with a random overall strength. Saved as the CSS background itself.
  const LIGHTS_KEY = 'trainer-lights';
  const LIGHT_COLOURS = [[232,32,44], [255,122,26], [255,210,31], [25,179,74], [47,111,232], [255,255,255]];
  const rnd = (a, b) => a + Math.random() * (b - a);
  function rollLights(){
    const n = 2 + Math.floor(Math.random() * 3), strength = rnd(0.22, 0.7);
    const cols = LIGHT_COLOURS.slice().sort(() => Math.random() - 0.5).slice(0, n);
    return cols.map(([r, g, b]) => {
      const size = Math.round(rnd(35, 75)), a = (strength * rnd(0.6, 1)).toFixed(2);
      return `radial-gradient(${size}vmax ${size}vmax at ${Math.round(rnd(0, 100))}% ${Math.round(rnd(0, 100))}%, `
           + `rgba(${r},${g},${b},${a}), transparent 65%)`;
    }).join(', ');
  }
  function applyLights(){
    const l = store.get(LIGHTS_KEY);
    if (l) document.documentElement.style.setProperty('--lights', l);
    else document.documentElement.style.removeProperty('--lights');
    $('lightsOff').classList.toggle('on', !l);
  }
  $('lightsRoll').onclick = () => { store.set(LIGHTS_KEY, rollLights()); applyLights(); };
  $('lightsOff').onclick = () => { store.set(LIGHTS_KEY, ''); applyLights(); };
  applyLights();

  const THEME_KEY = 'f2l-theme';
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const resolveTheme = pref => pref === 'system' ? (mq.matches ? 'dark' : 'light') : pref;
  function applyTheme(){
    const pref = store.get(THEME_KEY) || 'system';
    document.documentElement.dataset.theme = resolveTheme(pref);
    document.querySelectorAll('#themeSeg button').forEach(b =>
      b.classList.toggle('on', b.dataset.themeChoice === pref));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = cssVar('--bg');
    refreshCubeTheme();
  }
  document.querySelectorAll('#themeSeg button').forEach(b =>
    b.onclick = () => { store.set(THEME_KEY, b.dataset.themeChoice); applyTheme(); });
  mq.addEventListener('change', () => {
    if ((store.get(THEME_KEY) || 'system') === 'system') applyTheme();
  });
  applyTheme();

  /* ---------- Next / previous case: swipe the case card, or ↑ ↓ ---------- */
  // Learn: every case in list order. Practice: the cases in your selection
  // (included groups, minus learned ones if skipped), in list order. The dice
  // on the card picks a random case instead.
  function browseList(){
    if (mode === 'learn') return P.CASES;
    const pool = drillPool();
    if (current && !pool.includes(current)) return P.CASES.filter(c => c === current || pool.includes(c));
    return pool.length ? pool : [current].filter(Boolean);
  }
  function updateCasePos(){
    const l = browseList(), i = l.indexOf(current);
    $('casePos').textContent = i < 0 ? '' : `${i + 1} / ${l.length}`;
  }
  function stepCase(dir){
    const l = browseList(), i = l.indexOf(current);
    if (!l.length) return;
    shuffle = false;
    loadCase(l[i < 0 ? (dir > 0 ? 0 : l.length - 1) : (i + dir + l.length) % l.length]);
  }
  const card = document.querySelector('.infobar');
  function slideCase(dir, random = false){
    const w = card.offsetWidth;
    card.style.transition = 'transform .14s ease-in, opacity .14s ease-in';
    card.style.transform = `translateX(${-dir * w}px)`; card.style.opacity = '0';
    setTimeout(() => {
      random ? randomCase() : stepCase(dir);
      card.style.transition = 'none';
      card.style.transform = `translateX(${dir * w * 0.6}px)`;
      card.offsetWidth;                                   // apply before animating in
      card.style.transition = 'transform .18s ease-out, opacity .18s ease-out';
      card.style.transform = ''; card.style.opacity = '';
    }, 140);
  }
  function snapBack(){
    card.style.transition = 'transform .18s ease-out, opacity .18s ease-out';
    card.style.transform = ''; card.style.opacity = '';
  }
  {
    let sx = null, sy = 0, dx = 0, axis = null, swallowClick = false;
    card.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      sx = e.clientX; sy = e.clientY; dx = 0; axis = null;
    });
    card.addEventListener('pointermove', e => {
      if (sx === null) return;
      dx = e.clientX - sx; const dy = e.clientY - sy;
      if (!axis && Math.hypot(dx, dy) > 10){
        axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
        if (axis === 'x') card.setPointerCapture(e.pointerId);
      }
      if (axis === 'x'){
        card.style.transition = 'none';
        card.style.transform = `translateX(${dx}px)`;
        card.style.opacity = String(Math.max(0.35, 1 - Math.abs(dx) / 360));
      }
    });
    const end = () => {
      if (sx === null) return;
      if (axis === 'x'){
        swallowClick = true; setTimeout(() => swallowClick = false, 0);
        if (Math.abs(dx) > Math.min(70, card.offsetWidth * 0.2)) slideCase(dx < 0 ? 1 : -1); else snapBack();
      }
      sx = null; axis = null;
    };
    card.addEventListener('pointerup', end);
    card.addEventListener('pointercancel', () => { if (axis === 'x') snapBack(); sx = null; axis = null; });
    card.addEventListener('click', e => { if (swallowClick){ e.stopPropagation(); e.preventDefault(); } }, true);
  }

  document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') {
      if (e.key === 'Escape'){ closeDrawer(); closeSettings(); }
      return;
    }
    if (e.key === 'ArrowRight'){ e.preventDefault(); stopPlay(); stepForward(); }
    else if (e.key === 'ArrowLeft'){ e.preventDefault(); stepBack(); }
    else if (e.key === 'ArrowDown'){ e.preventDefault(); slideCase(1); }
    else if (e.key === 'ArrowUp'){ e.preventDefault(); slideCase(-1); }
    else if (e.key === ' '){ e.preventDefault(); play(); }
    else if (e.key === 'h') hint();
    else if (e.key === 'Enter') revealAll();
    else if (e.key === 'Escape'){ closeDrawer(); closeSettings(); }
  });

  fitCube();
  // A link opens its puzzle, case and move, in Practice. A reload of this tab
  // (the session remembers the visit) keeps the mode you were in.
  const fromUrl = readUrl();
  let visited = false;
  try { visited = !!sessionStorage.getItem('trainer-visited'); sessionStorage.setItem('trainer-visited', '1'); } catch {}
  if (fromUrl && !visited){ mode = 'practice'; store.set('trainer-mode', mode); }
  restoring = true;
  if (fromUrl) switchPuzzle(fromUrl.id, fromUrl.num, fromUrl.move); else switchPuzzle(P.id);
  restoring = false;
})();
