// The stray of the square. Give him something to eat and he is yours: he runs along, jumps on the pickup, smells bears and finds mushrooms.
import { THREE, MB, VMAT, pick, dist2, clamp, damp, dampAng } from './util.js';
import { W, heightAt, free, route } from './world.js';
import { G, P, Beast, persist, puff } from './game.js';
import { animBeast } from './animals.js';
import { S, noise } from './audio.js';
import { ui, talk, bark, talking } from './ui.js';
import { packs } from './missions.js';

const NAMES = ['Lambo', 'Karpouzi', 'Minister'], HOME = [47, 33], BED = { agrotiko: [.88, -.95] };
const mine = { name: '', found: 0 }; persist.dog = { get: () => mine.name ? { name: mine.name, found: mine.found } : undefined, set: q => { mine.name = q && NAMES.includes(q.name) ? q.name : ''; mine.found = q && clamp(+q.found | 0, 0, 999) || 0; if (d && mine.name) { collar(); lost = 1; } } };
let d = null, mode = 'walk', path = null, pi = 0, goal = null, stuck = 0, last = [0, 0], nag = 0, col = null, busy = false, lost = 0, brave = 0, ride = null, petT = 0, told = 0;
const name = () => mine.name || 'the stray', V = new THREE.Vector3();
function collar() { // round the neck: between two of his bones, and it goes where they go
  if (col) return; const b = new MB(); b.geo(new THREE.TorusGeometry(.056, .012, 7, 20), '#b3272b', 0, 0, 0); b.sph('#d9b44a', .017, 0, -.068, 0); col = new THREE.Mesh(b.build(), VMAT); col.castShadow = true; d.g.updateMatrixWorld(true); const [A, B] = [5, 6].map(i => new THREE.Vector3().setFromMatrixPosition(d.g.userData.bones[i].matrixWorld)), ax = B.clone().sub(A).normalize(), x = new THREE.Vector3(1, 0, 0).applyQuaternion(d.g.quaternion), y = ax.clone().cross(x).normalize();
  col.position.copy(A).lerp(B, .35); col.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(ax).normalize(), y, ax)); d.g.parent.add(col); col.updateMatrixWorld(true); d.g.userData.bones[5].attach(col); }
const yap = (n = 1) => { for (let i = 0; i < n; i++) setTimeout(() => S.bark(), i * 330); };
const says = L => bark(d, pick(L), 3.2, 1.0);
/** Behind the player, out of sight, when he has lost him. */
function appear() { const a = G.cam.yaw + Math.PI + (Math.random() - .5), p = free(P.x + Math.sin(a) * 9, P.z + Math.cos(a) * 9, .5); d.x = p.x; d.z = p.z; d.y = heightAt(p.x, p.z); d.v = 0; }
/** Runs to (x, z): straight when it is near, otherwise along the lanes. */
function run(x, z, v, dt) {
  const D = Math.hypot(x - d.x, z - d.z); if (D > 22 && (!path || path.t !== goal)) { path = route(d.x, d.z, x, z, false) || []; path.t = goal; pi = 0; } let tx = x, tz = z; if (path && path.t === goal && D > 14) { while (pi < path.length && Math.hypot(path[pi][0] - d.x, path[pi][1] - d.z) < 2.2) pi++; if (pi < path.length) [tx, tz] = path[pi]; }
  stuck += dt; if (stuck > 1.5) { if (Math.hypot(d.x - last[0], d.z - last[1]) < .5 && v > 1) { const p = free(d.x + Math.sin(d.yaw + 1.3) * 2, d.z + Math.cos(d.yaw + 1.3) * 2, .4); d.x = p.x; d.z = p.z; pi++; } last = [d.x, d.z]; stuck = 0; } d.go(tx, tz, v, dt); }
