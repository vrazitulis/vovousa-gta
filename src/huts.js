// Along the forest road from the village to the refuge there are hardly any houses: sawmill halls under rusty sheeting, barns, log yards and
// small timber huts. Which is which, their roofs and their colours were read off the satellite image; walls and heights are estimates.
import { THREE, lerp, rng, pick } from './util.js';
import { W, heightAt, waterAt, addPoly, addCircle, surfAt } from './world.js';
import { LOOKS } from './village.js';
import { faces } from './landmarks.js';

const BOARD = ['#c2b29a', '#ab9b84', '#cfc0a8', '#9c8c76', '#d8c9b0'], RUST = '#a07a62', GREY = '#a9b2b4', PALE = '#e3e4df', CREAM = '#e8dfc9';
/** Stack of sawn planks on bearers. */
export function planks(x, z, a, L = 4, w = 1.1, h = .9, y = heightAt(x, z)) { const b = W.bk(x, z, 'wood'), c = Math.cos(a), s = Math.sin(a), n = Math.round(h / .17), fresh = ['#d9b98a', '#cfae7e', '#e2c79c'], old = ['#a8957a', '#97846a', '#b3a084'], C = (x * 7 | 0) % 3 ? fresh : old; for (let k = 0; k < n; k++) { b.tbox(C[k % 3], w, .11, L - (k * 7 % 3) * .12, x + ((k * 5) % 3 - 1) * .03 * c, y + .16 + k * .17, z - ((k * 5) % 3 - 1) * .03 * s, a, .5, 0, 0, 1); for (const e of [-.4, 0, .4]) W.bk(x, z, '~wood').tbox('#8a7355', w, .06, .07, x + s * L * e, y + .075 + k * .17, z + c * L * e, a, .6); } addPoly([[-w / 2, -L / 2], [w / 2, -L / 2], [w / 2, L / 2], [-w / 2, L / 2]].map(([u, v]) => [x + u * c + v * s, z - u * s + v * c]), y + h + .1); }
/** Barn or sawmill hall: boards on posts over a low footing. bays: some without boards on the long side that faces the road; h: eaves height. */
function barn(b, k) {
  const L = b.look, r = rng(b.s), F = faces(b.p, k, b.cx, b.cz), h = L.h || 3.2, E = b.y + h, base = b.lo - 1.6, foot = b.y + .45, wall = L.pl ? 'plaster' : 'wood', tone = L.col || pick(['#b8a890', '#a5957e', '#c4b49c'], r); b.top = E; let near = null, nd = 1e9; for (const n of W.nodes) { const d = (n.x - b.cx) ** 2 + (n.z - b.cz) ** 2; if (d < nd) { nd = d; near = n; } }
  const score = f => { const m = f.at(f.l / 2, 1, 0), dx = near.x - m[0], dz = near.z - m[2]; return (dx * f.nx + dz * f.nz) / (Math.hypot(dx, dz) || 1) + Math.min(f.l, 9) * .08 - Math.abs(heightAt(m[0], m[2]) - b.y) * .5; }, front = F.filter(f => f.l > 2.2).sort((a, c) => score(c) - score(a))[0] || F[0];
  for (const f of F) {
    f.wall('stone', base, foot, '#d8d2c4', 0, f.l, .03, .6); const isF = f === front, bay = 3.1, n = Math.max(1, Math.round(f.l / bay)), w = f.l / n, dk = isF ? n >> 1 : -1;
    for (let i = 0; i <= n; i++) f.box('wood', '#5f4c3a', .17, h, .17, Math.min(f.l - .08, Math.max(.08, i * w)), .03, b.y + h / 2, .5); f.box('wood', '#5f4c3a', f.l, .18, .16, f.l / 2, .03, E - .12, .5, 1);
    for (let i = 0; i < n; i++) { const s0 = i * w, s1 = s0 + w, open = L.bays && isF && i !== dk;
      if (open) { f.wall('flat', b.y - .05, E - .2, '#15110e', s0, s1, -.02); f.box('wood', pick(BOARD, r), w - .2, .16, .05, s0 + w / 2, .05, b.y + .95, .5, 1); if (r() < .7) { const c = f.at(s0 + w / 2, .02, 0); for (let q = 0; q < 5; q++) f.box('wood', pick(['#c9a878', '#b99868', '#a38a68'], r), w - .5, .1, .06, s0 + w / 2, .03, b.y + .2 + q * .14, .5, 1); } continue; }
      f.wall(wall, foot, E, tone, s0, s1); if (!L.pl) for (let u = s0 + .1; u < s1 - .05; u += .21) f.box('~wood', pick(BOARD, r), .19, E - foot - .1, .035, u + .08, .03, (foot + E) / 2, .5);
      if (i === dk) { const D = L.big ? Math.min(2.6, w - .4) : 1.05, H = L.big ? Math.min(2.6, h - .5) : 1.98; f.box('wood', '#6a543f', D, H, .07, (s0 + s1) / 2, .07, b.y + H / 2, .6); for (const e of [.25, .75]) f.box('~wood', '#4f3e2e', D - .06, .14, .04, (s0 + s1) / 2, .12, b.y + H * e, .6); f.box('~flat', '#2a2a2a', .05, .16, .05, (s0 + s1) / 2 + D * .36, .14, b.y + 1); const p = f.at((s0 + s1) / 2, 1, 0); b.door = { x: p[0], z: p[2], nx: f.nx, nz: f.nz, y: b.y }; }
      else if (r() < .35 && w > 1.8) { f.wall('glass', b.y + 1.3, b.y + 1.95, '#1a2024', (s0 + s1) / 2 - .4, (s0 + s1) / 2 + .4, .07); for (const [a, c, o, q] of [[.9, .07, 0, 1.28], [.9, .07, 0, 1.97], [.07, .7, -.42, 1.62], [.07, .7, .42, 1.62], [.04, .65, 0, 1.62]]) f.box('~wood', '#7a6450', a, c, .05, (s0 + s1) / 2 + o, .09, b.y + q, .6); } }
  }
  for (const q of b.r) k.roof(b.cx, b.cz, 'metal', wall, q, E, .45, L.pitch || .26, true, L.rc || GREY, tone);
  if (L.wood) W.later.push(() => { const f = front, m = Math.max(1, Math.round(f.l / 7)); for (let i = 0; i < m; i++) { const s = (i + .5) * f.l / m + (i === m >> 1 ? 2.6 : 0), p = f.at(s, 4.2 + r() * 2, 0); if (surfAt(p[0], p[2]) || [0, 1, 2, 3, 4].some(q => { const x = p[0] + [0, 2.5, -2.5, 0, 0][q], z = p[2] + [0, 0, 0, 2.5, -2.5][q]; return waterAt(x, z) > heightAt(x, z); }) || W.nodes.some(n => Math.hypot(n.x - p[0], n.z - p[2]) < 3)) continue; planks(p[0], p[2], f.an + Math.PI / 2 + (r() - .5) * .25, 3.4 + r() * 1.4, 1.1, .6 + r() * .6); } });
}
/** The roofed seating area in front of the refuge: heavy posts, crossed beams with climbers, a pale sheet roof, tables beneath. Nobody lives in it. */
function pavilion(b, k) { b.top = b.y; W.pavilion = b; }

