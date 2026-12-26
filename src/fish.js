// Fishing in the Aoos: four places on the bank. Cast, wait, strike, and do not reel while it pulls.
import { THREE, MB, VMAT, pick, dist2, clamp, damp, lerp } from './util.js';
import { W, sky, heightAt, waterAt, free } from './world.js';
import { G, P, input, puff, persist } from './game.js';
import { S, noise, tone } from './audio.js';
import { ui, talk, bark, tk, talking } from './ui.js';
import { packs } from './missions.js';
import { wx } from './weather.js';

/** x, z, the bearing of the water. */
const BANK = [[44.5, 171.5, 3.93], [-60.5, -67, 2.36], [-92, -122.5, 5.5], [-48.5, 554, 1.57]];
/** name, Greek, how often, cm from-to, euros per cm, strength, colours (back, belly, spots), what he thinks */
const FISH = [
  ['Brown trout', 'άγρια πέστροφα', 34, 18, 58, .42, 1, ['#6b5a34', '#d9c48a', '#a8321f'], ['Spots like my uncle’s *Lada*.', 'A trout! A *real* one! Without parsley!']],
  ['Barbel', 'μπριάνα', 26, 16, 46, .2, .8, ['#7a7048', '#d8cfae', null], ['It has a *moustache*. It looks like the president.', 'Many bones. Like *politics*.']],
  ['Chub', 'κέφαλος του ποταμού', 26, 14, 42, .16, .6, ['#5f6a66', '#dfe3dd', null], ['A chub. The *Fiat* of fish.', 'Nobody has ever been *proud* of a chub. Until now.']],
];
const JUNK = [
  ['A left boot', 'size 46', 0, ['Somebody in Vovousa has a very wet *right* foot.']],
  ['A Nokia 3310', 'battery: 2 bars', 25, ['It still has *battery*. It has eleven missed calls from *Metsovo*.']],
  ['A tin of feta', '“best before 1997”', 3, ['Best before 1997. My grandfather would have said: *still good*.']],
  ['A tax notice', 'addressed to you', 0, ['How? *HOW?*', 'They are in the *river* now.']],
  ['A road sign', '“Vovousa 5 km”', 8, ['So *that* is why nobody comes.']],
];
const rec = { n: 0, junk: 0, freed: 0, best: 0, what: '' }; persist.fish = { get: () => rec.n || rec.junk ? { ...rec } : undefined, set: q => { if (!q) return; for (const k of ['n', 'junk', 'freed', 'best']) rec[k] = clamp(+q[k] || 0, 0, 99999); rec.what = String(q.what || '').slice(0, 40); } };
let scene = null, f = null, mine = null, rodM = null, line = null, cork = null; const spots = [], A = new THREE.Vector3(), LP = new Float32Array(14 * 3);

