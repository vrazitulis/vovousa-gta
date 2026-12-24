import * as THREE from '../lib/three.module.min.js';
export { THREE };
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
export const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const dampAng = (a, b, k, dt) => a + angDiff(b, a) * (1 - Math.exp(-k * dt));
export const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const hash2 = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const pick = (a, r = Math.random) => a[(r() * a.length) | 0];

/** Merges coloured primitives into one BufferGeometry (vertex colours, optional UVs). */
const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _n3 = new THREE.Matrix3(), _v = new THREE.Vector3();
export class MB {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }
  geo(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, grad = 0) {
    if (g.index) g = g.toNonIndexed();
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'XYZ')), _s.set(sx, sy, sz)); _n3.getNormalMatrix(_m);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; _c.set(color);
    let y0 = 1e9, y1 = -1e9; if (grad) for (let i = 0; i < P.count; i++) { const t = P.getY(i); y0 = Math.min(y0, t); y1 = Math.max(y1, t); }
    for (let i = 0; i < P.count; i++) {
      const k = grad ? 1 - grad * (1 - (P.getY(i) - y0) / (y1 - y0 || 1)) : 1;
      _v.fromBufferAttribute(P, i).applyMatrix4(_m); this.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, i).applyMatrix3(_n3).normalize(); this.n.push(_v.x, _v.y, _v.z);
      this.c.push(_c.r * k, _c.g * k, _c.b * k); this.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    } return this;
  }
  /** Box whose UVs are in metres (k tiles per metre) so masonry and timber keep their real scale. */
  tbox(color, w, h, d, x, y, z, ry = 0, k = .4, rx = 0, rz = 0, up = 0) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(1, 1, 1)); const a = w / 2, b = h / 2, c = d / 2, o = hash2(x * 97 | 0, z * 89 | 0), T = (px, py, pz) => { _v.set(px, py, pz).applyMatrix4(_m); return [_v.x, _v.y, _v.z]; };
    const F = [[[-a, -b, c], [a, -b, c], [a, b, c], [-a, b, c], w, h], [[a, -b, -c], [-a, -b, -c], [-a, b, -c], [a, b, -c], w, h], [[a, -b, c], [a, -b, -c], [a, b, -c], [a, b, c], d, h], [[-a, -b, -c], [-a, -b, c], [-a, b, c], [-a, b, -c], d, h], [[-a, b, c], [a, b, c], [a, b, -c], [-a, b, -c], w, d], [[-a, -b, -c], [a, -b, -c], [a, -b, c], [-a, -b, c], w, d]];
    for (const [q, r, s, t, u, v] of F) { const U = u * k, V = v * k, uv = up ? [[o, o], [o, o + U], [o + V, o + U], [o + V, o]] : [[o, o], [o + U, o], [o + U, o + V], [o, o + V]]; this.quad(T(...q), T(...r), T(...s), T(...t), color, uv); } return this;
  }
  box(color, w, h, d, x, y, z, rx, ry, rz) { return this.geo(BOX, color, x, y, z, rx, ry, rz, w, h, d); }
  sph(color, r, x, y, z, sx = 1, sy = 1, sz = 1, rx, ry, rz) { return this.geo(SPH, color, x, y, z, rx, ry, rz, r * sx, r * sy, r * sz); }
  cyl(color, r0, r1, h, x, y, z, rx, ry, rz, seg = 10) { return this.geo(cylG(r0, r1, h, seg), color, x, y, z, rx, ry, rz); }
  quad(a, b, c, d, color, uv, low = 1) { // a,b,c,d ccw; low darkens the a-b edge (grime at the foot of walls)
    _c.set(color); const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    uv = uv || [[0, 0], [1, 0], [1, 1], [0, 1]]; const V = [a, b, c, a, c, d], T = [0, 1, 2, 0, 2, 3];
    for (let i = 0; i < 6; i++) { this.p.push(...V[i]); this.n.push(nx, ny, nz); const g = T[i] < 2 ? low : 1; this.c.push(_c.r * g, _c.g * g, _c.b * g); this.u.push(...uv[T[i]]); }
  }
  tri(a, b, c, color, uv = [[0, 0], [1, 0], [1, 1]]) {
    _c.set(color); const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...n) || 1;
    [a, b, c].forEach((q, i) => { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(_c.r, _c.g, _c.b); this.u.push(...uv[i]); });
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.computeBoundingSphere(); return g;
  }
  mesh(mat = VMAT, shadow = true) { const m = new THREE.Mesh(this.build(), mat); m.castShadow = shadow; m.receiveShadow = true; return m; }
}
/** Array-like that grows a typed array, so a whole village never sits in memory as doubles. */
class Grow { constructor(T, k = 1, n = 1024) { this.T = T; this.k = k; this.a = new T(n); this.length = 0; } push(...v) { if (this.length + v.length > this.a.length) { const b = new this.T(this.a.length * 2); b.set(this.a); this.a = b; } for (const q of v) this.a[this.length++] = this.k === 1 ? q : Math.round(q * this.k); } }
const drop = function () { this.array = null; };
/** Same interface as MB, for big static batches: packed normals and colours, shared vertices, CPU copy freed once it is on the GPU. */
export class Batch extends MB {
  constructor() { super(); this.p = new Grow(Float32Array); this.n = new Grow(Int8Array, 127); this.c = new Grow(Uint8ClampedArray, 255); this.u = new Grow(Float32Array); }
  build() {
    const p = this.p.a, n = this.n.a, c = this.c.a, u = this.u.a, N = this.p.length / 3, ix = new Uint32Array(N); let m = 0;
    const same = (i, j) => p[i * 3] === p[j * 3] && p[i * 3 + 1] === p[j * 3 + 1] && p[i * 3 + 2] === p[j * 3 + 2] && u[i * 2] === u[j * 2] && u[i * 2 + 1] === u[j * 2 + 1] && n[i * 3] === n[j * 3] && n[i * 3 + 1] === n[j * 3 + 1] && n[i * 3 + 2] === n[j * 3 + 2] && c[i * 3] === c[j * 3] && c[i * 3 + 1] === c[j * 3 + 1] && c[i * 3 + 2] === c[j * 3 + 2];
    for (let i = 0; i < N; i++) { let k = -1; for (let j = m - 1; j >= 0 && j > m - 8; j--) if (same(i, j)) { k = j; break; } if (k < 0) { k = m++; for (let q = 0; q < 3; q++) { p[k * 3 + q] = p[i * 3 + q]; n[k * 3 + q] = n[i * 3 + q]; c[k * 3 + q] = c[i * 3 + q]; } u[k * 2] = u[i * 2]; u[k * 2 + 1] = u[i * 2 + 1]; } ix[i] = k; }
    const N4 = new Int8Array(m * 4), C4 = new Uint8Array(m * 4); for (let i = 0; i < m; i++) for (let q = 0; q < 3; q++) { N4[i * 4 + q] = n[i * 3 + q]; C4[i * 4 + q] = c[i * 3 + q]; C4[i * 4 + 3] = 255; }
    const g = new THREE.BufferGeometry(), at = (k, a, s, z) => g.setAttribute(k, new THREE.BufferAttribute(a, s, z)); at('position', p.slice(0, m * 3), 3); at('normal', N4, 4, true); at('color', C4, 4, true); at('uv', u.slice(0, m * 2), 2); g.setIndex(new THREE.BufferAttribute(m < 65536 ? new Uint16Array(ix) : ix, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    for (const k in g.attributes) g.attributes[k].onUpload(drop); g.index.onUpload(drop); this.p = this.n = this.c = this.u = null; return g;
  }
}
const BOX = new THREE.BoxGeometry(1, 1, 1), SPH = new THREE.SphereGeometry(1, 12, 9), CY = {};
const cylG = (a, b, h, s) => CY[[a, b, h, s]] || (CY[[a, b, h, s]] = new THREE.CylinderGeometry(a, b, h, s));
export const VMAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, envMapIntensity: .6 });
export const GLOSS = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .42, metalness: .1, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: 1 });

