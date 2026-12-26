// Interiors. Every building can be entered: its rooms are laid out from the seed inside the real footprint, at the real place,
// and modelled only when somebody walks in. Local frame of a building: origin on the front door, x along that wall, z outwards.
import { THREE, rng, clamp, lerp } from './util.js';
import { W, sky, groundAt, waterAt, collide, inPoly } from './world.js';
import { houses } from './village.js';
import { G, P } from './game.js';
import { post } from './gfx.js';
import { S, tone, noise, quiet } from './audio.js';
import { ui, bark, dev } from './ui.js';
import { hotel, roomAt } from './hotel.js';
import { USES, moveIn, moveOut, living, vacate, isLodger } from './homelife.js';
import { layout, build, title, glow } from './plans.js';
import { paint } from './atlas.js';

let scene, cam, lamps, cur = null, live = null, trans = null, native = null; const kept = [], puts = new Map(), locks = new Map();
const R = .34;

// ---------- which building is what ----------
const HOTEL = b => b.look && b.look.open;
const nearest = (x, z) => houses.filter(h => h.door && h.k === 'house').sort((a, b) => Math.hypot(a.door.x - x, a.door.z - z) - Math.hypot(b.door.x - x, b.door.z - z))[0];
let special = null, painted = false, idle = 0;
/** The map calls most things a house, so a few places are known by where they stand. */
const PLACES = [[37, -97, 'school'], [-43, 72, 'church'], [35, 32, 'kafeneio']]; // the kafeneio is La Pounti: the slate house between the square and the river
function kinds() { if (special) return special; special = new Map(); const set = (b, k) => b && special.set(b, k), near = (x, z) => houses.filter(h => h.k === 'house' && Math.hypot(h.cx - x, h.cz - z) < 9).sort((a, b) => Math.hypot(a.cx - x, a.cz - z) - Math.hypot(b.cx - x, b.cz - z))[0];  set(nearest(-120, 40), 'clinic'); for (const [x, z, k] of PLACES) set(near(x, z), k); for (const h of houses) if (HOTEL(h)) set(h, 'hotel'); return special; }
/** Somebody lives there (home), they are out (away), or nobody has for thirty years (ruin). */
export const life = b => { if (b.mine) return 'away'; const k = kind(b); if (k !== 'house') return k === 'shed' ? 'away' : 'home'; const q = rng((b.s ^ 0x2f6b) >>> 0)(); return q < .5 ? 'home' : W.past || q < .88 ? 'away' : 'ruin'; };
export const kind = b => W.past ? b.k === 'church' || b.k === 'shed' ? b.k : b.old && b.old.chapel ? (b.cz < -500 ? 'chapel' : 'church') : Math.hypot(b.cx - 37, b.cz + 97) < 9 ? 'school' : 'house' : (b.k !== 'house' && b.k !== 'shed' && b.k) || (b.look && b.look.build && b.look.build.name === 'school' && 'school') || kinds().get(b) || b.k;
/** The two rooms of the guesthouse that stand open to the courtyard; nothing is generated for them. */
const natives = () => { if (native) return native; native = new Map(); for (const r of W.rooms || []) { const b = houses.filter(HOTEL).sort((a, c) => Math.hypot(a.cx - r.c[0], a.cz - r.c[1]) - Math.hypot(c.cx - r.c[0], c.cz - r.c[1]))[0]; if (b) native.set(b, r); } return native; };
const can = b => W.past ? !(G.past === 2 && b.k !== 'church') : !HOTEL(b) || natives().has(b); // after the fire of 1943 only St George still has a door

