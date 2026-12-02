/* 3D models for each puzzle plug-in (three.js).

   buildModel(P, cssVar, design) returns:
     group            THREE.Group holding every piece; turns happen in its frame
     root             (optional) the object to add to the scene, if not group itself
     render(state, c, idx) recolour the pieces from an engine state (c: current case and
                      idx: moves done, both optional; used to turn the logo with its piece)
     setTheme()       re-read theme colours (piece body, dimmed faces)
     turn(tok)        { axis: unit THREE.Vector3, angle: radians, pieces: Object3D[] }
     settle(pieces)   put turned pieces back at their home spots (render() then recolours)

   design: 'stickers'    black pieces with inset, rounded stickers
           'stickerless' coloured plastic: each part of a piece's surface takes the
                         colour of the face it belongs to, so colour runs over the
                         rounded edges; the inside and the gaps are light plastic.

   A turn is animated by rotating the listed pieces about the axis; afterwards the
   pieces go back home and are recoloured, so every model only needs fixed pieces
   at fixed spots plus a colour lookup. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const rad = d => d * Math.PI / 180;
const stickerMaterial = () => new THREE.MeshStandardMaterial({
  roughness:0.4, metalness:0, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2,
});
const bodyMaterial = () => new THREE.MeshStandardMaterial({ roughness:0.55, metalness:0 });
const plasticMaterial = () => new THREE.MeshStandardMaterial({ roughness:0.42, metalness:0, vertexColors:true });

// stickerless plastic: inner/gap colour and the colour of dimmed ("off") faces
const SL_CORE = '#e6e5e0';
const SL_DIM  = '#80868f';

export const DESIGNS = [ { id:'stickers', label:'Stickers' }, { id:'stickerless', label:'Stickerless' } ];

// convex polygon (2D points, counter-clockwise) with rounded corners
function roundedPolygonShape(pts, r){
  const s = new THREE.Shape(), n = pts.length;
  for (let i=0;i<n;i++){
    const p = pts[i], a = pts[(i+n-1)%n], b = pts[(i+1)%n];
    const la = Math.hypot(a.x-p.x, a.y-p.y), lb = Math.hypot(b.x-p.x, b.y-p.y);
    const t = Math.min(r, la*0.45, lb*0.45);
    const from = new THREE.Vector2(p.x + (a.x-p.x)*t/la, p.y + (a.y-p.y)*t/la);
    const to   = new THREE.Vector2(p.x + (b.x-p.x)*t/lb, p.y + (b.y-p.y)*t/lb);
    if (i === 0) s.moveTo(from.x, from.y); else s.lineTo(from.x, from.y);
    s.quadraticCurveTo(p.x, p.y, to.x, to.y);
  }
  s.closePath();
  return s;
}

/* Stickerless colouring. geo must be non-indexed. Each vertex is given an owner
   once from its (smooth) normal: ownerOf(normal) -> face direction, or null for
   the inside. Colouring per vertex rather than per triangle lets the colour edge
   follow the rounded surface smoothly. paint(colourOf) fills the vertex colours:
   colourOf(owner) -> THREE.Color. */
function paintable(geo, ownerOf){
  const nrm = geo.attributes.normal, count = nrm.count, owners = new Array(count), v = new THREE.Vector3();
  for (let i = 0; i < count; i++) owners[i] = ownerOf(v.fromBufferAttribute(nrm, i).normalize());
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  return colourOf => {
    const arr = geo.attributes.color.array;
    for (let i = 0; i < count; i++){ const c = colourOf(owners[i]); arr[3*i] = c.r; arr[3*i+1] = c.g; arr[3*i+2] = c.b; }
    geo.attributes.color.needsUpdate = true;
  };
}
/* ---------------- The logo, printed on one piece ----------------
   P.LOGO names the piece: { colours } (its sticker colours, any order) or { at }
   (a fixed position, for pieces that never move), the colour of the face to print
   on (face), and optionally the colour of a neighbouring face the logo's top
   points toward (up). Without that, a top face's logo faces the back edge, a
   bottom face's the front edge and a side face's the top, so it reads upright
   in the usual views. The texture is drawn once from assets/logo.svg; a
   'puzzle-texture' event asks the app to redraw when it has loaded. */