const add = (x, z, o) => LOOKS.push({ at: [x, z], r: 5, k: 'shed', build: barn, ...o }), gone = (x, z) => LOOKS.push({ at: [x, z], r: 4, gone: 1 });
// below the village: workshops and farm sheds
add(63.6, 549, { h: 4.2, rc: GREY, big: 1, pl: 1, col: '#d8d2c2' }); add(53, 557, { h: 2.7, rc: PALE }); add(46, 560, { h: 2.5, rc: PALE }); add(83, 621, { h: 3.6, rc: GREY, big: 1, pl: 1, col: '#e4dfd2' }); add(82, 646, { h: 3, rc: '#b3b8b6' }); add(-28, 356, { h: 3, rc: RUST }); add(332, 350, { h: 2.7, rc: PALE }); add(127, 659, { h: 2.6, rc: PALE }); add(98, 491, { h: 2.4, rc: RUST });
// the sawmills
for (const [x, z, h] of [[89.5, 699, 4], [70, 703, 3.6], [72, 688, 3.4], [134, 744, 4.4], [177, 894, 4.2], [225, 852, 3.8], [171, 846, 3.4]]) add(x, z, { h, rc: RUST, bays: 1, wood: 1, big: 1 }); add(62, 685, { h: 3.2, rc: '#b9b1a6', bays: 1, wood: 1 }); add(128, 754, { h: 4, rc: PALE, bays: 1, wood: 1, big: 1 }); add(159, 799, { h: 3.6, rc: '#cfd2cd', bays: 1, wood: 1 }); add(168, 812, { h: 3.4, rc: '#b0aca2', bays: 1, wood: 1 }); add(104, 723, { h: 2.8, rc: '#b7aea2', wood: 1 }); add(145, 786, { h: 2.6, rc: '#d8d4ca', wood: 1 }); for (const [x, z] of [[121, 732], [155, 790], [91, 735], [106, 766]]) add(x, z, { h: 2.4, rc: RUST });
// meadows and farms further up the valley
add(308, 840, { h: 2.6, rc: '#c9c2b6' }); add(356, 1222, { h: 3, rc: PALE, big: 1 }); add(387, 1604, { h: 4.2, rc: GREY, big: 1, bays: 1 }); add(369, 1618, { h: 2.7, rc: PALE }); add(391, 1568, { h: 3.4, rc: GREY, big: 1 });
// round the refuge: timber huts, a tree and a camper van that the old map took for buildings
add(519, 2449, { h: 2.4, rc: '#aeb6b8' }); add(455, 2483, { h: 3, rc: '#a5a79f', big: 1 }); add(427, 2489, { h: 2.5, rc: '#b4bcbd' }); add(607, 2451, { h: 2.9, rc: GREY, big: 1 }); add(561, 2420, { h: 2.4, rc: CREAM }); add(563, 2413, { h: 2.2, rc: '#c9bfae' }); add(474, 2392, { h: 2.3, rc: '#b9ae9e' }); add(552, 2410, { h: 2.3, rc: '#b8988a' });
gone(544, 2436); gone(616, 2518); LOOKS.push({ at: [525.3, 2461.7], r: 3, k: 'open', own: 1, build: pavilion });