// ---------- front doors ----------
/** Where to stand outside: a clear, dry spot in front of the wall point w with outward normal n. */
function stand(b, wx, wz, nx, nz) { for (const t of [1, .75, 1.3, 1.7, 2.2]) for (const s of [0, .5, -.5, 1, -1]) { const x = wx + nx * t + nz * s, z = wz + nz * t - nx * s, y = groundAt(x, z, b.y + .5), q = { x, z, y }; if (waterAt(x, z) > y + .5) continue; collide(q, .36, y); if (Math.hypot(q.x - x, q.z - z) < .02) return { x, z, y }; } return null; }
function way(b) {
  if (b.way) return b.way; const c = [], Q = b.p, d = b.door; let cr = null; const add = (wx, wz, nx, nz, cost) => { const s = stand(b, wx, wz, nx, nz); if (s) c.push({ ...s, wx, wz, nx, nz, yaw: Math.atan2(nx, nz), cost: cost + Math.max(0, Math.abs(s.y - b.y) - 1.2) * 3 }); };
  for (let i = 0; i < Q.length; i++) { const a = Q[i], q = Q[(i + 1) % Q.length], l = Math.hypot(q[0] - a[0], q[1] - a[1]); if (l < .3) continue; if (d) { const t = clamp(((d.x - a[0]) * (q[0] - a[0]) + (d.z - a[1]) * (q[1] - a[1])) / l / l, 0, 1), x = lerp(a[0], q[0], t), z = lerp(a[1], q[1], t), e = Math.hypot(d.x - x, d.z - z); if (!cr || e < cr[2]) cr = [x, z, e]; } }
  if (d) add(cr[0], cr[1], d.nx, d.nz, -4); if (!c.length || c[0].cost > 0) for (let i = 0; i < Q.length; i++) { const a = Q[i], q = Q[(i + 1) % Q.length], l = Math.hypot(q[0] - a[0], q[1] - a[1]); if (l < 1.5) continue; let nx = (q[1] - a[1]) / l, nz = -(q[0] - a[0]) / l; const mx = (a[0] + q[0]) / 2, mz = (a[1] + q[1]) / 2; if (inPoly(Q, mx + nx * .2, mz + nz * .2)) { nx = -nx; nz = -nz; } add(mx, mz, nx, nz, 2 - l * .1); }
  c.sort((p, q) => p.cost - q.cost); return b.way = c[0] || { x: b.cx, z: b.cz, y: b.y, wx: b.cx, wz: b.cz, nx: 0, nz: 1, yaw: 0, bad: 1 };
}