let logoTexture = null;
function logoMap(){
  if (logoTexture) return logoTexture;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
  logoTexture = new THREE.CanvasTexture(canvas);
  logoTexture.colorSpace = THREE.SRGBColorSpace;
  logoTexture.anisotropy = 4;
  const img = new Image();
  img.onload = () => {
    canvas.getContext('2d').drawImage(img, 0, 0, 512, 512);
    logoTexture.needsUpdate = true;
    window.dispatchEvent(new Event('puzzle-texture'));
  };
  img.src = new URL('./assets/logo.svg', import.meta.url).href;
  return logoTexture;
}
const logoGeo = new THREE.PlaneGeometry(1, 1);
const colourKey = f => Object.values(f).sort().join('');
const DEFAULT_UP = { '+y':[0,0,-1], '-y':[0,0,1], '+x':[0,1,0], '-x':[0,1,0], '+z':[0,1,0], '-z':[0,1,0] };
function makeLogo(P){
  if (!P.LOGO) return null;
  const mesh = new THREE.Mesh(logoGeo, new THREE.MeshStandardMaterial({
    map: logoMap(), transparent:true, depthWrite:false, roughness:0.4, metalness:0,
    polygonOffset:true, polygonOffsetFactor:-4, polygonOffsetUnits:-4,
  }));
  mesh.matrixAutoUpdate = false;
  return {
    // which piece (state key) carries it now, and on which face
    find(state){
      const L = P.LOGO;
      const key = L.at || Object.keys(state).find(k => colourKey(state[k]) === L.colours);
      if (!key) return null;
      const f = state[key], face = Object.keys(f).find(d => f[d] === L.face);
      if (!face) return null;
      const upFace = L.up && Object.keys(f).find(d => f[d] === L.up);
      return { key, face, upFace };
    },
    // print it on obj: centred at c (local), facing n, top toward up, this wide
    place(obj, c, n, up, size, visible){
      if (mesh.parent !== obj) obj.add(mesh);
      const u = up.clone().addScaledVector(n, -up.dot(n)).normalize();
      const r = new THREE.Vector3().crossVectors(u, n);
      mesh.matrix.makeBasis(r.multiplyScalar(size), u.multiplyScalar(size), n.clone())
        .setPosition(c.clone().addScaledVector(n, 0.006));
      mesh.visible = visible;
    },
    hide(){ mesh.visible = false; },
    /* Which way the logo's top points now. The engine state doesn't record how a
       one-colour centre is twisted, so: at the end of the case's algorithm the
       logo is upright (baseUp); replay the algorithm backwards to the current
       move (idx), turning the logo's direction whenever its piece turns.
       moved(tok, key) -> { axis, angle } if that turn moves the piece at key. */
    upNow(state, cs, idx, baseUp, moved, free = []){
      const toks = cs && cs.toks;
      if (!toks || idx == null) return baseUp(this.find(state));
      // own turns (free) lead away from the algorithm: undo them first
      let s0 = state;
      for (let i = free.length - 1; i >= 0; i--) s0 = P.applyToken(s0, P.invertTok(free[i]));
      let s = s0;
      for (let i = idx; i < toks.length; i++) s = P.applyToken(s, toks[i]);
      let at = this.find(s);
      if (!at) return baseUp(this.find(state));
      const up = baseUp(at).clone();
      for (let i = toks.length - 1; i >= idx; i--){
        const inv = P.invertTok(toks[i]), t = moved(inv, at.key);
        if (t) up.applyAxisAngle(t.axis, t.angle);
        s = P.applyToken(s, inv); at = this.find(s);
        if (!at) return baseUp(this.find(state));
      }
      for (const tok of free){                     // then the own turns again
        const t = moved(tok, at.key);
        if (t) up.applyAxisAngle(t.axis, t.angle);
        s = P.applyToken(s, tok); at = this.find(s);
        if (!at) return baseUp(this.find(state));
      }
      return up;
    },
  };
}

const colourCache = new Map();
const col = hex => { if (!colourCache.has(hex)) colourCache.set(hex, new THREE.Color(hex)); return colourCache.get(hex); };

export function buildModel(P, cssVar, design = 'stickers'){
  const stickerless = design === 'stickerless';
  const m = P.model || P.id;
  return m === 'skewb' ? skewbModel(P, cssVar, stickerless)
       : m === 'pyraminx' ? pyraminxModel(P, cssVar, stickerless)
       // a 2x2 is the corners of a 3x3 pushed together: half the spacing, drawn larger
       : m === 'cube2' ? cube3Model(P, cssVar, stickerless, { spacing: 0.5, size: 1.45, logo: 0.61 })
       : cube3Model(P, cssVar, stickerless);
}

