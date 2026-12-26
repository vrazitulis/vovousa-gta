// Guns, the people who shoot back, and the bears that come down at night.
import { THREE, MB, VMAT, clamp, lerp, pick, TAU, dist2, dampAng, angDiff, damp } from './util.js';
import { W, heightAt, groundAt, waterAt, free, sky } from './world.js';
import { G, P, Npc, Beast, puff, hurt, crime, rmNpc, inside } from './game.js';
import { crookMesh } from './actors.js';
import { S, tone, noise } from './audio.js';
import { ui, bark, tk, talking, dev } from './ui.js';

/** mag rounds, cd seconds between shots, rel seconds to reload, pel pellets, dmg per pellet (a person has 60), rng metres. */
export const GUNS = {
  shotgun: { n: 'Dikanno (shotgun)', mag: 2, cd: .45, rel: 1.5, pel: 8, spread: .045, dmg: 13, rng: 40, kick: .06, L: 1.05 },
  rifle: { n: 'Mannlicher (rifle)', mag: 5, cd: .95, rel: 2.1, pel: 1, spread: .003, dmg: 75, rng: 190, kick: .05, L: 1.2 },
  sten: { n: 'Sten gun', mag: 28, cd: .105, rel: 1.9, pel: 1, spread: .022, dmg: 19, rng: 75, kick: .012, auto: 1, L: .75 },
};
const armed = () => GUNS[G.weapons[G.weapon]], mags = {}; let next = 0, reload = 0, trig = false, aim = false, shown = null, cross = null, lastShot = -99;
export const aiming = () => armed() && !P.veh && !P.swim && (aim || G.time - lastShot < 1.6);
export const give = (w, use = 1) => { if (!G.weapons.includes(w)) G.weapons.push(w); if (use) G.weapon = G.weapons.indexOf(w); mags[w] = GUNS[w].mag; G.setWeapon(); S.good(); };
export const take = w => { const h = G.weapons[G.weapon]; G.weapons = G.weapons.filter(q => q !== w); G.weapon = Math.max(0, G.weapons.indexOf(h)); G.setWeapon(); };
export const label = () => { const w = G.weapons[G.weapon], g = GUNS[w]; if (!g) return null; if (mags[w] === undefined) mags[w] = g.mag; return `${g.n} · ${reload > G.time ? 'reloading…' : mags[w] + '/' + g.mag}`; };

// ---------- looks ----------
const GEO = {}; export function gunMesh(w) {
  if (!GEO[w]) { const b = new MB(), wd = '#5b3a22', st = '#3a3d42'; // the barrel points down the forearm, along -y
    if (w === 'sten') { b.cyl(st, .02, .02, .5, 0, -.2, 0); b.cyl('#24262a', .012, .012, .16, 0, -.5, 0); b.box(st, .16, .035, .03, .1, -.16, 0); b.box(st, .025, .3, .03, 0, .2, .05); b.box(st, .025, .03, .12, 0, .34, .02); }
    else if (w === 'rifle') { b.cyl(st, .011, .011, .72, 0, -.52, 0); b.box(wd, .035, .62, .045, 0, -.24, .015); b.box(wd, .035, .34, .09, 0, .2, .05); b.box(st, .05, .03, .03, .035, .0, 0); }
    else { for (const s of [-1, 1]) b.cyl(st, .013, .013, .7, s * .013, -.44, 0); b.box(wd, .045, .24, .045, 0, -.2, .025); b.box('#8a8d90', .04, .12, .06, 0, -.03, .01); b.box(wd, .035, .34, .09, 0, .2, .055); }
    GEO[w] = b.build(); }
  const m = new THREE.Mesh(GEO[w], VMAT); m.castShadow = true; m.position.set(0, -.26, .03); m.layers.enable(1); return m;
}
export const equip = (g, w) => { const u = g.userData; if (u.gun === w) return; if (u.gunM) u.gunM.removeFromParent(); u.gunM = null; u.gun = w; if (w) u.J.foreR.add(u.gunM = gunMesh(w)); };
const TR = []; let trG = null, trM = null; function tracer(a, b) {
  if (!trG) { trG = new THREE.BoxGeometry(.018, .018, 1); trM = new THREE.MeshBasicMaterial({ color: '#ffe7a6', transparent: true, opacity: .75, depthWrite: false }); }
  let t = TR.find(t => t.l <= 0); if (!t) { if (TR.length > 30) return; t = { m: new THREE.Mesh(trG, trM), l: 0 }; t.m.frustumCulled = false; G.scene.add(t.m); TR.push(t); }
  const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); t.l = .06; t.m.visible = true; t.m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); t.m.lookAt(...b); t.m.scale.set(1, 1, d);
}
const bang = (w, v = 1) => { noise(w === 'sten' ? .12 : .32, .75 * v, w === 'sten' ? 1500 : 950, .35, 'lowpass'); tone(w === 'sten' ? 190 : 120, .14, .4 * v, 'sine', 42); };
const flash = (x, y, z) => puff(x, y, z, { n: 4, c: ['#fff3b0', '#ffc24a', '#cfcfcf'], s: .8, z: .16, l: .12, a: .95 });