// ---------- plan: floor areas, solid furniture and standing places, all known before anything is modelled ----------
const poly = (b, w) => b.p.map(([x, z]) => { const dx = x - w.wx, dz = z - w.wz; return [dx * w.nz - dz * w.nx, dx * w.nx + dz * w.nz]; });
/** Largest room that starts at the front door and stays inside the walls. */
function hall(L, m) {
  const C = .15, x0 = Math.min(...L.map(p => p[0])), x1 = Math.max(...L.map(p => p[0])), z0 = Math.min(...L.map(p => p[1])), n = Math.ceil((x1 - x0) / C), k = Math.ceil(-z0 / C) + 2, ok = new Uint8Array(n * k), far = (x, z) => { for (let i = 0, j = L.length - 1; i < L.length; j = i++) { const ax = L[j][0], az = L[j][1], dx = L[i][0] - ax, dz = L[i][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < m * m) return false; } return true; };
  for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) { const x = x0 + (i + .5) * C, z = -(j + .5) * C; if (inPoly(L, x, z) && far(x, z)) ok[j * n + i] = 1; } const d = clamp(Math.floor(-x0 / C), 0, n - 1); let best = null, f0 = -1;
  for (let f = 0; f < k && (f0 < 0 || f < f0 + 6); f++) { let c0 = d; for (const o of [0, 1, -1, 2, -2, 3, -3, 4, -4]) if (ok[f * n + d + o]) { c0 = d + o; break; } if (!ok[f * n + c0]) continue; if (f0 < 0) f0 = f; const run = new Int16Array(n); for (let i = 0; i < n; i++) { let j = f; while (j < k && ok[j * n + i]) j++; run[i] = j - f; }
    let lo = run[c0], a = c0, b = c0; for (;;) { const A = (b - a + 1) * lo - (f - f0) * 6; if (!best || A > best.A) best = { A, a, b, f, l: lo }; const p = a > 0 ? run[a - 1] : 0, q = b < n - 1 ? run[b + 1] : 0; if (!p && !q) break; if (p >= q) { a--; lo = Math.min(lo, p); } else { b++; lo = Math.min(lo, q); } } }
  if (!best) return { x0: -1, x1: 1, z0: -2.3, z1: -.3 }; const r = { x0: x0 + best.a * C, x1: x0 + (best.b + 1) * C, z1: -best.f * C, z0: -(best.f + best.l) * C }; if (r.x1 - r.x0 < 1.9) { const c = (r.x0 + r.x1) / 2; r.x0 = c - .95; r.x1 = c + .95; } if (r.z1 - r.z0 < 1.9) r.z0 = r.z1 - 1.9; return r;
}
export function plan(b) {
  if (b.plan) return b.plan; const w = way(b), k = kind(b), L = poly(b, w), p = { b, kind: k, w, L, y: b.y, th: w.yaw, r: rng((b.s ^ 0x5bd1e995) >>> 0), spots: {} }; p.box = hall(L, k === 'shed' ? .2 : k === 'church' ? .5 : .34); p.rad = Math.max(...L.map(q => Math.hypot(...q))) + 1;
  p.out = (u, v) => { const x = w.wx + u * w.nz + v * w.nx, z = w.wz - u * w.nx + v * w.nz; return [x, z]; }; const wide = Math.min(p.box.x1 - p.box.x0, p.box.z1 - p.box.z0); p.H = k === 'church' ? 4.7 : k === 'chapel' ? 3.05 : k === 'museum' ? 2.9 : k === 'refuge' ? 2.75 : k === 'school' ? 2.95 : clamp(b.top - b.y - .25, 2.35, 2.55 + ((b.s >>> 3) % 3) * .05); p.life = life(b); p.saint = b.cz < -500 ? 7 : b.cz > 0 ? 6 : 4; let best = null; for (let i = 0; i < 16; i++) { Object.assign(p, { try: i, rooms: [], areas: [], solids: [], items: [], uses: [], spots: {}, want: {}, loose: [], lost: 0 }); layout(p); reach(p); if (!(p.want.table && p.want.chest && p.want.bed && p.want.hearth)) p.worst += 20; p.worst += p.lost * (i < 5 ? .5 : .05); if (!best || p.worst < best.worst) best = { ...p }; if (p.worst < .75) break; } return b.plan = best;
}
/** Flood fill from the door, so that no piece of furniture ever cuts off a standing place. */
function reach(p) {
  const C = .16, r = .36, X0 = Math.min(...p.areas.map(a => a.x0)), X1 = Math.max(...p.areas.map(a => a.x1)), Z0 = Math.min(...p.areas.map(a => a.z0)), Z1 = Math.max(...p.areas.map(a => a.z1)), n = Math.ceil((X1 - X0) / C) + 1, m = Math.ceil((Z1 - Z0) / C) + 1, D = p.door;
  const ok = (x, z) => p.areas.some(a => !a.y && x >= a.x0 + (a.nx ? 0 : r) && x <= a.x1 - (a.nx ? 0 : r) && z >= a.z0 + (a.nz ? 0 : r) && z <= a.z1 - (a.nz ? 0 : r)) && !p.solids.some(s => !s.y && x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r);
  for (; ;) {
    const on = new Uint8Array(n * m), q = []; let b0 = 1e9, s0 = -1; for (let i = 0; i < n * m; i++) { const x = X0 + (i % n) * C, z = Z0 + (i / n | 0) * C, e = Math.hypot(x - D[0], z - D[1]); if (e < b0 && ok(x, z)) { b0 = e; s0 = i; } } if (s0 >= 0) { on[s0] = 1; q.push(s0); } for (let h = 0; h < q.length; h++) { const i = q[h], a = i % n, c = i / n | 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const A = a + u, B = c + v, j = B * n + A; if (A < 0 || B < 0 || A >= n || B >= m || on[j] || !ok(X0 + A * C, Z0 + B * C)) continue; on[j] = 1; q.push(j); } }
    let worst = 0; const near = (x, z, f = () => 0) => { let bd = 1e9, bi = s0; for (const i of q) { const u = X0 + (i % n) * C, v = Z0 + (i / n | 0) * C, e = Math.hypot(u - x, v - z) + f(u, v); if (e < bd) { bd = e; bi = i; } } return [X0 + (bi % n) * C, Z0 + (bi / n | 0) * C, bd]; };
    const S = {}, put = (k, x, z, fx, fz) => { const [a, c, e] = near(x, z); S[k] = [a, c, Math.atan2(fx - a, fz - c)]; return e; }; for (const k in p.want) { const w = p.want[k], e = put(k, w[0], w[1], w[2], w[3]); if (w[4] !== 0) worst = Math.max(worst, e); }
    if ((worst > .8 || b0 > .9) && p.loose.length) { const i = p.loose.pop(); p.lost++; p.items.splice(p.items.indexOf(i), 1); p.solids = p.solids.filter(s => s.i !== i); p.uses = p.uses.filter(u => u.i !== i); continue; }
    if (!S.back) { let bd = -1, bi = s0; for (const i of q) { const e = Math.hypot(X0 + (i % n) * C - D[0], Z0 + (i / n | 0) * C - D[1]); if (e > bd) { bd = e; bi = i; } } S.back = [X0 + (bi % n) * C, Z0 + (bi / n | 0) * C, 0]; S.back[2] = Math.atan2(D[0] - S.back[0], D[1] - S.back[1]); }
    for (const u of p.uses) if (!u.at) { const [a, c] = near(u.x, u.z); u.at = [a, c]; } p.cells = q.length; p.worst = worst; for (const k in S) { const [x, z] = p.out(S[k][0], S[k][1]); p.spots[k] = { x, z, y: p.y, yaw: S[k][2] + p.th }; } return;
  }
}

