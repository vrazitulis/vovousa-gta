// Grandfather's house: a ruin at the top of the village. Master builder Kitsos puts it back up, one stage at a time, for money.
import { THREE, MB, VMAT, pick, clamp, dist2, TAU, rng } from './util.js';
import { W, sky, heightAt, free, addCircle } from './world.js';
import { G, P, persist, puff, hurt } from './game.js';
import { houses } from './village.js';
import { S, noise, tone } from './audio.js';
import { ui, talk, bark, tk, talking } from './ui.js';
import { CAST, TALK, packs, focus, LETTERS } from './missions.js';
import { sideJobs } from './menu.js';
import { setWeather, wx } from './weather.js';

export const home = { st: 0, purse: 0, b: null, told: 0 };
CAST.kitsos = ['Mastro-Kitsos', 'Μάστρο-Κίτσος · builder, three generations of Thursdays', 108];
TALK.kitsos = ['A house is like a marriage. First the *foundations*. Then the arguments about the *tiles*.', 'This wall is straight. It is the *mountain* that leans.', 'I do not need a plan. I have a *pencil*.', 'When will it be ready? *Thursday*. I did not say which.'];
const COST = [300, 700, 1200, 1800], RATE = [0, 0, 0, .10, .22], CAP = [0, 0, 0, 200, 450];
const PINK = '#e58aa8', LOOK = [
  null,
  { k: 'house', lv: 2, wall: 0, col: '#efe6d4', noroof: 1, balcony: false, door: '#a08a6a', win: { shut: 0, lit: 0 } },
  { k: 'house', lv: 2, wall: 0, col: '#efe6d4', roof: 'slate', gable: false, balcony: false, door: '#3f6a86', sh: '#3f6a86' },
  { k: 'house', lv: 2, wall: 1, col: '#f3dfb6', roof: 'slate', gable: false, balcony: 3.6, door: '#3f6a86', sh: '#3f6a86', iron: 0 },
  { k: 'house', lv: 2, wall: 1, col: '#f3dfb6', roof: 'slate', gable: false, balcony: 3.6, door: '#3f6a86', sh: '#3f6a86', iron: 0 },
];
let grp = null, lights = null, busy = 0, tour = null, grill = null, t0 = 0;
const at = (u, o) => { const d = home.d; return [d.x - d.nz * u + d.nx * o, d.z + d.nx * u + d.nz * o]; };

