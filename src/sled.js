// Winter: three baking trays on three hills. Sit down, lift your feet, and the mountain does the rest.
import { THREE, MB, VMAT, pick, dist2, clamp, damp, dampAng } from './util.js';
import { W, sky, heightAt, groundAt, waterAt, surfAt, normalAt, collide, free } from './world.js';
import { winter } from './gfx.js';
import { collideTrees } from './flora.js';
import { G, P, input, puff, hurt, warp, persist } from './game.js';
import { animPerson } from './actors.js';
import { S } from './audio.js';
import { ui, bark, tk, talking } from './ui.js';
import { packs } from './missions.js';

const RUNS = [['square', 'the slope to the square', 328, -152], ['river', 'the short way to the river', 372, 112], ['long', 'the long one', 614, 288]]; // three open slopes: a steady hand finds a way down between the trees
const best = {}; persist.sled = { get: () => Object.keys(best).length ? { ...best } : undefined, set: q => { for (const [k] of RUNS) if (q && +q[k] > 0) best[k] = clamp(Math.round(+q[k]), 1, 9999); } };
const SEE = ['_(crosses himself)_', '_(holds up a hand: nine out of ten)_', '_(recognises the tray)_', '_(moves one step to the left, without looking up)_'];
const trays = [], nr = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q1 = new THREE.Quaternion(), hit = { x: 0, z: 0 }; let me = null, again = null, told = false, scene = null, air = 0, spray = 0, was = 0;
const fall = (x, z) => { normalAt(x, z, nr, 2); return Math.atan2(nr.x, nr.z); };

