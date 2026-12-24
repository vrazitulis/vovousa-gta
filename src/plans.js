// Floor plans: which rooms a building has and what stands where. Pure layout first (cheap), models on demand.
import { THREE, rng, clamp, lerp, pick } from './util.js';
import { heightAt, inPoly } from './world.js';
import { M } from './village.js';
import { Kit, ITEMS, plain } from './decor.js';

const ANG = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 }, OPP = { n: 's', s: 'n', e: 'w', w: 'e' }, T = .14;
/** One room. Walls: n is the far one, s the one with the front door, w and e as on a map. */
class Room {
  constructor(p, x0, x1, z0, z1, type) { Object.assign(this, { p, x0, x1, z0, z1, type, w: x1 - x0, d: z1 - z0, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, H: p.H, occ: [], span: { n: [], s: [], w: [], e: [] }, holes: { n: [], s: [], w: [], e: [] }, st: {} }); p.rooms.push(this); p.areas.push({ x0, x1, z0, z1, top: p.H }); }
  lim(q) { return q === 'n' || q === 's' ? [this.x0, this.x1] : [this.z0, this.z1]; }
  rect(q, t, w, d, o = 0) { return q === 'n' ? [t - w / 2, t + w / 2, this.z0 + o, this.z0 + o + d] : q === 's' ? [t - w / 2, t + w / 2, this.z1 - o - d, this.z1 - o] : q === 'w' ? [this.x0 + o, this.x0 + o + d, t - w / 2, t + w / 2] : [this.x1 - o - d, this.x1 - o, t - w / 2, t + w / 2]; }
  at(q, t, d = 0) { return q === 'n' ? [t, this.z0 + d] : q === 's' ? [t, this.z1 - d] : q === 'w' ? [this.x0 + d, t] : [this.x1 - d, t]; }
  fits(a, clear) { if (a[0] < this.x0 - .01 || a[1] > this.x1 + .01 || a[2] < this.z0 - .01 || a[3] > this.z1 + .01) return false; for (const o of this.occ) if (!(clear && o[4]) && a[0] < o[1] - .01 && a[1] > o[0] + .01 && a[2] < o[3] - .01 && a[3] > o[2] + .01) return false; return true; }
  keep(a) { this.occ.push([...a, 1]); }
  fill(a, h, i, o = {}) { this.occ.push([...a, 0]); if (h) for (const [q, on, s] of [['n', a[2] - this.z0, 0], ['s', this.z1 - a[3], 0], ['w', a[0] - this.x0, 2], ['e', this.x1 - a[1], 2]]) if (on < .06) this.span[q].push([a[s], a[s + 1], o.over ?? h]); if (o.solid !== 0) this.p.solids.push({ x0: a[0], x1: a[1], z0: a[2], z1: a[3], h: Math.max(h, 1.2), i }); }
  /** Stands a piece against a wall. pref scores a position (wall, t, lo, hi). Returns the item, or null if there is no room. */
  put(n, w, d, h, { walls = 'nwe', clear = .7, pref, want, loose = 1, solid, over, use } = {}) {
    let best = null, bs = -1e9; for (const q of walls) { const [lo, hi] = this.lim(q); for (let t = lo + w / 2 + .01; t <= hi - w / 2 - .009; t += .14) { const a = this.rect(q, t, w, d); if (this.holes[q].some(o => t - w / 2 < o.t + o.w / 2 + .05 && t + w / 2 > o.t - o.w / 2 - .05) || !this.fits(a) || (clear && !this.fits(this.rect(q, t, Math.max(.6, w - .3), clear, d), 1))) continue; const s = this.p.r() * .5 + (pref ? pref(q, t, lo, hi) : 0); if (s > bs) { bs = s; best = [q, t, a]; } } }
    if (!best) return null; const [q, t, a] = best, [x, z] = this.at(q, t), i = { n, x, z, a: ANG[q], w, d, h, room: this, s: this.p.r() }; this.fill(a, h, i, { solid, over }); if (clear) this.keep(this.rect(q, t, Math.max(.6, w - .3), clear, d)); this.add(i, want, loose, use, this.at(q, t, d + .45), this.at(q, t, d / 2)); return i;
  }
  /** Stands a piece away from the walls, as near as possible to (x, z). */
  mid(n, w, d, h, { x = this.cx, z = this.cz, m = .7, a = 0, want, loose = 1, solid, use, grow = 0 } = {}) {
    if (Math.abs(Math.sin(a)) > .7) [w, d] = [d, w]; let best = null, bd = 1e9; for (let u = this.x0 + w / 2 + m; u <= this.x1 - w / 2 - m + .01; u += .15) for (let v = this.z0 + d / 2 + m; v <= this.z1 - d / 2 - m + .01; v += .15) { const e = (u - x) ** 2 + (v - z) ** 2; if (e < bd && this.fits([u - w / 2 - grow, u + w / 2 + grow, v - d / 2 - grow, v + d / 2 + grow])) { bd = e; best = [u, v]; } }
    if (!best) return null; const [u, v] = best, sw = Math.abs(Math.sin(a)) > .7, i = { n, x: u, z: v, a, w: sw ? d : w, d: sw ? w : d, h, room: this, s: this.p.r(), mid: 1 }; this.fill([u - w / 2 - grow, u + w / 2 + grow, v - d / 2 - grow, v + d / 2 + grow], h, i, { solid }); this.add(i, want, loose, use, [u, v + d / 2 + grow + .45], [u, v]); return i;
  }
  add(i, want, loose, use, s, c) { const p = this.p; p.items.push(i); if (loose) p.loose.push(i); i.spot = s; i.c = c; if (want && !p.want[want]) p.want[want] = [s[0], s[1], c[0], c[1]]; if (use) p.uses.push({ i, x: s[0], z: s[1], ...use }); }
  /** Something flat on a wall that is still free at that height. */
  hang(n, w, h, y, { walls = 'nwes', pref, use, d = .05 } = {}) { let best = null, bs = -1e9; for (const q of walls) { const [lo, hi] = this.lim(q); for (let t = lo + w / 2 + .08; t <= hi - w / 2 - .08; t += .16) { const l = t - w / 2 - .06, r = t + w / 2 + .06; if (this.holes[q].some(o => l < o.t + o.w / 2 + .1 && r > o.t - o.w / 2 - .1) || this.span[q].some(o => l < o[1] && r > o[0] && o[2] > y - .04)) continue; const s = this.p.r() + (pref ? pref(q, t, lo, hi) : 0); if (s > bs) { bs = s; best = [q, t]; } } } if (!best) return null; const [q, t] = best, [x, z] = this.at(q, t); this.span[q].push([t - w / 2, t + w / 2, 9]); const i = { n, x, z, a: ANG[q], w, h, d, y, room: this, s: this.p.r(), c: [x, z] }; this.p.items.push(i); if (use) { const s = this.at(q, t, .5); this.p.uses.push({ i, x: s[0], z: s[1], ...use }); } return i; }
  hole(q, t, w, h, o) { const e = { t, w, h, y: 0, ...o }; this.holes[q].push(e); return e; }
  /** Windows where the wall is an outside one, clear of tall furniture and above the ground outside. */
  windows({ w = .8, h = 1.2, y = .92, step = 2.1, n = 9, walls = 'nswe', skip = .1 } = {}) { const p = this.p; for (const q of walls) { const [lo, hi] = this.lim(q), k = Math.floor((hi - lo) / step) || (hi - lo > 1.3 ? 1 : 0); for (let i = 0; i < k && n > 0; i++) { const t = lo + (i + .5) * (hi - lo) / k; if (p.r() < skip || this.holes[q].some(o => Math.abs(t - o.t) < (o.w + w) / 2 + .2) || this.span[q].some(o => t - w / 2 < o[1] + .05 && t + w / 2 > o[0] - .05 && o[2] > y)) continue; const [x, z] = this.at(q, t, -1.1); if (inPoly(p.L, x, z)) continue; const o = p.out(x, z); if (heightAt(...o) > p.y + (this.y || 0) + y - .1) continue; this.holes[q].push({ t, w, h, y, win: 1, s: p.r() }); this.span[q].push([t - w / 2 - .12, t + w / 2 + .12, 9]); n--; } } }
}
/** Opens a doorway from room a through its wall q into room b. */
function join(p, a, q, b, r) { const la = a.lim(q), lb = b.lim(OPP[q]), lo = Math.max(la[0], lb[0]) + .62, hi = Math.min(la[1], lb[1]) - .62; if (hi < lo) return false; let t = lerp(lo, hi, r()); if (q !== 'n' && t > a.z1 - 1.9) t = Math.max(lo, Math.min(t, a.z1 - 1.9)); a.hole(q, t, .92, 2.02, { way: 1, r: r() }); b.hole(OPP[q], t, .92, 2.02, { way: 1, back: 1 }); a.keep(a.rect(q, t, 1.0, .95)); b.keep(b.rect(OPP[q], t, 1.0, .95)); const e = [...a.at(q, t), ...b.at(OPP[q], t)], v = q === 'n' || q === 's'; p.areas.push(v ? { x0: t - .46, x1: t + .46, z0: Math.min(e[1], e[3]) - .5, z1: Math.max(e[1], e[3]) + .5, nz: 1, top: 2.0 } : { x0: Math.min(e[0], e[2]) - .5, x1: Math.max(e[0], e[2]) + .5, z0: t - .46, z1: t + .46, nx: 1, top: 2.0 }); return true; }
/** The front door in the s wall of the main room. */
function front(p, m, w = 1.0, h = 2.05) { const x = clamp(0, m.x0 + w / 2 + .15, m.x1 - w / 2 - .15); p.door = [x, m.z1 - .5]; p.dx = x; m.hole('s', x, w, h, { out: 1 }); m.keep([x - w / 2 - .1, x + w / 2 + .1, m.z1 - 1.35, m.z1]); const z = m.z1 - Math.min(1.15, m.d * .45); p.want.door = [x, z, x, z - 1]; }
/** Main room at the door with others beside and behind it. */
function split(p, r, { mw = 6.6, md = 6, more = 3, side = 5, back = 5 } = {}) {
  const { x0, x1, z0, z1 } = p.box, w = x1 - x0, d = z1 - z0, W = w > mw + .8 ? clamp(w * (.52 + r() * .1), Math.min(4.4, mw), mw) : w, D = d > md + .8 ? clamp(d * (.52 + r() * .12), Math.min(4, md), md) : d; let a = x0; if (w > W) { const l = -x0 < W - .9, e = x1 < W - .9; a = l && (!e || r() < .5) ? x0 : e ? x1 - W : clamp(-W / 2, x0, x1 - W); }
  const m = new Room(p, a, a + W, z1 - D, z1, 'main'); front(p, m); const o = [], add = (q, b) => { if (join(p, m, q, b, r)) o.push(b); else { p.rooms.pop(); p.areas.pop(); } };
  if (x1 - m.x1 > 2.4 + T && o.length < more) add('e', new Room(p, m.x1 + T, Math.min(x1, m.x1 + T + side), m.z0, z1, 'side')); if (m.x0 - x0 > 2.4 + T && o.length < more) add('w', new Room(p, Math.max(x0, m.x0 - T - side), m.x0 - T, m.z0, z1, 'side')); if (m.z0 - z0 > 2.2 + T && o.length < more) add('n', new Room(p, m.x0, m.x1, Math.max(z0, m.z0 - T - back), m.z0 - T, 'back')); return [m, o];
}
const first = (rs, f) => { for (const r of rs) { const i = f(r); if (i) return i; } return null; }, corner = (q, t, lo, hi) => 2 - Math.min(t - lo, hi - t), centre = (q, t, lo, hi) => 1 - Math.abs(t - (lo + hi) / 2);