/* The piece and face under a ray (for turning a side by dragging it):
   { pos: grid position, n: the face's outward direction, point }, in the
   turning group's coordinates, or null. The face is the piece's outer side the
   point lies furthest out on. */
function pickPiece(ray, group, pieces, outerDirs, dirOf = d => DIRS[d]){
  for (const h of ray.intersectObjects(group.children, true)){
    let o = h.object;
    while (o && o.parent !== group) o = o.parent;
    const c = pieces.find(q => q.obj === o);
    if (!c) continue;
    const point = group.worldToLocal(h.point.clone()), off = point.clone().sub(o.position);
    let best = null, bd = -Infinity;
    for (const d of outerDirs(c.pos)){ const x = off.dot(new THREE.Vector3(...dirOf(d)).normalize()); if (x > bd){ bd = x; best = d; } }
    return best && { pos: c.pos, n: new THREE.Vector3(...dirOf(best)).normalize(), point };
  }
  return null;
}

const DIRS = { '+x':[1,0,0], '-x':[-1,0,0], '+y':[0,1,0], '-y':[0,-1,0], '+z':[0,0,1], '-z':[0,0,-1] };

/* ---------------- 3x3: rounded dice pieces ---------------- */
function cube3Model(P, cssVar, stickerless, { spacing = 1, size = 1, logo: logoScale = 0.68 } = {}){
  const { COLORS, HOMES, outerDirs, LAYER, vkey, isTracked } = P;
  const PIECE = 0.995, BEVEL = 0.10, STICKER = 0.84, ST_ROUND = 0.09, LIFT = 0.004;

  const root = new THREE.Group();
  root.scale.setScalar(size);
  const group = new THREE.Group();        // turns happen in here
  root.add(group);
  const home = p => p.map(v => v * spacing);
  const bodyMat = stickerless ? plasticMaterial() : bodyMaterial();
  const sharedBody = stickerless ? null : new RoundedBoxGeometry(PIECE, PIECE, PIECE, 4, BEVEL);
  const h = STICKER/2;
  const sq = [[-h,-h],[h,-h],[h,h],[-h,h]].map(([x,y]) => new THREE.Vector2(x,y));
  const stickerGeo = new THREE.ShapeGeometry(roundedPolygonShape(sq, ST_ROUND), 8);
  const OUT = PIECE/2 + LIFT;
  const POSE = {
    '+x': [[ OUT,0,0], [0,  Math.PI/2, 0]], '-x': [[-OUT,0,0], [0, -Math.PI/2, 0]],
    '+y': [[0, OUT,0], [-Math.PI/2, 0, 0]], '-y': [[0,-OUT,0], [ Math.PI/2, 0, 0]],
    '+z': [[0,0, OUT], [0, 0, 0]],          '-z': [[0,0,-OUT], [0, Math.PI, 0]],
  };
  const DIRVEC = Object.fromEntries(Object.entries(DIRS).map(([d, v]) => [d, new THREE.Vector3(...v)]));
  const stickerJobs = [];
  const pieces = HOMES.map(p => {
    const obj = new THREE.Group();
    obj.position.set(...home(p));
    const outer = outerDirs(p), faces = {};
    let paint = null;
    if (stickerless){
      // own geometry per piece; each triangle belongs to the nearest face direction
      const geo = new RoundedBoxGeometry(PIECE, PIECE, PIECE, 4, BEVEL).toNonIndexed();
      paint = paintable(geo, n => {
        let best = null, bd = -2;
        for (const d in DIRVEC){ const x = n.dot(DIRVEC[d]); if (x > bd){ bd = x; best = d; } }
        return outer.includes(best) ? best : null;
      });
      obj.add(new THREE.Mesh(geo, bodyMat));
    } else {
      obj.add(new THREE.Mesh(sharedBody, bodyMat));
      outer.forEach(d => {
        const mat = stickerMaterial(), m = new THREE.Mesh(stickerGeo, mat);
        m.position.set(...POSE[d][0]); m.rotation.set(...POSE[d][1]);
        obj.add(m); faces[d] = mat;
      });
    }
    group.add(obj);
    return { pos:p, key:vkey(p), obj, faces, paint };
  });

  // the logo: a share of the sticker's width (3x3 0.68, 2x2 0.61)
  const logo = makeLogo(P), LOGO_SIZE = STICKER * logoScale;
  const baseUp = at => at.upFace ? DIRVEC[at.upFace] : new THREE.Vector3(...DEFAULT_UP[at.face]);
  const moved = (tok, key) => {
    const t = model.turn(tok), c = pieces.find(q => q.key === key);
    return c && t.pieces.includes(c.obj) ? t : null;
  };
  function placeLogo(state, cs, idx, free){
    const at = logo.find(state);
    if (!at){ logo.hide(); return; }
    const c = pieces.find(q => q.key === at.key), n = DIRVEC[at.face];
    const up = logo.upNow(state, cs, idx, baseUp, moved, free);
    logo.place(c.obj, n.clone().multiplyScalar(OUT), n, up, LOGO_SIZE, isTracked(state[at.key]));
  }

  let last = null, lastCase = null, lastIdx = null, lastFree = [];
  const TURN = { R:['x',-90], L:['x',90], U:['y',-90], D:['y',90], F:['z',-90], B:['z',90],
                 M:['x',90], E:['y',90], S:['z',-90],
                 x:['x',-90], y:['y',-90], z:['z',-90] };
  const AXES = { x:new THREE.Vector3(1,0,0), y:new THREE.Vector3(0,1,0), z:new THREE.Vector3(0,0,1) };
  const model = {
    group, root,
    render(state, cs, idx, free = []){
      last = state; lastCase = cs; lastIdx = idx; lastFree = free;
      const dim = stickerless ? SL_DIM : cssVar('--dim-piece');
      for (const c of pieces){
        const f = state[c.key], shown = isTracked(f);
        const colourOf = d => shown ? COLORS[f[d]] : dim;
        if (c.paint) c.paint(owner => col(owner ? colourOf(owner) : SL_CORE));
        else for (const d in c.faces) c.faces[d].color.set(colourOf(d));
      }
      if (logo) placeLogo(state, cs, idx, free);
    },
    setTheme(){
      if (!stickerless) bodyMat.color.set(cssVar('--cube-core') || '#0a0c10');
      if (last) this.render(last, lastCase, lastIdx, lastFree);
    },
    turn(tok){
      let [axis, ang] = TURN[tok[0]];
      if (tok.endsWith("'")) ang = -ang; else if (tok.endsWith('2')) ang = 180;
      return { axis:AXES[axis], angle:rad(ang), pieces: pieces.filter(c => LAYER[tok[0]](c.pos)).map(c => c.obj) };
    },
    settle(objs){
      for (const c of pieces) if (objs.includes(c.obj)){ c.obj.position.set(...home(c.pos)); c.obj.rotation.set(0,0,0); }
    },
    pick: ray => pickPiece(ray, group, pieces, outerDirs),
  };
  return model;
}