// ---------- where a bullet goes ----------
const solid = (x, y, z) => W.room ? inside(x, y, z) : y < heightAt(x, z) || inside(x, y, z);
export function sight(ax, ay, az, bx, by, bz) { const d = Math.hypot(bx - ax, by - ay, bz - az), n = Math.ceil(d / .4); for (let i = 1; i < n; i++) { const t = i / n; if (solid(lerp(ax, bx, t), lerp(ay, by, t), lerp(az, bz, t))) return false; } return true; }
const same = q => (q.room || null) === G.room, SIZE = { bear: [.95, 1.5], sheep: [.5, 1], dog: [.42, .8], chicken: [.28, .5], donkey: [.7, 1.5] };
/** First thing on the ray: { t, q, k: 'npc' | 'beast' | 'car' | 'world' }. */
export function ray(o, d, rng) {
  let best = { t: rng, k: null }; const h2 = Math.hypot(d[0], d[2]) || 1e-6, test = (q, r, y0, y1, k) => { const dx = q.x - o[0], dz = q.z - o[2], t2 = (dx * d[0] + dz * d[2]) / h2; if (t2 < .2) return; const off = Math.abs(dx * d[2] - dz * d[0]) / h2; if (off > r) return; const t = Math.max(.1, t2 - Math.sqrt(r * r - off * off)) / h2, y = o[1] + d[1] * t, y2 = o[1] + d[1] * t2 / h2; if (t < best.t && Math.max(y, y2) > y0 && Math.min(y, y2) < y1) best = { t, q, k }; };
  for (const n of G.npcs) if (!n.hidden && !n.dead && !n.inVeh && same(n) && n.g.visible) test(n, .42, n.y, n.y + (n.down > 0 ? .6 : n.seat ? 1.45 : 1.85) * (n.g.scale.y || 1), 'npc');
  for (const b of G.beasts) if (!b.hidden && !b.dead && !b.mate && same(b)) { const s = SIZE[b.k] || [.5, 1]; test(b, s[0], b.y, b.y + s[1], 'beast'); }
  if (!G.room) for (const v of G.vehicles) if (v !== P.veh) for (const f of [-1, 0, 1]) test({ x: v.x + Math.sin(v.yaw) * v.T.len * f, z: v.z + Math.cos(v.yaw) * v.T.len * f, car: v }, v.T.r, v.y + .2, v.y + 1.5, 'car');
  for (const m of G.shots || []) if (!m.gone) test(m, m.r || .16, m.y, m.y + (m.h || .3), 'mark');
  for (let t = .5; t < best.t; t += .4) if (solid(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t)) { best = { t, k: 'world' }; break; } return best;
}