// ---------- what stands around it ----------
function yard(st) {
  let lvl = null; const flat = (u, o, q = 0) => { let m = -1e9; for (const [i, j] of [[0, 0], [q, q], [q, -q], [-q, q], [-q, -q]]) m = Math.max(m, heightAt(...at(u + i, o + j))); lvl = m; }; const b = new MB(), r = rng(77), d = home.d, a = Math.atan2(d.nx, d.nz), H = (u, o) => { const [x, z] = at(u, o); return [x, lvl ?? heightAt(x, z), z]; }, box = (c, w, h, l, u, o, y, ry = 0, rx = 0, rz = 0) => { const [x, g, z] = H(u, o); b.box(c, w, h, l, x, g + y, z, rx, a + ry, rz); }, sph = (c, q, u, o, y, sx = 1, sy = 1, sz = 1) => { const [x, g, z] = H(u, o); b.sph(c, q, x, g + y, z, sx, sy, sz, 0, a, 0); }, cyl = (c, q, p, h, u, o, y, rx = 0, rz = 0, n = 10) => { const [x, g, z] = H(u, o); b.cyl(c, q, p, h, x, g + y, z, rx, a, rz, n); };
  if (st < 3) { // the building site: mixer, sand, planks, a chair for the master
{ const g = new THREE.ConeGeometry(1.25, .85, 40, 7), A = g.attributes.position; for (let i = 0; i < A.count; i++) { const x = A.getX(i), z = A.getZ(i), y = A.getY(i), n = Math.sin(x * 5.1 + z * 2.3) * .05 + Math.sin(z * 7.7 - x * 3.1) * .04, k = (y + .425) / .85; A.setXYZ(i, x * (1 + n * 1.6), y - .22 * k * k + n * (1 - k) + (y > .4 ? -.05 : 0), z * (1 + n)); } g.computeVertexNormals(); const [x, y, z] = H(3.6, 3.2); b.geo(g, '#c9b080', x, y + .28, z); box('#8a8d90', .26, .3, .04, 3.0, 3.6, .55, 0, -.5); cyl('#a9814f', .016, .016, 1.1, 3.0, 3.85, 1.0, .5); }
    cyl('#d8792a', .34, .22, .5, -3.4, 2.6, .98, .7); cyl('#c26a22', .2, .34, .28, -3.4, 2.9, 1.24, .7); for (const s of [-1, 1]) { cyl('#4a4d50', .03, .03, 1.1, -3.4 + s * .34, 2.6, .5, 0, s * .18); cyl('#1d1d1f', .2, .2, .07, -3.4 + s * .42, 2.25, .2, 0, 1.5708, 16); } box('#3a5f86', .34, .3, .3, -3.05, 2.5, .72);
    for (let i = 0; i < 7; i++) box('#c2a070', 2.4, .045, .2, 3.9, 4.75 + (i % 3) * .22, .06 + (i / 3 | 0) * .05, (r() - .5) * .05); for (let i = 0; i < 9; i++) box('#d9d2c2', .42, .22, .26, -1.9 - (i % 3) * .45, 4.9, .11 + (i / 3 | 0) * .23, (r() - .5) * .1);
  }
  if (st === 1) { // scaffold along the front and a tarpaulin
    for (const lv of [2.0, 4.1]) { for (let u = -3; u < 3; u += 1.5) box('#b9935e', 1.46, .05, .26, u + .75, .95, lv), box('#c39c66', 1.46, .05, .26, u + .75, .66, lv); box('#8d9498', 6.2, .045, .045, 0, 1.2, lv + .95); } for (let u = -3; u <= 3; u += 1.5) for (const o of [.5, 1.2]) cyl('#8d9498', .03, .03, 6.2, u, o, 3.0); for (let i = 0; i < 4; i++) box('#8d9498', .035, 2.7, .035, -2.25 + i * 1.5, 1.22, 3.05, 0, 0, i % 2 ? .62 : -.62);
    for (let i = 0; i < 26; i++) { const k = i / 25; box(i % 2 ? '#2f66b0' : '#2b5fa6', .25, 1.0 + Math.sin(k * 9.4) * .06, .02, -3 + k * 6, 1.27 + Math.sin(i * 1.3) * .03, 4.62 - Math.sin(k * 9.4) * .03, Math.sin(i * 1.3) * .25); }
  }
  if (st >= 3) { // table under a vine, pots, washing
    const px = 3.1, po = 2.9; flat(px, po); for (const u of [-1.5, 1.5]) for (const o of [-1.2, 1.2]) box('#6d5038', .12, 3.6, .12, px + u, po + o, .55); for (const o of [-1.2, 1.2]) box('#7a5a3e', 3.5, .1, .1, px, po + o, 2.38); for (let i = 0; i < 6; i++) box('#84603f', .07, .08, 2.9, px - 1.5 + i * .6, po, 2.47);
    for (let i = 0; i < 620; i++) { const u = px + (r() - .5) * 3.7, o = po + (r() - .5) * 3.1, [x, g, z] = H(u, o); b.geo(LEAF, pick(['#4f7d34', '#5d8c3c', '#3f6a2c', '#6f9a48', '#4a7030'], r), x, g + 2.46 + r() * .2 + Math.sin(u * 3 + o * 2) * .05, z, r() * 1.4 - .7, r() * TAU, r() * 1.4 - .7, 1.1 + r() * .7, 1, 1 + r() * .6); } for (let i = 0; i < 9; i++) { const u = px + (r() - .5) * 2.8, o = po + (r() - .5) * 2.2; for (let k = 0; k < 9; k++) sph(pick(['#4a2350', '#5d2d62'], r), .026, u + (r() - .5) * .07, o + (r() - .5) * .07, 2.36 - k * .022, 1, 1, 1); }
    box('#8a6a48', 1.7, .06, .8, px, po, .76); for (const u of [-.75, .75]) for (const o of [-.3, .3]) box('#7a5a3e', .07, .74, .07, px + u, po + o, .37); for (const o of [-.78, .78]) { box('#8a6a48', 1.7, .05, .3, px, po + o, .45); for (const u of [-.7, .7]) box('#7a5a3e', .06, .44, .26, px + u, po + o, .22); } cyl('#efe9dc', .05, .04, .12, px - .3, po, .86); cyl('#c9a24a', .035, .035, .2, px + .1, po + .1, .9);
    lvl = null; for (let i = 0; i < 7; i++) { const u = -1.3 - i * .52, c = pick(['#c81f3a', '#d8436f', '#e8e4da', '#e07a2a'], r); cyl('#a9573a', .15, .1, .26, u, .5, .13); for (let k = 0; k < 9; k++) sph(k % 2 ? c : '#4d7a38', .06, u + (r() - .5) * .24, .5 + (r() - .5) * .24, .32 + r() * .2); }
    for (const u of [-4.6, -1.8]) box('#6d5038', .08, 1.9, .08, u, 4.6, .95); box('#d8d4c8', 2.8, .01, .01, -3.2, 4.6, 1.82); [['#1f4fd0', .5, .62], ['#1f4fd0', .34, .8], ['#f4f0e6', .8, .55], ['#c23a3a', .3, .3]].forEach(([c, w, h], i) => box(c, w, h, .015, -4.25 + i * .72, 4.6, 1.8 - h / 2, 0, .04 - i * .02));
  }
  if (st >= 4) { // a pool with a flamingo, a dish, a grill
    const pu = .4, po = 7.0; flat(pu, po, 1.0); lvl -= .1; const [X, Y, Z] = H(pu, po), ring = new THREE.TorusGeometry(1.25, .13, 10, 40); cyl('#2b78b4', 1.27, 1.27, .9, pu, po, -.4, 0, 0, 36); for (const [y, c] of [[.12, '#2f86c8'], [.32, '#f4f6f8'], [.52, '#2f86c8']]) b.geo(ring, c, X, Y + y, Z, 1.5708, 0, 0); cyl('#5fc0dc', 1.2, 1.2, .05, pu, po, .44, 0, 0, 36);
    sph(PINK, .3, pu + .2, po - .1, .56, 1.35, .6, 1); sph('#d9708f', .2, pu - .1, po - .1, .68, 1.5, .5, .8, 0); for (let i = 0; i < 26; i++) { const t = i / 25; sph(PINK, .062 - t * .012, pu + .5 + Math.sin(t * 5.2) * .13 + t * .04, po - .1, .6 + t * .68); } sph(PINK, .085, pu + .5, po - .1, 1.31, 1.2, 1, 1); sph('#f4e8e8', .045, pu + .6, po - .1, 1.28, 1.5, .8, .8); sph('#1c1a1a', .03, pu + .67, po - .1, 1.25, 1.2, 1.1, .8); for (const q of [-1, 1]) sph('#111', .014, pu + .53, po - .1 + q * .075, 1.34);
    lvl = home.y; sph('#d8dadc', .42, 3.7, .32, 4.9, 1, 1, .2); sph('#aeb2b5', .39, 3.7, .36, 4.9, 1, 1, .16); cyl('#8d9498', .012, .012, .5, 3.7, .55, 4.75, 1.2); sph('#4a4d50', .05, 3.7, .78, 4.85); cyl('#8d9498', .03, .03, .6, 3.7, .12, 4.6);
    lvl = null; const gu = 5.5, go = 1.9; flat(gu, go); box('#2a2a2c', .9, .22, .45, gu, go, .86); for (const u of [-.38, .38]) for (const o of [-.17, .17]) box('#2a2a2c', .035, .78, .035, gu + u, go + o, .39); for (let i = 0; i < 12; i++) box('#8d9498', .012, .012, .45, gu - .4 + i * .072, go, .985); for (let i = 0; i < 5; i++) sph('#8a4a2c', .05, gu - .3 + i * .15, go, 1.02, .8, .7, 2); const [x, y, z] = H(gu, go); grill = [x, y + 1.05, z];
  }
  const m = new THREE.Mesh(b.build(), VMAT); m.castShadow = m.receiveShadow = true; m.layers.enable(1); return m;
}
/** Coloured bulbs from the balcony to the vine, lit at night. */
function bulbs() { const b = new MB(), C = ['#ffd36a', '#ff7a6a', '#7ad0ff', '#9aff8a', '#ffd36a']; for (const [A, B] of [[[-3.4, 1.2, 4.6], [1.7, 4.0, 2.6]], [[1.7, 4.0, 2.6], [4.5, 4.0, 2.6]], [[3.4, 1.2, 4.6], [-4.6, 4.6, 2.2]]]) for (let i = 0; i < 15; i++) { const t = i / 14, u = A[0] + (B[0] - A[0]) * t, o = A[1] + (B[1] - A[1]) * t, [x, z] = at(u, o); b.sph(C[i % 5], .06, x, home.y + A[2] + (B[2] - A[2]) * t - Math.sin(t * Math.PI) * .5, z); } const m = new THREE.Mesh(b.build(), new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(9, 9, 9) })); m.layers.enable(1); return m; }

