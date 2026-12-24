// Inside Agia Paraskevi, after photographs: coffered ceiling with white crosses, low icon screen with lace curtains,
// oak stalls on a dais, icons hung from two red rails, brass candle stands and hanging oil lamps.
import { rng, pick, TAU } from './util.js';
import { ITEMS, BRASS, candle, potplant } from './decor.js';

const OAK = '#c08238', OAK2 = '#a86c2a', RED = '#7a1a26', CLOTH = '#f3efe6';
/** Room frame: the door is in the south wall, the altar to the east. */
export function chapelPlan(p, Room, front) {
  const b = p.box, m = new Room(p, b.x0, b.x1 - 2.2, b.z0, b.z1, 'main'), wide = m.d; front(p, m, 1.05, 2.02); p.saint = 7;
  m.st = { wall: '#f4f5f2', floor: 'flag', stone: '#b3a78e', ceil: 'plaster', ceilc: '#6a4220', skirt: 0, lamp: 0, win: '#b07a45', trim: '#b07a45', sill: '#d8d2c4', door: '#b07a45', mat2: 0 };
  m.set('lowtemplon', wide, .42, 2.3, 'e', m.cz, { want: 'back', loose: 0, force: 1 }); p.want.back[4] = 0; m.keep(m.rect('e', m.cz, 1.6, 1.4, .4));
  const win = [m.x1 - 2.6, m.x1 - 6.4]; for (const t of win) { m.holes.n.push({ t, w: .95, h: 1.05, y: 1.2, win: 1, s: .3 }); m.lay('pinkcurtain', t, m.z0, 0, { w: 1.25 }); }
  const run = (q, a, c, o = {}) => { const n = Math.floor((c - a) / .64); if (n > 0) m.set('oakstalls', n * .64, .6, 1.2, q, (a + c) / 2, { loose: 0, ...o }); };
  run('n', m.x0 + .3, m.x1 - .75, { want: 'bed', use: 'sit' }); run('s', p.dx + .95, m.x1 - .75); run('s', m.x0 + .1, p.dx - .7);
  const stand = { loose: 0, use: 'candle', m: .3 }; m.mid('candletree', .5, .5, 1.5, { x: m.x1 - 1.9, z: m.cz - 1.05, want: 'hearth', ...stand }); m.mid('candletree', .5, .5, 1.5, { x: m.x1 - 1.9, z: m.cz + .95, ...stand });
  m.mid('lectern', .6, .55, 1.4, { x: m.x1 - 1.75, z: m.cz + 1.75, m: .2 });
  const far = (q, t) => q === 'w' ? 1 - Math.abs(t - m.cz) * .1 : 0; m.put('proskynitari', .74, .6, 2.1, { walls: 'w', pref: far, want: 'table', loose: 0, clear: .7, use: 'kiss' }); const i = p.items[p.items.length - 1]; if (i.n === 'proskynitari') i.icon = 7;
  m.put('pangari', .8, .5, 1.05, { walls: 'w', want: 'chest', loose: 0, clear: .6, use: 'pangari' });
  for (const [q, a] of [['n', 0], ['s', Math.PI]]) m.lay('iconrails', m.cx, q === 'n' ? m.z0 : m.z1, a, { w: m.w, gaps: m.holes[q].map(h => [(h.t - m.cx) * (q === 'n' ? 1 : -1), h.w / 2 + .2, h.out]) });
  m.lay('coffers', m.cx, m.cz, 0, { w: m.w, d: m.d }); for (const u of [.3, .68]) { const x = m.x0 + m.w * u; m.lay('medallion', x, m.cz, 0, {}); m.lay('polyeleos', x, m.cz, 0, { w: .9, y0: 2.2 }); }
  m.lay('oillamps', m.x1 - .95, m.cz, -Math.PI / 2, { w: wide - .5 });
}