// ---------- being hit ----------
const child = n => n.look === 'kid' || n.id === 'eleni';
export function wound(n, dmg, dx, dz, by = 'player') {
  if (n.dead) return false; if (by === 'player') { if (child(n)) { bark(n, 'I’m telling *everyone*!'); n.state = 'flee'; n.t = 8; return false; } if (n.side === 'ally') { bark(n, 'Not *me*! The *other* ones!'); return false; } if (n.sacred && !n.foe) { S.bad(); bark(n, pick(['Point that thing at the *bears*!', 'I am *quest-critical*, you donkey!', 'Your grandfather also missed.'])); crime(1, n); return false; } if (n.foe) n.foe.alert = 1; }
  n.life = (n.life ?? 60) - dmg; puff(n.x, n.y + 1.2, n.z, { n: 5, c: ['#7a1414', '#a02020'], s: 1.2, z: .1, l: .45, g: 6 }); if (n.life > 0) { if (!n.foe && !n.ai) { n.state = 'flee'; n.t = 9; if (n.seat) { n.seat = null; n.mode = null; } } else n.flinch = G.time + .35; return false; }
  Object.assign(n, { dead: 1, down: 1e9, vx: dx * 2.4, vz: dz * 2.4, vy: 1.4, seat: null, gone1: G.time + (n.foe ? 45 : 35), aim: 0 }); n.drop(dx, dz); S.punch(); if (by === 'player') { n.foe ? 0 : crime(3, n); G.stats.shot = (G.stats.shot || 0) + 1; } n.onDead && n.onDead(by); return true;
}
const LIFE = { bear: 150, sheep: 40, dog: 50, chicken: 5, donkey: 120 };
export function woundBeast(b, dmg, dx, dz) {
  if (b.dead) return; if (b.keep && !b.foe) { S.bad(); bark(P, '(Not that one. That one has a *name*.)', 2); return; } b.life = (b.life ?? LIFE[b.k] ?? 50) - dmg; b.mad = G.time + 25; puff(b.x, b.y + .7, b.z, { n: 6, c: ['#7a1414', '#5a4030'], s: 1.2, z: .12, l: .5, g: 6 });
  if (b.k === 'bear') { S.growl(); b.vx = dx * 1.5; b.vz = dz * 1.5; b.stun = Math.max(b.stun || 0, .12); } else b.hit(dx, dz, 3); if (b.life <= 0) { b.dead = 1; b.stun = 1e9; b.gone1 = G.time + 50; if (b.k === 'sheep' || b.k === 'donkey') crime(2, null); b.onDead && b.onDead(); }
}

