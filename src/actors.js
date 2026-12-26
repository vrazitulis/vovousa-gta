// People, animals and vehicles: low-poly models + movement.
import { THREE, clamp, lerp, damp, dampAng, angDiff, MB, VMAT, GLOSS, TAU, pick, dist2 } from './util.js';
import { W, B, heightAt, groundAt, waterAt, surfAt, normalAt, collide, flowAt } from './world.js';
import { collideTrees } from './village.js';
export { person, LOOK } from './people.js';
import { animal, animBeast } from './animals.js';
import { carBody, carFar, wheelG, CARM, GLASSM, SEATS } from './cars.js';
export { animal, animBeast };

// ---------- people ----------
// One stride, measured in cycles from the moment the heel lands. The planted foot moves back exactly as fast as the body
// moves forward, so it never slides; knees and hips follow from where the foot is.
const sm = t => t * t * (3 - 2 * t), herm = (a, b, ma, mb, t) => { const q = t * t, c = q * t; return a * (2 * c - 3 * q + 1) + ma * (c - 2 * q + t) + b * (3 * q - 2 * c) + mb * (c - q); };
const KEY = (ks, p) => { let i = 1; while (i < ks.length - 1 && ks[i][0] < p) i++; const [a, x] = ks[i - 1], [b, y] = ks[i]; return lerp(x, y, sm(clamp((p - a) / (b - a), 0, 1))); };
const F = { z: 0, y: 0, a: 0 };
function footAt(p, st, half, run, L) { // p phase 0..1, st share of the cycle on the ground, half: half the step on the ground
  const s = p < st ? p / st * .5 : .5 + (p - st) / (1 - st) * .5; // 0-.5 planted, .5-1 in the air
  const walk = KEY([[0, -.30], [.07, 0], [.27, 0], [.42, .38], [.5, .95], [.62, .75], [.80, .02], [.93, -.30], [1, -.30]], s), rn = KEY([[0, -.10], [.07, 0], [.22, .02], [.38, .42], [.5, 1.05], [.64, 1.25], [.82, .35], [.95, -.10], [1, -.10]], s), a = lerp(walk, rn, run);
  if (p < st) { F.z = lerp(half, -half, p / st); F.y = 0; } else { const t = (p - st) / (1 - st), m = -2 * half * (1 - st) / st; F.z = herm(-half, half, m * .8, m * .5, t); F.y = lerp(.055 * Math.sin(Math.PI * t) + .045 * Math.sin(Math.PI * Math.min(1, t * 1.6)), (.20 + .16 * clamp(run * 2 - 1, 0, 1)) * Math.sin(Math.PI * Math.pow(t, .72)) ** 1.3 + .05 * Math.sin(Math.PI * t), run) * L.h; }
  // lifting the heel turns the foot about its ball; landing toe-up turns it about the heel
  const r = .125 * L.h, h = .045 * L.h, c = 1 - Math.cos(a), s1 = Math.sin(a); if (a > 0) { F.y += Math.max(0, r * s1 - L.ay * c); F.z += r * c + L.ay * s1; } else { F.y += Math.max(0, -h * s1 - L.ay * c); F.z += L.ay * s1 - h * c; } F.a = a; return F;
}
const BUSY = { sit: 1, drive: 1, ride: 1, swim: 1, dance: 1, play: 1, jump: 1, down: 0 }, POSED = { carry: 1, talk: 1, angry: 1 }, GA = { z: [0, 0], y: [0, 0], a: [0, 0] };
/** Legs, hips and body bob for walking and running at v metres a second. Returns the height of the hips above standing. */
function gait(u, o, dt, v, load) {
  const L = u.leg, sc = L.h * (o.scale || 1), V = v / sc, run = sm(clamp((V - 1.9) / 1.3, 0, 1)), w = sm(clamp(V / .7, 0, 1)), sk = o.skirt ? .56 : 1, fast = clamp((V - 3) / 4, 0, 1);
  const stride = Math.max(.45, lerp(lerp(.62, 1.52, clamp(V / 1.7, 0, 1)), lerp(2.25, 3.95, fast), run)) * sk, st = lerp(lerp(.66, .60, clamp(V / 1.8, 0, 1)), lerp(.40, .29, fast), run), half = stride * st / 2;
  const p0 = u.gp || 0; u.gp = p0 + (V > .12 ? V / stride * dt : 0); if (Math.floor(u.gp * 2) !== Math.floor(p0 * 2)) u.step = 1; const p = u.gp % 1; let top = 9; const len = L.l1 + L.l2;
  for (let i = 0; i < 2; i++) { const f = footAt((p + i * .5) % 1, st, half, run, L); GA.z[i] = f.z * w * L.h + (run * (-.075 - .035 * fast) + .012) * w; GA.y[i] = f.y * w * (o.skirt ? .8 : 1); GA.a[i] = f.a * w * (o.skirt ? .7 : 1); top = Math.min(top, GA.y[i] + Math.sqrt(Math.max(.01, (len * .996) ** 2 - GA.z[i] ** 2)) + ((p + i * .5) % 1 < st ? 0 : .05)); }
  const std = L.hy - L.ay, c = Math.cos(4 * Math.PI * (p - st / 2)), bob = lerp(.016 * c, -lerp(.035, .042, fast) * c + .012, run) * w * L.h; let hip = std - .006 - (lerp(.022, .055, run) + load * .02) * w * L.h + bob; hip = Math.min(hip, top); u.hipY = u.hipY === undefined ? hip : damp(u.hipY, hip, 40, dt);
  const J = u.J, kk = lerp(Math.min(1, dt * 14), 1, u.gw), s2 = Math.sin(TAU * p), c2 = Math.cos(TAU * p), wide = lerp(lerp(.115, .052, w), .028, run) * L.h, add = -Math.atan2(L.ax - wide, len), S = (n, x, y, z) => { const r = J[n].rotation; r.x += (x - r.x) * kk; r.y += (y - r.y) * kk; r.z += (z - r.z) * kk; };
  const yaw = lerp(.09, .14, run) * w * c2, roll = lerp(.045, .05, run) * w * s2; S('hips', 0, -yaw, -roll);
  for (let i = 0; i < 2; i++) { const l = i ? 'R' : 'L', q = i ? -1 : 1, z = GA.z[i], y = u.hipY - GA.y[i], d = clamp(Math.hypot(z, y), .3, len * .9985), f = Math.atan2(z, y), th = f + Math.acos(clamp((L.l1 ** 2 + d * d - L.l2 ** 2) / (2 * L.l1 * d), -1, 1)), sh = f - Math.acos(clamp((L.l2 ** 2 + d * d - L.l1 ** 2) / (2 * L.l2 * d), -1, 1)), hx = -(th - L.a1), kx = -(sh - L.a2) - hx; S('leg' + l, hx, yaw * .8 + q * .04 * (1 - run), q * add + roll); S('shin' + l, Math.max(-.05, kx), 0, 0); S('foot' + l, clamp(GA.a[i] - hx - kx, -.75, .9), q * .10 * (1 - run * .7), -q * add * .9); }
  u.run = run; u.fast = fast; u.wk = w; u.s2 = s2; u.c2 = c2; u.yaw = yaw; u.roll = roll; return u.hipY - std;
}
// ---------- hands ----------
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), V4 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), BX = new THREE.Box3();
/** Lets one arm reach: the knuckles come to T (in the frame of the whole figure), the palm looks along n. Two bones, elbow down and out. */
function reach(g, u, sd, T, n, k) {
  const { S, E, G } = u.arm, J = u.J, A = sd > 0 ? J.armL : J.armR, F = sd > 0 ? J.foreL : J.foreR, a1 = V1.set((E[0] - S[0]) * sd, E[1] - S[1], E[2] - S[2]), L1 = a1.length(), f1 = V2.set((G[0] - E[0]) * sd, G[1] - E[1], G[2] - E[2]), L2 = f1.length();
  M1.copy(J.torso.matrixWorld).invert().multiply(g.matrixWorld); const t = V3.copy(T).applyMatrix4(M1).sub(A.position); let d = t.length(); const D = Math.min(d, (L1 + L2) * .985); t.multiplyScalar(1 / d); d = Math.max(D, Math.abs(L1 - L2) + .02);
  const c = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), h = L1 * Math.sqrt(Math.max(0, 1 - c * c)), o = V4.set(.42 * sd, -1, -.25); o.addScaledVector(t, -o.dot(t)).normalize(); const ex = t.x * L1 * c + o.x * h, ey = t.y * L1 * c + o.y * h, ez = t.z * L1 * c + o.z * h, fx = t.x * d - ex, fy = t.y * d - ey, fz = t.z * d - ez;
  Q1.setFromUnitVectors(a1.normalize(), V4.set(ex, ey, ez).normalize()); const dir = new THREE.Vector3(fx, fy, fz).normalize(); Q2.setFromUnitVectors(f1.normalize(), dir);
  const p = V4.set(-sd, 0, 0).applyQuaternion(Q2), w = V1.copy(n).transformDirection(M1); p.addScaledVector(dir, -p.dot(dir)).normalize(); w.addScaledVector(dir, -w.dot(dir)).normalize(); const an = Math.atan2(V2.crossVectors(p, w).dot(dir), p.dot(w)); Q2.premultiply(Q3.setFromAxisAngle(dir, an));
  A.quaternion.slerp(Q1, k); F.quaternion.slerp(Q2.premultiply(Q1.invert()), k);
}
/** What is being carried, as a box in the frame of the figure. Flat and round things lie on the palms, upright ones are held by their sides. */
function grab(g) { for (const m of g.children) { if (!m.visible || m.isSkinnedMesh || m.isBone || m === g.userData.J.body || m.position.y < .5) continue; m.updateMatrix(); BX.makeEmpty(); m.traverse(q => { if (!q.geometry) return; if (!q.geometry.boundingBox) q.geometry.computeBoundingBox(); q.updateMatrix(); const b = q.geometry.boundingBox.clone(); if (q !== m) b.applyMatrix4(q.matrix); b.applyMatrix4(m.matrix); BX.union(b); }); return BX.isEmpty() ? null : BX; } return null; }
const TG = new THREE.Vector3(), PN = new THREE.Vector3();
function carry(g, u, k) {
  const b = grab(g); if (!b) return false; u.J.torso.updateWorldMatrix(true, false); const w = (b.max.x - b.min.x) / 2, h = b.max.y - b.min.y, zc = (b.min.z + b.max.z) / 2, xc = (b.min.x + b.max.x) / 2, side = h > .24 && w < .34, z = clamp(side ? zc : lerp(b.min.z, zc, .8), .24, .52);
  for (const sd of [1, -1]) { const x = side ? w + .018 : Math.min(w * .72, .2); TG.set(xc + sd * x, side ? b.min.y + h * .35 : b.min.y - .034, z); PN.set(side ? -sd : -sd * .25, side ? .12 : 1, 0).normalize(); reach(g, u, sd, TG, PN, k); } u.gr = side ? .1 : -.25; return true;
}
// ---------- the glitsa: a shepherd's stick with a carved hook, held in the frame of the figure ----------
let CROOK = null; export function crookMesh() {
  if (!CROOK) { const b = new MB(), V = (x, y, z) => new THREE.Vector3(x, y, z), wd = '#7a4f2c', dk = '#4e2f19', tube = (P, r, c, n) => b.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), n, r, 9), c);
    tube([V(0, .04, 0), V(.005, .4, -.004), V(-.004, .8, .005), V(.003, 1.15, -.002), V(0, 1.40, 0)], .0135, wd, 26); for (const [y, x, z] of [[.31, .011, .004], [.66, -.010, .006], [.93, .006, -.011], [1.17, -.006, .010]]) b.sph(dk, .0085, x, y, z, 1, 1.5, 1);
    b.cyl('#6f7276', .012, .0155, .07, 0, .035, 0, 0, 0, 0, 12); b.cyl('#b8893a', .0175, .0175, .018, 0, 1.392, 0, 0, 0, 0, 14); b.cyl('#e6d8b8', .0165, .0165, .008, 0, 1.408, 0, 0, 0, 0, 14);
    tube([V(0, 1.40, 0), V(0, 1.475, -.006), V(0, 1.545, .012), V(0, 1.592, .058), V(0, 1.585, .114), V(0, 1.535, .138), V(0, 1.487, .118), V(0, 1.462, .134), V(0, 1.458, .160)], .0155, dk, 34); b.sph(dk, .0195, 0, 1.458, .164); CROOK = b.build(); }
  const m = new THREE.Mesh(CROOK, VMAT); m.castShadow = true; m.frustumCulled = false; m.layers.enable(1); return m;
}
// Keys of the blow, q from 0 to 1: grip (x, y, z), direction of the stick, length below the right hand, turn of the shoulders.
const BLOW = [[0, -.29, 1.04, .24, 0, 1, -.03, .98, 0], [.30, -.24, 1.50, .02, -.22, .62, -.75, .52, -.50], [.42, -.20, 1.58, .20, -.10, .98, -.10, .46, -.25], [.54, -.10, 1.26, .47, .05, .20, .98, .42, .42], [.66, -.04, 1.02, .46, .16, -.30, .94, .42, .55], [.80, -.10, 1.00, .42, .10, .10, .99, .50, .35], [1, -.29, 1.04, .24, 0, 1, -.03, .98, 0]], KY = new Float32Array(8), SG = new THREE.Vector3(), SD = new THREE.Vector3(), UPY = new THREE.Vector3(0, 1, 0);
function blow(q) { let i = 1; while (i < BLOW.length - 1 && q > BLOW[i][0]) i++; const a = BLOW[i - 1], b = BLOW[i]; let t = clamp((q - a[0]) / (b[0] - a[0]), 0, 1); if (i !== 3) t = t * t * (3 - 2 * t); for (let k = 0; k < 8; k++) KY[k] = lerp(a[k + 1], b[k + 1], t); return KY; }
function staff(g, u, s, m, dt) {
  const M = u.crookM, hit = s.whack && s.punch > 0; if (hit) { const K = blow(clamp(1 - s.punch, 0, 1)); SG.set(K[0], K[1], K[2]); SD.set(K[3], K[4], K[5]).normalize(); u.below = K[6]; }
  else { const w = u.gw || 0, r = m === 'jump' ? 1 : (u.run || 0) * w, c = (u.c2 || 0) * w, G = V1.set(-.29, 1.04, .24 + .11 * c), D = V2.set(0, 1, -.03 - .20 * c).normalize(), bl = (1.04 - .05 * Math.max(0, c)) / D.y; G.lerp(V3.set(-.31, .90, .06 + .17 * c), r); D.lerp(V3.set(.04, .16, 1), r).normalize(); const k = Math.min(1, dt * 16); if (u.below === undefined) { SG.copy(G); SD.copy(D); u.below = bl; u.sg = G.clone(); u.sd = D.clone(); } SG.copy(u.sg.lerp(G, k)); SD.copy(u.sd.lerp(D, k)).normalize(); u.below = lerp(u.below, lerp(bl, .72, r), k); }
  if (hit) { (u.sg || (u.sg = new THREE.Vector3())).copy(SG); (u.sd || (u.sd = new THREE.Vector3())).copy(SD); }
  M.quaternion.setFromUnitVectors(UPY, SD); M.position.copy(SG).addScaledVector(SD, -u.below); g.updateWorldMatrix(false, true);
  const gx = SG.x, gy = SG.y, gz = SG.z, dx = SD.x, dy = SD.y, dz = SD.z; PN.set(1, dz * .6, .25).addScaledVector(SD, -(dx + dz * dy * .6 + dz * .25)).normalize(); TG.set(gx, gy, gz).addScaledVector(PN, -.03); reach(g, u, -1, TG, PN, 1);
  if (hit) { const e = clamp(Math.min(1 - s.punch, s.punch) * 7, 0, 1); PN.set(-1, -dz * .4, .2); PN.addScaledVector(SD, -PN.dot(SD)).normalize(); TG.set(gx - dx * .24, gy - dy * .24, gz - dz * .24).addScaledVector(PN, -.03); reach(g, u, 1, TG, PN, e); }
}
/** st: {v speed, mode} modes: idle walk sit drive talk punch down dance swim jump play ride carry */
export function animPerson(g, dt, s) {
  const { J, o } = g.userData, u = g.userData, v = s.v || 0, m = s.mode || 'idle', moving = !BUSY[m], R = (n, x = 0, y = 0, z = 0) => { const r = J[n].rotation; r.x += (x - r.x) * k; r.y += (y - r.y) * k; r.z += (z - r.z) * k; };
  u.gw = moving && v > .3 ? damp(u.gw || 0, 1, 7, dt) : damp(u.gw || 0, 0, 9, dt); const k = lerp(Math.min(1, dt * 14), 1, moving ? u.gw * .9 : 0);
  u.t = (u.t || u.ph) + dt; const t = u.t; let by = 0, bx = o.hunch || 0, bz = 0; let hx = 0, hy = 0;
  if (m === 'down') { u.fall = damp(u.fall || 0, 1, 9, dt); } else u.fall = damp(u.fall || 0, 0, 5, dt);
  if (m === 'sit' || m === 'drive' || m === 'ride') { by = m === 'ride' ? .92 - u.hip : .50 - u.hip; const sp = m === 'ride' ? .5 : .1, th = m === 'drive' ? -1.5 : -1.45; R('legL', th, 0, sp); R('legR', th, 0, -sp); const sh = m === 'ride' ? .9 : m === 'drive' ? .35 : 1.4; R('shinL', sh); R('shinR', sh); if (m === 'sit') { const q = Math.sin(t * .7) > .55; R('armL', -.7, 0, .1); R('foreL', -.9); R('armR', q ? -1.1 : -.7, 0, -.1); R('foreR', q ? -1.9 : -.9); } else { R('armL', -1.1 + (s.steer || 0) * .25, 0, -.12); R('armR', -1.1 - (s.steer || 0) * .25, 0, .12); R('foreL', -.35); R('foreR', -.35); } }
  else if (m === 'swim') { by = 1.2 + Math.sin(t * 5) * .05; /* the body pivots at the feet: head and back out of the water */ const a = t * 5; bx = 1.25; R('armL', -2.6 + Math.sin(a) * .8, 0, .5); R('armR', -2.6 - Math.sin(a) * .8, 0, -.5); R('legL', Math.sin(a * 1.6) * .4); R('legR', -Math.sin(a * 1.6) * .4); R('shinL', .3); R('shinR', .3); R('foreL', -.2); R('foreR', -.2); hx = -.9; }
  else if (m === 'dance') { const a = (s.beat || t * 2) * Math.PI, c = Math.sin(a); by = Math.abs(c) * .07; R('legL', c > 0 ? -.75 * c : .1, 0, .06); R('shinL', c > 0 ? 1.1 * c : 0); R('legR', c < 0 ? .75 * c : .1, 0, -.06); R('shinR', c < 0 ? -1.1 * c : 0); R('armL', -.2, 0, 1.5 + Math.sin(a * .5) * .12); R('armR', -.2, 0, -1.5 - Math.sin(a * .5) * .12); R('foreL', -.9, 0, .5); R('foreR', -.9, 0, -.5); bz = Math.sin(a * .5) * .07; }
  else if (m === 'play') { R('armL', -.95, 0, -.35); R('armR', -.95, 0, .3); R('foreL', -1.15 + Math.sin(t * 9) * .04, 0, -.25); R('foreR', -1.05 + Math.sin(t * 11) * .04, 0, .2); bz = Math.sin(t * 1.6) * .08; bx = Math.sin(t * .8) * .1; R('legL', 0); R('legR', 0); R('shinL', 0); R('shinR', 0); }
  else if (m === 'jump') { R('legL', -.7); R('shinL', 1.1); R('legR', .15); R('shinR', .5); R('armL', -1.2, 0, .6); R('armR', -1.0, 0, -.6); R('foreL', -.4); R('foreR', -.4); }
  else { by = gait(u, o, dt, v, m === 'carry' ? 1 : 0); const { run, fast, wk: w, s2, c2 } = u, sk = o.skirt ? .7 : 1, br = Math.sin(t * 1.7) * .03; bx += (.02 + run * .09 + fast * .10) * w; bz = u.roll * .8; const ty = u.yaw * lerp(1.7, 2.1, run);
    if (s.punch > 0 && s.whack) { R('armL', -.3, 0, .06); R('foreL', -.4); J.torso.rotation.y = blow(clamp(1 - s.punch, 0, 1))[7]; bx += clamp(J.torso.rotation.y, -.2, .45) * .35; if (w < .3) { const f = Math.sin(clamp((1 - s.punch) * 1.15 - .1, 0, 1) * Math.PI), S = (n, x) => { J[n].rotation.x = lerp(J[n].rotation.x, x, Math.min(1, dt * 40) * f); }; S('legL', -.5); S('shinL', .42); S('legR', .3); S('shinR', .12); by -= .045 * f; } }
    else if (s.punch > 0) { const p = Math.sin(clamp(s.punch, 0, 1) * Math.PI); (J.armR.rotation.set(-1.55 * p - .4, 0, .2 * p), J.foreR.rotation.set(-1.4 * (1 - p), 0, 0)); R('armL', -.9, 0, -.1); R('foreL', -1.7); J.torso.rotation.y = .6 * p; }
    else if (s.gun === 2) { const q = clamp(s.pitch || 0, -.7, .8); R('armR', -1.52 + q, 0, .06); R('foreR', -.05); hx = q * .4; }
    else if (s.gun) { R('armR', -.28, 0, .12); R('foreR', -.62); }
    else if (m === 'carry') { if (!u.held) { R('armL', -.95, 0, -.12); R('armR', -.95, 0, .12); R('foreL', -.75); R('foreR', -.75); } }
    else if (m === 'talk') { R('armL', -.3 - Math.max(0, Math.sin(t * 2.3)) * .7, 0, .15); R('foreL', -.9 - Math.sin(t * 3.1) * .5, .3); R('armR', -.25 - Math.max(0, Math.sin(t * 1.9 + 2)) * .8, 0, -.15); R('foreR', -.8 - Math.sin(t * 2.7 + 1) * .5, -.3); hx = Math.sin(t * 3) * .07; }
    else if (m === 'angry') { R('armL', -2.7 + Math.sin(t * 13) * .25, 0, .3); R('foreL', -.7); R('armR', -2.7 + Math.cos(t * 13) * .25, 0, -.3); R('foreR', -.7); }
    else { const sw = lerp(.36, lerp(.50, .74, fast), run) * w * sk, el = lerp(.12 + .14 * w, lerp(1.62, 1.78, fast), run), bk = lerp(.06, lerp(.34, .30, fast), run) * w; // each arm swings with the opposite leg
      R('armL', bk + c2 * sw, -.30 * run, .035 + br + .05 * run); R('armR', o.crook ? .12 - c2 * sw * .35 : bk - c2 * sw, .30 * run, -.035 - br - .05 * run); R('foreL', -el + Math.min(0, c2) * lerp(.22, .30, run) * w, 0, 0); R('foreR', o.crook ? -.34 : -el - Math.max(0, c2) * lerp(.22, .30, run) * w, 0, 0); J.torso.rotation.y = damp(J.torso.rotation.y, ty, 30, dt); if (w < .1) bz = Math.sin(t * .35) * .02; hy = v < .1 ? Math.sin(t * .5) * .35 : 0; } }
  if (!moving) { R('footL', m === 'swim' ? .7 : m === 'jump' ? .45 : 0); R('footR', m === 'swim' ? .7 : m === 'jump' ? .3 : 0); R('hips'); u.hipY = undefined; } if (!(s.punch > 0) && (!moving || POSED[m] || v < .1)) J.torso.rotation.y = damp(J.torso.rotation.y, 0, 12, dt); if (s.look !== undefined) hy = clamp(s.look, -1.1, 1.1);
  J.body.position.y = damp(J.body.position.y, by + (u.fall > .5 ? .18 : 0), moving ? lerp(14, 60, u.gw) : 14, dt); J.body.position.z = damp(J.body.position.z, m === 'swim' ? -.85 : 0, 10, dt); J.body.rotation.x = damp(J.body.rotation.x, m === 'swim' ? 1.3 : -1.5 * u.fall, 12, dt); J.torso.rotation.x = damp(J.torso.rotation.x, m === 'swim' ? 0 : bx, 9, dt); J.torso.rotation.z = damp(J.torso.rotation.z, bz, 9, dt); R('head', hx - bx * .7, hy - (moving ? J.torso.rotation.y + J.hips.rotation.y : 0) * (v > .1 ? .8 : 0), moving ? -bz * .8 : 0);
  if (s.gun && u.gunM && !(s.punch > 0)) { g.updateWorldMatrix(false, true); TG.set(0, s.gun === 2 ? -.17 : -.25, .02).applyMatrix4(u.gunM.matrixWorld); M1.copy(g.matrixWorld).invert(); TG.applyMatrix4(M1); TG.y -= .035; reach(g, u, 1, TG, PN.set(-.35, 1, 0).normalize(), Math.min(1, dt * 16)); }
  if (u.umb && u.umb.visible) { const q = u.umb, h = (u.J.height || 1.7) / 1.7; q.position.set(-.19, 1.17 * h + J.body.position.y, .2); q.rotation.set(-.05, 0, -.13); g.updateWorldMatrix(false, true); TG.set(-.2, 1.16 * h + J.body.position.y, .17); reach(g, u, -1, TG, PN.set(1, .1, .25).normalize(), Math.min(1, dt * 14)); }
  if (s.staff && u.crookM) staff(g, u, s, m, dt); u.gr = 0; u.held = m === 'carry' && carry(g, u, Math.min(1, dt * 14)); const fist = s.punch > 0 ? 1.15 : m === 'drive' || m === 'ride' ? .95 : s.gun ? .9 : u.held ? u.gr : (u.run || 0) * .55 * (u.gw || 0), gl = m === 'play' ? .35 : fist, gr = m === 'play' ? .35 : o.crook || o.axe || o.clarinet || s.gun || s.staff || (u.umb && u.umb.visible) ? 1.0 : fist; J.gripL.rotation.z = damp(J.gripL.rotation.z, -gl, 12, dt); J.gripR.rotation.z = damp(J.gripR.rotation.z, gr, 12, dt);
}

