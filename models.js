/* 3D models for each puzzle plug-in (three.js).

   buildModel(P, cssVar, design) returns:
     group            THREE.Group holding every piece (the app rotates its parent for the view)
     render(state, c) recolour the pieces from an engine state (c: current case, optional)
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
const colourCache = new Map();
const col = hex => { if (!colourCache.has(hex)) colourCache.set(hex, new THREE.Color(hex)); return colourCache.get(hex); };

export function buildModel(P, cssVar, design = 'stickers'){
  const stickerless = design === 'stickerless';
  return (P.model || P.id) === 'skewb' ? skewbModel(P, cssVar, stickerless) : cube3Model(P, cssVar, stickerless);
}

const DIRS = { '+x':[1,0,0], '-x':[-1,0,0], '+y':[0,1,0], '-y':[0,-1,0], '+z':[0,0,1], '-z':[0,0,-1] };

/* ---------------- 3x3: rounded dice pieces ---------------- */
function cube3Model(P, cssVar, stickerless){
  const { COLORS, HOMES, outerDirs, LAYER, vkey, isTracked } = P;
  const PIECE = 0.97, BEVEL = 0.10, STICKER = 0.84, ST_ROUND = 0.09, LIFT = 0.004;

  const group = new THREE.Group();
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
  const pieces = HOMES.map(p => {
    const obj = new THREE.Group();
    obj.position.set(...p);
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

  let last = null;
  const TURN = { R:['x',-90], L:['x',90], U:['y',-90], D:['y',90], F:['z',-90], B:['z',90] };
  const AXES = { x:new THREE.Vector3(1,0,0), y:new THREE.Vector3(0,1,0), z:new THREE.Vector3(0,0,1) };
  return {
    group,
    render(state){
      last = state;
      const dim = stickerless ? SL_DIM : cssVar('--dim-piece');
      for (const c of pieces){
        const f = state[c.key], shown = isTracked(f);
        const colourOf = d => shown ? COLORS[f[d]] : dim;
        if (c.paint) c.paint(owner => col(owner ? colourOf(owner) : SL_CORE));
        else for (const d in c.faces) c.faces[d].color.set(colourOf(d));
      }
    },
    setTheme(){
      if (!stickerless) bodyMat.color.set(cssVar('--cube-core') || '#0a0c10');
      if (last) this.render(last);
    },
    turn(tok){
      let [axis, ang] = TURN[tok[0]];
      if (tok.endsWith("'")) ang = -ang; else if (tok.endsWith('2')) ang = 180;
      return { axis:AXES[axis], angle:rad(ang), pieces: pieces.filter(c => LAYER[tok[0]](c.pos)).map(c => c.obj) };
    },
    settle(objs){
      for (const c of pieces) if (objs.includes(c.obj)){ c.obj.position.set(...c.pos); c.obj.rotation.set(0,0,0); }
    },
  };
}

/* ---------------- Skewb: corner pieces and pyramid centres ----------------
   The four cuts through the centre (perpendicular to the body diagonals) split
   the cube into 8 corners and 6 centres: a corner is bounded by its 3 cube faces
   and 3 cuts, a centre (a square pyramid) by its cube face and 4 cuts.
   Rounded pieces: each piece's bounding planes are pushed in, then the shape is
   inflated again (a Minkowski sum) with a small sphere, which rounds every edge
   and corner. Centres are also inflated with a flat disk in their face's plane,
   which gives the centre plate its strongly rounded corners (like a real Skewb). */
function skewbModel(P, cssVar, stickerless){
  const { COLORS, HOMES, outerDirs, turnSpec, turns, vkey } = P;
  const SIZE = 1.30;          // half the puzzle's width (corner-on it stands taller than the 3x3)
  const GAP = 0.032;          // gap between neighbouring pieces
  const EDGE_INSET = 0.012;   // pull the outer faces in a touch (like the 3x3's 0.97 pieces)
  const ROUND = 0.06;         // radius of the rounded edges and corners
  const CENTRE_ROUND = 0.24;  // in-plane corner radius of the centre plates
  const ST_INSET = 0.012;     // sticker inset from the flat part of the face
  const ST_ROUND = 0.06;      // sticker corner radius (corner pieces)
  const LIFT = 0.004;

  const group = new THREE.Group();
  group.scale.setScalar(SIZE);
  const bodyMat = stickerless ? plasticMaterial() : bodyMaterial();
  const V = a => new THREE.Vector3(...a);
  const CUTS = [[1,1,1],[-1,1,1],[1,-1,1],[1,1,-1]].map(n => V(n).normalize());
  // points on a small sphere, for rounding (icosphere vertices)
  const SPHERE = (() => {
    const g = new THREE.IcosahedronGeometry(1, 2), a = g.attributes.position, seen = new Map();
    for (let i = 0; i < a.count; i++){
      const v = new THREE.Vector3().fromBufferAttribute(a, i);
      seen.set(v.toArray().map(x => x.toFixed(4)).join(), v);
    }
    return [...seen.values()];
  })();
  const frame = n => {   // 2D frame on a face: U x W = n
    const U = (Math.abs(n.x) < 0.9 ? new THREE.Vector3(1,0,0) : new THREE.Vector3(0,1,0)).cross(n).normalize();
    return [U, n.clone().cross(U)];
  };
  const DISK_N = 36;
  const disk = n => {    // circle of radius CENTRE_ROUND in the plane of a face
    const [U, W] = frame(n), out = [];
    for (let i = 0; i < DISK_N; i++){
      const t = i * 2 * Math.PI / DISK_N;
      out.push(U.clone().multiplyScalar(CENTRE_ROUND * Math.cos(t)).addScaledVector(W, CENTRE_ROUND * Math.sin(t)));
    }
    return out;
  };

  /* Bounding planes { n·x <= d }, pushed in by everything the inflation adds back:
     ROUND (sphere) and, for centres, the disk's reach in that plane's direction. */
  function piecePlanes(p, faceN){
    const Pv = V(p), planes = [];
    const diskReach = m => faceN ? CENTRE_ROUND * Math.sqrt(Math.max(0, 1 - Math.pow(m.dot(faceN), 2))) : 0;
    for (const d of outerDirs(p)){ const n = V(DIRS[d]); planes.push({ n, d: 1 - EDGE_INSET - ROUND - diskReach(n), outer: d }); }
    for (const c of CUTS){
      const n = c.clone().multiplyScalar(-Math.sign(c.dot(Pv)));   // pointing away from the piece
      planes.push({ n, d: -(GAP/2 + ROUND + diskReach(n)) });
    }
    return planes;
  }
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
  const sortCCW = (pts2) => {
    const c = pts2.reduce((a, b) => a.add(b), new THREE.Vector2()).divideScalar(pts2.length);
    return pts2.sort((a, b) => Math.atan2(a.y - c.y, a.x - c.x) - Math.atan2(b.y - c.y, b.x - c.x));
  };

  const pieces = HOMES.map(p => {
    const obj = new THREE.Group();
    const isCentre = p.filter(v => v !== 0).length === 1;
    const faceN = isCentre ? V(p) : null;
    const planes = piecePlanes(p, faceN), core = planeVertices(planes);
    const offsets = isCentre ? disk(faceN) : [new THREE.Vector3()];
    const pts = [];
    for (const v of core) for (const o of offsets) for (const u of SPHERE)
      pts.push(v.clone().add(o).addScaledVector(u, ROUND));
    const body = toCreasedNormals(new ConvexGeometry(pts), Math.PI / 5);   // smooth round edges, flat faces

    const faces = {};
    let paint = null;
    if (stickerless){
      // each triangle belongs to the bounding plane it faces most; outer planes carry colour
      paint = paintable(body, n => {
        let best = null, bd = -2;
        for (const pl of planes){ const x = n.dot(pl.n); if (x > bd){ bd = x; best = pl; } }
        return best.outer || null;
      });
    } else {
      for (const pl of planes.filter(q => q.outer)){
        const n = pl.n, d = pl.outer, [U, W] = frame(n);
        // the flat part of this face: the core's face on this plane, moved out by ROUND
        const poly = core.filter(v => Math.abs(n.dot(v) - pl.d) < 1e-6).map(v => v.clone().addScaledVector(n, ROUND));
        const I = poly.reduce((acc, v) => acc.add(v), new THREE.Vector3()).divideScalar(poly.length);
        let shape;
        if (isCentre){
          // rounded square: the core square grown by (CENTRE_ROUND - inset), corners of that radius
          const o = CENTRE_ROUND - ST_INSET;
          const pts2 = sortCCW(poly.map(v => {
            const q = v.clone().sub(I), len = q.length();
            q.multiplyScalar((len + o * Math.SQRT2) / len);
            return new THREE.Vector2(q.dot(U), q.dot(W));
          }));
          shape = roundedPolygonShape(pts2, o);
        } else {
          // triangle shrunk toward its incentre by the inset
          const [A,B,C] = poly, a = B.distanceTo(C), b = A.distanceTo(C), cc = A.distanceTo(B);
          const In = A.clone().multiplyScalar(a).add(B.clone().multiplyScalar(b)).add(C.clone().multiplyScalar(cc)).divideScalar(a+b+cc);
          const sp = (a+b+cc)/2, r = Math.sqrt(sp*(sp-a)*(sp-b)*(sp-cc)) / sp;
          const k = Math.max(0.1, (r - ST_INSET) / r);
          const pts2 = sortCCW(poly.map(v => { const q = In.clone().add(v.clone().sub(In).multiplyScalar(k)).sub(I);
                                               return new THREE.Vector2(q.dot(U), q.dot(W)); }));
          shape = roundedPolygonShape(pts2, ST_ROUND);
        }
        const mat = stickerMaterial();
        const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape, 8), mat);
        mesh.matrixAutoUpdate = false;
        mesh.matrix.makeBasis(U, W, n).setPosition(I.clone().add(n.clone().multiplyScalar(LIFT)));
        obj.add(mesh);
        faces[d] = mat;
      }
    }
    obj.add(new THREE.Mesh(body, bodyMat));
    group.add(obj);
    return { pos:p, key:vkey(p), obj, faces, paint, isCentre };
  });

  let last = null, lastCase = null;
  return {
    group,
    render(state, cs){
      last = state; lastCase = cs;
      // a case can grey out what its step doesn't use (like the guide's pictures)
      const dimCentres = cs && cs.dim === 'centres';
      const dim = stickerless ? SL_DIM : cssVar('--dim-piece');
      for (const c of pieces){
        const colourOf = d => dimCentres && c.isCentre ? dim : COLORS[state[c.key][d]];
        if (c.paint) c.paint(owner => col(owner ? colourOf(owner) : SL_CORE));
        else for (const d in c.faces) c.faces[d].color.set(colourOf(d));
      }
    },
    setTheme(){
      if (!stickerless) bodyMat.color.set(cssVar('--cube-core') || '#0a0c10');
      if (last) this.render(last, lastCase);
    },
    // the engine's turn definition drives the animation too: WCA moves, the
    // beginner guide's corner turns, and whole-puzzle turns
    turn(tok){
      const t = turnSpec(tok);
      return { axis: V(t.axis).normalize(), angle: rad(t.deg),
               pieces: pieces.filter(c => turns(tok, c.pos)).map(c => c.obj) };
    },
    settle(objs){
      for (const c of pieces) if (objs.includes(c.obj)){ c.obj.position.set(0,0,0); c.obj.quaternion.identity(); }
    },
  };
}
