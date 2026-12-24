// People, animals and vehicles: low-poly models + movement.
import { THREE, clamp, lerp, damp, dampAng, angDiff, MB, VMAT, GLOSS, TAU, pick, dist2 } from './util.js';
import { W, B, heightAt, groundAt, waterAt, surfAt, normalAt, collide, flowAt } from './world.js';
import { collideTrees } from './village.js';
export { person, LOOK } from './people.js';
import { animal, animBeast } from './animals.js';
import { carBody, wheelG, CARM, GLASSM } from './cars.js';
export { animal, animBeast };

// ---------- people ----------
/** st: {v speed, mode} modes: idle walk sit drive talk punch down dance swim jump play ride carry */
export function animPerson(g, dt, s) {
  const { J, o } = g.userData, u = g.userData, v = s.v || 0, m = s.mode || 'idle', k = Math.min(1, dt * 14), R = (n, x = 0, y = 0, z = 0) => { const r = J[n].rotation; r.x += (x - r.x) * k; r.y += (y - r.y) * k; r.z += (z - r.z) * k; };
  u.t = (u.t || u.ph) + dt; const t = u.t; let by = 0, bx = o.hunch || 0, bz = 0; let hx = 0, hy = 0;
  if (m === 'down') { u.fall = damp(u.fall || 0, 1, 9, dt); } else u.fall = damp(u.fall || 0, 0, 5, dt);
  if (m === 'sit' || m === 'drive' || m === 'ride') { by = m === 'ride' ? .92 - u.hip : .50 - u.hip; const sp = m === 'ride' ? .5 : .1; R('legL', -1.45, 0, sp); R('legR', -1.45, 0, -sp); const sh = m === 'ride' ? .9 : m === 'drive' ? .25 : 1.4; R('shinL', sh); R('shinR', sh); if (m === 'sit') { const q = Math.sin(t * .7) > .55; R('armL', -.7, 0, .1); R('foreL', -.9); R('armR', q ? -1.1 : -.7, 0, -.1); R('foreR', q ? -1.9 : -.9); } else { R('armL', -1.1 + (s.steer || 0) * .25, 0, -.12); R('armR', -1.1 - (s.steer || 0) * .25, 0, .12); R('foreL', -.35); R('foreR', -.35); } }
  else if (m === 'swim') { by = -.95; const a = t * 5; bx = 1.25; R('armL', -2.6 + Math.sin(a) * .8, 0, .5); R('armR', -2.6 - Math.sin(a) * .8, 0, -.5); R('legL', Math.sin(a * 1.6) * .4); R('legR', -Math.sin(a * 1.6) * .4); R('shinL', .3); R('shinR', .3); R('foreL', -.2); R('foreR', -.2); hx = -.9; }
  else if (m === 'dance') { const a = (s.beat || t * 2) * Math.PI, c = Math.sin(a); by = Math.abs(c) * .07; R('legL', c > 0 ? -.75 * c : .1, 0, .06); R('shinL', c > 0 ? 1.1 * c : 0); R('legR', c < 0 ? .75 * c : .1, 0, -.06); R('shinR', c < 0 ? -1.1 * c : 0); R('armL', -.2, 0, 1.5 + Math.sin(a * .5) * .12); R('armR', -.2, 0, -1.5 - Math.sin(a * .5) * .12); R('foreL', -.9, 0, .5); R('foreR', -.9, 0, -.5); bz = Math.sin(a * .5) * .07; }
  else if (m === 'play') { R('armL', -.95, 0, -.35); R('armR', -.95, 0, .3); R('foreL', -1.15 + Math.sin(t * 9) * .04, 0, -.25); R('foreR', -1.05 + Math.sin(t * 11) * .04, 0, .2); bz = Math.sin(t * 1.6) * .08; bx = Math.sin(t * .8) * .1; R('legL', 0); R('legR', 0); R('shinL', 0); R('shinR', 0); }
  else if (m === 'jump') { R('legL', -.7); R('shinL', 1.1); R('legR', .15); R('shinR', .5); R('armL', -1.2, 0, .6); R('armR', -1.0, 0, -.6); R('foreL', -.4); R('foreR', -.4); }
  else { const w = clamp(v / 1.5, 0, 1), run = clamp((v - 2) / 3.5, 0, 1), f = lerp(6.2, 11.5, run) * clamp(v / lerp(1.5, 5.6, run), .55, 1.35); u.w = (u.w || 0) + dt * f * (v > .15 ? 1 : 0); const a = Math.sin(u.w), c = Math.cos(u.w), A = lerp(.5, .95, run) * w * (o.skirt ? .6 : 1);
    R('legL', -a * A); R('legR', a * A); R('shinL', w * Math.max(0, lerp(.55, 1.5, run) * (c * .7 + .15 + a * .3))); R('shinR', w * Math.max(0, lerp(.55, 1.5, run) * (-c * .7 + .15 - a * .3))); by = -Math.abs(a) * .035 * w + run * .02; bx += run * .2; const br = Math.sin(t * 1.7) * .03;
    if (s.punch > 0) { const p = Math.sin(clamp(s.punch, 0, 1) * Math.PI); (J.armR.rotation.set(-1.55 * p - .4, 0, .2 * p), J.foreR.rotation.set(-1.4 * (1 - p), 0, 0)); R('armL', -.9, 0, -.1); R('foreL', -1.7); J.torso.rotation.y = .6 * p; }
    else if (m === 'carry') { R('armL', -.95, 0, -.12); R('armR', -.95, 0, .12); R('foreL', -.75); R('foreR', -.75); }
    else if (m === 'talk') { R('armL', -.3 - Math.max(0, Math.sin(t * 2.3)) * .7, 0, .15); R('foreL', -.9 - Math.sin(t * 3.1) * .5, .3); R('armR', -.25 - Math.max(0, Math.sin(t * 1.9 + 2)) * .8, 0, -.15); R('foreR', -.8 - Math.sin(t * 2.7 + 1) * .5, -.3); hx = Math.sin(t * 3) * .07; }
    else if (m === 'angry') { R('armL', -2.7 + Math.sin(t * 13) * .25, 0, .3); R('foreL', -.7); R('armR', -2.7 + Math.cos(t * 13) * .25, 0, -.3); R('foreR', -.7); }
    else { const sw = lerp(.45, 1.0, run) * w; R('armL', a * sw, 0, .015 + br); R('armR', o.crook ? -.35 : -a * sw, 0, -.015 - br); R('foreL', -.10 - run * 1.35 - Math.max(0, -a) * .25 * w); R('foreR', o.crook ? -.75 : -.10 - run * 1.35 - Math.max(0, a) * .25 * w); R('hips', 0, a * .09 * w, Math.sin(u.w + 1.2) * .03 * w + (w < .1 ? Math.sin(t * .35) * .025 : 0)); hy = v < .1 ? Math.sin(t * .5) * .35 : 0; } }
  if (!(s.punch > 0)) J.torso.rotation.y = damp(J.torso.rotation.y, 0, 12, dt); if (s.look !== undefined) hy = clamp(s.look, -1.1, 1.1);
  J.body.position.y = damp(J.body.position.y, by + (u.fall > .5 ? .18 : 0), 14, dt); J.body.rotation.x = damp(J.body.rotation.x, m === 'swim' ? 1.25 : -1.5 * u.fall, 12, dt); J.torso.rotation.x = damp(J.torso.rotation.x, m === 'swim' ? 0 : bx, 9, dt); J.torso.rotation.z = damp(J.torso.rotation.z, bz, 9, dt); R('head', hx - bx * .7, hy, 0);
}