/* ---------------- Rounded polytope pieces (Skewb, Pyraminx) ----------------
   Each piece is the set of points inside its bounding planes { n·x <= d }: the
   puzzle's outer faces it touches ("outer", carrying a sticker) and the cuts
   that separate it from its neighbours. To round it, the planes are pushed in
   and the shape is inflated again (a Minkowski sum) with a small sphere, which
   rounds every edge and corner while flat faces land where they belong. A piece
   can also be inflated with a flat disk in its face's plane (Skewb centres),
   which gives that face strongly rounded corners. */
const V3 = a => new THREE.Vector3(...a);
const SPHERE = (() => {          // points on a unit sphere (icosphere vertices)
  const g = new THREE.IcosahedronGeometry(1, 2), a = g.attributes.position, seen = new Map();
  for (let i = 0; i < a.count; i++){
    const v = new THREE.Vector3().fromBufferAttribute(a, i);
    seen.set(v.toArray().map(x => x.toFixed(4)).join(), v);
  }
  return [...seen.values()];
})();
const faceFrame = n => {         // 2D frame on a face: U x W = n
  const U = (Math.abs(n.x) < 0.9 ? new THREE.Vector3(1,0,0) : new THREE.Vector3(0,1,0)).cross(n).normalize();
  return [U, n.clone().cross(U)];
};
function planeVertices(planes){
  const out = [], M = new THREE.Matrix3();
  for (let i = 0; i < planes.length; i++) for (let j = i+1; j < planes.length; j++) for (let k = j+1; k < planes.length; k++){
    const [a, b, c] = [planes[i], planes[j], planes[k]];
    M.set(a.n.x, a.n.y, a.n.z, b.n.x, b.n.y, b.n.z, c.n.x, c.n.y, c.n.z);
    if (Math.abs(M.determinant()) < 1e-9) continue;
    const x = new THREE.Vector3(a.d, b.d, c.d).applyMatrix3(M.clone().invert());
    if (planes.every(q => q.n.dot(x) <= q.d + 1e-7) && !out.some(v => v.distanceTo(x) < 1e-6)) out.push(x);
  }
  return out;
}
// drop vertices that make an edge shorter than minLen (or no turn), keeping the outline
const simplifyPolygon = (pts, minLen) => {
  let out = pts.slice(), changed = true;
  while (changed && out.length > 3){
    changed = false;
    for (let i = 0; i < out.length && out.length > 3; i++){
      const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length];
      const turn = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if (b.distanceTo(c) < minLen || Math.abs(turn) < 1e-6){
        // replace the short edge b-c by the point where its neighbouring edges meet
        const d = out[(i + 2) % out.length], m = lineMeet(a, b, c, d) || b.clone().add(c).multiplyScalar(0.5);
        out.splice(i, 1, m); out.splice((i + 1) % out.length, 1);
        changed = true; break;
      }
    }
  }
  return out;
};
const lineMeet = (a, b, c, d) => {   // line a-b with line c-d
  const r = b.clone().sub(a), s = d.clone().sub(c), den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den;
  return a.clone().addScaledVector(r, t);
};
// how far each side of the inner polygon F lies inside the matching (parallel) side of R
const edgeGap = (R, F) => {
  let worst = 0;
  F.forEach((a, i) => {
    const e = F[(i + 1) % F.length].clone().sub(a).normalize();
    let best = null, par = -1;
    R.forEach((r, k) => {
      const f = R[(k + 1) % R.length].clone().sub(r).normalize(), x = e.dot(f);
      if (x > par){ par = x; best = r; }
    });
    if (par > 0.99) worst = Math.max(worst, Math.abs(e.x * (best.y - a.y) - e.y * (best.x - a.x)));
  });
  return worst;
};
// move every side of a convex CCW polygon in by k
const insetPolygon = (pts, k) => {
  const n = pts.length, lines = pts.map((a, i) => {
    const b = pts[(i + 1) % n], e = b.clone().sub(a).normalize(), inward = new THREE.Vector2(-e.y, e.x).multiplyScalar(k);
    return [a.clone().add(inward), b.clone().add(inward)];
  });
  return lines.map((l, i) => lineMeet(...lines[(i + n - 1) % n], ...l) || l[0]);
};
const sortCCW = pts2 => {
  const c = pts2.reduce((a, b) => a.add(b), new THREE.Vector2()).divideScalar(pts2.length);
  return pts2.sort((a, b) => Math.atan2(a.y - c.y, a.x - c.x) - Math.atan2(b.y - c.y, b.x - c.x));
};