/** Takes down what stands there and puts up stage st. */
export function raise(st) {
  const b = W.home; if (!b) return; if (grp) { grp.traverse(o => o.geometry && o.geometry.dispose()); grp.removeFromParent(); } const i = houses.indexOf(b); if (i >= 0) houses.splice(i, 1);
  grp = new THREE.Group(); home.st = st; home.b = b; b.mine = 1; b.old = LOOK[st]; b.k = st ? 'house' : 'ruin'; if (st) { b.lv = 2; b.m = null; } if (!b.y0) b.y0 = b.y; W.raise([b]); W.flush(grp); if (st === 1) { const j = houses.indexOf(b); if (j >= 0) houses.splice(j, 1); }
  if (!home.d) { home.y = b.y; let d = b.door; if (!d) { b.old = LOOK[2]; b.k = 'house'; const g = new THREE.Group(), v = b.lv; W.raise([b]); W.flush(g); g.traverse(o => o.geometry && o.geometry.dispose()); d = b.door; const j = houses.indexOf(b); if (j >= 0) houses.splice(j, 1); b.old = LOOK[st]; b.k = st ? 'house' : 'ruin'; b.lv = v; if (!st) b.door = null; } home.d = { ...d }; }
  grill = null; grp.add(yard(st)); lights = null; if (st >= 4) grp.add(lights = bulbs()); kitScene.add(grp);
}
let kitScene = null, man = null; const LEAF = (() => { const g = new THREE.CylinderGeometry(.085, .085, .008, 15), A = g.attributes.position; for (let i = 0; i < A.count; i++) { const x = A.getX(i), z = A.getZ(i), q = Math.hypot(x, z); if (q < .01) continue; const a = Math.atan2(z, x), k = .72 + .38 * Math.abs(Math.cos(a * 2.5)); A.setXYZ(i, x * k, A.getY(i) - .018 * k, z * k); } g.computeVertexNormals(); return g; })(); // five lobes, a little cupped