// ---------- the player's trigger ----------
function aimDir() { const s = Math.sin(G.cam.yaw), c = Math.cos(G.cam.yaw), cp = Math.cos(G.cam.pitch); return { o: [P.x - (G.cam.first ? 0 : c * .38), P.y + 1.62, P.z + (G.cam.first ? 0 : s * .38)], d: [s * cp, -Math.sin(G.cam.pitch), c * cp] }; }
/** A thumb is less exact than a mouse: on touch the view turns to the nearest enemy close to the sight. */
function assist(g) { let b = null, e = .34; for (const q of [...G.npcs.filter(n => n.foe && n.side !== 'ally' && !n.dead), ...G.beasts.filter(b => b.foe && !b.dead), ...(G.shots || []).filter(m => !m.gone)]) { const d = dist2(q, P); if (d > g.rng || q.hidden || !same(q)) continue; const a = Math.abs(angDiff(Math.atan2(q.x - P.x, q.z - P.z), G.cam.yaw)); if (a < e && sight(P.x, P.y + 1.6, P.z, q.x, q.y + 1, q.z)) { e = a; b = q; } } if (b) lookAt(b); }
export function lookAt(q, h = q.hit && q.r ? .12 : q.k === 'bear' ? .75 : 1.15) { const c = G.cam; let { o } = aimDir(); c.yaw = Math.atan2(q.x - o[0], q.z - o[2]); ({ o } = aimDir()); c.yaw = Math.atan2(q.x - o[0], q.z - o[2]); c.pitch = Math.atan2(o[1] - q.y - h, Math.hypot(q.x - o[0], q.z - o[2])); c.idle = 0; }
/** The shot leaves beside the shoulder. When a wall edge is in its way but the eyes have a clear line to the one being aimed at, it leaves from the eyes. */
function peek(a, rng) {
  if (ray(a.o, a.d, rng).k !== 'world') return a;
  for (const q of [...G.npcs, ...G.beasts]) {
    if (!q.foe || q.dead || q.hidden || q.side === 'ally' || !same(q) || dist2(q, P) > rng) continue; const at = h => [q.x, q.y + h, q.z], v = (o, t) => { const e = t.map((c, i) => c - o[i]), l = Math.hypot(...e) || 1; return e.map(c => c / l); };
    for (const h of q.k ? [.75] : [1.15, 1.6]) { const w = v(a.o, at(h)); if (w[0] * a.d[0] + w[1] * a.d[1] + w[2] * a.d[2] < .9975) continue; const o = [P.x, P.y + 1.62, P.z], d = v(o, at(h)); if (ray(o, d, rng).q === q) return { o, d }; }
  }
  return a;
}
export function fire() {
  const w = G.weapons[G.weapon], g = GUNS[w]; if (!g || P.veh || P.swim || P.tumble > 0 || talking() || G.lock || G.over || G.time < next || reload > G.time) return; if (mags[w] === undefined) mags[w] = g.mag; if (mags[w] <= 0) return load(w); if (G.onAttack && G.onAttack()) return;
  if (dev.touch) assist(g); mags[w]--; next = G.time + g.cd; lastShot = G.time; P.yaw = G.cam.yaw; const { o, d } = peek(aimDir(), g.rng), s = Math.sin(P.yaw), c = Math.cos(P.yaw), mz = [P.x + s * .95 - c * .16, P.y + 1.4 + d[1] * .7, P.z + c * .95 + s * .16], sp = g.spread * (aim ? .55 : 1) * (P.speed > 4 ? 1.7 : 1), hits = new Map();
  for (let i = 0; i < g.pel; i++) { const q = d.map(v => v + (Math.random() + Math.random() - 1) * sp), l = Math.hypot(...q), e = q.map(v => v / l), r = ray(o, e, g.rng), p = [o[0] + e[0] * r.t, o[1] + e[1] * r.t, o[2] + e[2] * r.t]; if (i < 3) tracer(mz, p); if (r.k === 'world' && i < 4) puff(...p, { n: 2, c: ['#b9ab90', '#8a7f6a'], s: .9, z: .12, l: .45 }); if (r.q) { const h = hits.get(r.q.car || r.q) || { r, n: 0, e }; h.n += g.dmg * (1 - .5 * r.t / g.rng); hits.set(r.q.car || r.q, h); } }
  for (const [q, h] of hits) { const l = Math.hypot(h.e[0], h.e[2]) || 1, a = h.e[0] / l, b = h.e[2] / l; if (h.r.k === 'npc') wound(q, h.n, a, b); else if (h.r.k === 'beast') woundBeast(q, h.n, a, b); else if (h.r.k === 'mark') q.hit(h.n, a, b); else { q.hp -= h.n * .35; S.crash(3); if (q.driver && q.driver !== 'player') crime(1, null); } hit = G.time + .15; }
  bang(w); flash(...mz); G.cam.pitch = clamp(G.cam.pitch - g.kick, -.7, 1.2); G.shake = Math.max(G.shake || 0, g.kick * 3); heard(P.x, P.z); if (mags[w] <= 0) load(w); G.setWeapon();
}
let hit = 0, scare = 0; function load(w) { const g = GUNS[w]; if (reload > G.time || mags[w] >= g.mag) return; reload = G.time + g.rel; setTimeout(() => S.ui(), 90); G.reloading = w; G.setWeapon(); }
export const reloadNow = () => armed() && load(G.weapons[G.weapon]);
/** Everyone in earshot reacts: enemies wake up, neighbours run. */
export function heard(x, z) { for (const n of G.npcs) { if (n.dead || n.hidden) continue; const d = Math.hypot(n.x - x, n.z - z); if (n.foe && d < 70) n.foe.alert = 1; else if (d < 34 && !n.foe && !n.ai && !n.sacred && !n.fixed && !n.inVeh && !n.side && !(n.down > 0) && !G.room) { n.state = 'flee'; n.t = 6; n.seat = null; n.mode = null; } } if (!G.noHeat && G.time > scare) { scare = G.time + 6; crime(1, null); } }