const PLANS = {
  house(p) {
    const r = p.r, [m, o] = split(p, r), beds = o.length ? [...o].sort((a, b) => b.w * b.d - a.w * a.d) : [m], kit = o.length > 1 ? beds[1] : m; for (const q of o) q.type = 'store'; beds[0].type = beds[0] === m ? 'main' : 'bed'; if (kit !== m) kit.type = 'kitchen'; const small = m.w * m.d < 13;
    first([m, ...o], q => q.put('hearth', small ? 1.3 : 1.7, .62, 2.6, { walls: 'nwe', clear: .8, pref: (w, t, a, b) => centre(w, t, a, b) + (w === 'n' ? .6 : 0), want: 'hearth', loose: 0 }) || q.put('stove', .7, .7, 1.4, { walls: 'nwes', pref: corner, want: 'hearth', loose: 0 }));
    first([beds[0], m, ...o], q => q.put('bed', q.w * q.d > 15 && q !== m ? 1.5 : 1.0, 2.0, .7, { pref: corner, want: 'bed', loose: 0, clear: .6 }) || q.put('bedside', 1.9, .85, .6, { walls: 'nwes', pref: corner, want: 'bed', loose: 0, clear: .6 }) || q.put('bedside', 1.7, .7, .6, { walls: 'nwes', pref: corner, want: 'bed', loose: 0, clear: .5 }));
    first([kit, m, ...o], q => q.put('kitchen', q.w * q.d > 14 ? 2.3 : 1.5, .58, 2.0, { walls: 'nwes', pref: corner }));
    first([m, kit, ...o], q => p.try < 6 && q.mid('table', small ? .8 : 1.3, .8, .78, { m: small ? .75 : .8, grow: .24, want: 'table', loose: 0 }) || q.put('sidetable', .9, .6, .78, { walls: 'nwes', want: 'table', loose: 0, clear: .5 }) || q.put('sidetable', .7, .5, .78, { walls: 'nwes', want: 'table', loose: 0, clear: .4 }));
    first([m, beds[0], ...o], q => q.put('chest', 1.1, .5, .55, { walls: 'nwes', want: 'chest', loose: 0, clear: .6 }) || q.put('chest', .8, .45, .5, { walls: 'nwes', want: 'chest', loose: 0, clear: .5 }));
    if (!small) { m.put('sofa', 2.0, .75, .8, {}); m.put('dresser', 1.1, .42, 2.0, {}); } if (beds[0] !== m) beds[0].put('wardrobe', 1.2, .55, 2.0, {}); for (const q of p.rooms) q.windows();
  },
  shed(p) { const r = p.r, [m, o] = split(p, r, { more: 1, mw: 7, md: 7 }), all = [m, ...o]; const e = (n, w, d, h, want, l = 0, c = .55) => first(all, q => q.put(n, w, d, h, { walls: 'nwes', want, loose: l, clear: c }) || q.put(n, w * .7, d * .85, h, { walls: 'nwes', want, loose: l, clear: .4 })); e('bench', 1.6, .6, .9, 'table'); e('barrels', 1.0, .55, .9, 'chest'); e('hay', 1.7, .9, 1.0, 'bed'); e('brazier', .6, .5, .5, 'hearth'); e('shelf', 1.1, .4, 1.9, '', 1); for (const q of all) q.windows({ w: .5, h: .5, y: 1.25, step: 3, n: 1 }); },
  hall(p) { PLANS.house(p); },
};
export function layout(p) { (PLANS[p.kind] || PLANS.hall)(p); const m = p.rooms[0]; p.want.middle = p.want.middle || [m.cx, m.cz, p.door[0], p.door[1]]; p.want.middle[4] = 0; if (p.want.back) p.want.back[4] = 0; }