sideJobs.push({ n: 'ΤΟ ΣΠΙΤΙ ΤΟΥ ΠΑΠΠΟΥ', en: 'Grandfather’s house', state: () => home.st >= 4 ? 'Finished, flamingo included. Guests pay rent.' : `${['A ruin.', 'It has walls.', 'It has a roof and a bed.', 'It has a balcony and guests.'][home.st]} Next stage: €${COST[home.st]}. Ask Mastro-Kitsos.`, at: () => man && !man.hidden ? man : null, done: () => home.st >= 4 });

// ---------- the master ----------
const T = (t, o) => talk(CAST.kitsos[0], CAST.kitsos[1], t, o, CAST.kitsos[2]);
async function chat() {
  const n = man; focus('kitsos'); n.mode = 'talk'; try {
    if (home.purse >= 1) { const e = Math.floor(home.purse); home.purse -= e; G.money += e; S.money ? S.money() : S.good(); ui.help(`Rent from the house: *€${e}*`); await T(pick(['Your guests paid. They left it in the *teapot*. I counted it. Twice.', 'A couple from Utrecht slept here. They cried when they left. I think it was the *view*.', 'Rent. They asked for the wifi. I gave them a *plum*.'])); }
    if (home.st >= 4) { await T(pick(['It is finished. I do not like this word. What do I do *now*?', 'Your grandfather would have cried. Then he would have asked what the *flamingo* costs.', 'I sit here in the evening and look at the roof. *My* roof. You only own it.'])); return; }
    if (!home.told) { home.told = 1; await T('You are Zisis. You have your grandfather’s *ears*. This was his house.'); await T('He built it with his hands. Then came forty winters, and the winters *also* have hands.'); }
    const c = COST[home.st], r = await T([`I can put it back up. First, walls and a door. *Three hundred euros*, and coffee.`, 'Walls, good. But the sky comes in. A slate roof, windows, a bed: *seven hundred*.', 'Now it is a house. For *twelve hundred* it becomes a *home*. Balcony, plaster, a vine. And I know people who will pay to sleep here.', 'There is one thing left. Eighteen hundred. I have never built one. I have only *dreamed* of it. A *pool*.'][home.st], [`Do it · €${c}`, 'Not today.']);
    if (r) { await T(pick(['Good. It has waited forty years. It can wait until *Thursday*.', 'I will be here. So will the *hole in the roof*.'])); return; } if (G.money < c) { S.bad(); await T(`You have €${Math.floor(G.money)}. For that I can build you a very nice *step*.`); return; }
    G.money -= c; await T(['Go and drink a coffee. *Three days.* Four, if the coffee is good.', 'Slate from the old quarry. Each one as heavy as a *mother-in-law*. Go, go.', 'Yellow, like your grandmother had it. Do not *argue*. Three days.', 'Three days. And one *flamingo*. The flamingo is from me.'][home.st]); build();
  } catch { /* walked away */ } finally { n.mode = null; if (!G.mission) G.cine = null; }
}
const DONE = ['Walls. Real ones. You can knock on them. *Go on, knock.*', 'You have a roof. Nobody in this village will say *“the boy without a roof”* any more.', 'Look at it. *Look* at it. …There is something in my eye. It is *plaster*.', 'The first pool in Vovousa. It is eighty centimetres deep. *Nobody will drown in it but your reputation.*'];
/** Three days pass; then a slow look at what has been built. */
function build() { busy = 1; ui.fade(true); const st = home.st + 1; t0 = 0; let k = 0; const beat = () => { if (k++ < 9) { noise(.05, .22, 900 + Math.random() * 500, 3); tone(320 + Math.random() * 60, .05, .05, 'square', 220); setTimeout(beat, k % 3 ? 190 : 420); } }; setTimeout(beat, 700);
  setTimeout(() => { raise(st); sky.t = 9.4; if (wx.st !== 'clear') { setWeather('clear'); wx.cloud = wx.rain = 0; } P.hp = 100; G.heat = 0; const [x, z] = at(-1.6, 5.2), p = free(x, z, .4); P.x = p.x; P.z = p.z; P.y = heightAt(p.x, p.z); P.vx = P.vz = 0; P.yaw = Math.atan2(-home.d.nx, -home.d.nz); G.cam.yaw = P.yaw; seat(); tour = { t: 0 }; ui.fade(false); setTimeout(() => S.good(), 500); }, quiet() ? 0 : 3400); }
