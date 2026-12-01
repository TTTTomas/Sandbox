/* 3D models for each puzzle plug-in (three.js).

   buildModel(P, cssVar) returns:
     group           THREE.Group holding every piece (the app rotates its parent for the view)
     render(state, c) recolour the stickers from an engine state (c: current case, optional)
     setTheme()      re-read theme colours (piece body, dimmed stickers)
     turn(tok)       { axis: unit THREE.Vector3, angle: radians, pieces: Object3D[] }
     settle(pieces)  put turned pieces back at their home spots (render() then recolours)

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

export function buildModel(P, cssVar){
  return (P.model || P.id) === 'skewb' ? skewbModel(P, cssVar) : cube3Model(P, cssVar);
}

/* ---------------- 3x3: rounded dice pieces with inset stickers ---------------- */
function cube3Model(P, cssVar){
  const { COLORS, HOMES, outerDirs, LAYER, vkey, isTracked } = P;
  const PIECE = 0.97, BEVEL = 0.10, STICKER = 0.84, ST_ROUND = 0.09, LIFT = 0.004;

  const group = new THREE.Group();
  const bodyGeo = new RoundedBoxGeometry(PIECE, PIECE, PIECE, 4, BEVEL);
  const bodyMat = bodyMaterial();
  const h = STICKER/2;
  const sq = [[-h,-h],[h,-h],[h,h],[-h,h]].map(([x,y]) => new THREE.Vector2(x,y));
  const stickerGeo = new THREE.ShapeGeometry(roundedPolygonShape(sq, ST_ROUND), 8);
  const OUT = PIECE/2 + LIFT;
  const POSE = {
    '+x': [[ OUT,0,0], [0,  Math.PI/2, 0]], '-x': [[-OUT,0,0], [0, -Math.PI/2, 0]],
    '+y': [[0, OUT,0], [-Math.PI/2, 0, 0]], '-y': [[0,-OUT,0], [ Math.PI/2, 0, 0]],
    '+z': [[0,0, OUT], [0, 0, 0]],          '-z': [[0,0,-OUT], [0, Math.PI, 0]],
  };
  const pieces = HOMES.map(p => {
    const obj = new THREE.Group();
    obj.position.set(...p);
    obj.add(new THREE.Mesh(bodyGeo, bodyMat));
    const faces = {};
    outerDirs(p).forEach(d => {
      const mat = stickerMaterial(), m = new THREE.Mesh(stickerGeo, mat);
      m.position.set(...POSE[d][0]); m.rotation.set(...POSE[d][1]);
      obj.add(m); faces[d] = mat;
    });
    group.add(obj);
    return { pos:p, key:vkey(p), obj, faces };
  });

  let last = null;
  const TURN = { R:['x',-90], L:['x',90], U:['y',-90], D:['y',90], F:['z',-90], B:['z',90] };
  const AXES = { x:new THREE.Vector3(1,0,0), y:new THREE.Vector3(0,1,0), z:new THREE.Vector3(0,0,1) };
  return {
    group,
    render(state){
      last = state;
      const dim = cssVar('--dim-piece');
      for (const c of pieces){
        const f = state[c.key], shown = isTracked(f);
        for (const d in c.faces) c.faces[d].color.set(shown ? COLORS[f[d]] : dim);
      }
    },
    setTheme(){ bodyMat.color.set(cssVar('--cube-core') || '#0a0c10'); if (last) this.render(last); },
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
   and 3 cuts, a centre (a square pyramid) by its cube face and 4 cuts. Pieces
   have rounded edges and corners, with stickers on the flat part of each face. */
function skewbModel(P, cssVar){
  const { COLORS, HOMES, outerDirs, turnSpec, turns, vkey } = P;
  const SIZE = 1.30;       // half the puzzle's width (corner-on it stands taller than the 3x3)
  const GAP = 0.032;        // gap between neighbouring pieces
  const EDGE_INSET = 0.012; // pull the outer faces in a touch (like the 3x3's 0.97 pieces)
  const ROUND = 0.06;       // radius of the rounded edges and corners
  const ST_INSET = 0.012;   // sticker inset from the flat part of the face
  const ST_ROUND = 0.06;    // sticker corner radius
  const LIFT = 0.004;

  const group = new THREE.Group();
  group.scale.setScalar(SIZE);
  const bodyMat = bodyMaterial();
  const V = a => new THREE.Vector3(...a);
  const DIRV = { '+x':[1,0,0], '-x':[-1,0,0], '+y':[0,1,0], '-y':[0,-1,0], '+z':[0,0,1], '-z':[0,0,-1] };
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

  /* A piece is the set of points inside its bounding planes { n·x <= d }: its
     outer cube faces and the cuts it lies between. Rounded body = the planes
     pushed in by (gap + ROUND), then inflated by ROUND in every direction: flat
     faces land where they belong, every edge and corner becomes round. */
  function piecePlanes(p){
    const P = V(p), planes = [];
    for (const d of outerDirs(p)) planes.push({ n: V(DIRV[d]), d: 1 - EDGE_INSET - ROUND, outer: d });
    for (const c of CUTS){
      const side = Math.sign(c.dot(P));            // which side of the cut the piece is on
      planes.push({ n: c.clone().multiplyScalar(-side), d: -(GAP/2 + ROUND) });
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

  const pieces = HOMES.map(p => {
    const obj = new THREE.Group();
    const planes = piecePlanes(p), core = planeVertices(planes);
    const pts = [];
    for (const v of core) for (const u of SPHERE) pts.push(v.clone().addScaledVector(u, ROUND));
    const body = toCreasedNormals(new ConvexGeometry(pts), Math.PI / 5);   // smooth round edges, flat faces
    obj.add(new THREE.Mesh(body, bodyMat));

    const faces = {};
    for (const pl of planes.filter(q => q.outer)){
      const n = pl.n, d = pl.outer;
      // the flat part of this face: the core's face on this plane, moved out by ROUND
      const poly = core.filter(v => Math.abs(n.dot(v) - pl.d) < 1e-6).map(v => v.clone().addScaledVector(n, ROUND));
      // incentre and inradius (triangles: side-length weighted; squares: centre)
      let I, r;
      if (poly.length === 3){
        const [A,B,C] = poly, a = B.distanceTo(C), b = A.distanceTo(C), cc = A.distanceTo(B);
        I = A.clone().multiplyScalar(a).add(B.clone().multiplyScalar(b)).add(C.clone().multiplyScalar(cc)).divideScalar(a+b+cc);
        const sp = (a+b+cc)/2; r = Math.sqrt(sp*(sp-a)*(sp-b)*(sp-cc)) / sp;
      } else {
        I = poly.reduce((acc,v) => acc.add(v), new THREE.Vector3()).divideScalar(poly.length);
        const sorted = poly.map(v => v.distanceTo(I)).sort((x,y) => x-y);
        r = sorted[0] / Math.SQRT2;                 // square: half the side
      }
      const k = Math.max(0.1, (r - ST_INSET) / r);
      // 2D frame on the face (U x W = outward normal), polygon sorted counter-clockwise
      const U = (Math.abs(n.x) < 0.9 ? new THREE.Vector3(1,0,0) : new THREE.Vector3(0,1,0)).cross(n).normalize();
      const W = n.clone().cross(U);
      const pts2 = poly.map(v => { const q = I.clone().add(v.clone().sub(I).multiplyScalar(k)).sub(I);
                                   return new THREE.Vector2(q.dot(U), q.dot(W)); })
                       .sort((a,b) => Math.atan2(a.y,a.x) - Math.atan2(b.y,b.x));
      const mat = stickerMaterial();
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(roundedPolygonShape(pts2, ST_ROUND), 6), mat);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.makeBasis(U, W, n).setPosition(I.clone().add(n.clone().multiplyScalar(LIFT)));
      obj.add(mesh);
      faces[d] = mat;
    }
    group.add(obj);
    return { pos:p, key:vkey(p), obj, faces };
  });

  let last = null, lastCase = null;
  return {
    group,
    render(state, cs){
      last = state; lastCase = cs;
      // a case can grey out what its step doesn't use (like the guide's pictures)
      const dim = cs && cs.dim === 'centres' ? cssVar('--dim-piece') : null;
      for (const c of pieces){
        const isCentre = c.pos.filter(v => v !== 0).length === 1;
        for (const d in c.faces) c.faces[d].color.set(dim && isCentre ? dim : COLORS[state[c.key][d]]);
      }
    },
    setTheme(){ bodyMat.color.set(cssVar('--cube-core') || '#0a0c10'); if (last) this.render(last, lastCase); },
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