const NAMES = { house: ['Σπίτι', 'Somebody’s house'], shed: ['Αποθήκη', 'A shed'], church: ['Εκκλησία', 'The church'], chapel: ['Αγία Παρασκευή', 'The chapel'], museum: ['Μουσείο Υδροκίνησης', 'Museum of Hydrokinesis'], refuge: ['Καταφύγιο', 'The refuge'], school: ['Σχολείο', 'The school'], kafeneio: ['Καφενείο', 'Η Ωραία Βοβούσα'], clinic: ['Αγροτικό Ιατρείο', 'The rural clinic'] };
export const title = (b, k) => NAMES[k];

/** Models one planned interior. userData: dispose(), lights, tick(). */
export function build(p) {
  const K = new Kit(), g = new THREE.Group(); for (const q of p.rooms) { K.set(0, 0, 0, 0); shell(K, q); } for (const i of p.items) { K.set(i.x, i.y || 0, i.z, i.a); (ITEMS[i.n] || plain)(K, i, p); }
  for (const k in K.m) { const cast = k[0] !== '_', m = new THREE.Mesh(K.m[k].build(), M[cast ? k : k.slice(1)]); m.castShadow = cast; m.receiveShadow = true; g.add(m); } const m = p.rooms[0], h = p.want.hearth; g.userData = { lights: [h ? [h[2], .9, h[3], 5] : [m.cx, 1.5, m.cz, 3], [m.cx, m.H - .35, m.cz, 6]], dispose() { for (const c of g.children) c.geometry.dispose(); } }; return g;
}
function shell(K, q) { const { x0, x1, z0, z1, H } = q, f = K.mb('_wood'), w = K.mb('_plaster'); f.quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], '#b08a5e', [[0, 0], [0, q.w * .4], [q.d * .4, q.w * .4], [q.d * .4, 0]]); f.quad([x0, H, z0], [x1, H, z0], [x1, H, z1], [x0, H, z1], '#8a6a48', [[0, 0], [0, q.w * .4], [q.d * .4, q.w * .4], [q.d * .4, 0]]);
  for (const s of 'nswe') { const [lo, hi] = q.lim(s), P = (t, y) => { const [x, z] = q.at(s, t); return [x, y, z]; }, C = '#f2ebdc', Q = (a, b, y0, y1) => { if (b - a < .01 || y1 - y0 < .01) return; const [l, r] = s === 'n' || s === 'e' ? [a, b] : [b, a]; w.quad(P(l, y0), P(r, y0), P(r, y1), P(l, y1), C, [[l * .4, y0 * .4], [r * .4, y0 * .4], [r * .4, y1 * .4], [l * .4, y1 * .4]]); }; let t = lo; for (const o of [...q.holes[s]].sort((a, b) => a.t - b.t)) { Q(t, o.t - o.w / 2, 0, H); if (!o.out) { Q(o.t - o.w / 2, o.t + o.w / 2, 0, o.y); } else K.set(...((a) => [a[0], 0, a[1]])(q.at(s, o.t)), ANG[s]).box('wood', '#6b4630', o.w, o.h, .05, 0, 0, 0), K.set(0, 0, 0, 0); Q(o.t - o.w / 2, o.t + o.w / 2, o.y + o.h, H); t = o.t + o.w / 2; } Q(t, hi, 0, H); } }