const nearestShroom = () => { let b = null, e = 420; for (const m of G.items || []) { if (m.i === undefined) continue; const q = dist2(m, d); if (q < e) { e = q; b = m; } } return b; };
const bearNear = () => { let b = null, e = 48; for (const q of G.beasts) if (q.k === 'bear' && !q.hidden && !q.dead) { const D = dist2(q, P); if (D < e) { e = D; b = q; } } return b; };
function ai(b, dt, D) {
  if (!mine.name) { // still a stray: he comes to look, but not too near
    if (D < 11 && D > 2.6 && !P.veh && !G.mission) { b.go(P.x, P.z, 1.7, dt); if (b.t < 0) { b.t = 7 + Math.random() * 6; says(['_(looks at your hands)_', '_(sits down in front of you, by accident)_', '_(has not eaten since breakfast, and it was a big breakfast)_']); } } else if (D >= 11 && Math.hypot(b.x - HOME[0], b.z - HOME[1]) > 3) b.go(HOME[0], HOME[1], 1.6, dt); else { b.v = damp(b.v, 0, 5, dt); if (D < 4) b.yaw = dampAng(b.yaw, Math.atan2(P.x - b.x, P.z - b.z), 4, dt); } return; }
  if (busy || petT > 0) { petT -= dt; b.v = damp(b.v, 0, 8, dt); b.yaw = dampAng(b.yaw, Math.atan2(P.x - b.x, P.z - b.z), 7, dt); return; }
  if (lost) { lost = 0; appear(); return; } if (G.room) { b.v = damp(b.v, 0, 6, dt); return; }
  const bear = !G.mission && bearNear(); if (bear) { b.v = damp(b.v, 0, 5, dt); b.yaw = dampAng(b.yaw, Math.atan2(bear.x - b.x, bear.z - b.z), 8, dt); if (b.t < 0) { b.t = 1.1 + Math.random() * .8; yap(2); if (!told) { told = 1; ui.help(`*${name()}* smells a *bear.* He always looks in its direction.`, 6); } }
    if (dist2(bear, P) < 9 && !bear.off && G.time > brave) { brave = G.time + 75; bear.stun = .9; bear.vx = (bear.x - P.x) * .4; bear.vz = (bear.z - P.z) * .4; bear.off = bear.brave ? 0 : 1; yap(4); S.growl(); says(['_(says something to the bear. In Vlach)_', '_(is suddenly four times as big)_']); ui.help(`*${name()}* has seen it off. He will want *cheese* for this.`, 5); } // once in a while; a second bear is yours
    if (D > 9) b.go(P.x, P.z, 7, dt); return; }
  if (mode === 'seek') { if (!goal || !(G.items || []).includes(goal) || G.mission) { if (goal && !G.mission) { mine.found++; says(['_(did this alone, please note)_', '_(waits for applause)_']); } mode = 'walk'; goal = null; return; } const q = dist2(goal, b); if (q < 1.8) { b.v = damp(b.v, 0, 8, dt); if (b.t < 0) { b.t = 1.4; yap(1); puff(b.x, b.y + .1, b.z, { n: 3, c: '#7a5a38', s: .6, vy: 1.1, gr: 3, z: .1, l: .5 }); } if (D > 120) { mode = 'walk'; goal = null; } } else if (D > 13 && q > 4) { b.v = damp(b.v, 0, 5, dt); b.yaw = dampAng(b.yaw, Math.atan2(P.x - b.x, P.z - b.z), 5, dt); if (b.t < 0) { b.t = 3; yap(1); } if (D > 90) { mode = 'walk'; goal = null; } } else run(goal.x, goal.z, clamp(P.speed + 1.6, 3.4, 7.4), dt); return; }
  if (D > 65) { if (P.speed < 9 || D > 160) appear(); return; } const s = Math.sin(P.yaw), c = Math.cos(P.yaw), x = P.x - s * 1.1 - c * 1.15, z = P.z - c * 1.1 + s * 1.15; goal = P; // at his left heel
  const e = Math.hypot(x - b.x, z - b.z); if (e > (b.v > .3 ? .5 : 1.9)) run(x, z, clamp(Math.max(P.speed, P.veh ? P.veh.speed : 0) + (e - .8) * 1.3, 1.2, 9.5), dt); else { b.v = damp(b.v, 0, 7, dt); if (P.speed > .5) b.yaw = dampAng(b.yaw, P.yaw, 5, dt); }
  if (!G.mission && P.speed < .3 && !P.veh && b.t < 0 && D < 6) { b.t = 22 + Math.random() * 25; says(['_(scratches himself. It takes a while)_', '_(looks at a chicken. Looks at you. Looks at the chicken)_', '_(yawns with sound)_', '_(has seen a cat, in 2019)_']); }
}
function make(scene) {
  const p = free(HOME[0], HOME[1], .6); d = new Beast(scene, 'dog', p.x, p.z, { keep: 1, r: .22, mate: 1 }); d.ai = ai; const base = d.update.bind(d);
  d.update = dt => { const v = P.veh, on = mine.name && v && !v.T.bike && !busy; if (on && (ride === v || dist2(v, d) < 7 || v.speed > 5 && dist2(v, d) < 40)) { if (ride !== v) { ride = v; S.land && noise(.12, .15, 300, 1); } const q = BED[v.type]; d.hidden = !q; d.g.visible = !!q && v.vis !== false; if (q) { v.tilt.updateWorldMatrix(true, false); V.set(Math.sin(G.time * .7) * .06, q[0], q[1]).applyMatrix4(v.tilt.matrixWorld); d.x = V.x; d.y = V.y; d.z = V.z; d.g.position.copy(V); d.g.rotation.order = 'YXZ'; d.g.rotation.set(v.pitch || 0, v.yaw + .35 * Math.sin(G.time * .23), 0); d.yaw = v.yaw; d.t -= dt; d.v = 0; animBeast(d.g, dt, 0); if (d.t < 0) { d.t = 9 + Math.random() * 14; if (v.speed > 6) yap(1); } } else { d.x = v.x; d.z = v.z; d.y = v.y; } return; }
    if (ride) { const a = ride.yaw + Math.PI, p = free(ride.x + Math.sin(a) * (ride.T.len + 2), ride.z + Math.cos(a) * (ride.T.len + 2), .4); ride = null; d.hidden = false; d.x = p.x; d.z = p.z; d.y = heightAt(p.x, p.z); } base(dt); };
  if (mine.name) { collar(); appear(); }
}
const once = async f => { busy = true; G.low = null; try { await f(); } catch { /* walked off */ } finally { busy = false; } };
packs.pop.push(({ scene }) => { make(scene); });
export const dog = { get b() { return d; }, mine, get mode() { return mode; }, get ride() { return ride; } };
const call = m => { P.yaw = Math.atan2(d.x - P.x, d.z - P.z); if (m) { mode = 'seek'; goal = m; path = null; d.t = 2; yap(2); says(['_(nose down, tail up)_', '_(is suddenly a professional)_']); if (G.time > nag) { nag = G.time + 600; ui.help(`Follow *${mine.name}*. He waits when you fall behind.`, 5); } } else { petT = 2.2; says(['_(leans on your leg with his whole weight)_', '_(there. No, *there*)_', '_(forgets how legs work)_']); } };
const feed = () => once(async () => { P.yaw = Math.atan2(d.x - P.x, d.z - P.z); S.good(); const r = await talk('The Stray', 'σκύλος · freelance', '_(eats the pie. Eats the paper. Looks at you as if you had always been *his*)_', NAMES.map(n => `Call him ${n}.`)); mine.name = NAMES[r] || NAMES[0]; collar(); yap(3); ui.help(`*${mine.name}* comes with you now. He rides on the pickup, smells *bears* and finds *mushrooms*.`, 9); });
packs.tick.push(() => {
  G.low = null; if (!d || G.past || busy || G.mission || P.veh || P.swim || P.carry || G.over || G.cine || G.room || G.lock || talking() || ride || petT > 0 || mode === 'seek' || dist2(d, P) > 2.4 || P.speed > 2.5 || Math.abs(d.y - P.y) > 1.5) return;
  if (!mine.name) { G.low = { text: 'E — share your *cheese pie* with the stray', btn: 'Feed', f: feed }; return; } const m = nearestShroom(); G.low = m ? { text: `E — “Search, ${mine.name}!”`, btn: 'Search', f: () => call(m) } : { text: `E — stroke ${mine.name}`, btn: 'Stroke', f: () => call() };
});