/* spec: {
     size, position (Vector3, optional), quaternion (optional): placement of the puzzle
     planes(p) -> [{ n: unit Vector3, d, outer?: faceKey }]   raw bounding planes of the piece at p
     diskNormal(p) -> unit Vector3 | null                       in-plane rounding (Skewb centres)
     dimmable(p, case) -> bool                                  grey this piece for this case
     round (optional): radius of the rounded edges (default 0.06)
   } */
function polytopeModel(P, cssVar, stickerless, spec){
  const { COLORS, HOMES, turnSpec, turns, vkey } = P;
  const GAP = 0.004;          // hairline between neighbouring pieces (they touch, like a real puzzle)
  const EDGE_INSET = 0.012;   // pull the outer faces in a touch (like the 3x3's 0.97 pieces)
  const ROUND = spec.round ?? 0.06;   // radius of the rounded edges and corners
  const DISK_ROUND = 0.24;    // in-plane corner radius where a piece uses a disk (Skewb centre plates)
  const ST_INSET = 0.012;     // sticker inset from the flat part of the face
  const ST_ROUND = 0.06;      // sticker corner radius (triangles)
  const LIFT = 0.004;

  const group = new THREE.Group();
  group.scale.setScalar(spec.size);
  if (spec.position) group.position.copy(spec.position);
  const inner = new THREE.Group();          // puzzle's own frame; turns happen in here
  if (spec.quaternion) inner.quaternion.copy(spec.quaternion);
  group.add(inner);
  const bodyMat = stickerless ? plasticMaterial() : bodyMaterial();
  const DISK_N = 36;
  const disk = n => {
    const [U, W] = faceFrame(n), out = [];
    for (let i = 0; i < DISK_N; i++){
      const t = i * 2 * Math.PI / DISK_N;
      out.push(U.clone().multiplyScalar(DISK_ROUND * Math.cos(t)).addScaledVector(W, DISK_ROUND * Math.sin(t)));
    }
    return out;
  };

  const stickerJobs = [];
  const pieces = HOMES.map(p => {
    const obj = new THREE.Group();
    const diskN = spec.diskNormal ? spec.diskNormal(p) : null;
    const reach = m => diskN ? DISK_ROUND * Math.sqrt(Math.max(0, 1 - Math.pow(m.dot(diskN), 2))) : 0;
    // push every plane in by what the inflation adds back (sphere, disk) and the gap/inset
    const raw = spec.planes(p);
    const planes = raw.map(q => ({ ...q, d: q.d - ROUND - reach(q.n) - (q.outer ? EDGE_INSET : GAP/2) }));
    const core = planeVertices(planes);
    const offsets = diskN ? disk(diskN) : [new THREE.Vector3()];
    const pts = [];
    for (const v of core) for (const o of offsets) for (const u of SPHERE) pts.push(v.clone().add(o).addScaledVector(u, ROUND));
    const body = toCreasedNormals(new ConvexGeometry(pts), Math.PI / 5);   // smooth round edges, flat faces

    const faces = {}, logoAt = {};
    let paint = null;
    // where a logo would go on each outer face: the middle of the piece's share of
    // the face (the incentre, for a triangle), on the flat surface
    for (const pl of planes.filter(q => q.outer)){
      const n = pl.n, rq = raw[planes.indexOf(pl)];
      const flat = core.filter(v => Math.abs(n.dot(v) - pl.d) < 1e-6).map(v => v.clone().addScaledVector(n, ROUND));
      let c = flat.reduce((acc, v) => acc.add(v), new THREE.Vector3()).divideScalar(flat.length);
      let size = spec.logoSize || 0.5;
      const tri = planeVertices(raw).filter(v => Math.abs(n.dot(v) - rq.d) < 1e-6)
        .filter((v, i, a) => a.findIndex(w => w.distanceTo(v) < 1e-6) === i);
      if (!diskN && tri.length === 3){
        const [A, B, C] = tri, a = B.distanceTo(C), b = A.distanceTo(C), cc = A.distanceTo(B);
        const inc = A.clone().multiplyScalar(a).add(B.clone().multiplyScalar(b)).add(C.clone().multiplyScalar(cc)).divideScalar(a + b + cc);
        c = inc.addScaledVector(n, c.dot(n) - inc.dot(n));
      }
      logoAt[pl.outer] = { c, n, size };
    }
    if (stickerless){
      // each point belongs to the bounding plane it faces most; outer planes carry colour
      paint = paintable(body, n => {
        let best = null, bd = -2;
        for (const pl of planes){ const x = n.dot(pl.n); if (x > bd){ bd = x; best = pl; } }
        return best.outer || null;
      });
    } else {
      for (const pl of planes.filter(q => q.outer)){
        const n = pl.n, [U, W] = faceFrame(n);
        // the flat part of this face: the core's face on this plane, moved out by ROUND
        const poly = core.filter(v => Math.abs(n.dot(v) - pl.d) < 1e-6).map(v => v.clone().addScaledVector(n, ROUND));
        const I = poly.reduce((acc, v) => acc.add(v), new THREE.Vector3()).divideScalar(poly.length);
        let shape;
        if (diskN){
          // grown by the disk (minus the inset), with corners of that radius
          const o = DISK_ROUND - ST_INSET;
          const pts2 = sortCCW(poly.map(v => {
            const q = v.clone().sub(I), len = q.length();
            q.multiplyScalar((len + o * Math.SQRT2) / len);
            return new THREE.Vector2(q.dot(U), q.dot(W));
          }));
          shape = roundedPolygonShape(pts2, o);
        } else {
          // a plain sticker: the piece's exact share of the face (from the uncut planes),
          // shrunk by one border width for the whole puzzle, set once all pieces are known
          const to2 = v => { const q = v.clone().sub(I); return new THREE.Vector2(q.dot(U), q.dot(W)); };
          const rawFace = planeVertices(raw).filter(v => Math.abs(n.dot(v) - raw[planes.indexOf(pl)].d) < 1e-6);
          const job = { R: simplifyPolygon(sortCCW(rawFace.map(to2)), 0.03),
                        F: simplifyPolygon(sortCCW(poly.map(to2)), 0.03), mat: stickerMaterial() };
          stickerJobs.push(job);
          const mesh = new THREE.Mesh(new THREE.BufferGeometry(), job.mat);
          job.mesh = mesh;
          mesh.matrixAutoUpdate = false;
          mesh.matrix.makeBasis(U, W, n).setPosition(I.clone().add(n.clone().multiplyScalar(LIFT)));
          obj.add(mesh);
          faces[pl.outer] = job.mat;
          continue;
        }
        const mat = stickerMaterial();
        const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape, 8), mat);
        mesh.matrixAutoUpdate = false;
        mesh.matrix.makeBasis(U, W, n).setPosition(I.clone().add(n.clone().multiplyScalar(LIFT)));
        obj.add(mesh);
        faces[pl.outer] = mat;
      }
    }
    obj.add(new THREE.Mesh(body, bodyMat));
    inner.add(obj);
    return { pos:p, key:vkey(p), obj, faces, paint, logoAt };
  });
  // All plain stickers get the same border, as on a real puzzle: wide enough that
  // every sticker stays on the flat part of its piece (a sharp edge rounds off more
  // of the face than an open one).
  const border = Math.max(0, ...stickerJobs.map(j => edgeGap(j.R, j.F))) + ST_INSET;
  for (const j of stickerJobs) j.mesh.geometry = new THREE.ShapeGeometry(roundedPolygonShape(insetPolygon(j.R, border), ST_ROUND), 8);

  const logo = makeLogo(P);
  const baseUp = at => {
    const piece = pieces.find(q => q.key === at.key), spot = piece.logoAt[at.face];
    return at.upFace ? piece.logoAt[at.upFace].n
         : spec.logoUp ? spec.logoUp(piece.pos, spot)
         : new THREE.Vector3(...(DEFAULT_UP[at.face] || [0,1,0]));
  };
  const moved = (tok, key) => {
    const c = pieces.find(q => q.key === key);
    if (!c || !turns(tok, c.pos)) return null;
    const t = turnSpec(tok);
    return { axis: V3(t.axis).normalize(), angle: rad(t.deg) };
  };
  function placeLogo(state, cs, idx, free){
    const at = logo.find(state);
    if (!at){ logo.hide(); return; }
    const piece = pieces.find(q => q.key === at.key), spot = piece && piece.logoAt[at.face];
    if (!spot){ logo.hide(); return; }
    const up = logo.upNow(state, cs, idx, baseUp, moved, free);
    logo.place(piece.obj, spot.c, spot.n, up, spot.size, !(spec.dimmable && spec.dimmable(piece.pos, cs)));
  }

  let last = null, lastCase = null, lastIdx = null, lastFree = [];
  return {
    group: inner, root: group,
    render(state, cs, idx, free = []){
      last = state; lastCase = cs; lastIdx = idx; lastFree = free;
      const dim = stickerless ? SL_DIM : cssVar('--dim-piece');
      for (const c of pieces){
        const grey = spec.dimmable && spec.dimmable(c.pos, cs);
        const colourOf = d => grey ? dim : COLORS[state[c.key][d]];
        if (c.paint) c.paint(owner => col(owner ? colourOf(owner) : SL_CORE));
        else for (const d in c.faces) c.faces[d].color.set(colourOf(d));
      }
      if (logo) placeLogo(state, cs, idx, free);
    },
    setTheme(){
      if (!stickerless) bodyMat.color.set(cssVar('--cube-core') || '#0a0c10');
      if (last) this.render(last, lastCase, lastIdx, lastFree);
    },
    // the engine's turn definitions drive the animation
    turn(tok){
      const t = turnSpec(tok);
      return { axis: V3(t.axis).normalize(), angle: rad(t.deg),
               pieces: pieces.filter(c => turns(tok, c.pos)).map(c => c.obj) };
    },
    settle(objs){
      for (const c of pieces) if (objs.includes(c.obj)){ c.obj.position.set(0,0,0); c.obj.quaternion.identity(); }
    },
    // faces: the cube's +x… directions, or the puzzle's own face normals (Pyraminx FACE)
    pick: ray => pickPiece(ray, inner, pieces, P.outerDirs, d => DIRS[d] || P.FACE[d]),
  };
}

