// The village in the autumn of 1943, before and after the fire. Nothing here runs in the present.
// Known: German troops burned Vovousa on 23 October 1943 and only St George was left standing. How each house looked is a guess: stone, wood, black slate.
import { THREE, rng, lerp, TAU } from './util.js';
import { W } from './world.js';
import { LOOKS, houses } from './village.js';
import { flameMat } from './hotel.js';
import { G } from './game.js';

const mid = b => { const n = b.p.length; return [b.p.reduce((a, p) => a + p[0], 0) / n, b.p.reduce((a, p) => a + p[1], 0) / n]; };
const corners = ([x, z, u, v, a]) => [[-u, -v], [u, -v], [u, v], [-u, v]].map(([p, q]) => [x + p * Math.cos(a) - q * Math.sin(a), z + p * Math.sin(a) + q * Math.cos(a)]);
export const at43 = (x, z) => houses.filter(b => !b.saint).sort((a, b) => Math.hypot(a.cx - x, a.cz - z) - Math.hypot(b.cx - x, b.cz - z))[0];

/** Before anything is built: takes away what came later, and gives every house but St George its old shape. */
export function ageVillage() {
  const george = LOOKS.find(l => l.at[0] === 67 && l.at[1] === -103), burnt = G.past === 2; LOOKS.splice(0, LOOKS.length, george);
  const always = [[40, -96], [-43, 72], [35, 32], [62, 0], [-434, -877], [142, -103], [109, -127]];
  W.j.buildings = W.j.buildings.filter(b => {
    const [x, z] = mid(b), r = rng(b.s ^ 0x1943); if (Math.hypot(x - 67, z + 103) < 8) { b.saint = 1; return true; } const must = always.some(a => Math.hypot(a[0] - x, a[1] - z) < 3);
    if (!must && (b.k === 'shed' || Math.hypot(x - 40, z + 10) > 300 || r() < .24)) return false;
    const q = [...b.r[0]], big = Math.hypot(x + 43, z - 72) < 3, chapel = Math.hypot(x + 434, z + 877) < 6; if (!big && !chapel) { q[2] = Math.min(q[2], 5.2 + r() * 2.2); q[3] = Math.min(q[3], 4.1 + r() * 1.2); }
    const two = !big && !chapel && (must || r() < .68), stone = ['#8f897d', '#a09a8c', '#7f7a70', '#968d7e'][r() * 4 | 0], dark = ['#4a3423', '#3b2a1e', '#5a4330'][r() * 3 | 0];
    Object.assign(b, { r: [q], p: corners(q), k: 'house', n: null, f: 'hip', m: null, wall: 0, was: b.k });
    b.old = { wall: 0, lv: two ? 2 : 1, fh: big ? 4.2 : 2.6, col: stone, roof: 'slab', rc: ['#54575c', '#484b51', '#5d5f62'][r() * 3 | 0], gable: chapel || r() < .25, pitch: .5 + r() * .12, ov: .7, sh: dark, door: dark, balcony: two && r() < .5 ? 3 + r() * 1.6 : 0, iron: 0, roofed: r() < .5, win: { frame: 'wood', fc: dark, bars: r() < .4, lit: r() < .3 }, keep: 1, chapel: big || chapel };
    if (burnt) Object.assign(b.old, { build: burntHouse, own: 0 }); return true;
  });
}
/** Four sooty walls, empty windows, a chimney, and the roof lying inside. */
function burntHouse(b, k) {
  const r = rng(b.s ^ 0x2310), S = ['#7d776e', '#8b857a', '#6f6a63', '#979084'], K = ['#3f3b38', '#4a4541', '#35322f'], full = b.lv * 2.6, [cx, cz, hw, hd, a] = b.r[0]; b.top = b.y + 2;
  for (let i = 0; i < 4; i++) { const A = b.p[i], B = b.p[(i + 1) % 4], l = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(3, Math.round(l / .7)), an = Math.atan2(B[0] - A[0], B[1] - A[1]); let h = full * (.55 + r() * .4);
    for (let j = 0; j < n; j++) { const t = (j + .5) / n, x = lerp(A[0], B[0], t), z = lerp(A[1], B[1], t); h = Math.min(full + .4, Math.max(.9, h + (r() - .52) * 1.3)); if (j < 1 || j > n - 2) h = Math.max(h, full * .7); const w = l / n + .02, st = k.bk(b.cx, b.cz, 'stone'), c = S[r() * 4 | 0];
      if (j % 4 === 2 && h > 2.6) { st.tbox(c, .5, 2.7, w, x, b.y - .45, z, an, .42); st.tbox(K[j % 3], .5, h - 2.1, w, x, b.y + 2.1 + (h - 2.1) / 2, z, an, .42); k.bk(b.cx, b.cz, 'wood').tbox('#15110e', .54, .12, w + .3, x, b.y + 2.1, z, an, .5); } else { const lo = Math.min(h - .3, 1.1 + r() * 1.3); st.tbox(c, .5, lo + 1.8, w, x, b.y + lo / 2 - .9, z, an, .42); st.tbox(K[r() * 3 | 0], .48, h - lo, w, x, b.y + (h + lo) / 2, z, an, .42); } } }
  const P = (u, v) => [cx + u * Math.cos(a) - v * Math.sin(a), cz + u * Math.sin(a) + v * Math.cos(a)], wd = k.bk(b.cx, b.cz, 'wood'), sl = k.bk(b.cx, b.cz, 'stone');
  sl.tbox('#2a2724', hw * 2 - .4, .3, hd * 2 - .4, cx, b.y + .02, cz, -a, .3);
  { const [x, z] = P(hw * .5, hd * .3); sl.tbox('#57504a', .8, full + 2.4, .65, x, b.y + full / 2 + .4, z, -a, .42); }
  for (let i = 0; i < 9; i++) { const [x, z] = P((r() * 2 - 1) * hw * .7, (r() * 2 - 1) * hd * .7); wd.tbox(i % 3 ? '#120f0d' : '#231b15', .2, .2, 2.4 + r() * 2.6, x, b.y + .5 + r() * 1.3, z, r() * TAU, .5, (r() - .5) * 1.1); }
  for (let i = 0; i < 22; i++) { const [x, z] = P((r() * 2 - 1) * hw * .85, (r() * 2 - 1) * hd * .85), e = .4 + r() * .7; sl.tbox(['#3b3d40', '#2c2d30', '#544d46'][i % 3], e, .08 + r() * .25, e * .8, x, b.y + .1 + r() * .45, z, r() * 3, .5, (r() - .5) * .8); }
  if (r() < .45) b.smoke = [P(0, 0)[0], b.y + 1.2, P(0, 0)[1]];
}
/** Sets a standing house on fire. Returns an object with g (the flames) and a size from 0 to 1 that can grow. */
export function ignite(b) {
  const p = [], u = [], [cx, cz, hw, hd, a] = b.r[0], c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < 6; i++) { const x = (i % 3 - 1) * hw * .62, z = (i < 3 ? -.45 : .45) * hd, w = 1.7 + (i * 7 % 3) * .5, h = 3.2 + (i * 5 % 4) * .8; for (const o of [0, 1.57]) { const e = o - a + i, X = cx + x * c - z * s, Z = cz + x * s + z * c, q = (t, y, k) => { p.push(X + Math.cos(e) * w * t, y * h - .7, Z - Math.sin(e) * w * t); u.push(k, y); }; q(-1, 0, 0); q(1, 0, 1); q(1, 1, 1); q(-1, 0, 0); q(1, 1, 1); q(-1, 1, 0); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); const m = new THREE.Mesh(g, flameMat()); m.position.y = b.top + .6; G.scene.add(m); return { b, m, x: cx, z: cz, y: b.top + 1 };
}