function gear() {
  const b = new MB(); b.cyl('#c9a06a', .013, .016, .34, 0, .06, 0); b.cyl('#2c2f33', .0085, .011, .9, 0, .66, 0); b.cyl('#3a2a1c', .003, .0085, 1.5, 0, 1.86, 0); for (const y of [.5, 1.0, 1.5, 2.0, 2.55]) b.cyl('#c9ccd0', .008, .008, .008, 0, y, -.012); b.cyl('#4a4f55', .03, .03, .035, 0, .19, -.045, 0, 0, Math.PI / 2); b.box('#1c1d20', .07, .008, .008, .03, .19, -.045);
  rodM = new THREE.Mesh(b.build(), VMAT); rodM.castShadow = true; rodM.layers.enable(1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(LP, 3)); line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#e8eef0', transparent: true, opacity: .75 })); line.frustumCulled = false;
  const c = new MB(); c.sph('#d8261c', .055, 0, .02, 0); c.sph('#f4f1ea', .05, 0, -.02, 0); c.cyl('#d8261c', .008, .008, .13, 0, .09, 0); cork = new THREE.Mesh(c.build(), VMAT); cork.scale.setScalar(1.5);
}
function body(L, C, junk) {
  const b = new MB();
  if (junk === 0) { b.box('#3a2a20', .1, .06, .27, 0, .03, .02); b.cyl('#4a3528', .055, .06, .24, 0, .17, -.07); b.box('#1d1815', .11, .025, .29, 0, 0, .02); } else if (junk === 1) { b.box('#26364f', .05, .115, .02, 0, .06, 0); b.box('#9fb58a', .036, .03, .004, 0, .085, .011); for (let i = 0; i < 9; i++) b.box('#cfd4da', .009, .006, .004, (i % 3 - 1) * .013, .05 - (i / 3 | 0) * .013, .011); } else if (junk === 2) { b.cyl('#b9c0c4', .1, .1, .13, 0, .07, 0, 0, 0, 0, 20); b.cyl('#2f5f9a', .102, .102, .07, 0, .07, 0, 0, 0, 0, 20); } else if (junk === 3) { b.box('#e8e6dc', .21, .004, .29, 0, .02, 0); b.box('#2f5f9a', .1, .005, .03, -.04, .022, -.11); } else if (junk === 4) { b.box('#e8eaea', .6, .3, .015, 0, .16, 0); b.box('#2456a0', .57, .27, .02, 0, .16, 0); b.box('#ffffff', .34, .04, .024, -.06, .2, 0); b.box('#ffffff', .16, .04, .024, .14, .12, 0); }
  else { const n = 12; for (let i = 0; i < n; i++) { const t = i / (n - 1), r = L * (.115 * Math.pow(Math.sin(Math.PI * Math.min(1, t * .86 + .1)), .75)), x = (t - .5) * L * .82; b.sph(C[0], r, x, .01 * L, 0, .9, 1, .55); b.sph(C[1], r * .97, x, -.018 * L, 0, .9, .95, .53); if (C[2] && i > 1 && i < 10) for (const s of [-1, 1]) b.sph(C[2], L * .012, x, L * (.03 + .02 * (i % 2)), s * r * .56, 1, 1, .4); }
    for (const s of [-1, 1]) { b.box(C[0], L * .13, L * .055, L * .012, L * .46, s * L * .035, 0, 0, 0, s * .6); b.sph('#111', L * .014, -L * .385, L * .025, s * L * .045); b.sph('#d9b44a', L * .019, -L * .383, L * .025, s * L * .041, 1, 1, .5); } b.box(C[0], L * .12, L * .07, L * .01, 0, L * .115, 0, 0, 0, -.2); b.box(C[0], L * .08, L * .05, L * .01, L * .2, -L * .09, 0, 0, 0, .3); }
  const m = new THREE.Mesh(b.build(), VMAT); m.castShadow = true; m.layers.enable(1); return m;
}
const again = () => { const h = sky.t, dusk = h < 8 || h > 18.5; f.st = 'wait'; f.t = (4 + Math.random() * 8) * (dusk ? .7 : 1) * (wx.rain > .2 ? .6 : 1) * (f.luck ? .5 : 1); f.nib = Math.random() * 2.6 | 0; f.sink = 0; };
function begin(s) {
  if (!rodM) gear(); f = { s, st: 'cast', t: 0, lift: .5, v: .4, pr: 0, sink: 0, slack: 0, luck: 0 }; G.lock = true; P.x = s.x; P.z = s.z; P.vx = P.vz = 0; P.yaw = s.a; P.rod = { m: rodM, lift: .5 }; G.hero.add(rodM); scene.add(line, cork); G.cam.yaw = s.a - .32; G.cam.pitch = .1;
  f.M = [{ label: 'LINE', get v() { return f ? f.v : 0; } }, { label: 'FISH', get v() { return f ? f.pr : 0; } }]; cork.visible = line.visible = false; if (!rec.n && !rec.junk) ui.help('Wait until the float goes *under*, then ' + tk('press *E*', 'tap *Strike*') + '. While the fish pulls, *do not reel*. Walk away to stop.', 9);
}
function stop() { if (!f) return; f = null; G.lock = false; P.rod = null; rodM.removeFromParent(); line.removeFromParent(); cork.removeFromParent(); if (mine && G.hint === mine) G.hint = G.btn = null; mine = null; ui.meters([]); }
const hint = (t, b) => { mine = G.hint = t; G.btn = b; };
async function landed() {
  f.st = 'show'; const lucky = f.luck, junk = Math.random() < .2 && !lucky; let r = Math.random() * 86, k = 0; while (k < 2 && (r -= FISH[k][2]) > 0) k++; const q = junk ? (k = Math.random() * JUNK.length | 0, JUNK[k]) : FISH[k], cm = junk ? 0 : Math.round(q[3] + (q[4] - q[3]) * Math.pow(Math.random(), lucky ? 1 : 1.9)), old = !junk && k === 0 && cm > 34 && G.done.has('trout') && Math.random() < .5;
  const m = body(cm / 100, junk ? null : q[7], junk ? k : -1); m.position.set(0, 1.12, .4); G.hero.add(m); P.rod = null; rodM.visible = line.visible = cork.visible = false; P.carry = 1; S.good(); ui.meters([]); puff(P.x + Math.sin(P.yaw), P.y + .8, P.z + Math.cos(P.yaw), { n: 12, c: '#dff1f6', s: 1.2, vy: 1.6, gr: 5, z: .08, l: .7 });
  { const w = P.yaw + .55, x = P.x + Math.sin(w) * 2.15, z = P.z + Math.cos(w) * 2.15; G.cineNew = 1; G.cine = { p: [x, P.y + 1.62, z], t: [P.x + Math.sin(P.yaw) * .2, P.y + 1.14, P.z + Math.cos(P.yaw) * .2], fov: 46, k: 6 }; } if (junk) rec.junk++; else rec.n++; const best = cm > rec.best; if (best) { rec.best = cm; rec.what = q[0]; } const eur = junk ? q[2] : Math.max(2, Math.round(cm * q[5])); let a = 0;
  try { bark(P, old ? 'Wait. I *know* you.' : pick(junk ? q[3] : q[8]), 5); a = await talk(old ? 'Vaso' : q[0], junk ? q[1] : `${q[1]} · ${cm} cm${best && rec.n > 1 ? ' · your record' : ''}`, old ? '_(she looks at you. Forty years in a bathtub, one week in the river. She does *not* look grateful)_' : junk ? '_(the river gives, the river does not explain)_' : pick(['_(it opens its mouth. It closes its mouth. It has said everything)_', '_(it looks at you the way *Maye Sia* looks at a supermarket)_', '_(it slaps you, once, with the tail)_']), [eur ? `Keep it (Fotis pays €${eur})` : 'Keep it', junk ? 'Throw it back' : 'Let it go']); } catch { /* walked off */ }
  G.cine = null; m.removeFromParent(); P.carry = 0; if (!f) return; if (a) { rec.freed++; S.splash(); puff(P.x + Math.sin(P.yaw) * 3, waterAt(f.s.fx, f.s.fz) + .1, P.z + Math.cos(P.yaw) * 3, { n: 14, c: '#e8f4f2', s: 1.4, vy: 2, gr: 6, z: .12, l: .7 }); if (!junk) ui.help('It is gone. The river *remembers* such things.', 4); } else if (eur) { G.money += eur; ui.help(`*+€${eur}* · Fotis asks no questions`, 4); }
  rodM.visible = true; P.rod = { m: rodM, lift: .5 }; P.yaw = f.s.a; G.cam.yaw = f.s.a - .32; f.st = 'cast'; f.t = 0; f.pr = 0; f.v = .4; f.luck = a && !junk ? 1 : 0;
}
const lose = t => { S.bad(); bark(P, t, 3.5); f.st = 'cast'; f.t = -.8; f.pr = 0; f.v = .4; cork.visible = line.visible = false; ui.meters([]); };
/** The line from the tip of the rod to the float, hanging as loose as it is. */
function string(dt, loose) { G.hero.updateWorldMatrix(true, false); rodM.updateWorldMatrix(false, false); A.set(0, 2.6, 0).applyMatrix4(rodM.matrixWorld); const c = cork.position; for (let i = 0; i < 14; i++) { const t = i / 13; LP[i * 3] = lerp(A.x, c.x, t); LP[i * 3 + 1] = lerp(A.y, c.y + .1, t) - loose * 4 * t * (1 - t); LP[i * 3 + 2] = lerp(A.z, c.z, t); } line.geometry.attributes.position.needsUpdate = true; line.visible = cork.visible; }
packs.pop.push(({ scene: sc }) => {
  scene = sc; for (const [x, z, a] of BANK) { const p = free(x, z, .4), d = 6.2, s = { x: p.x, z: p.z, a, fx: p.x + Math.sin(a) * d, fz: p.z + Math.cos(a) * d }; spots.push(s); (G.sights || (G.sights = [])).push({ x: s.x, z: s.z, t: 'Ψ', c: '#2f7f94' });
    const b = new MB(); b.cyl('#6a4a2c', .018, .024, .8, 1.05, .4, .4, .1); b.box('#7a5a38', .02, .16, .02, 1.09, .84, .44, 0, 0, -.5); b.box('#7a5a38', .02, .16, .02, 1.01, .84, .44, 0, 0, .5); b.cyl('#8a9298', .15, .12, .26, -.75, .13, -.1, 0, 0, 0, 18); b.cyl('#4f7f8c', .138, .138, .01, -.75, .22, -.1, 0, 0, 0, 18); for (const q of [-.17, .17]) b.box('#6a4a2c', .04, .3, .26, -.75 + q, .15, -.65); b.box('#8a6238', .46, .04, .3, -.75, .32, -.65); const m = new THREE.Mesh(b.build(), VMAT); m.position.set(s.x, heightAt(s.x, s.z), s.z); m.rotation.y = a; m.castShadow = true; scene.add(m); }
});
export const fishing = { get now() { return f; }, spots, rec, begin, stop };
packs.tick.push(dt => {
  if (G.past) return;
  if (!f) { let s = null; if (!G.mission && !P.veh && !P.swim && !P.carry && !G.over && !G.cine && !G.room && !G.heat && !G.lock && !talking() && (!G.hint || G.hint === mine)) for (const q of spots) if (dist2(q, P) < 2.1) s = q; if (!s) { if (mine && G.hint === mine) G.hint = G.btn = null; mine = null; return; } hint('E — fish here' + (rec.best ? ` (record: ${rec.what.toLowerCase()}, ${rec.best} cm)` : ''), 'Fish'); if (G.useE()) begin(s); return; }
  if (f.st === 'show') return; if (G.heat || P.tumble || G.over || P.swim || G.mission) { stop(); return; }
  const s = f.s, w = waterAt(s.fx, s.fz), [ix, iy] = input(); f.t += f.st === 'cast' ? dt : 0; if (Math.hypot(ix, iy) > .3 && f.st !== 'fight') { stop(); return; } P.yaw = s.a; let lift = .5, loose = .5; const c = cork.position;
  if (f.st === 'cast') { const t = f.t; if (mine) { G.hint = G.btn = null; } lift = t < .45 ? lerp(.5, 2.3, Math.max(0, t) / .45) : t < .7 ? lerp(2.3, .1, (t - .45) / .25) : .35; if (t > .5 && !cork.visible) { cork.visible = true; noise(.22, .12, 1500, 1.2); } if (t > .5) { const k = clamp((t - .5) / .75, 0, 1), y0 = P.y + 2.2; c.set(lerp(P.x, s.fx, k), lerp(y0, w, k) + Math.sin(k * Math.PI) * 1.6, lerp(P.z, s.fz, k)); loose = .1; if (k === 1) { S.splash && noise(.18, .16, 900, .8); puff(s.fx, w + .05, s.fz, { n: 6, c: '#e8f4f2', s: .5, vy: 1.1, gr: 5, z: .07, l: .5 }); again(); } } }
  else if (f.st === 'wait') { f.t -= dt; f.sink = damp(f.sink, 0, 6, dt); hint(tk('_wait for the float to go under…_', '_wait for the float to go under…_'), 'Strike'); if (f.nib && f.t < f.nib * 1.6) { f.nib--; f.sink = .07; tone(620, .05, .05); puff(s.fx, w + .03, s.fz, { n: 2, c: '#e8f4f2', s: .3, z: .05, l: .4 }); } if (G.useE()) { lose(pick(['Too *early*. Fotis would be ashamed.', 'That was the *current*, you donkey.'])); return; } if (f.t < 0) { f.st = 'bite'; f.t = 1.25; noise(.16, .2, 700, 1); tone(330, .12, .1, 'triangle', 200); puff(s.fx, w + .05, s.fz, { n: 8, c: '#e8f4f2', s: .7, vy: 1.2, gr: 5, z: .08, l: .5 }); } }
  else if (f.st === 'bite') { f.t -= dt; f.sink = damp(f.sink, .3, 14, dt); hint('E — *STRIKE!*', 'Strike'); lift = .4; if (G.useE()) { f.st = 'fight'; f.v = .5; f.pr = .12; f.pull = 0; f.next = 1.4; f.slack = 0; f.k = .75 + Math.random() * .5; noise(.2, .2, 1200, 1); } else if (f.t < 0) { lose(pick(['It ate the *corn* and left. Like my cousins.', 'Gone. I was looking at a *cloud*.'])); return; } }
  else { // the fight: every tap brings it nearer and tightens the line; a pull tightens it too
    if (f.pull > 0) f.pull -= dt; else if ((f.next -= dt) < 0) { f.pull = .6 + Math.random() * .5; f.next = 1.3 + Math.random() * 1.6; noise(.25, .14, 800, .9); puff(c.x, w + .05, c.z, { n: 7, c: '#e8f4f2', s: .9, vy: 1.4, gr: 5, z: .09, l: .5 }); }
    const pull = f.pull > 0; f.v = clamp(f.v + (pull ? .2 * f.k : -.24) * dt, 0, 1.05); if (pull) f.pr = Math.max(.05, f.pr - .05 * dt); hint(pull ? '*It pulls!* Do not reel' : 'E — reel in', 'Reel'); if (G.useE()) { f.v += pull ? .24 : .11; f.pr += pull ? .02 : .06; for (let i = 0; i < 4; i++) setTimeout(() => noise(.02, .07, 2600, 3), i * 35); }
    if (f.v >= 1) { noise(.08, .4, 2400, 2); lose(pick(['*Snap.* That was a big one. They are always big when they are gone.', 'The line! That was my *good* line!'])); return; } f.slack = f.v < .06 ? f.slack + dt : 0; if (f.slack > 1.1) { lose('Too loose. It *winked* at me.'); return; }
    const k = clamp(f.pr, 0, 1), wob = Math.sin(G.time * 3.1) * .9 * (1 - k); lift = .55 + f.v * .75; loose = .5 * (1 - f.v); c.x = lerp(s.fx, P.x + Math.sin(s.a) * 2.4, k) + Math.cos(s.a) * wob; c.z = lerp(s.fz, P.z + Math.cos(s.a) * 2.4, k) - Math.sin(s.a) * wob; f.sink = .16; if (Math.random() < dt * (pull ? 14 : 4)) puff(c.x, w + .04, c.z, { n: 2, c: '#e8f4f2', s: .6, vy: .9, gr: 4, z: .07, l: .4 }); ui.meters(f.M); if (f.pr >= 1) { landed(); return; } }
  if (f.st !== 'cast') { if (f.st !== 'fight') { c.x = s.fx; c.z = s.fz; } c.y = w + Math.sin(G.time * 2.3) * .015 - f.sink; } P.rod.lift = damp(P.rod.lift, lift, f.st === 'cast' ? 30 : 8, dt); string(dt, loose);
});