/* Skewb: the four cuts through the centre (perpendicular to the body diagonals)
   split the cube into 8 corners (3 faces + 3 cuts) and 6 centres (a square
   pyramid: 1 face + 4 cuts). Centre plates get strongly rounded corners. */
function skewbModel(P, cssVar, stickerless){
  const CUTS = [[1,1,1],[-1,1,1],[1,-1,1],[1,1,-1]].map(n => V3(n).normalize());
  const isCentre = p => p.filter(v => v !== 0).length === 1;
  return polytopeModel(P, cssVar, stickerless, {
    size: 1.30,
    planes: p => {
      const Pv = V3(p), planes = [];
      for (const d of P.outerDirs(p)) planes.push({ n: V3(DIRS[d]), d: 1, outer: d });
      for (const c of CUTS) planes.push({ n: c.clone().multiplyScalar(-Math.sign(c.dot(Pv))), d: 0 });
      return planes;
    },
    diskNormal: p => isCentre(p) ? V3(p) : null,
    logoSize: 0.47,
    // a case can grey out what its step doesn't use (like the beginner guide's pictures)
    dimmable: (p, cs) => !!(cs && cs.dim === 'centres' && isCentre(p)),
  });
}

/* Pyraminx: a regular tetrahedron on alternate cube corners. For each vertex v,
   t_v = v·x runs from -1 (the opposite face) to 3 (the vertex); two cuts at
   t_v = 1/3 and 5/3 split it into three layers. A tip is t_v >= 5/3; a centre
   is 1/3 <= t_v <= 5/3 with every other t <= 1/3; an edge has two vertices in
   their middle band and the other two below 1/3. */