// ---------- people who shoot ----------
/** An armed character. side 'axis' or 'ally'. o: gun, life, acc, dmg, see, path (patrol), calm (does not know you are there yet), hold (keeps his place). */
export function shooter(look, x, z, o = {}) {
  const p = free(x, z, .45), n = new Npc(G.scene, { look, x: p.x, z: p.z, keep: 1, sp: 1, ...o }); n.life = o.life ?? 60; n.foe = { alert: o.calm ? 0 : 1, cd: G.time + 1 + Math.random() * 1.5, mv: 0, sx: 0, i: 0 }; n.side = o.side || 'axis'; equip(n.g, o.gun || 'rifle'); n.ai = shootAi; return n;
}
const foesOf = n => n.side === 'ally' ? G.npcs.filter(q => q.foe && q.side !== 'ally' && !q.dead && !q.hidden && same(q)) : [P, ...G.npcs.filter(q => q.side === 'ally' && !q.dead && !q.hidden && same(q))];
/** Walks towards somebody, round the corners: straight on in the open, along the lanes when a wall is in the way. */
function stalk(n, f, t, dt) {
  f.w = (f.w || 0) - dt; if (f.w < 0) { f.w = .7; const m = f.ox === undefined ? 9 : Math.hypot(n.x - f.ox, n.z - f.oz); f.ox = n.x; f.oz = n.z; if (f.det > 0) f.det--; else if (m < .8) { f.det = 3 + (Math.random() * 4 | 0); f.dir = Math.atan2(t.x - n.x, t.z - n.z) + (f.lh = -(f.lh || (Math.random() < .5 ? 1 : -1))) * (1.3 + Math.random() * .7); } }
  return f.det > 0 ? n.step(n.x + Math.sin(f.dir) * 4, n.z + Math.cos(f.dir) * 4, 3.3, dt) : n.step(t.x, t.z, 3.3, dt);
}
function shootAi(n, dt) {
  const f = n.foe, see = n.see || 24; f.scan = (f.scan || 0) - dt; if (f.scan < 0) { f.scan = .3 + Math.random() * .2; let b = null, e = n.side === 'ally' ? 55 : 80; for (const q of foesOf(n)) { const d = dist2(q, n) * (q === P && P.veh ? 1.15 : 1); if (d < e) { e = d; b = q; } } f.t = b; f.los = b && sight(n.x, n.y + 1.5, n.z, b.x, b.y + 1.2, b.z); }
  const t = f.t; n.aim = 0; if (n.flinch > G.time) return 0;
  if (!f.alert) { const d = dist2(n, P); if (d < see && f.los && t === P && (d < 4 || Math.abs(angDiff(Math.atan2(P.x - n.x, P.z - n.z), n.yaw)) < 1)) { f.sus = (f.sus || 0) + dt * (1.6 - d / see) * (P.speed > 5 ? 1.7 : 1); if (f.sus > .9) { f.alert = 1; bark(n, n.shout || 'Halt!', 1.8); S.star(); heard(n.x, n.z); n.onAlert && n.onAlert(); } return 0; } f.sus = Math.max(0, (f.sus || 0) - dt * .4); if (!n.path) return 0; const w = n.path[f.i % n.path.length]; if (Math.hypot(w[0] - n.x, w[1] - n.z) < 1.2) { f.wait = (f.wait || 0) + dt; if (f.wait > 1.6) { f.i++; f.wait = 0; } return 0; } return n.step(w[0], w[1], 1.3, dt); }
  if (!t) return n.post && Math.hypot(n.post[0] - n.x, n.post[1] - n.z) > 2 ? n.step(n.post[0], n.post[1], 3, dt) : 0;
  const d = dist2(n, t), R = n.range || (n.gun === 'sten' ? 18 : 30); if ((!f.los || d > R) && !n.hold) return stalk(n, f, t, dt); if (!f.los) return 0;
  n.yaw = dampAng(n.yaw, Math.atan2(t.x - n.x, t.z - n.z), 9, dt); n.aim = 1; f.cd -= 0; if (G.time > f.cd) { const st = n.gun === 'sten'; f.burst = f.burst > 0 ? f.burst - 1 : st ? 4 : 0; f.cd = G.time + (f.burst > 0 ? .12 : (st ? 1.5 : 1.7) + Math.random() * 1.1); const s = Math.sin(n.yaw), c = Math.cos(n.yaw), m = [n.x + s * .95, n.y + 1.38, n.z + c * .95], acc = (n.acc ?? .5) * clamp(1.15 - d / 48, .15, 1) * (t === P && P.speed > 5 ? .55 : 1) * (t === P && P.veh ? .6 : 1), h = Math.random() < acc && !(t === P && (talking() || G.cine)), o = h ? 0 : 1; tracer(m, [t.x + (Math.random() - .5) * 2.4 * o + s * 3 * o, t.y + 1.1 + (Math.random() - .3) * o, t.z + (Math.random() - .5) * 2.4 * o + c * 3 * o]); flash(...m); bang(n.gun || 'rifle', clamp(1 - d / 70, .1, .7)); if (h) { if (t === P) { hurt((n.dmg ?? 9) * (P.veh ? .5 : 1), n.why || 'a bullet'); } else wound(t, (n.dmg ?? 9) * 1.6, s, c, n); } }
  if (!n.hold) { f.mv -= dt; if (f.mv < 0) { f.mv = 1.6 + Math.random() * 2.4; f.sx = pick([-1, 0, 0, 1]); } if (f.sx && !n.hold && G.time > (f.cd - .5)) { } else if (f.sx) { const a = n.yaw + Math.PI / 2 * f.sx, y = n.yaw, v = n.step(n.x + Math.sin(a) * 3, n.z + Math.cos(a) * 3, 1.5, dt); n.yaw = y; return v; } } return 0;
}

