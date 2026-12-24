// What fills the interiors: a small modelling kit in room coordinates, a painted texture atlas and every piece of furniture.
import { THREE, MB, rng, clamp, lerp, TAU } from './util.js';
import { M } from './village.js';

const CC = new Map(), _c = new THREE.Color(), rgb = c => { let v = CC.get(c); if (!v) { _c.set(c); CC.set(c, v = [_c.r, _c.g, _c.b]); } return v; };
/** Collects geometry per material. set() places a local frame (x along the wall, y up, z into the room); y of a piece is its underside. */
export class Kit {
  constructor() { this.m = {}; this.set(0, 0, 0, 0); }
  mb(k) { return this.m[k] || (this.m[k] = new MB()); }
  set(x, y, z, a) { this.X = x; this.Y = y; this.Z = z; this.a = a; this.c = Math.cos(a); this.s = Math.sin(a); return this; }
  p(x, y, z) { return [this.X + x * this.c + z * this.s, this.Y + y, this.Z - x * this.s + z * this.c]; }
  box(m, c, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0, up = 0, k = .5) { this.mb(m).tbox(c, w, h, d, ...this.p(x, y + h / 2, z), this.a + ry, k, rx, rz, up); return this; }
}
export const ITEMS = {};
/** Plain stand-in for a piece that has no model yet. */
export const plain = (K, o) => K.box('wood', '#9a7248', o.w, Math.min(o.h, 2.2), o.d, 0, 0, o.d / 2);