function pyraminxModel(P, cssVar, stickerless){
  const VERTS = Object.values(P.VERT).map(V3), s3 = Math.sqrt(3);
  const faceOpposite = v => Object.keys(P.FACE).find(f => V3(P.FACE[f]).add(v).lengthSq() < 1e-9);
  const atLeast = (v, t) => ({ n: v.clone().negate().divideScalar(s3), d: -t / s3 });   // t_v >= t
  const atMost  = (v, t) => ({ n: v.clone().divideScalar(s3), d: t / s3 });            // t_v <= t
  const [ex, ey, ez] = P.BASIS.map(V3);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(ex, ey, ez).transpose());
  return polytopeModel(P, cssVar, stickerless, {
    size: 1.45,
    logoSize: 0.31,
    // the logo on a centre points toward that centre's own tip
    logoUp: (p, spot) => V3(p).multiplyScalar(2).sub(spot.c),
    // Tight rounding: the Pyraminx's sharp (70.5°) edges round off far more of a
    // tip or edge than of a centre, whose sides meet at open angles. A large
    // radius would let the centres look much bigger, which a real one doesn't.
    round: 0.022,
    // as large as the 3x3 allows (its farthest point no further out, so turns and drags
    // never clip), nudged down a little so the tetrahedron sits in the middle of the view
    position: new THREE.Vector3(0, -0.2, 0),
    quaternion: q,
    planes: p => {
      const Pv = V3(p), planes = [];
      for (const v of VERTS){
        const t = v.dot(Pv);
        if (t < 0) planes.push({ ...atLeast(v, -1), outer: faceOpposite(v) });    // a face this piece shows on
      }
      const kind = P.kind(p);
      if (kind === 'tip'){
        planes.push(atLeast(VERTS.find(v => v.dot(Pv) > 2), 5/3));
      } else {
        // centres: 1 vertex in its middle band; edges: 2. All others below the lower cut.
        for (const v of VERTS){
          const t = v.dot(Pv);
          if (t > 0){ planes.push(atLeast(v, 1/3), atMost(v, 5/3)); }
          else planes.push(atMost(v, 1/3));
        }
      }
      return planes;
    },
  });
}