// ---------- bears at night ----------
const bears = []; let bearT = 70 + Math.random() * 80, told = 0; const rmBeast = b => { G.scene.remove(b.g); const i = G.beasts.indexOf(b); if (i >= 0) G.beasts.splice(i, 1); };
export const bearsOut = () => bears.filter(b => !b.dead).length;
/** A bear that wants you in particular. */
export function angryBear(x, z, o = {}) { const b = new Beast(G.scene, 'bear', x, z, { keep: 1, foe: 1, life: 150, ...o }); b.ai = bearAi; bears.push(b); return b; }
/** Houses of the village within 70 m: more than a dozen is the middle of it, three or fewer is the outskirts. */
const houses70 = (x, z) => { let n = 0; for (const h of W.j.buildings) { const p = h.p[0]; if (Math.abs(p[1]) < 640 && Math.abs(p[0] - x) < 70 && Math.abs(p[1] - z) < 70 && Math.hypot(p[0] - x, p[1] - z) < 70) n++; } return n; };
function bearAi(b, dt, d) {
  if (!b.brave && !b.town && !b.off && (b.hc = (b.hc || 0) - dt) < 0) { b.hc = 1.5; if (houses70(b.x, b.z) >= 12) b.off = 1; } // it does not follow you in among the houses
  if (b.dead) { b.v = 0; return; } if (b.off || (!b.brave && (sky.night < .35 || G.room && b.lost > 9)) || b.life < 45 && !b.brave) { b.off = 1; b.go(b.x * 2 - P.x, b.z * 2 - P.z, 7.5, dt); if (d > 75) b.bye = 1; return; }
  if (G.room || P.swim) { b.lost = (b.lost || 0) + dt; b.go(P.x + Math.cos(G.time * .4) * 9, P.z + Math.sin(G.time * .4) * 9, 1.6, dt); return; } b.lost = Math.max(0, (b.lost || 0) - dt);
  if (b.t < 0) { b.t = 3 + Math.random() * 3; if (d < 45) S.growl(); } if (d > 1.9 + (P.veh ? 1.1 : 0)) b.go(P.x, P.z, d > 24 ? 4.8 : 6.3, dt); else { b.v = damp(b.v, 0, 8, dt); b.yaw = dampAng(b.yaw, Math.atan2(P.x - b.x, P.z - b.z), 8, dt); if (!(b.cd > G.time) && !talking()) { b.cd = G.time + 1.5; b.swipe = 1; b.bit = 0; S.growl(); } } /* up on the hind legs, and the blow lands a moment later: whoever is gone by then is lucky */
  if (b.swipe < .62 && !b.bit) { b.bit = 1; if (d < 2.5 + (P.veh ? 1.1 : 0)) { if (P.veh) { P.veh.hp -= 9; S.crash(8); G.shake = .7; b.bash = (b.bash || 0) + 1; if (b.bash > 4) b.off = 1; } else { hurt(21, 'a bear with no appointment'); const l = d || 1; P.vx += (P.x - b.x) / l * 6; P.vz += (P.z - b.z) / l * 6; G.shake = .8; } } }
}
function night(dt) {
  for (let i = bears.length - 1; i >= 0; i--) { const b = bears[i]; if (b.bye || b.dead && G.time > b.gone1 || !b.brave && dist2(b, P) > 170) { rmBeast(b); bears.splice(i, 1); } }
  if (sky.night < .75 || G.room || G.mission || G.over || !G.done.has('coffee') || G.past || G.noBears || talking() || G.cine) return; bearT -= dt; if (bearT > 0 || bearsOut() >= 2) return; bearT = 110 + Math.random() * 130; // now and then, and mostly where the houses end
  const here = houses70(P.x, P.z), town = here >= 12; if (Math.random() > (town ? .02 : here > 3 ? .35 : .7) || bearsOut() && here > 3) return;
  for (let i = 0; i < 14; i++) { const a = Math.random() * TAU, r = 42 + Math.random() * 16, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r, y = heightAt(x, z), p = free(x, z, .9); if (!town && houses70(x, z) > 3 + i / 3) continue; if (waterAt(x, z) > y || inside(x, y + 1, z) || Math.hypot(p.x - x, p.z - z) > 1) continue; angryBear(x, z, { town }); G.bearSeen = 1; S.growl(); if (!told) { told = 1; ui.help('*Bears* roam the woods and the edge of the village at night. Run indoors, get into a car, or shoot: ' + (G.weapons.some(w => GUNS[w]) ? tk('*1–6* picks a weapon, *left click* fires, *right click* aims.', 'tap the weapon name, then *Fire*.') : 'Barba-Stergios knows somebody with a *shotgun*.'), 11); } return; }
}