// ---------- vehicles ----------
const FARG = {}, BODY = {}; let blobG, blobM;
/** The soft dark patch under every vehicle: without it a car in the shade seems to hover. */
function blob(T) { if (!blobM) { const S = 32, d = new Uint8Array(S * S * 4), e = t => { const a = clamp((1 - Math.abs(t)) / .42, 0, 1); return a * a * (3 - 2 * a); }; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) d[(j * S + i) * 4 + 3] = 178 * e((i + .5) / S * 2 - 1) * e((j + .5) / S * 2 - 1); const t = new THREE.DataTexture(d, S, S); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; blobM = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); blobG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); }
  const m = new THREE.Mesh(blobG, blobM); m.scale.set(T.bike ? .8 : T.tw * 2 + 1.05, 1, (T.zf || .6) - (T.zr || -.6) + (T.bike ? .7 : 2.3)); m.position.set(0, .05, ((T.zf || .6) + (T.zr || -.6)) / 2); return m; }
export const VT = {
  agrotiko: { name: 'Datsouni 1200', gr: 'Αγροτικό', max: 25, acc: 8.5, steer: .62, grip: 5.2, wb: 2.5, r: 1.0, len: 1.35, seat: [.36, .1, .1], hp: 130, wheel: .34, tw: .72, zf: 1.28, zr: -1.25, eng: 62 },
  viva: { name: 'Lada Viva 4x4', gr: 'Τζιπάκι', max: 27, acc: 9, steer: .66, grip: 6.2, wb: 2.1, r: .95, len: 1.05, seat: [.34, .07, -.1], hp: 140, wheel: .36, tw: .7, zf: 1.05, zr: -1.1, eng: 70, off: 1 },
  police: { name: 'Περιπολικό', gr: 'Ελληνική Αστυνομία (branch of one)', max: 28, acc: 10, steer: .7, grip: 6.4, wb: 2.1, r: .95, len: 1.05, seat: [.34, .07, -.1], hp: 220, wheel: .36, tw: .7, zf: 1.05, zr: -1.1, eng: 74, off: 1 },
  suv: { name: 'Kolonaki Edition SUV', gr: 'Τζιπ Αθηναίου', max: 35, acc: 11, steer: .58, grip: 6.4, wb: 2.7, r: 1.1, len: 1.4, seat: [.4, .3, .05], hp: 160, wheel: .4, tw: .82, zf: 1.4, zr: -1.4, eng: 95 },
  tractor: { name: 'Massif Ferguson', gr: 'Τρακτέρ', max: 12.5, acc: 6, steer: .85, grip: 9, wb: 2, r: 1.0, len: .9, seat: [0, .8, -.6], hp: 300, wheel: .7, wf: .42, tw: .75, zf: 1.15, zr: -.7, eng: 34, off: 1 },
  papaki: { name: 'Papaki 50cc', gr: 'Παπάκι', max: 23, acc: 9.5, steer: .85, grip: 6.5, wb: 1.2, r: .45, len: .45, seat: [0, -.02, -.18], hp: 60, wheel: .28, tw: 0, zf: .62, zr: -.55, eng: 120, bike: 1 },
  sedan: { name: 'Zastava Mirafiori', gr: 'Του παππού · never sold, never washed', max: 26, acc: 8.2, steer: .62, grip: 5.4, wb: 2.5, r: .95, len: 1.3, seat: [.36, -.04, -.12], hp: 120, wheel: .31, tw: .7, zf: 1.28, zr: -1.22, eng: 64 },
  hatch: { name: 'Toyota Yaya', gr: 'Αυτοκίνητο ανιψιάς', max: 29, acc: 9.6, steer: .64, grip: 6.4, wb: 2.42, r: .98, len: 1.15, seat: [.36, .02, .0], hp: 120, wheel: .31, tw: .74, zf: 1.2, zr: -1.22, eng: 82 },
  van: { name: 'Fournos Express', gr: 'Βανάκι του φούρναρη', max: 24, acc: 7.4, steer: .6, grip: 5.2, wb: 2.77, r: 1.02, len: 1.4, seat: [.38, .12, .62], hp: 160, wheel: .33, tw: .74, zf: 1.42, zr: -1.35, eng: 56 },
  camper: { name: 'Heidi', gr: 'Τροχόσπιτο · Baujahr 1974', max: 23, acc: 6.5, steer: .62, grip: 5.6, wb: 2.6, r: .92, len: 1.4, seat: [.38, .16, 1.32], hp: 200, wheel: .33, tw: .74, zf: 1.3, zr: -1.3, eng: 58 },
  bus: { name: 'KTEL Vovousa', gr: 'Το λεωφορείο της γραμμής', max: 21, acc: 5.6, steer: .7, grip: 6.5, wb: 3.7, r: 1.12, len: 2.05, seat: [.5, .36, 2.1], hp: 400, wheel: .41, tw: .86, zf: 1.95, zr: -1.75, eng: 40 },
  donkey: { name: 'Marika the Donkey', gr: 'Η Μαρίκα', max: 9, acc: 5, steer: 1.4, grip: 12, wb: 1, r: .5, len: .5, seat: [0, .2, -.05], hp: 999, beast: 1, off: 1, bike: 1 },
};
for (const k in SEATS) if (VT[k]) VT[k].seat = SEATS[k];
export class Vehicle {
  constructor(scene, type, x, z, yaw = 0, color = '#a33') {
    Object.assign(this, { type, T: VT[type], x, z, yaw, vx: 0, vz: 0, vy: 0, y: groundAt(x, z), hp: VT[type].hp, steer: 0, driver: null, pass: null, inp: { t: 0, s: 0, b: 0 }, pitch: 0, roll: 0, air: 0, bump: 0, vis: true });
    const g = this.g = new THREE.Group(), T = this.T; this.tilt = new THREE.Group(); g.add(this.tilt); this.wheels = [];
    if (T.beast) { this.beast = animal.donkey(); this.tilt.add(this.beast); } else { const [cb, cg] = BODY[type + color] || (BODY[type + color] = carBody(type, color)), m = new THREE.Mesh(cb, CARM); if (cg) m.add(new THREE.Mesh(cg, GLASSM)); m.castShadow = m.receiveShadow = true; this.tilt.add(m); this.body = m; for (const [sx, z, f] of T.bike ? [[0, T.zf, 1], [0, T.zr, 0]] : [[1, T.zf, 1], [-1, T.zf, 1], [1, T.zr, 0], [-1, T.zr, 0]]) { const r = f && T.wf || T.wheel, p = new THREE.Group(); p.position.set(sx * T.tw, r, z); const w = new THREE.Mesh(wheelG(r, T.bike ? .075 : T.wf && !f ? .34 : .19, T.wf ? { k: 't', hub: '#d8b23a', big: 1, rim: r * .55 } : T.bike ? { k: 'b', rim: r * .78 } : { k: type === 'suv' ? 's' : 'c', rim: r * (type === 'suv' ? .7 : .58) }), CARM); w.castShadow = true; p.add(w); g.add(p); this.wheels.push({ p, w, f, r }); } }
    if (type === 'police') { this.lights = [['#ff2a2a', -.25], ['#2a5bff', .25]].map(([c, x]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(.32, .12, .16), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, 1.66, -.3); this.tilt.add(m); return m; }); }
    this.kids = [...g.children]; g.add(this.blob = blob(T)); this.col = color; scene.add(g); this.place();
  }
  /** Full model near you, a light one further off, nothing beyond that. */
  lod(d) {
    const far = carFar && d > 34 * (W.lodScale || 1) && !this.T.beast && !this.T.bike && this.type !== 'tractor' && this.type !== 'police' && this.driver !== 'player' && !this.keep, off = d > 420 * (W.lodScale || 1); this.g.visible = !off && !this.gone; this.blob.visible = d < 120 && !this.air; if (off || far === this.isFar) return; this.isFar = far;
    if (far && !this.fm) { const k = this.type + this.col, q = FARG[k] || (FARG[k] = carFar(this.type, this.col)); this.fm = new THREE.Mesh(q, CARM); this.fm.castShadow = true; this.g.add(this.fm); } if (this.fm) this.fm.visible = far; for (const c of this.kids) c.visible = !far;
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
    const Fz = T.zf || .5, Gc = groundAt(this.x, this.z, this.y + .4), G = this.air ? Gc : Math.max(Gc - .04, (groundAt(this.x + s2 * Fz, this.z + c2 * Fz, this.y + .9) + groundAt(this.x - s2 * Fz, this.z - c2 * Fz, this.y + .9) + 2 * Gc) / 4); if (this.air || this.y > G + 1.2) { this.vy -= 15 * dt; this.y += this.vy * dt; this.air = 1; if (this.y <= G) { this.y = G; this.air = 0; const gr = clamp((G - (this.py ?? G)) / Math.max(dt, .001), -14, 7), im = gr - this.vy; if (im > 3.2) { hooks.land(this, im); } this.vy = gr; /* carry on along the slope it landed on */ } } else { const vy = (G - this.y) / Math.max(dt, .001); this.vy = damp(this.vy, clamp(vy, -14, 7), 14, dt); this.y = G; this.air = 0; if (this.speed > 7) { const t = .22, gn = groundAt(this.x + this.vx * t, this.z + this.vz * t, this.y + 1.2), fall = this.y + this.vy * t - 7.5 * t * t; if (gn < fall - .3) { this.air = 1; this.y += .02; this.vy = Math.min(3.4, this.vy); } } } this.py = G;
    if (!this.air) { const F = T.zf || .5, h1 = groundAt(this.x + s2 * F, this.z + c2 * F, this.y + 1), h2 = groundAt(this.x - s2 * F, this.z - c2 * F, this.y + 1), hl = groundAt(this.x + c2 * .7, this.z - s2 * .7, this.y + 1), hr = groundAt(this.x - c2 * .7, this.z + s2 * .7, this.y + 1), pt = -Math.atan2(h1 - h2, 2 * F), pr = this.pitch; this.pitch = damp(this.pitch, clamp(pt, -.7, .7), 9, dt); this.roll = damp(this.roll, T.bike ? -this.steer * clamp(vf / 12, 0, 1) * .55 : clamp(Math.atan2(hl - hr, 1.4), -.6, .6), 8, dt); this.bump = Math.abs(this.pitch - pr) / Math.max(dt, .001) * Math.abs(vf); }
    else this.pitch = damp(this.pitch, clamp(-Math.atan2(this.vy, Math.max(4, Math.abs(this.vf || 0))) * .7, -.3, .35), 1.6, dt);
    this.tilt.rotation.z = damp(this.tilt.rotation.z, T.bike ? 0 : clamp(this.steer * vf * .006, -.09, .09), 5, dt); this.tilt.rotation.x = damp(this.tilt.rotation.x, -I.t * .025 * (vf > 0 ? 1 : -1), 5, dt); this.vf = vf;
    for (const w of this.wheels) { w.w.rotation.x += vf * dt / w.r; if (w.f) w.p.rotation.y = this.steer * T.steer * .8; } if (this.beast) animBeast(this.beast, dt, Math.abs(vf), 1.5); this.place();
  }
}
const N1 = new THREE.Vector3(), P1 = { x: 0, y: 0, z: 0 }; const onDeck = v => v.y > heightAt(v.x, v.z) + .25;