// ---------- the room as the world sees it: ground, walls and camera ----------
const hit = { x: 0, z: 0, hit: false };
class Place {
  constructor(p) { this.p = p; this.w = p.w; this.y = p.y; }
  u(x, z) { return (x - this.w.wx) * this.w.nz - (z - this.w.wz) * this.w.nx; } v(x, z) { return (x - this.w.wx) * this.w.nx + (z - this.w.wz) * this.w.nz; }
  has(x, z) { const u = this.u(x, z), v = this.v(x, z); for (const a of this.p.areas) if (u > a.x0 - .25 && u < a.x1 + .25 && v > a.z0 - .25 && v < a.z1 + .25) return true; return false; }
  floor(a, u, v) { return a.yf ? a.yf(u, v) : a.y || 0; }
  ground(x, z, y) { const u = this.u(x, z), v = this.v(x, z), h = y - this.y; let g = 0; for (const a of this.p.areas) if (u > a.x0 - .1 && u < a.x1 + .1 && v > a.z0 - .1 && v < a.z1 + .1) { const f = this.floor(a, u, v); if (f > g && f < h + .35) g = f; } return this.y + g; }
  collide(p, r, y) {
    const A = this.p.areas, h = y - this.y; let u = this.u(p.x, p.z), v = this.v(p.x, p.z); const u0 = u, v0 = v; for (let k = 0; k < 3; k++) {
      let bd = 1e9, bu = u, bv = v; for (const a of A) { const f = this.floor(a, clamp(u, a.x0, a.x1), clamp(v, a.z0, a.z1)); if (f > h + .6 || f < h - 1.5) continue; const x = clamp(u, a.x0 + (a.nx ? 0 : r), a.x1 - (a.nx ? 0 : r)), z = clamp(v, a.z0 + (a.nz ? 0 : r), a.z1 - (a.nz ? 0 : r)), d = (x - u) ** 2 + (z - v) ** 2; if (d < bd) { bd = d; bu = x; bv = z; if (!d) break; } } u = bu; v = bv; let m = false;
      for (const s of this.p.solids) { if (h > (s.y || 0) + s.h || h < (s.y || 0) - 1.6) continue; const a = u - s.x0 + r, b = s.x1 + r - u, c = v - s.z0 + r, d = s.z1 + r - v; if (a <= 0 || b <= 0 || c <= 0 || d <= 0) continue; const e = Math.min(a, b, c, d); if (e === a) u -= a; else if (e === b) u += b; else if (e === c) v -= c; else v += d; m = true; } if (!m) break; }
    const du = u - u0, dv = v - v0, l = Math.hypot(du, dv); hit.hit = l > 1e-5; if (hit.hit) { const w = this.w, dx = du * w.nz + dv * w.nx, dz = -du * w.nx + dv * w.nz; p.x += dx; p.z += dz; hit.x = dx / l; hit.z = dz / l; } return hit;
  }
  /** True where the camera would be inside a wall, the floor, the ceiling or a tall cupboard. */
  solid(x, y, z) { const u = this.u(x, z), v = this.v(x, z), h = y - this.y, m = .17; let ok = false; for (const a of this.p.areas) { const f = a.y || 0; if (h > f + .12 && h < (a.top || this.p.H) - .14 && u > a.x0 + (a.nx ? -.2 : m) && u < a.x1 - (a.nx ? -.2 : m) && v > a.z0 + (a.nz ? -.2 : m) && v < a.z1 - (a.nz ? -.2 : m)) { ok = true; break; } } if (!ok) return true; for (const s of this.p.solids) if (s.h > 1.5 && h < (s.y || 0) + s.h && h > (s.y || 0) && u > s.x0 - .1 && u < s.x1 + .1 && v > s.z0 - .1 && v < s.z1 + .1) return true; return false; }
}