/** Reads 8-bit grey, filter-0 PNGs byte-exactly (no canvas, so privacy noise in some browsers can't corrupt heights). */
export async function pngBytes(url, onBytes) {
  const b = await fetchBuf(url, onBytes), v = new DataView(b), parts = []; let o = 8, w = 0, h = 0;
  while (o < b.byteLength) { const l = v.getUint32(o), t = v.getUint32(o + 4); if (t === 0x49484452) { w = v.getUint32(o + 8); h = v.getUint32(o + 12); } if (t === 0x49444154) parts.push(new Uint8Array(b, o + 8, l)); o += 12 + l; }
  const raw = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) out.set(raw.subarray(y * (w + 1) + 1, (y + 1) * (w + 1)), y * w);
  return { w, h, d: out };
}
export async function fetchBuf(url, onBytes) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' → ' + r.status); if (!r.body) return r.arrayBuffer();
  const rd = r.body.getReader(), ch = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; onBytes && onBytes(value.length); }
  const o = new Uint8Array(n); n = 0; for (const c of ch) { o.set(c, n); n += c.length; } return o.buffer;
}
export function canvasTex(w, h, draw, { repeat = true, srgb = true, aniso = 4 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
}

/** Model files are stored as base64 text, because some hosts do not serve raw binaries to visitors. */
export const unb64 = s => { const b = atob(s.trim()), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