Object.assign(ITEMS, {
  coffers(K, i) {
    const { w, d } = i, H = i.room.H, n = Math.round(w / .42), k = Math.round(d / .42), a = w / n, b = d / k;
    for (let u = 0; u < n; u++) for (let v = 0; v < k; v++) K.art('coffer', a, b, -w / 2 + (u + .5) * a, H - .035, -d / 2 + v * b, { rx: Math.PI / 2, c: ['#ffffff', '#ece4dc', '#f8f0e4'][(u * 7 + v * 3) % 3] });
    for (let u = 0; u <= n; u++) K.box('_wood', OAK2, .045, .045, d, -w / 2 + u * a, H - .075, 0); for (let v = 0; v <= k; v++) K.box('_wood', OAK, w, .035, .04, 0, H - .07, -d / 2 + v * b);
    for (const s of [-1, 1]) { K.box('_wood', '#7a4420', w, .16, .06, 0, H - .18, s * (d / 2 - .03)); K.box('_wood', '#7a4420', .06, .16, d, s * (w / 2 - .03), H - .18, 0); }
  },
  medallion(K, i) { const H = i.room.H; K.lathe('wood', '#6a2418', [[0, 0], [.34, 0], [.4, .05], [.4, .1]], 0, H - .16, 0, { seg: 8, ry: TAU / 16 }); K.art('medallion', .62, .62, 0, H - .165, -.31, { rx: Math.PI / 2 }); },
  lowtemplon(K, i) {
    const { w } = i, z = .2, S = w / 5.55, bays = [['i', .5], ['n', .95], ['i', .75], ['r', 1.05], ['i', .75], ['i', .75], ['i', .8]], ic = [8, 1, 0, 2, 7]; let x = -w / 2, q = 0;
    K.quad('_flat', '#120d0a', [-w / 2, 0, .02], [w / 2, 0, .02], [w / 2, 2.05, .02], [-w / 2, 2.05, .02]);
    const post = u => { K.lathe('flat', RED, [[.055, 0], [.055, .1], [.042, .14], [.042, 1.95], [.055, 2.0]], u, 0, z + .06, { seg: 10 }); K.box('_flat', '#b9bcc0', .13, 2.0, .06, u, 0, z - .02); };
    /** One tied-back curtain: gathered at the top, pinched, then flaring. s is the side it is tied to. */
    const drape = (u, s, W) => { const L = [[1.92, W, 0], [1.45, W * .62, .1], [1.12, .07, .02], [.98, .1, .0], [.72, .2, .02]], n = 6; for (let r = 0; r < 4; r++) for (let k = 0; k < n; k++) { const P = (e, t) => [u + s * L[e][1] * t, L[e][0], z + .11 + Math.sin(t * 17) * .012], a = P(r + 1, k / n), b = P(r + 1, (k + 1) / n), c = P(r, (k + 1) / n), d = P(r, k / n), col = k % 2 ? CLOTH : '#dcd6ca'; s > 0 ? K.quad('_flat', col, a, b, c, d) : K.quad('_flat', col, b, a, d, c); } };
    for (const [t, W0] of bays) {
      const W = W0 * S, c = x + W / 2; post(x + .03);
      if (t === 'i') { K.box('wood', '#b8702c', W - .1, .82, .05, c, .1, z); K.box('_wood', OAK2, W - .24, .58, .02, c, .22, z + .03); K.box('wood', '#8a5a36', W, .07, .1, c, .92, z); K.art('icon' + ic[q++ % 5], W - .14, .88, c, 1.0, z + .01); drape(x + .06, 1, W * .5 - .05); drape(x + W - .06, -1, W * .5 - .05); }
      else { for (const s of [-1, 1]) { K.box('wood', OAK, .2, .05, .05, c + s * (W / 2 - .14), 1.78, z, 0, 0, s * .7); K.ball('wood', OAK, .05, c + s * (W / 2 - .1), 1.72, z); }
        if (t === 'r') { for (const s of [-1, 1]) { K.box('wood', '#8a4a24', W / 2 - .06, 1.05, .04, c + s * W / 4, .1, z, 0, 0, 0, 1); K.art('carve2', W / 2 - .12, .8, c + s * W / 4, .2, z + .025); } K.box('_plaster', '#d8d2c0', W + .3, .12, .5, c, 0, z + .2); drape(x + .06, 1, W * .4); drape(x + W - .06, -1, W * .4); } }
      x += W;
    }
    post(w / 2 - .03); for (let k = 0; k < 26; k++) { const a = -w / 2 + k * w / 26, b = a + w / 26, y = 1.78 + (k % 2) * .025; K.quad('_flat', k % 2 ? CLOTH : '#e2dccf', [a, y, z + .13], [b, y, z + .13], [b, 2.02, z + .11], [a, 2.02, z + .11]); }
    K.box('_flat', '#b4b7ba', w, .2, .3, 0, 2.0, z);
    const n = 60, Y = u => 2.36 + .07 * Math.sin(Math.abs(u) * 5.2 + 1.2) + (Math.abs(u) < .45 ? .07 * Math.cos(u * 3.5) : 0); for (let k = 0; k < n; k++) { const a = -w / 2 + k * w / n, b = a + w / n, Z = z + .24; K.quad('wood', OAK, [a, 2.18, Z], [b, 2.18, Z], [b, Y(b), Z], [a, Y(a), Z], [[a * .5, 0], [b * .5, 0], [b * .5, .12], [a * .5, .12]]); K.quad('_wood', '#8a5a28', [a, Y(a), Z], [b, Y(b), Z], [b, Y(b), Z - .06], [a, Y(a), Z - .06]); }
    for (const [c, t, h] of [[RED, .1, .5], ['#d8a743', .05, .46]]) { K.box('flat', c, t, h, .03, 0, 2.42, z + .2 + (t < .08 ? .02 : 0)); K.box('flat', c, h * .72, t, .03, 0, 2.42 + h * .56, z + .2 + (t < .08 ? .02 : 0)); }
    for (const s of [-1, 1]) { const u = (.03 + s * .85) * S, r = rng(s + 4); K.lathe('flat', '#f4f3ef', [[0, 0], [.09, 0], [.12, .2], [.1, .2]], u, 0, z + .42); for (let k = 0; k < 16; k++) { const a = r() * TAU, d = r() * .17; K.ball('flat', k % 3 ? '#f6f3ee' : '#4d7a42', .055, u + Math.sin(a) * d, .27 + r() * .18, z + .42 + Math.cos(a) * d * .8, { seg: 5 }); } }
  },
  oakstalls(K, i) {
    const n = Math.round(i.w / .64), q = i.w / n, d = i.d; K.box('wood', OAK2, i.w + .3, .13, d + .28, 0, 0, (d + .28) / 2); K.box('wood', '#6a3a18', i.w + .3, .06, .07, 0, 1.28, .035);
    for (let k = 0; k <= n; k++) { const x = -i.w / 2 + k * q; for (const z of [.06, d - .06]) K.box('wood', OAK, .06, z > .1 ? 1.0 : 1.12, .07, x, .13, z, 0, 0, 0, 1); K.box('wood', OAK, .08, .055, d + .02, x, 1.12, d / 2, 0, .05); K.lathe('wood', OAK2, [[0, -.04], [.055, -.04], [.055, .04], [0, .04]], x, 1.15, d + .02, { rz: Math.PI / 2, seg: 10 }); K.box('wood', OAK, .045, .06, d - .1, x, .7, d / 2); for (const z of [.2, .36]) K.lathe('wood', '#d09040', [[.018, 0], [.032, .08], [.016, .16], [.03, .26], [.018, .34]], x, .77, z, { seg: 6 }); }
    for (let k = 0; k < n; k++) { const x = -i.w / 2 + (k + .5) * q; K.box('wood', OAK, q - .06, .035, d - .2, x, .58, d / 2 - .06); for (const y of [.72, 1.05]) K.box('wood', OAK, q - .05, .07, .035, x, y, .06); for (const u of [-.16, 0, .16]) K.lathe('wood', '#d09040', [[.016, 0], [.03, .07], [.014, .13], [.028, .2], [.016, .26]], x + u, .79, .06, { seg: 6 }); }
  },
  candletree(K, i) {
    K.lathe('shiny', BRASS, [[0, .06], [.2, .06], [.13, .1], [.05, .16], [.03, .24], [.05, .3], [.028, .38], [.045, .5], [.026, .56], [.04, .7], [.026, .78], [.045, .92], [.03, 1.0], [.03, 1.5], [.05, 1.52], [0, 1.56]], 0, 0, 0, { seg: 14 }); for (let k = 0; k < 3; k++) { const a = k * 2.094 + .5; K.rod('shiny', BRASS, .035, [Math.sin(a) * .08, .12, Math.cos(a) * .08], [Math.sin(a) * .24, .03, Math.cos(a) * .24], .045, 6); }
    const r = rng(i.s * 99 | 0); for (const [y, R, n] of [[1.0, .27, 16], [1.22, .19, 11], [1.42, .12, 7]]) { K.lathe('shiny', BRASS, [[0, 0], [R, 0], [R + .01, .02], [R, .03], [0, .03]], 0, y, 0, { seg: 20 }); for (let k = 0; k < n; k++) { const a = k / n * TAU, x = Math.sin(a) * (R - .025), z = Math.cos(a) * (R - .025); K.lathe('shiny', BRASS, [[.012, 0], [.018, .045], [.016, .05]], x, y + .03, z, { seg: 6 }); if (r() < .22) candle(K, x, y + .06, z, .07 + r() * .1, .007); } } i.top = 1.05; K.lit(0, 1.3, 0);
  },
  lectern(K, i) {
    const n = 6; for (let k = 0; k < n; k++) { const a = k / n * TAU, x = Math.sin(a) * .2, z = Math.cos(a) * .2; K.box('wood', k % 2 ? OAK : '#d09a48', .235, .92, .03, x, .06, z, a, 0, 0, 1); K.box('_flat', '#2a160c', .05, .16, .034, x, .3, z, a); K.box('_flat', '#2a160c', .13, .05, .034, x, .37, z, a); K.box('_flat', '#2a160c', .07, .2, .034, x, .68, z, a); } K.box('wood', OAK2, .5, .06, .5, 0, 0, 0); K.box('wood', OAK2, .52, .05, .5, 0, .98, 0);
    for (const s of [-1, 1]) { K.box('wood', OAK, .5, .03, .4, 0, 1.16, s * .15, 0, s * .75); K.box('_flat', '#fbfaf4', .3, .008, .24, 0, 1.2, s * .17, 0, s * .75); } K.box('wood', '#d8a743', .03, .16, .03, 0, 1.34, 0); K.box('wood', '#d8a743', .1, .03, .03, 0, 1.42, 0);
  },
  oillamps(K, i) { const H = i.room.H; for (let k = 0; k < 7; k++) { const x = -i.w / 2 + k * i.w / 6, big = k % 3 === 0, y = big ? 1.98 : 2.04, s = big ? 1.35 : 1, r = .055 * s; for (const a of [0, 2.094, 4.189]) K.rod('_flat', '#8a6a2c', .003, [x + Math.sin(a) * r, y + .07, Math.cos(a) * r], [x, y + .36, 0], .003, 3); K.rod('_flat', '#8a6a2c', .003, [x, y + .36, 0], [x, H, 0], .003, 3); K.lathe('shiny', BRASS, [[0, -.09], [.012, -.07], [.02, -.05], [r, .02], [r * 1.1, .07], [r * .9, .07]], x, y, 0, { seg: 10 }); K.lathe('glow', k % 2 ? '#d8352c' : '#e8722c', [[r * .5, .06], [r * .7, .11], [r * .55, .15]], x, y, 0, { seg: 8 }); K.lathe('flick', '#ffc46a', [[0, .13], [.011, .15], [0, .2]], x, y, 0, { seg: 5 }); } },
  pinkcurtain(K, i) { const w = i.w, c = ['#c98d84', '#b87a72'], n = 14; for (let k = 0; k < n; k++) { const a = -w / 2 + k * w / n, b = a + w / n; K.quad('_flat', c[k % 2], [a, 1.98 - (k % 2) * .03, .09], [b, 1.98 - (k % 2) * .03, .09], [b, 2.36, .07], [a, 2.36, .07]); } for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const a = s * (w / 2 - k * .07), b = s * (w / 2 - (k + 1) * .07), e = [a, b].sort((p, q) => p - q); K.quad('_flat', c[k % 2], [e[0] * .99, 1.3, .06], [e[1] * .99, 1.3, .06], [e[1], 2.0, .07], [e[0], 2.0, .07]); } },
  iconrails(K, i) {
    const r = rng(i.a ? 26 : 7), hit = (x, h, low) => i.gaps.some(g => Math.abs(x - g[0]) < g[1] + h && (low || g[2] === 9)), rail = (y, low) => { let a = -i.w / 2; for (const g of [...i.gaps.filter(() => low).sort((p, q) => p[0] - q[0]), [i.w / 2, 0]]) { const e = g[0] - g[1]; if (e > a) K.box('_wood', '#7a3020', e - a, .055, .03, (a + e) / 2, y, .016); a = g[0] + g[1]; } }; rail(2.68, 0); rail(2.2, 1);
    for (let x = -i.w / 2 + .3; x < i.w / 2 - .25;) { const big = r() < .55, w = big ? .42 + r() * .1 : .27 + r() * .08, h = w * 1.28; if (!hit(x + w / 2, w / 2, 1) && x + w < i.w / 2 - .1) { K.box('_wood', pick(['#8a5a2c', '#5a3218', '#c9962e'], r), w, h, .03, x + w / 2, 2.2 - h, .05, 0, .07); K.art('icon' + (r() < .4 ? 7 : r() * 12 | 0), w - .06, h - .06, x + w / 2, 2.23 - h, .07, { rx: .07 }); } x += w + .1 + r() * .22; }
    for (let x = -i.w / 2 + .5; x < i.w / 2 - .4;) { const w = .2 + r() * .08, h = w * 1.28; K.box('_wood', pick(['#8a5a2c', '#5a3218', '#c9962e'], r), w, h, .03, x, 2.68 - h, .045, 0, .07); K.art('icon' + (r() * 12 | 0), w - .04, h - .04, x, 2.7 - h, .065, { rx: .07 }); x += .7 + r() * .6; }
  },
});