const quiet = () => window.__g && window.__g.fast;
const seat = () => { const [x, z] = at(...(home.st >= 4 ? [2.6, 5.7] : [2, 5.9])), p = free(x, z, .4); man.x = p.x; man.z = p.z; man.y = heightAt(p.x, p.z); man.home.x = p.x; man.home.z = p.z; man.yaw = man.home.yaw = Math.atan2(home.d.nx, home.d.nz); };
packs.pop.push(({ scene, N }) => { if (!W.home) return; kitScene = scene; raise(home.st); (G.sights || (G.sights = [])).push({ x: home.d.x, z: home.d.z, t: 'Ζ', c: '#3f6a86' }); man = N('kitsos', 'old', home.d.x, home.d.z, { over: { cap: '#8f8878', vest: null, top: '#7f93a8', apron: null, hair: '#8a857c' } }); seat(); man.onTalk = () => { if (!busy) return chat(); }; });
packs.tick.push(dt => {
  if (!man) return; if (home.st >= 3) home.purse = Math.min(CAP[home.st], home.purse + dt * RATE[home.st]); if (lights) lights.visible = sky.night > .3;
  if (grill && dist2({ x: grill[0], z: grill[2] }, P) < 60 && Math.random() < dt * 3) puff(...grill, { c: '#cfcac2', s: .2, vy: .7, l: 2.2, z: .3, a: .22, gr: 3 });
  if (home.st === 0 && !busy && !G.homeHint && !G.mission && G.done.has('coffee') && G.done.size > 1 && !talking() && !G.cine && G.time > 20) { G.homeHint = 1; ui.help('Your grandfather left you a *house*. More or less. It is at the *Ζ* on the map, and *Mastro-Kitsos* is waiting in front of it.', 9); }
  if (tour) { tour.t += dt; const q = tour.t, d = home.d, a = .42 - q * .09, R = 20 - q * .45, cx = W.home.cx, cz = W.home.cz, w = Math.atan2(d.nx, d.nz) + a, x = cx + Math.sin(w) * R, z = cz + Math.cos(w) * R; G.cine = { p: [x, Math.max(home.y + 7.4 - q * .25, heightAt(x, z) + 2.4), z], t: [cx + d.nx * 3, home.y + 2.1, cz + d.nz * 3], fov: 50, k: 9 }; if (q < .1) G.cineNew = 1; if (q > 7.5) { tour = null; G.cine = null; busy = 0; bark(man, DONE[home.st - 1], 6); G.flush && G.flush(); if (home.st === 2) ui.help('The house is yours: go in, and *sleep* there when it gets late.', 8); if (home.st === 3) ui.help('Guests pay rent now. *Mastro-Kitsos* keeps it for you.', 8); } }
});
persist.home = { get: () => home.st || home.told ? { st: home.st, purse: Math.floor(home.purse), told: home.told } : undefined, set: q => { if (!q) return; home.purse = clamp(+q.purse || 0, 0, 450); home.told = q.told ? 1 : 0; const s = clamp(q.st | 0, 0, 4); if (man && s !== home.st) { raise(s); seat(); } else home.st = s; } };