// ---------- every frame ----------
export function initGuns(dom, live) {
  G.fire = fire; G.isGun = w => !!GUNS[w]; cross = document.createElement('div'); cross.id = 'cross'; cross.innerHTML = '<i></i><i></i><i></i><i></i>'; cross.hidden = true; document.getElementById('hud').append(cross);
  dom.addEventListener('mousedown', e => { if (dev.touch || !live()) return; if (e.button === 0) trig = true; if (e.button === 2) aim = true; }); addEventListener('mouseup', e => { if (e.button === 0) trig = false; if (e.button === 2) aim = false; }); addEventListener('blur', () => { trig = aim = false; }); dom.addEventListener('contextmenu', e => e.preventDefault());
}
export function tickGuns(dt) {
  for (const t of TR) if (t.l > 0 && (t.l -= dt) <= 0) t.m.visible = false; const w = G.weapons[G.weapon], g = GUNS[w];
  if (G.reloading && G.time >= reload) { mags[G.reloading] = GUNS[G.reloading].mag; G.reloading = null; S.ui(); G.setWeapon(); } if (g && g.auto && (trig || G.touch.fire)) fire();
  const on = !!g && !P.veh && !P.swim && !P.carry && !P.rod && !P.dance; equip(G.hero, on ? w : null); P.gun = on ? aiming() ? 2 : 1 : 0; if (P.gun === 2 && !talking()) P.yaw = dampAng(P.yaw, G.cam.yaw, 16, dt); G.aim = on && aim && !talking() ? 1 : 0;
  const st = w === 'crook' && !P.veh && !P.swim && !P.carry && !P.rod && !P.dance && !P.tumble; if (!!G.hero.userData.crookM !== st) { const u = G.hero.userData; if (st) G.hero.add(u.crookM = crookMesh()); else { u.crookM.removeFromParent(); u.crookM = null; } u.below = undefined; } P.staff = st;
  const s = on && !talking() && !G.cine && !G.lock; if (cross && s !== shown) { shown = s; cross.hidden = !s; } if (cross && s) cross.className = (hit > G.time ? 'hit' : '') + (aim ? ' aim' : '');
  for (const n of [...G.npcs]) { if (n.dead && G.time > n.gone1 && !(n.keep && G.mission)) { const { look, over, foe, x, z, id } = n; rmNpc(n); if (!foe && !id && !G.past) { const c = W.nodes.filter(q => { const d = Math.hypot(q.x - P.x, q.z - P.z); return d > 90 && Math.hypot(q.x - 50, q.z + 30) < 280 && q.e.some(e => e.c === 'residential'); }); if (c.length) { const q = pick(c); new Npc(G.scene, { look, over, x: q.x, z: q.z, state: 'walk' }); } } } else if (n.look === 'cop' && n.state === 'cop' && !n.dead && G.heat >= 3 && G.time - lastShot < 45 && dist2(n, P) < 32) { n.shot = (n.shot || 1.5) - dt; if (n.shot < 0) { n.shot = 1.3 + Math.random(); equip(n.g, 'rifle'); if (sight(n.x, n.y + 1.5, n.z, P.x, P.y + 1.2, P.z)) { const m = [n.x + Math.sin(n.yaw), n.y + 1.4, n.z + Math.cos(n.yaw)], h = Math.random() < .4; tracer(m, [P.x + (h ? 0 : Math.random() * 2 - 1), P.y + 1.2, P.z + (h ? 0 : 1)]); bang('rifle', .5); if (h) hurt(8, 'Sergeant Thanasis, who is a better shot than he looks'); } } } }
  for (const b of [...G.beasts]) if (b.dead && G.time > b.gone1 && !bears.includes(b)) rmBeast(b); night(dt);
}
