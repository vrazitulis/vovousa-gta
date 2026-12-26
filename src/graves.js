// The graveyard behind St George. Outline: OpenStreetMap; the clearing and its pale stones: satellite picture.
// The graves themselves are invented and carry no names. In 1943 it is wood and fieldstone, no marble.
import { THREE, rng, lerp, TAU } from './util.js';
import { W, groundAt, addPoly, addCircle, inPoly } from './world.js';
import { wall } from './props.js';
import { plant } from './flora.js';

const ICO = new THREE.IcosahedronGeometry(1, 1);
const GATE = [51.2, 53.2], S = -115.3, TREES = [[72.2, -120.6, 11.5, .95, 1], [77.6, -123.4, 9.5, .9, 3]], YEW = [[55.4, -118.2, 6.2, .42, 1], [81, -130, 7, .42, 2], [62.6, -140.2, 6.6, .42, 3], [52.6, -133.4, 5.4, .42, 4]];

/** One grave, head to the west so that it faces the sunrise. n: 0 marble, 1 old stone, 2 wood. */
function grave(x, z, n, r) {
  const L = 1.95, D = n ? .72 : .86, a = (r() - .5) * (n ? .22 : .06), c = Math.cos(a), s = Math.sin(a), at = (u, v) => [x + u * c + v * s, z - u * s + v * c];
  const g = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => groundAt(...at(p * L / 2, q * D / 2))), hi = Math.max(...g), lo = Math.min(...g), b = k => W.bk(x, z, k), T = (k, col, w, h, d, u, y, v, tilt = 0, K = .6) => { const [X, Z] = at(u, v); b(k).tbox(col, w, h, d, X, y, Z, a, K, tilt); };
  const lamp = (u, y, v) => { T('~flat', '#8d8f8c', .15, .02, .15, u, y + .01, v); T('~flat', '#8d8f8c', .17, .03, .17, u, y + .25, v); for (const p of [-.065, .065]) for (const q of [-.065, .065]) T('~flat', '#8d8f8c', .015, .23, .015, u + p, y + .13, v + q); T('~flat', '#a5302a', .06, .07, .06, u, y + .055, v); T('lit', '#ffd08a', .02, .035, .02, u, y + .11, v); };
  if (n === 0) {
    const M = ['#fbfaf6', '#e9e7e0', '#d5d3cc', '#c2c0b8'][r() * 4 | 0], y = hi + .16; T('plaster', M, L, y - lo + .5, .1, 0, (y + lo - .5) / 2, D / 2); T('plaster', M, L, y - lo + .5, .1, 0, (y + lo - .5) / 2, -D / 2); for (const e of [-1, 1]) T('plaster', M, .1, y - lo + .5, D + .1, e * L / 2, (y + lo - .5) / 2, 0);
    if (r() < .55) T('plaster', M, L - .1, .07, D - .06, 0, y - .02, 0, 0, .35); else { T('flat', '#cfcabd', L - .1, .05, D - .06, 0, y - .07, 0); for (let i = 0; i < 7; i++) { const u = lerp(-.3, .7, r()), v = (r() - .5) * .5; T('~flat', '#4d6b38', .1, .1, .1, u, y, v, r()); T('~flat', ['#c8453c', '#e9e2d4', '#d9a13a', '#b86a94'][r() * 4 | 0], .06, .06, .06, u, y + .07, v, r()); } }
    const h = .42 + r() * .26, u = -L / 2 + .1; T('plaster', M, .11, h, D * .82, u, y + h / 2, 0, 0, .45); T('plaster', M, .14, .07, D * .92, u, y + h + .02, 0, 0, .45); T('plaster', M, .07, .44, .08, u, y + h + .26, 0); T('plaster', M, .07, .08, .3, u, y + h + .31, 0);
    for (let i = 0; i < 3; i++) T('~flat', '#6d675c', .012, .02, D * (.5 - i * .1), u + .058, y + h * .55 - i * .09, 0); // too worn to read
    lamp(-L / 2 + .34, y, (r() < .5 ? -1 : 1) * D * .3); addPoly([at(-L / 2, -D / 2), at(L / 2, -D / 2), at(L / 2, D / 2), at(-L / 2, D / 2)], y + .25);
  } else {
    // a low mound inside a ring of fieldstones
    { const [X, Z] = at(0, 0); b('rock').sph(W.past ? '#b39a6c' : '#8f9a5c', 1, X, (hi + lo) / 2 - .04, Z, L * .46, .3, D * .5); } for (let i = 0; i < 13; i++) { const t = i / 13 * TAU + r() * .2, [X, Z] = at(Math.cos(t) * L * .52, Math.sin(t) * D * .62), q = .13 + r() * .1; b('rock').geo(ICO, ['#e6e1d6', '#cfc9bd', '#b9b3a6'][i % 3], X, groundAt(X, Z) + q * .3, Z, r() * 3, r() * 3, 0, q * 1.1, q * .85, q); }
    const u = -L / 2 - .05, [X, Z] = at(u, 0), y = groundAt(X, Z), k = (r() - .5) * .16;
    if (n === 1) { const h = .6 + r() * .35, C = ['#b9b3a4', '#a39f92', '#c6c0b0'][r() * 3 | 0]; T('rock', C, .13, h + .4, .2, u, y + h / 2 - .2, 0, k, .5); T('rock', C, .13, .19, .56, u, y + h * .7, 0, k, .5); if (r() < .3) T('rock', '#c9c3b4', L * .8, .1, D * .7, .1, hi + .1, 0, 0, .4); }
    else { const h = .95 + r() * .3, C = ['#a8967a', '#94836a', '#b8a68a'][r() * 3 | 0]; T('wood', C, .06, h + .4, .1, u, y + h / 2 - .2, 0, k, .8); T('wood', C, .05, .09, .52, u + .02, y + h * .72, 0, k, .8); T('wood', C, .05, .06, .24, u + .02, y + h * .9, 0, k, .8); }
    addCircle(X, Z, .22, y + 1);
  }
}