function build(r) {
  const [k, n, x0, z0] = r, s = free(x0, z0, 1), y = heightAt(s.x, s.z), b = new MB(), f = new MB(), a = fall(s.x, s.z); for (const [q, h] of [[.44, .02], [.47, .05]]) b.cyl('#8d9297', q, q - .03, .035, 0, h, 0); b.cyl('#6f7479', .40, .40, .01, 0, .072, 0); for (const q of [-1, 1]) b.box('#7d8287', .05, .02, .16, q * .49, .06, 0);
  f.cyl('#7a5f42', .022, .028, 2.3, 0, 1.15, 0); f.box('#c8322b', .46, .30, .012, .24, 2.1, 0); f.box('#a92822', .14, .24, .012, .52, 2.08, .02, 0, .3, 0); // a stick and somebody's red scarf, so that it is found again after a snowfall
  const m = new THREE.Mesh(b.build(), VMAT), g = new THREE.Mesh(f.build(), VMAT); m.castShadow = g.castShadow = true; g.position.set(s.x + Math.cos(a) * 1.1, y - .1, s.z - Math.sin(a) * 1.1); g.rotation.set(.06, a, .05); scene.add(m, g);
  const t = { k, n, x: s.x, z: s.z, a, m }; lay(t); trays.push(t); (G.sights || (G.sights = [])).push({ x: s.x, z: s.z, t: 'Τ', c: '#4a7fb0' });
}
const place = (o, x, y, z, a) => { normalAt(x, z, nr, .8); if (me && me.off) nr.lerp(up, .7).normalize(); o.position.set(x, y, z); o.quaternion.setFromUnitVectors(up, nr).multiply(q1.setFromAxisAngle(up, a)); };
const lay = t => { place(t.m, t.x, heightAt(t.x, t.z) + .01, t.z, t.a); };
function go(t) { if (again) lay(again.t); again = null; P.x = t.x; P.z = t.z; P.y = P.sy = heightAt(t.x, t.z); me = { t, a: t.a, vx: Math.sin(t.a) * .8, vz: Math.cos(t.a) * .8, y: P.y, vy: 0, off: 0, d: 0, top: 0, air: 0, slow: 0, t0: G.time, y0: P.y }; G.cam.yaw = t.a; G.cam.pitch = .2; P.vx = P.vz = P.vy = P.speed = 0; G.sit = slide; S.crunch(); ui.help(tk('*A / D* lean, *S* heels in the snow (and get up), *Space* hop. Mind the *trees*.', 'Lean with the *stick*, pull back to brake and get up, *jump* to hop. Mind the *trees*.'), 6); }
function off(crash) { // up on his feet, or over the edge of the tray
  const m = me; me = null; G.sit = null; P.y = P.sy = m.y; P.yaw = m.a; P.ground = true; P.mode = null; if (crash) { P.vx = m.vx * .35; P.vz = m.vz * .35; P.vy = 3; P.ground = false; P.tumble = 1.4; G.hero.userData.fwd = true; hurt(clamp(crash * 1.6, 4, 26), 'a tree', 8); S.crash(Math.min(8, crash)); puff(P.x, P.y + .6, P.z, { n: 26, c: ['#ffffff', '#e6edf6'], s: 2.6, z: .16, l: .8, vy: 2.4, g: 6, r: .8 }); } else P.vx = P.vz = 0;
  if (m.d < 25) { lay(m.t); return; } const pts = Math.round(m.d + Math.min(m.air, 8) * 25), old = best[m.t.k] || 0, rec = pts > old; if (rec) best[m.t.k] = pts;
  if (rec) { S.good(); if (!old) G.money += 10; G.save && G.save(); } else S.ui(); G.quiet = G.time + 9; ui.help(`*${Math.round(m.d)} m*, top speed *${Math.round(m.top * 3.6)} km/h*${m.air > .25 ? `, *${m.air.toFixed(1)} s* in the air` : ''}. ${rec ? old ? `*${pts} points*: a new record on ${m.t.n}.` : `*${pts} points* on ${m.t.n}. A child pays out a bet: *€10*.` : `${pts} points. The record on ${m.t.n} is still *${old}*.`}`, 8); again = { t: m.t, x: P.x, z: P.z, till: G.time + 25 };
}
function slide(dt) {
  const m = me; if (!m) { G.sit = null; return; } if (G.mission || P.veh || G.over || G.heat > 0 || P.hurtT > .9 || Math.hypot(P.x - (m.x ?? P.x), P.z - (m.z ?? P.z)) > 3) { off(0); return; } const [ix, iy] = talking() || G.lock ? [0, 0] : input(), jump = G.keys.Space || G.touch.jump;
  let v = Math.hypot(m.vx, m.vz); const s = surfAt(P.x, P.z), hard = s === 1 || s > 1 && s !== 3; if (!m.off) {
    const e = 1.2, gx = (heightAt(P.x + e, P.z) - heightAt(P.x - e, P.z)) / (2 * e), gz = (heightAt(P.x, P.z + e) - heightAt(P.x, P.z - e)) / (2 * e), n = 1 + gx * gx + gz * gz; m.vx -= 9.8 * gx / n * dt; m.vz -= 9.8 * gz / n * dt; const r = -ix * 1.45 * Math.min(1, v / 4) * dt, c = Math.cos(r), q = Math.sin(r), x = m.vx * c + m.vz * q; m.vz = m.vz * c - m.vx * q; m.vx = x;
    if (iy > .3 && v < 2.2) { m.vx += Math.sin(m.a) * 3.2 * dt; m.vz += Math.cos(m.a) * 3.2 * dt; } /* pushes with both hands */ v = Math.hypot(m.vx, m.vz); const f = (.75 + .0115 * v * v + (hard ? .5 : 0) + (iy < -.3 ? 5.5 : 0) + Math.abs(ix) * .25) * dt, k = Math.max(0, 1 - f / Math.max(v, .01)); m.vx *= k; m.vz *= k; v *= k;
    if (v > .9) m.a = dampAng(m.a, Math.atan2(m.vx, m.vz), 7, dt); else m.a -= ix * 1.6 * dt; if ((spray -= dt) < 0 && v > 2.5) { spray = .035; const w = iy < -.3 ? 3 : 1; puff(P.x - Math.sin(m.a) * .4, m.y + .08, P.z - Math.cos(m.a) * .4, { n: w, c: ['#ffffff', '#e6edf6'], s: .8 + v * .05, z: .06 + v * .005, l: .5, vy: .7 + v * .05, g: 5, r: .5 }); } }
  const x0 = P.x, z0 = P.z; hit.x = P.x + m.vx * dt; hit.z = P.z + m.vz * dt; let bang = 0; for (const h of [collideTrees(hit, .18), collide(hit, .42, m.y + .3)]) if (h && h.hit) { const vn = -(m.vx * h.x + m.vz * h.z); if (vn > 0) { bang = vn; m.vx += h.x * vn * 1.15; m.vz += h.z * vn * 1.15; } }
  for (const c of G.vehicles) if (Math.abs(c.x - hit.x) < 4 && Math.abs(c.z - hit.z) < 4 && Math.hypot(c.x - hit.x, c.z - hit.z) < c.T.r + .6 && Math.abs(c.y - m.y) < 1.5) bang = Math.max(bang, v); P.x = hit.x; P.z = hit.z; m.x = P.x; m.z = P.z; m.d += Math.hypot(P.x - x0, P.z - z0);
  const g = groundAt(P.x, P.z, m.y + .6); if (m.off) { m.vy -= 9.8 * dt; m.y += m.vy * dt; m.off += dt; if (m.y <= g) { if (m.off > .3 && !m.own) m.air += m.off; /* only what the hill gives counts */ m.own = 0; if (m.off > .25) { S.land(); puff(P.x, g + .1, P.z, { n: 14, c: ['#ffffff', '#e6edf6'], s: 1.8, z: .12, l: .6, vy: 1.4, g: 6, r: .8 }); } m.y = g; m.vy = 0; m.off = 0; } } else { const vg = (g - m.y) / dt; if (jump && !m.held && v > 1 && G.time > (m.hop || 0)) { m.hop = G.time + .9; m.own = 1; m.vy = Math.max(0, m.vy) + 3.1; m.off = dt; m.y += m.vy * dt; } else if (m.vy - vg > 2.4 && v > 5) { m.off = dt; m.y = Math.max(g, m.y + m.vy * dt); } else { m.vy = damp(m.vy, vg, 18, dt); m.y = g; } } m.held = jump; G.touch.jump = 0;
  if (v > m.top) m.top = v; P.y = P.sy = m.y; P.yaw = m.a; P.vx = m.vx; P.vz = m.vz; P.vy = 0; P.speed = v; P.ground = true; P.mode = 'sled'; m.lean = damp(m.lean || 0, ix, 8, dt); const H = G.hero; place(H, P.x, m.y + .06, P.z, m.a); animPerson(H, dt, { mode: 'sled', near: 1, left: 99, steer: m.lean, brake: iy < -.3 ? 1 : 0 }); place(m.t.m, P.x, m.y + .01, P.z, m.a);
  if (G.cam.idle > .8) { G.cam.yaw = dampAng(G.cam.yaw, m.a, 2.6, dt); G.cam.pitch = damp(G.cam.pitch, .16, 1.5, dt); } if (!m.seen && v > 1.5) for (const n of G.npcs) if (!n.hidden && !n.room && !(n.down > 0) && dist2(n, P) < 7) { m.seen = 1; bark(n, pick(SEE), 3.5); break; }
  if (waterAt(P.x, P.z) > g + .25) { P.vx = P.vz = 0; puff(P.x, P.y + .4, P.z, { n: 24, c: ['#dfeef2', '#ffffff'], s: 2.6, z: .14, l: .7, vy: 3, g: 9, r: .7 }); S.splash && S.splash(); off(0); return; }
  if (bang > 4.5) { off(bang); return; } if (bang > 1) { S.crunch(); } m.slow = v < .55 && G.time - m.t0 > 2 ? m.slow + dt * (iy < -.3 ? 3 : 1) : 0; if (m.slow > 1) off(0); /* whoever wants to get up brakes */
}
async function back(t) { again = null; G.lock = 1; ui.fade(true); await new Promise(q => setTimeout(q, 700)); sky.t = (sky.t + .25) % 24; warp(t.x + Math.sin(t.a) * .9, t.z + Math.cos(t.a) * .9, t.a); G.cam.yaw = t.a; lay(t); await new Promise(q => setTimeout(q, 400)); G.lock = 0; ui.fade(false); }
packs.pop.push(q => { scene = q.scene; trays.length = 0; me = again = null; if (!winter.on || G.past) return; for (const r of RUNS) build(r); });
packs.tick.push(dt => {
  if (!trays.length || me) return; if (again && (G.time > again.till || G.mission)) { lay(again.t); again = null; } if (!told && G.time > 25 && G.done.has('coffee') && !G.mission && !G.cine && !(G.quiet > G.time) && !talking()) { told = true; G.quiet = G.time + 9; ui.help('Three *baking trays* lie on the hills, marked *T* on the map. Every child here knows what they are *really* for.', 8); }
  if (G.low || G.mission || P.veh || P.swim || P.carry || G.over || G.cine || G.room || G.lock || G.sit || P.tumble || G.heat > 0 || talking()) return;
  if (again) { if (dist2(again, P) < 6) { const t = again.t; G.low = { text: 'E — *once more*, from the top', btn: 'Again', f: () => back(t) }; return; } } const t = trays.find(t => dist2(t, P) < 1.9); if (t) G.low = { text: 'E — sit on the *baking tray*', btn: 'Slide', f: () => go(t) };
});
export const sled = { RUNS, trays, best, get me() { return me; }, go };