// ---------- going in and out ----------
const both = o => o.traverse(q => q.layers.enable(1)), only0 = o => o.traverse(q => q.layers.set(0));
const show = (it, on) => { if (it.g) { it.hidden = !on; it.g.visible = on; if (on) both(it.g); } else { it.visible = on; if (on) both(it); } };
function open(b) {
  let k = kept.find(q => q.b === b); if (!k) { const p = plan(b), g = build(p, dev.touch); g.position.set(p.w.wx, p.y, p.w.wz); g.rotation.y = p.th; g.updateMatrixWorld(true); g.traverse(q => q.layers.set(1)); scene.add(g); kept.unshift(k = { b, p, g, at: new Place(p) }); while (kept.length > 2) close(kept.pop()); } else { kept.splice(kept.indexOf(k), 1); kept.unshift(k); } k.g.visible = true; return k;
}
function close(k) { scene.remove(k.g); k.g.userData.dispose(); }
/** A few steps on from the door, as far as the way is clear, so that the camera has room behind him. */
function stepOn(max) { const s = Math.sin(P.yaw), c = Math.cos(P.yaw), q = { x: 0, z: 0, y: P.y }; let x = P.x, z = P.z, y = P.y; for (let d = .2; d <= max; d += .2) { const X = q.x = P.x + s * d, Z = q.z = P.z + c * d, g = groundAt(X, Z, y + .5); collide(q, .42, g); if (Math.hypot(q.x - X, q.z - Z) > .01 || Math.abs(g - y) > .12 || waterAt(X, Z) > g - .1) break; x = X; z = Z; y = q.y = g; } P.x = x; P.z = z; P.y = y; }
function into(b) {
  const n = natives().get(b); if (n) { const s = spot(b, 'door'); Object.assign(P, { x: s.x, z: s.z, y: s.y, yaw: s.yaw, vx: 0, vz: 0, vy: 0, swim: false, ground: true }); G.cam.yaw = s.yaw; G.snap = 1; watch(); return; }
  live = open(b); W.room = live.at; G.room = b; const s = live.p.spots.door; Object.assign(P, { x: s.x, z: s.z, y: s.y, yaw: s.yaw, vx: 0, vz: 0, vy: 0, swim: false, ground: true, speed: 0 }); stepOn(1.4); G.cam.yaw = s.yaw; G.cam.pitch = .16; G.cam.first = 0; G.snap = 1; cam.layers.set(1); both(G.hero); mood(); if (!cur) { cur = b; arrive(b); }
}
function arrive(b) { let n = 0; for (const [it, q] of puts) if (q === b) { show(it, true); n++; } if (live) moveIn(b, live, rooms, n); const t = title(b, kind(b)); if (t && !natives().has(b)) ui.zone(t[0], t[1]); for (const f of rooms.onEnter) f(b); }
function depart() { const b = cur; cur = null; moveOut(); for (const [it, q] of puts) if (q === b) show(it, false); for (const f of rooms.onLeave) f(b); }
/** Drops the interior without moving anybody: used by leave() and when a mission or an arrest carries the player off. */
function drop() { if (live) { live.g.visible = false; live = null; } W.room = null; G.room = null; cam.layers.set(0); G.snap = 1; calm(); if (cur) depart(); }
function outside(b) { const w = way(b); drop(); Object.assign(P, { x: w.x, z: w.z, y: groundAt(w.x, w.z, w.y + .5), yaw: w.yaw, vx: 0, vz: 0, vy: 0, ground: true }); stepOn(2.6); G.cam.yaw = w.yaw; G.cam.pitch = .18; }
const creak = () => { tone(190 + Math.random() * 60, .32, .05, 'sawtooth', 120); setTimeout(() => tone(260, .22, .035, 'sawtooth', 170), 150); setTimeout(() => { noise(.09, .28, 240, .8); tone(84, .1, .2, 'sine', 50); }, 380); };
/** Fades out, runs f in the dark and fades in again. Immediate while fast-forwarding. */
function through(f) { if (quiet.on) { f(); return Promise.resolve(true); } if (trans) return trans.done; creak(); const e = document.getElementById('fade'); e.style.transition = 'opacity .16s'; e.classList.add('on'); G.door = 1; P.vx = P.vz = 0; const t = trans = { t: 0, f }; return t.done = new Promise(r => t.res = r); }
function passing(dt) { const t = trans; if (!t) return; t.t += dt; if (t.f && (t.t > .2 || quiet.on)) { const f = t.f; t.f = null; t.t = .2; f(); document.getElementById('fade').classList.remove('on'); } else if (!t.f && t.t > .36) { trans = null; G.door = 0; t.res(true); setTimeout(() => { if (!trans) document.getElementById('fade').style.transition = ''; }, 250); } }
/** Keeps track of the guesthouse rooms, which you simply walk into. */
function watch() { if (live) return; const r = P.veh ? null : roomAt(P.x, P.y, P.z); let b = null; if (r) for (const [q, n] of natives()) if (n === r) b = q; if (b !== cur) { if (cur) depart(); if (b) { cur = b; arrive(b); } } }