export function graveyard() {
  const P = W.graves, r = rng(1814), old = W.past, ring = [[GATE[1], S], ...P.slice(1), P[0], [GATE[0], S]], at = [];
  wall(ring, old ? .75 : .95, .45, old ? 0 : 1);
  W.later.push(scene => {
    // gate posts, and a gate that has stood open for years
    const y = groundAt((GATE[0] + GATE[1]) / 2, S); for (const x of GATE) { W.bk(x, S, 'stone').tbox('#ffffff', .55, 2.4, .55, x, y + .7, S, 0, .42); W.bk(x, S, 'ashlar').tbox('#e4ddcd', .68, .12, .68, x, y + 1.95, S, 0, .5); addCircle(x, S, .32); }
    { const m = (GATE[0] + GATE[1]) / 2, f = W.bk(m, S, 'flat'), w = W.bk(m, S, 'wood'); if (old) { for (let i = 0; i < 6; i++) w.tbox('#a8967a', .03, 1.05, .11, GATE[0] + .3, y + .62, S - .2 - i * .15, 0, .8); for (const h of [.3, .95]) w.tbox('#97866c', .05, .08, .95, GATE[0] + .34, y + h, S - .58, 0, .8, 0, 0, 1); w.tbox('#97866c', .07, .75, .07, m, y + 2.72, S, 0, .8); w.tbox('#97866c', 2.3, .1, .1, m, y + 2.32, S, 0, .8); w.tbox('#97866c', .4, .07, .06, m, y + 2.86, S, 0, .8); for (const x of GATE) w.tbox('#97866c', .1, .5, .1, x, y + 2.15, S, 0, .8); }
      else { for (const [x, d] of [[GATE[0] + .3, 1], [GATE[1] - .3, -1]]) { for (let i = 0; i < 7; i++) f.box('#1f2523', .018, 1.25, .018, x, y + .8, S - .2 - i * .12); for (const h of [.25, 1.35]) f.box('#1f2523', .03, .03, .8, x, y + h, S - .56); } for (let i = 0; i < 12; i++) { const a = Math.PI * (i + .5) / 12; f.box('#1f2523', .3, .035, .035, m + Math.cos(a) * 1, y + 2.0 + Math.sin(a) * .55, S, 0, 0, Math.atan2(-Math.cos(a) * .55, Math.sin(a))); } f.box('#1f2523', .03, .5, .03, m, y + 2.8, S); f.box('#1f2523', .28, .03, .03, m, y + 2.9, S); } }
    // rows, older towards the back; the way in and the middle path stay free
    for (let x = 54.6; x < 82; x += 3.35) for (let z = S - 3.6; z > -142; z -= 1.95) { const X = x + (r() - .5) * .5, Z = z + (r() - .5) * .35, far = (S - Z) / 27; if (r() < .24 || Math.abs(X - 67.6) < 1.5) continue; if (![[-1.6, -1], [1.6, -1], [1.6, 1], [-1.6, 1]].every(([u, v]) => inPoly(P, X + u, Z + v))) continue; if ([...TREES, ...YEW].some(t => Math.hypot(t[0] - X, (t[1] - Z) * 1.3) < 1.9)) continue; grave(X, Z, old ? r() < .62 ? 2 : 1 : r() < 1.05 - far * .9 ? 0 : r() < .72 ? 1 : 2, r); at.push([X, Z]); }
    W.graveN = at.length; plant(scene, W.walnutG, TREES); plant(scene, W.juniperG, YEW.map(t => old ? [t[0], t[1], t[2] * .6, t[3], t[4]] : t)); for (const t of [...TREES, ...YEW]) addCircle(t[0], t[1], .4);
  });
}