// ---------- vehicles ----------
export const VT = {
  agrotiko: { name: 'Datsouni 1200', gr: 'Αγροτικό', max: 25, acc: 8.5, steer: .62, grip: 5.2, wb: 2.5, r: 1.0, len: 1.35, seat: [.36, .1, .1], hp: 130, wheel: .34, tw: .72, zf: 1.28, zr: -1.25, eng: 62 },
  viva: { name: 'Lada Viva 4x4', gr: 'Τζιπάκι', max: 27, acc: 9, steer: .66, grip: 6.2, wb: 2.1, r: .95, len: 1.05, seat: [.34, .07, -.1], hp: 140, wheel: .36, tw: .7, zf: 1.05, zr: -1.1, eng: 70, off: 1 },
  police: { name: 'Περιπολικό', gr: 'Ελληνική Αστυνομία (branch of one)', max: 28, acc: 10, steer: .7, grip: 6.4, wb: 2.1, r: .95, len: 1.05, seat: [.34, .07, -.1], hp: 220, wheel: .36, tw: .7, zf: 1.05, zr: -1.1, eng: 74, off: 1 },
  suv: { name: 'Kolonaki Edition SUV', gr: 'Τζιπ Αθηναίου', max: 35, acc: 11, steer: .58, grip: 6.4, wb: 2.7, r: 1.1, len: 1.4, seat: [.4, .3, .05], hp: 160, wheel: .4, tw: .82, zf: 1.4, zr: -1.4, eng: 95 },
  tractor: { name: 'Massif Ferguson', gr: 'Τρακτέρ', max: 12.5, acc: 6, steer: .85, grip: 9, wb: 2, r: 1.0, len: .9, seat: [0, .8, -.6], hp: 300, wheel: .7, wf: .42, tw: .75, zf: 1.15, zr: -.7, eng: 34, off: 1 },
  papaki: { name: 'Papaki 50cc', gr: 'Παπάκι', max: 23, acc: 9.5, steer: .85, grip: 6.5, wb: 1.2, r: .45, len: .45, seat: [0, -.02, -.18], hp: 60, wheel: .28, tw: 0, zf: .62, zr: -.55, eng: 120, bike: 1 },
  donkey: { name: 'Marika the Donkey', gr: 'Η Μαρίκα', max: 9, acc: 5, steer: 1.4, grip: 12, wb: 1, r: .5, len: .5, seat: [0, .2, -.05], hp: 999, beast: 1, off: 1, bike: 1 },
};
export class Vehicle {
  constructor(scene, type, x, z, yaw = 0, color = '#a33') {
    Object.assign(this, { type, T: VT[type], x, z, yaw, vx: 0, vz: 0, vy: 0, y: groundAt(x, z), hp: VT[type].hp, steer: 0, driver: null, pass: null, inp: { t: 0, s: 0, b: 0 }, pitch: 0, roll: 0, air: 0, bump: 0, vis: true });
    const g = this.g = new THREE.Group(), T = this.T; this.tilt = new THREE.Group(); g.add(this.tilt); this.wheels = [];
    if (T.beast) { this.beast = animal.donkey(); this.tilt.add(this.beast); } else { const [cb, cg] = carBody(type, color), m = new THREE.Mesh(cb, CARM); if (cg) m.add(new THREE.Mesh(cg, GLASSM)); m.castShadow = m.receiveShadow = true; this.tilt.add(m); this.body = m; for (const [sx, z, f] of T.bike ? [[0, T.zf, 1], [0, T.zr, 0]] : [[1, T.zf, 1], [-1, T.zf, 1], [1, T.zr, 0], [-1, T.zr, 0]]) { const r = f && T.wf || T.wheel, p = new THREE.Group(); p.position.set(sx * T.tw, r, z); const w = new THREE.Mesh(wheelG(r, T.bike ? .075 : T.wf && !f ? .34 : .19, T.wf ? { k: 't', hub: '#d8b23a', big: 1, rim: r * .55 } : T.bike ? { k: 'b', rim: r * .78 } : { k: type === 'suv' ? 's' : 'c', rim: r * (type === 'suv' ? .7 : .58) }), CARM); w.castShadow = true; p.add(w); g.add(p); this.wheels.push({ p, w, f, r }); } }
    if (type === 'police') { this.lights = [['#ff2a2a', -.25], ['#2a5bff', .25]].map(([c, x]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(.32, .12, .16), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, 1.66, -.3); this.tilt.add(m); return m; }); }
    scene.add(g); this.place();
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  get fwd() { return this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw); }
  seatPos(o, pass) { const [x, y, z] = this.T.seat; o.set(this.T.beast ? 0 : pass ? -x : x, y, this.T.bike && pass ? z - .45 : z); return o; }
  place() { const g = this.g; g.position.set(this.x, this.y, this.z); g.rotation.set(0, 0, 0); g.rotation.order = 'YXZ'; g.rotation.y = this.yaw; g.rotation.x = this.pitch; g.rotation.z = this.roll; }
  update(dt, hooks) {
    const T = this.T, I = this.inp, s = Math.sin(this.yaw), c = Math.cos(this.yaw), dead = this.hp <= 0; let vf = this.vx * s + this.vz * c, vl = this.vx * c - this.vz * s;
    if (!this.driver && !this.tow && Math.abs(vf) + Math.abs(vl) < .05 && !this.air && !this.dirty) return; this.dirty = 0;
    const sf = surfAt(this.x, this.z), wl = waterAt(this.x, this.z), dep = clamp(wl - this.y, 0, 3), off = sf === 0 ? (T.off ? .86 : .62) : sf === 3 ? .92 : 1; this.wet = dep;
    if (!this.air) { const mx = T.max * off * (dep > .5 ? .22 : dep > .15 ? .55 : 1); if (I.t && !dead && !(dep > 1.35)) { const a = T.acc * off; if (I.t > 0) vf += a * I.t * dt * clamp(1.15 - vf / mx, 0, 1) * (vf < 0 ? 2.4 : 1); else vf += (vf > .5 ? -15 : -a * .75) * -I.t * dt * (vf > .5 ? 1 : clamp(1 + vf / (mx * .35), 0, 1)); } if (vf > mx) vf = damp(vf, mx, 1.6, dt); vf *= Math.exp(-dt * (I.t ? .12 : .55)); if (I.b) vf = damp(vf, 0, 1.7, dt);
      const n = normalAt(this.x, this.z, N1, 1.2); if (!onDeck(this)) { vf += (n.x * s + n.z * c) * 9.8 * dt * .62; } if (!this.driver && Math.abs(vf) < .9) vf = 0; vl *= Math.exp(-dt * T.grip * (I.b ? .28 : 1) * (sf === 0 ? .7 : 1)); const st = this.steer = damp(this.steer, I.s, T.bike ? 7 : 6, dt), k = T.beast ? st * T.steer * 1.6 * clamp(.5 + Math.abs(vf) * .3, 0, 1.3) * (vf < -.2 ? -1 : 1) : Math.tan(st * T.steer * lerp(1, .3, clamp(Math.abs(vf) / 24, 0, 1))) * vf / T.wb; this.yaw += clamp(k, -2.6, 2.6) * dt * (I.b && Math.abs(vf) > 5 ? 1.35 : 1); this.slip = Math.abs(vl); if (dep > .3) { const f = flowAt(this.x, this.z); this.x += f[0] * dt * dep * .8; this.z += f[1] * dt * dep * .8; } }
    const s2 = Math.sin(this.yaw), c2 = Math.cos(this.yaw); this.vx = s2 * vf + c * vl; this.vz = c2 * vf - s * vl; this.x += this.vx * dt; this.z += this.vz * dt;
    // collisions: two circles along the chassis
    let hit = 0; for (const o of T.bike ? [0] : [T.len, -T.len]) { P1.x = this.x + s2 * o; P1.z = this.z + c2 * o; P1.y = this.y; const x0 = P1.x, z0 = P1.z; let h = collide(P1, T.r, this.y + .3), n = h.hit ? { x: h.x, z: h.z } : null; const h2 = collideTrees(P1, T.r * .8); if (h2) n = h2; if (n) { const dx = P1.x - x0, dz = P1.z - z0; this.x += dx; this.z += dz; if (o) this.yaw += clamp((dx * c2 - dz * s2) / o * .5, -.12, .12); const vn = this.vx * n.x + this.vz * n.z; if (vn < 0) { this.vx -= n.x * vn * 1.25; this.vz -= n.z * vn * 1.25; hit = Math.max(hit, -vn); } } }
    for (const q of hooks.vehicles) { if (q === this || !q.vis || q === this.towed || this === q.towed) continue; const dx = this.x - q.x, dz = this.z - q.z, m = (T.r + T.len * .55 + q.T.r + q.T.len * .55) * .92, d = Math.hypot(dx, dz); if (d < m && d > .01 && Math.abs(q.y - this.y) < 2) { const nx = dx / d, nz = dz / d, o = m - d, rv = (this.vx - q.vx) * nx + (this.vz - q.vz) * nz; this.x += nx * o * .55; this.z += nz * o * .55; q.x -= nx * o * .45; q.z -= nz * o * .45; q.dirty = 1; if (rv < 0) { this.vx -= nx * rv * .7; this.vz -= nz * rv * .7; q.vx += nx * rv * .6; q.vz += nz * rv * .6; hit = Math.max(hit, -rv * .8); if (-rv > 2) hooks.crash(q, -rv * .7, this); } } }
    if (hit > 2.2) { hooks.crash(this, hit, null); }
    this.x = clamp(this.x, B.x0 + 12, B.x1 - 12); this.z = clamp(this.z, B.z0 + 12, B.z1 - 12);
    const G = groundAt(this.x, this.z, this.y + .4); if (this.y > G + .06 || this.vy > .5) { this.vy -= 15 * dt; this.y += this.vy * dt; this.air = 1; if (this.y <= G) { this.y = G; this.air = 0; const im = -this.vy - Math.max(0, 0); if (im > 3.2) { hooks.land(this, im); } this.vy = 0; } } else { const vy = (G - this.y) / Math.max(dt, .001); this.vy = clamp(vy, -30, 7); if (this.vy > 4.2 && G - this.py < -.02) this.vy *= .5; this.y = G; this.air = 0; const gn = groundAt(this.x + this.vx * .1, this.z + this.vz * .1, this.y + .8); if (gn < G - this.speed * .1 * .45 - .12 && this.speed > 7) { this.air = 1; this.y += .07; this.vy = Math.min(3.4, this.vy * .5); } } this.py = G;
    if (!this.air) { const F = T.zf || .5, h1 = groundAt(this.x + s2 * F, this.z + c2 * F, this.y + 1), h2 = groundAt(this.x - s2 * F, this.z - c2 * F, this.y + 1), hl = groundAt(this.x + c2 * .7, this.z - s2 * .7, this.y + 1), hr = groundAt(this.x - c2 * .7, this.z + s2 * .7, this.y + 1), pt = -Math.atan2(h1 - h2, 2 * F), pr = this.pitch; this.pitch = damp(this.pitch, clamp(pt, -.7, .7), 12, dt); this.roll = damp(this.roll, T.bike ? -this.steer * clamp(vf / 12, 0, 1) * .55 : clamp(Math.atan2(hl - hr, 1.4), -.6, .6), 10, dt); this.bump = Math.abs(this.pitch - pr) / Math.max(dt, .001) * Math.abs(vf); }
    else this.pitch = damp(this.pitch, .12, 1, dt);
    this.tilt.rotation.z = damp(this.tilt.rotation.z, T.bike ? 0 : clamp(this.steer * vf * .006, -.09, .09), 5, dt); this.tilt.rotation.x = damp(this.tilt.rotation.x, -I.t * .025 * (vf > 0 ? 1 : -1), 5, dt); this.vf = vf;
    for (const w of this.wheels) { w.w.rotation.x += vf * dt / w.r; if (w.f) w.p.rotation.y = this.steer * T.steer * .8; } if (this.beast) animBeast(this.beast, dt, Math.abs(vf), 1.5); this.place();
  }
}
const N1 = new THREE.Vector3(), P1 = { x: 0, y: 0, z: 0 }; const onDeck = v => v.y > heightAt(v.x, v.z) + .25;