// ---------- light ----------
let was = null; const DAY = new THREE.Color('#dfeaff'), WARM = new THREE.Color('#ffb46a'), DUSK = new THREE.Color('#6a5038');
function mood() { const s = sky.sun.shadow.camera; if (!was) was = { span: [s.left, s.right, s.top, s.bottom], l: lamps.map(l => [l.position.clone(), l.color.clone(), l.distance, l.decay]), env: scene.environmentIntensity, fog: scene.fog.density }; const q = clamp(live.p.rad * .75, 5, 14); Object.assign(s, { left: -q, right: q, top: q, bottom: -q }); s.updateProjectionMatrix(); scene.environmentIntensity = .18; scene.fog.density = 0; for (const l of [...lamps, sky.sun, sky.hemi]) l.layers.enable(1); }
function calm() { if (!was) return; const s = sky.sun.shadow.camera;[s.left, s.right, s.top, s.bottom] = was.span; s.updateProjectionMatrix(); lamps.forEach((l, i) => { l.position.copy(was.l[i][0]); l.color.copy(was.l[i][1]); l.distance = was.l[i][2]; l.decay = was.l[i][3]; }); scene.environmentIntensity = was.env; scene.fog.density = was.fog; was = null; }
function light() {
  const p = live.p, n = sky.night, w = p.w, u = live.g.userData, t = G.time; const L = u.lights, put = (l, q) => { const [x, z] = p.out(q[0], q[2]); l.position.set(x, p.y + q[1], z); }; sky.sun.target.position.set(...p.out((p.box.x0 + p.box.x1) / 2, (p.box.z0 + p.box.z1) / 2).flatMap((q, i) => i ? [p.y, q] : [q])); sky.sun.position.copy(sky.sun.target.position); sky.sun.position.x += w.nx * 30 + w.nz * 40; sky.sun.position.z += w.nz * 30 - w.nx * 40; sky.sun.position.y += 160; sky.sun.color.copy(DAY).lerp(WARM, n); sky.sun.intensity = lerp(1.0, .55, n); sky.hemi.color.copy(DAY).lerp(WARM, .25 + n * .6); sky.hemi.groundColor.set('#a8947c').lerp(DUSK, n); sky.hemi.intensity = lerp(1.9, .55, n); post.exposure = 1; post.sunC.setScalar(0);
  const f = 1 + Math.sin(t * 11) * .07 + Math.sin(t * 23.7) * .06; put(lamps[0], L[0]); lamps[0].color.set(L[0][4] || '#ff9a4a'); lamps[0].intensity = u.fire || !u.setFire || L[0][4] === '#ffb45a' ? L[0][3] * f : 0; lamps[0].decay = lamps[1].decay = 1.6; put(lamps[1], L[1]); lamps[1].color.set(L[1][4] || '#ffd9a0'); lamps[1].intensity = L[1][3] * (L[1][5] ? 1 : lerp(.35, 1, n)); glow(n, t);
}

// ---------- what the rest of the game calls ----------
/** Hand-placed standing places for the two guesthouse rooms. */
const HAND = b => { const n = natives().get(b); if (n._s) return n._s; const lounge = n === W.rooms[0], A = lounge ? hotel.A : hotel.K, y = lounge ? hotel.FL : hotel.GY, T = lounge ? { door: [-3.75, 7.02, -1, 0], middle: [-5.6, 7.4, 1, 0], hearth: [-8.6, 9.3, -1, -.3], table: [-5.9, 5.2, -1, 1], bed: [-2.6, 4.4, .6, -1], chest: [-1.1, 1.35, 0, -1], back: [-8.3, 4.6, 0, 1] } : { door: [1.57, 3.7, 0, 1], middle: [2.6, 5.4, 0, 1], hearth: [2.9, 4.2, 1, 0], table: [4.6, 4.75, 0, -1], bed: [1.3, 8.9, 1, .4], chest: [4.7, 6.4, 1, 0], back: [4.7, 8.6, 0, -1] }; const o = {}; for (const k in T) { const [u, v, a, c] = T[k], p = A(u, v), q = A(u + a, v + c); o[k] = { x: p[0], z: p[1], y: groundAt(p[0], p[1], y + .5), yaw: Math.atan2(q[0] - p[0], q[1] - p[1]) }; } return n._s = o; };
export function spot(b, name) { if (natives().has(b)) { const s = HAND(b); return { ...(s[name] || s.middle) }; } const s = plan(b).spots; return { ...(s[name] || s.middle) }; }
const atDoor = b => { const w = way(b), d = Math.min(Math.hypot(P.x - w.x, P.z - w.z), Math.hypot(P.x - w.wx, P.z - w.wz) + .3); return d < 1.5 && Math.abs(P.y - w.y) < 1.8 ? d : 9; };
const grid = new Map(); let built = 0;
/** Doors by 16 m cell, so looking for one costs next to nothing. */
function doors(x, z) { if (built !== houses.length) { grid.clear(); built = houses.length; for (const b of houses) { if (!can(b) || natives().has(b)) continue; const w = way(b), k = Math.floor(w.x / 16) * 9973 + Math.floor(w.z / 16); (grid.get(k) || grid.set(k, []).get(k)).push(b); } } let best = null, bd = 9; const i = Math.floor(x / 16), j = Math.floor(z / 16); for (let a = i - 1; a <= i + 1; a++) for (let c = j - 1; c <= j + 1; c++) { const l = grid.get(a * 9973 + c); if (l) for (const b of l) { const d = atDoor(b); if (d < bd) { bd = d; best = b; } } } return bd < 9 ? [best, bd] : null; }
export const rooms = {
  onEnter: [], onLeave: [], kind, life, spot, plan, get cur() { return cur; }, get busy() { return !!trans; },
  /** The outside of the front door: {x, z, y, yaw, nx, nz}. */
  door: b => way(b),
  near() { if (cur || P.veh || P.swim) return null; const d = doors(P.x, P.z); return d && d[0]; },
  find(x, z) { let b = null, bd = 1e9; for (const h of houses) if (can(h)) { const d = Math.min(Math.hypot(h.cx - x, h.cz - z), h.door ? Math.hypot(h.door.x - x, h.door.z - z) + 1 : 1e9); if (d < bd) { bd = d; b = h; } } return b; },
  /** Walks in. Resolves true once inside, false if the door is locked (force skips the lock). */
  async enter(b, force) { if (!b || !can(b)) return false; if (cur === b && !trans) return true; if (locks.has(b) && !force) { bark(P, locks.get(b)); S.bad(); return false; } if (P.veh) return false; return through(() => { if (cur && cur !== b) drop(); into(b); }); },
  async leave() { if (!cur) return false; const b = cur; if (natives().has(b)) return through(() => { const w = b.door; Object.assign(P, { x: w.x, z: w.z, y: groundAt(w.x, w.z, w.y + .5), vx: 0, vz: 0 }); G.snap = 1; watch(); }); return through(() => outside(b)); },
  lock(b, msg) { msg ? locks.set(b, msg) : locks.delete(b); }, locked: b => locks.get(b) || null,
  /** Puts a villager or a model into a building; it only shows while the player is in there. */
  put(it, b, s = 'middle') { if (!isLodger(it)) vacate(b); const q = typeof s === 'string' ? spot(b, s) : s; it.room = natives().has(b) ? null : b; puts.set(it, b); if (it.g) { Object.assign(it, { x: q.x, z: q.z, y: q.y ?? spot(b, 'door').y, vx: 0, vz: 0 }); if (q.yaw !== undefined) it.yaw = q.yaw; if (it.home) Object.assign(it.home, { x: it.x, z: it.z, yaw: it.yaw }); it.g.position.set(it.x, it.y, it.z); it.g.rotation.y = it.yaw || 0; } else { it.position.set(q.x, q.y ?? spot(b, 'door').y, q.z); if (q.yaw !== undefined) it.rotation.y = q.yaw; if (!it.parent) scene.add(it); } show(it, cur === b); return it; },
  /** Takes it out again. A villager stays at the same coordinates until you move him; a model leaves the scene. */
  take(it) { if (!puts.delete(it)) return it; it.room = null; if (it.g) { it.hidden = false; only0(it.g); } else { only0(it); it.visible = true; scene.remove(it); } return it; },
  /** What E would do here, if anything nearer than d metres: { d, text, run }. */
  offer(d = 9) { if (trans || P.veh || P.swim) return null; if (live) { const w = way(cur), p = live.p, u = live.at.u(P.x, P.z), v = live.at.v(P.x, P.z), e = Math.hypot(u - p.door[0], v - p.door[1] - .5); let b = e < 1.75 ? { d: Math.max(0, e - .8), text: 'E — go outside', run: () => rooms.leave() } : null; for (const q of p.uses) { const l = Math.min(Math.hypot(u - q.at[0], v - q.at[1]), Math.hypot(u - q.x, v - q.z)); if (l < (q.r || .9) && l < (b ? b.d : 9) && !(e < 1)) { const w = USES[q.k], t = w && w.text(q); if (t) b = { d: l, text: 'E — ' + t, run: () => w.run(q) }; } } return b && b.d < d ? b : null; } if (cur) return null; const n = doors(P.x, P.z); return n && n[1] < d ? { d: n[1], text: locks.has(n[0]) ? 'E — try the door' : 'E — go inside', run: () => rooms.enter(n[0]) } : null; },
  init(o) { ({ scene, cam, lamps } = o); },
  update(dt) { passing(dt); watch(); if (!live) { if (!painted && !quiet.on && (idle += dt) > 4) painted = paint(2, dev.touch); return; } if (P.veh || !live.at.has(P.x, P.z)) { drop(); return; } const top = live.p.y + (live.p.areas[0].top || live.p.H) - 1.84; if (P.y > top && P.vy > 0) { P.y = top; P.vy = 0; } light(); living(dt, live); },
  stats: () => ({ kept: kept.length }),
};
