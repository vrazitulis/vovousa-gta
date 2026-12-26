// The real Vovousa: terrain, river, roads, bridges, sky. Data baked by tools/bake.py.
import { T, pbr, HAZE, initEnv, updateEnv, post, winter } from './gfx.js';
import { THREE, clamp, lerp, smooth, MB, VMAT, pngBytes, fetchBuf, canvasTex, rng, hash2 } from './util.js';
export const W = { colliders: new Map(), decks: [], walls: [], circles: new Map(), uniforms: { uTime: { value: 0 }, uNight: { value: 0 } } };
export const B = { x0: -2048, z0: -1248, x1: 2048, z1: 2848 };
let H, N, C, waterY, flowX, flowZ, surf;
const WN = 1025, WC = 4;

export async function loadWorld(prog) {
  const sizes = { 'world.json': 218, 'height.png': 1107, 'far.png': 72, 'trees.png': 599, 'maskA.png': 2159, 'maskB.png': 340, 'sat.jpg': 233, 'satfar.jpg': 274 }, total = Object.values(sizes).reduce((a, b) => a + b) * 1000; let got = 0;
  const on = n => { got += n; prog(Math.min(1, got / total)); };
  const tex = async (f, srgb) => { const b = await fetchBuf('data/' + f, on), url = URL.createObjectURL(new Blob([b], { type: f.endsWith('jpg') ? 'image/jpeg' : 'image/png' })); const t = await new THREE.TextureLoader().loadAsync(url); URL.revokeObjectURL(url); t.flipY = false; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; else { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } t.needsUpdate = true; return t; };
  const [wj, hp, fp, tp, mA, mB, sat, satf] = await Promise.all([fetchBuf('data/world.json', on).then(b => JSON.parse(new TextDecoder().decode(b))), pngBytes('data/height.png', on), pngBytes('data/far.png', on), pngBytes('data/trees.png', on), tex('maskA.png'), tex('maskB.png'), tex('sat.jpg', 1), tex('satfar.jpg', 1)]);
  Object.assign(W, { j: wj, trees: tp, maskA: mA, maskB: mB, sat, satf, farP: fp }); N = wj.n; C = wj.c;
  H = new Float32Array(N * N); const q = new Int32Array(N * N), d = hp.d, M = N * N;
  for (let j = 0; j < N; j++) { let row = 0; for (let i = 0; i < N; i++) { const k = j * N + i, z = d[k] + d[k + M] * 256; row += z & 1 ? -(z + 1) / 2 : z / 2; q[k] = row + (j ? q[k - N] : 0); H[k] = wj.h0 + q[k] * wj.hq; } }
  // yards that the elevation model turns into slopes: [x0, z0, x1, z1, height, soft edge west, east, north, south]. St George, its east bank, the school yard, St Athanasios, the terrace by its tower, the green behind it
  W.pads = [[54, -110, 79.9, -88, 987.3, 3, 4, 5, 2], [80, -99, 83, -94, 988.5, 1, 4, 3, 1], [29, -91, 51, -86.6, 987.3, 1, 1, 1, 1], [-54, 66, -34, 82, 980.05, 4, 3, 3, 4], [-36, 58, -28, 79, 979.6, 3, .1, 3, 3], [-36, 73.6, -22.4, 82, 979.62, 3, 4, .6, 6], [-443, -889, -417, -861, 1055.75, 9, 9, 9, 9, 1]];
  W.graves = [[49.6, -115.3], [83.4, -115.3], [83.6, -126], [80.4, -138.4], [74, -142.6], [60, -142.8], [51.6, -137.6], [49.8, -128]]; // the graveyard behind St George (OpenStreetMap, seen as a clearing from above)
  W.glade = [[-451, -880], [-443, -890], [-428, -893], [-421, -886], [-417, -872], [-418, -862], [-425, -860], [-438, -862], [-451, -868]]; // the lawn round Agia Paraskevi, bare in the satellite picture
  for (const [x0, z0, x1, z1, y, bw, be, bn, bs] of W.pads) for (let j = Math.ceil((z0 - bn - B.z0) / C); B.z0 + j * C <= z1 + bs; j++) for (let i = Math.ceil((x0 - bw - B.x0) / C); B.x0 + i * C <= x1 + be; i++) { const x = B.x0 + i * C, z = B.z0 + j * C, d = Math.max((x0 - x) / bw, (x - x1) / be, (z0 - z) / bn, (z - z1) / bs, 0), k = 1 - d * d * (3 - 2 * d), q = j * N + i; if (d < 1) H[q] += (y - H[q]) * k; }
  if (W.past) for (const r of wj.roads) if (r.c === 'service' && r.p.some(p => Math.hypot(p[0] - 559.5, p[1] - 2469.4) < 2)) r.c = 'path'; // the drive of the refuge, which nobody had built yet
  for (const r of wj.roads) for (const p of r.p) if (p[0] > 56 && p[0] < 76 && Math.abs(p[1] + 88.5) < 1.2) p[1] = -94.2; // round the plane tree in the yard of St George
  for (const r of wj.roads) { const near = p => Math.hypot(p[0] + 432, p[1] + 879.6) < 4, i = r.p.findIndex(near); if (i > 0) r.p.splice(i, r.p.filter(near).length, [-430.6, -885.4], [-438, -883]); } // the footpath crosses the lawn of Agia Paraskevi, not its walls
  { const b = wj.buildings.find(b => Math.abs(b.p[0][0] - 70.94) < .02 && Math.abs(b.p[0][1] + 26.53) < .02); if (b) { b.p[3] = [77.37, -24.54]; b.p[4] = [69.94, -19.4]; b.r = [[72.13, -24.16, 2.65, 4.5, -2.1788]]; } for (const r of wj.roads) { const i = r.p.findIndex(p => p[0] === 78.2 && p[1] === -21.3); if (i > 0) r.p.splice(i, 1, [72.6, -15.6], [75.2, -19.4], [78.6, -23.6]); } } // the lane squeezes past the grey house, it does not run through it
  { const b = wj.bridges.find(b => b.k === 'foot'), L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), ux = (b.b[0] - b.a[0]) / L, uz = (b.b[1] - b.a[1]) / L; // La Puntica: the Asproréma has cut a proper bed under the arch
    for (let j = -14; j <= 14; j++) for (let i = -14; i <= 14; i++) { const q = Math.round((b.a[1] + uz * 17 - B.z0) / C + j) * N + Math.round((b.a[0] + ux * 17 - B.x0) / C + i), x = B.x0 + q % N * C - b.a[0], z = B.z0 + (q / N | 0) * C - b.a[1], s = x * ux + z * uz, t = Math.abs(x * uz - z * ux), k = clamp((6.2 - Math.abs(s - 17)) / 2.4, 0, 1) * clamp((24 - t) / 10, 0, 1); H[q] -= Math.max(0, H[q] - 978.7) * k; }
    b.b = [b.a[0] + ux * 38.5, b.a[1] + uz * 38.5]; b.yb = heightAt(...b.b) + .05; }
  W.H = H; stampWater(); { // the pebble bank that runs under the arch of the 1748 bridge, as the drone film shows it
    const L = [[5.2, 12.4, 1.2], [4.2, 6.9, 1.4], [-1.3, -1.2, 1.9], [-7.4, -6.3, 2.8], [-13.4, -12.3, 3.2], [-19.5, -18.4, 3], [-24, -23, 1.6]]; for (let j = Math.floor((-30 - B.z0) / C); B.z0 + j * C < 18; j++) for (let i = Math.floor((-32 - B.x0) / C); B.x0 + i * C < 12; i++) { const x = B.x0 + i * C, z = B.z0 + j * C, y = waterAt(x, z); if (y < 0) continue; let k = 0; for (let n = 0; n < L.length - 1; n++) { const [ax, az, aw] = L[n], [bx, bz, bw] = L[n + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); k = Math.max(k, clamp((aw + (bw - aw) * t + 1.6 - Math.hypot(x - ax - dx * t, z - az - dz * t)) / 1.6, 0, 1)); } const q = j * N + i; if (k > 0) H[q] = Math.max(H[q], H[q] + (y + .5 - H[q]) * k); } }
  levelRoads(); sinkUnderDecks(); bankSquare(); stampRoads(); buildGraph();
}
export function heightAt(x, z) {
  if (W.room && W.room.has(x, z)) return W.room.y; // the floor of the building the player is in (rooms.js)
  const u = clamp((x - B.x0) / C, 0, N - 1.001), v = clamp((z - B.z0) / C, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i;
  return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + N] * (1 - a) + H[k + N + 1] * a) * b;
}
export function normalAt(x, z, o = new THREE.Vector3(), e = 1.5) { if (W.room && W.room.has(x, z)) return o.set(0, 1, 0); return o.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize(); }
/** Ground including bridge decks reachable from height y. */
export function groundAt(x, z, y = 1e9) {
  if (W.room && W.room.has(x, z)) return W.room.ground(x, z, y);
  let g = heightAt(x, z);
  for (const d of W.decks) { const h = d.at(x, z); if (h !== null && h > g && y > h - 1.3) g = h; } return g;
}
export function waterAt(x, z) { if (W.room && W.room.has(x, z)) return -1e9; const i = Math.round((x - B.x0) / WC), j = Math.round((z - B.z0) / WC); return i < 0 || j < 0 || i >= WN || j >= WN ? -1e9 : waterY[j * WN + i]; }
export function flowAt(x, z) { const i = clamp(Math.round((x - B.x0) / WC), 0, WN - 1), j = clamp(Math.round((z - B.z0) / WC), 0, WN - 1), k = j * WN + i; return [flowX[k], flowZ[k]]; }
/** 0 grass 1 asphalt 2 cobble 3 dirt */
export function surfAt(x, z) { if (W.room && W.room.has(x, z)) return 1; const i = Math.round((x - B.x0) / C), j = Math.round((z - B.z0) / C); return i < 0 || j < 0 || i >= N || j >= N ? 0 : surf[j * N + i]; }
function stampWater() {
  waterY = new Float32Array(WN * WN).fill(-1e9); flowX = new Float32Array(WN * WN); flowZ = new Float32Array(WN * WN); const r = W.j.river, best = new Float32Array(WN * WN).fill(1e9);
  for (let k = 0; k < r.p.length - 1; k++) { const [x, z] = r.p[k], [x2, z2] = r.p[k + 1], l = Math.hypot(x2 - x, z2 - z) || 1, R = r.w[k] + 5;
    for (let j = Math.max(0, ((z - R - B.z0) / WC) | 0); j <= Math.min(WN - 1, (z + R - B.z0) / WC); j++) for (let i = Math.max(0, ((x - R - B.x0) / WC) | 0); i <= Math.min(WN - 1, (x + R - B.x0) / WC); i++) {
      const d = Math.hypot(B.x0 + i * WC - x, B.z0 + j * WC - z), q = j * WN + i; if (d < R && d < best[q]) { best[q] = d; waterY[q] = r.y[k]; flowX[q] = (x2 - x) / l; flowZ[q] = (z2 - z) / l; } } }
}
/** Marks an outline as paved, so no grass grows on it. */
W.pave = P => { const xs = P.map(p => p[0]), zs = P.map(p => p[1]); for (let j = Math.floor((Math.min(...zs) - B.z0) / C); j <= Math.ceil((Math.max(...zs) - B.z0) / C); j++) for (let i = Math.floor((Math.min(...xs) - B.x0) / C); i <= Math.ceil((Math.max(...xs) - B.x0) / C); i++) { const x = B.x0 + i * C, z = B.z0 + j * C; if ([[0, 0], [.9, 0], [-.9, 0], [0, .9], [0, -.9]].some(([a, b]) => inPoly(P, x + a, z + b))) surf[j * N + i] = surf[j * N + i] || 2; } };
export const HW = { secondary: 3.3, unclassified: 2.4, residential: 1.9, service: 1.7, track: 1.7, path: .7, footway: .7, steps: .8, pedestrian: 1.5 };
/** The ground stays a hand's breadth below a road bridge, so that it never shows through the asphalt. */
/** How far the road's middle lies beside the straight line a-b of a road bridge, s metres along it: the deck bends with the road. */
function bend(b) {
  if (b.bend) return b.bend; const [ax, az] = b.a, L = Math.hypot(b.b[0] - ax, b.b[1] - az), ux = (b.b[0] - ax) / L, uz = (b.b[1] - az) / L, n = 24, O = new Array(n + 1).fill(null);
  for (const r of W.j.roads) if (HW[r.c] > 1.6) for (let i = 1; i < r.p.length; i++) { const P = [r.p[i - 1], r.p[i]].map(p => [(p[0] - ax) * ux + (p[1] - az) * uz, (p[0] - ax) * uz - (p[1] - az) * ux]).sort((p, q) => p[0] - q[0]), d = P[1][0] - P[0][0]; if (d < .3 * Math.abs(P[1][1] - P[0][1])) continue; for (let k = 0; k <= n; k++) { const q = k / n * L; if (q < P[0][0] || q > P[1][0]) continue; const t = lerp(P[0][1], P[1][1], (q - P[0][0]) / d); if (Math.abs(t) < 3 && (O[k] === null || Math.abs(t) < Math.abs(O[k]))) O[k] = t; } }
  let l = 0; for (let k = 0; k <= n; k++) l = O[k] = O[k] ?? l; const A = O.map((o, k) => (O[Math.max(0, k - 1)] + 2 * o + O[Math.min(n, k + 1)]) / 4); return b.bend = q => { const f = clamp(q / L, 0, 1) * n, i = Math.min(n - 1, f | 0); return lerp(A[i], A[i + 1], f - i); };
}
function sinkUnderDecks() { for (const b of W.j.bridges) { if (b.k !== 'road') continue; const [ax, az] = b.a, L = Math.hypot(b.b[0] - ax, b.b[1] - az), ux = (b.b[0] - ax) / L, uz = (b.b[1] - az) / L, hw = L > 40 ? 4 : 2.5; for (let s = 0; s <= L; s += 1) for (let t = -hw - 4; t <= hw + 4; t += 1) { const i = Math.round((ax + ux * s + uz * t - B.x0) / C), j = Math.round((az + uz * s - ux * t - B.z0) / C), x = B.x0 + i * C - ax, z = B.z0 + j * C - az, q = x * ux + z * uz; if (q < 1.6 || q > L - 1.6 || Math.abs(x * uz - z * ux - bend(b)(q)) > hw + .9) continue; H[j * N + i] = Math.min(H[j * N + i], lerp(b.ya, b.yb, q / L) - .22); } } }
/** Beds every road into the hillside: level from edge to edge, smooth lengthways, and a metre clear of the river. Bridges and the paved square keep their heights. */
function levelRoads() {
  const fix = new Uint8Array(N * N), K = (x, z) => Math.round((z - B.z0) / C) * N + Math.round((x - B.x0) / C), near = W.j.bridges.map(b => [b, Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1])]), pads = W.pads.map(p => [p[0] - 1, p[1] - 1, p[2] + 1, p[3] + 1]);
  const kept = (x, z) => { if (inPoly(W.j.plaza, x, z) || inPoly(W.j.low, x, z) || W.j.lane && inPoly(W.j.lane, x, z)) return 2; for (const [b, L] of near) { const ux = (b.b[0] - b.a[0]) / L, uz = (b.b[1] - b.a[1]) / L, s = (x - b.a[0]) * ux + (z - b.a[1]) * uz, t = Math.abs((x - b.a[0]) * uz - (z - b.a[1]) * ux); if (s > -3 && s < L + 3 && t < 7) return 1; } return 0; };
  for (const cl of [['secondary'], ['unclassified'], ['residential', 'pedestrian', 'service'], ['track']]) { const bed = new Map();
    for (const r of W.j.roads) { if (!cl.includes(r.c)) continue; const hw = HW[r.c], Q = [];
      for (let k = 0; k < r.p.length - 1; k++) { const [x, z] = r.p[k], [x2, z2] = r.p[k + 1], n = Math.max(1, Math.ceil(Math.hypot(x2 - x, z2 - z) / 2)); for (let s = k ? 1 : 0; s <= n; s++) Q.push([lerp(x, x2, s / n), lerp(z, z2, s / n)]); }
      const n = Q.length, y = Q.map(([x, z]) => heightAt(x, z)), a = Q.map(([x, z]) => kept(x, z) || fix[K(x, z)]);
      for (let i = 0; i < n; i++) if (!a[i]) { const [x, z] = Q[i], [x0, z0] = Q[Math.max(0, i - 1)], [x1, z1] = Q[Math.min(n - 1, i + 1)], l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = (z1 - z0) / l * hw, nz = -(x1 - x0) / l * hw, w = Math.max(waterAt(x, z), waterAt(x + nx, z + nz), waterAt(x - nx, z - nz)), c = r.c === 'track' ? 0 : .5; y[i] = Math.max(lerp(y[i], (heightAt(x + nx, z + nz) + heightAt(x - nx, z - nz)) / 2, c * .5), w > y[i] - 3 ? w + 1 : -1e9); }
      for (let q = 0; q < 26; q++) { let p = y[0]; for (let i = 1; i < n - 1; i++) { const o = y[i]; if (!a[i]) y[i] = o * .4 + (p + y[i + 1]) * .3; p = o; } }
      for (let i = 0; i < n; i++) { const [x, z] = Q[i], q0 = Math.max(0, i - 1), q1 = Math.min(n - 1, i + 1), tl = Math.hypot(Q[q1][0] - Q[q0][0], Q[q1][1] - Q[q0][1]) || 1, tx = (Q[q1][0] - Q[q0][0]) / tl, tz = (Q[q1][1] - Q[q0][1]) / tl, sl = (y[q1] - y[q0]) / tl, R = hw + 4.6, i0 = Math.ceil((x - R - B.x0) / C), i1 = (x + R - B.x0) / C, j0 = Math.ceil((z - R - B.z0) / C), j1 = (z + R - B.z0) / C; for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let e = Math.max(0, i0); e <= Math.min(N - 1, i1); e++) { const d = Math.hypot(B.x0 + e * C - x, B.z0 + j * C - z); if (d > R) continue; const q = j * N + e, o = bed.get(q); if (!o || d < o[0]) bed.set(q, [d, y[i] + clamp((B.x0 + e * C - x) * tx + (B.z0 + j * C - z) * tz, -1.5, 1.5) * sl, hw]); } }
    }
    for (const [q, [d, y, hw]] of bed) { if (fix[q]) continue; const x = B.x0 + q % N * C, z = B.z0 + (q / N | 0) * C; if (kept(x, z) || pads.some(p => x > p[0] && x < p[2] && z > p[1] && z < p[3])) continue; const k = 1 - clamp((d - hw - 1.3) / 3.3, 0, 1), f = k * k * (3 - 2 * k); H[q] += (y - H[q]) * f; }
    for (const [q, [d, , hw]] of bed) if (d <= hw + 1.3) fix[q] = 1;
  }
}
/** The bank between the road and the paving of the square: an even slope that meets the slab in a straight line, instead of whatever the 2 m grid makes of a step. */
function bankSquare() {
  const P = W.j.plaza, [a, b, c] = W.j.plazaP, up = (x, z) => a * x + b * z + c, H0 = H.slice(), i4 = P.findIndex(p => p[0] === 42.27), E = i4 < 0 ? [] : [0, 1, 2, 3].map(k => [P[(i4 + k) % P.length], P[(i4 + k + 1) % P.length]]);
  const old = (x, z) => { const u = (x - B.x0) / C, v = (z - B.z0) / C, i = u | 0, j = v | 0, k = j * N + i, p = u - i, q = v - j; return (H0[k] * (1 - p) + H0[k + 1] * p) * (1 - q) + (H0[k + N] * (1 - p) + H0[k + N + 1] * p) * q; };
  /** Where the bank starts at this point of the edge: [metres inside the outline, slope], or null where the ground falls away. */
  const foot = W.squareBank = (A, B, s) => { const l = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / l, uz = (B[1] - A[1]) / l, nx = -uz, nz = ux; let h = 0; for (let k = -2; k <= 2; k++) { const t = clamp(s + k, 0, l), x = A[0] + ux * t + nx * 2.9, z = A[1] + uz * t + nz * 2.9; h += (old(x, z) - up(x, z)) / 5; } if (h < -.4) return null; const d = clamp((h - .35) * 1.3, 0, 1.3); return [d, clamp(h / (2.6 + d * .3), .06, .62)]; };
  for (let j = Math.floor((-18 - B.z0) / C); B.z0 + j * C < 32; j++) for (let i = Math.floor((16 - B.x0) / C); B.x0 + i * C < 68; i++) { const x = B.x0 + i * C, z = B.z0 + j * C; let bd = 9, e = null, s = 0, l = 0;
    for (const [A, Z] of E) { const L = Math.hypot(Z[0] - A[0], Z[1] - A[1]), t = clamp(((x - A[0]) * (Z[0] - A[0]) + (z - A[1]) * (Z[1] - A[1])) / L, 0, L), d = Math.hypot(x - A[0] - (Z[0] - A[0]) * t / L, z - A[1] - (Z[1] - A[1]) * t / L); if (d < bd) { bd = d; e = [A, Z]; s = t; l = L; } }
    if (!e) continue; const ins = inPoly(P, x, z), f = foot(e[0], e[1], s); if (!f || !ins && (s === 0 && e === E[0] || s === l && e === E[3])) continue; const t = (ins ? -bd : bd) + f[0]; if (Math.abs(t) > 2.9) continue; const y = up(x, z) - .01 + f[1] * t, q = j * N + i; H[q] = t > 2 ? Math.min(H[q], y) : y; }
}
function stampRoads() {
  surf = new Uint8Array(N * N); const T = c => W.past && c !== 'residential' && c !== 'pedestrian' ? 3 : c === 'secondary' || c === 'unclassified' ? 1 : c === 'residential' || c === 'service' || c === 'pedestrian' ? 2 : 3;
  for (const r of W.j.roads) { const t = T(r.c), hw = HW[r.c] + .6; for (let k = 0; k < r.p.length - 1; k++) { const [x, z] = r.p[k], [x2, z2] = r.p[k + 1], n = Math.ceil(Math.hypot(x2 - x, z2 - z) / 1.5) + 1;
    for (let s = 0; s <= n; s++) { const px = lerp(x, x2, s / n), pz = lerp(z, z2, s / n), R = Math.ceil(hw / C); const ci = Math.round((px - B.x0) / C), cj = Math.round((pz - B.z0) / C);
      for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) if (i >= 0 && j >= 0 && i < N && j < N && Math.hypot(B.x0 + i * C - px, B.z0 + j * C - pz) <= hw) { const q = j * N + i; if (!surf[q] || t < surf[q]) surf[q] = t; } } } }
  const P = W.j.plaza; for (let x = 18; x < 64; x += 2) for (let z = -14; z < 28; z += 2) if (inPoly(P, x, z)) surf[Math.round((z - B.z0) / C) * N + Math.round((x - B.x0) / C)] = 2;
}
export function inPoly(P, x, z) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }

// ---------- road graph: GPS, traffic, pedestrians, police ----------
function buildGraph() {
  const nodes = [], map = new Map(), add = (x, z) => { const k = Math.round(x * 2) + ',' + Math.round(z * 2); let i = map.get(k); if (i === undefined) { i = nodes.length; nodes.push({ x, z, e: [] }); map.set(k, i); } return i; };
  const link = (a, b, c, m) => { if (a === b) return; const l = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z); nodes[a].e.push({ to: b, l, c, w: l * m }); nodes[b].e.push({ to: a, l, c, w: l * m }); };
  const cost = { secondary: 1, unclassified: 1.2, residential: 1.4, service: 1.7, track: 2, path: 5, footway: 5, steps: 9, pedestrian: 2 };
  for (const r of W.j.roads) { let p = null; for (let k = 0; k < r.p.length; k++) { const [x, z] = r.p[k]; if (p !== null) { const a = nodes[p], L = Math.hypot(x - a.x, z - a.z), n = Math.ceil(L / 25); let q = p; for (let s = 1; s < n; s++) { const m = add(lerp(a.x, x, s / n), lerp(a.z, z, s / n)); link(q, m, r.c, cost[r.c] || 2); q = m; } const e = add(x, z); link(q, e, r.c, cost[r.c] || 2); p = e; } else p = add(x, z); } }
  // stitch dangling ends to nearby roads
  nodes.forEach((n, i) => { if (n.e.length !== 1) return; let b = -1, bd = 7; nodes.forEach((m, j) => { if (j === i || n.e[0].to === j) return; const d = Math.hypot(m.x - n.x, m.z - n.z); if (d < bd) { bd = d; b = j; } }); if (b >= 0) link(i, b, 'residential', 2); });
  W.nodes = nodes;
}
export function nearestNode(x, z, f) { let b = 0, bd = 1e9; W.nodes.forEach((n, i) => { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd && (!f || f(n))) { bd = d; b = i; } }); return b; }
/** Nearest road that is also on your level: ten metres up a slope are further than ten metres along the river. */
function levelNode(x, z, f) { const y = heightAt(x, z); let b = 0, bd = 1e9; W.nodes.forEach((n, i) => { const h = Math.hypot(n.x - x, n.z - z); if (h >= bd || f && !f(n)) return; const d = h + Math.max(0, Math.abs(heightAt(n.x, n.z) - y) - 1.5) * 3; if (d < bd) { bd = d; b = i; } }); return b; }
const SQ = { x: 0, z: 0 }, open = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az), y = groundAt(ax, az); for (let k = 1.5; k < L - .5; k += 1) { const x = SQ.x = ax + (bx - ax) * k / L, z = SQ.z = az + (bz - az) * k / L; collide(SQ, .7, Math.max(y, groundAt(x, z)) + .3); if (SQ.x !== x || SQ.z !== z) return false; } return true; };
/** The road nearest to you that you can get to without going through a house. */
function startNode(x, z, ok) { const no = [], f = n => (!ok || ok(n)) && !no.includes(n), a = levelNode(x, z, f); let i = a; const R = Math.hypot(W.nodes[a].x - x, W.nodes[a].z - z) + 14; if (R < 24) return a; /* on the road already: a railing is no house */ for (let k = 0; k < 7; k++) { const n = W.nodes[i]; if (Math.hypot(n.x - x, n.z - z) > R) break; if (open(x, z, n.x, n.z)) return i; no.push(n); i = levelNode(x, z, f); } return a; }
export function route(ax, az, bx, bz, drive = true) {
  const n = W.nodes, ok = drive ? m => m.e.some(e => e.c !== 'path' && e.c !== 'footway' && e.c !== 'steps') : null, s = startNode(ax, az, ok), t = nearestNode(bx, bz, ok), D = new Float64Array(n.length).fill(1e9), P = new Int32Array(n.length).fill(-1), hp = [[0, s]]; D[s] = 0;
  while (hp.length) { const [d, i] = hp[0], l = hp.pop(); if (hp.length) { let k = 0; hp[0] = l; for (;;) { let c = 2 * k + 1; if (c >= hp.length) break; if (c + 1 < hp.length && hp[c + 1][0] < hp[c][0]) c++; if (hp[c][0] >= hp[k][0]) break; [hp[c], hp[k]] = [hp[k], hp[c]]; k = c; } }
    if (d > D[i]) continue; if (i === t) break;
    for (const e of n[i].e) { if (drive && (e.c === 'path' || e.c === 'footway' || e.c === 'steps')) continue; const nd = d + e.w + (drive && e.dw || 0); if (nd < D[e.to]) { D[e.to] = nd; P[e.to] = i; hp.push([nd, e.to]); let k = hp.length - 1; while (k) { const p = (k - 1) >> 1; if (hp[p][0] <= hp[k][0]) break; [hp[p], hp[k]] = [hp[k], hp[p]]; k = p; } } } }
  if (D[t] > 1e8) return [[ax, az], [bx, bz]]; const o = []; for (let i = t; i >= 0; i = P[i]) o.push([n[i].x, n[i].z]); return o.reverse();
}
/** Lanes where a pickup would scrape along a house: the driving route takes them only when there is no other way. */
export function tightLanes() { const q = { x: 0, z: 0 }, S = 17; W.tight = []; W.nodes.forEach((n, a) => { for (const e of n.e) { if (e.c !== 'residential' || e.to < a) continue; const m = W.nodes[e.to], L = Math.hypot(m.x - n.x, m.z - n.z) || 1, ux = (m.x - n.x) / L, uz = (m.z - n.z) / L; let ok = new Uint8Array(S).fill(1);
    for (let k = 0; k <= L; k += .6) { const x = n.x + ux * k, z = n.z + uz * k, y = groundAt(x, z) + .3, nx = new Uint8Array(S); let any = 0; q.x = x; q.z = z; collide(q, 2.4, y); if (q.x === x && q.z === z) { ok.fill(1); continue; } for (let i = 0; i < S; i++) { if (!(ok[i] || ok[i - 1] || ok[i + 1])) continue; const o = (i - 8) * .15, px = q.x = x - uz * o, pz = q.z = z + ux * o; collide(q, 1.15, y); if (Math.hypot(q.x - px, q.z - pz) < .02) any = nx[i] = 1; } if (!any) { e.dw = 600; for (const b of m.e) if (b.to === a) b.dw = 600; W.tight.push([x, z]); break; } ok = nx; } } });
  // n.fit: a pickup gets here from the main road without squeezing through
  const Q = [nearestNode(W.main[0][0], W.main[0][1])]; W.nodes[Q[0]].fit = 1; while (Q.length) for (const e of W.nodes[Q.pop()].e) if (!e.dw && e.c !== 'path' && e.c !== 'footway' && e.c !== 'steps' && !W.nodes[e.to].fit) { W.nodes[e.to].fit = 1; Q.push(e.to); } }
export function mainRoad() { const s = W.j.roads.filter(r => r.c === 'secondary' && r.n).flatMap(r => [r.p[0], r.p[r.p.length - 1]]), a = s.reduce((p, c) => c[1] > p[1] ? c : p), b = s.filter(p => Math.abs(p[0]) < 120).reduce((p, c) => c[1] < p[1] ? c : p); return route(a[0], a[1], b[0], b[1]); }

// ---------- collision ----------
const key = (i, j) => i * 4096 + j, CELL = 16;
export function addPoly(P, top) { const c = { P, top }; let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (const [x, z] of P) { a = Math.min(a, x); b = Math.max(b, x); d = Math.min(d, z); e = Math.max(e, z); }
  for (let i = Math.floor((a - 2 - B.x0) / CELL); i <= Math.floor((b + 2 - B.x0) / CELL); i++) for (let j = Math.floor((d - 2 - B.z0) / CELL); j <= Math.floor((e + 2 - B.z0) / CELL); j++) { const k = key(i, j); (W.colliders.get(k) || W.colliders.set(k, []).get(k)).push(c); } return c; }
export function addCircle(x, z, r, top = 1e9) { const c = { x, z, r, top }, k = key(Math.floor((x - B.x0) / CELL), Math.floor((z - B.z0) / CELL)); (W.circles.get(k) || W.circles.set(k, []).get(k)).push(c); return c; }
const hitN = { x: 0, z: 0, hit: false };
/** Pushes a circle out of buildings, trees, props and railings. Mutates p; returns contact normal info. */
export function collide(p, r, y = p.y) {
  if (W.room && W.room.has(p.x, p.z)) return W.room.collide(p, r, y);
  hitN.hit = false; const ci = Math.floor((p.x - B.x0) / CELL), cj = Math.floor((p.z - B.z0) / CELL);
  for (const c of W.colliders.get(key(ci, cj)) || []) { if (y > c.top) continue; const P = c.P; let bd = 1e9, bx = 0, bz = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ax = P[j][0], az = P[j][1], dx = P[i][0] - ax, dz = P[i][1] - az, t = clamp(((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(p.x - qx, p.z - qz); if (d < bd) { bd = d; bx = qx; bz = qz; } }
    const ins = inPoly(P, p.x, p.z); if (ins || bd < r) { let nx = p.x - bx, nz = p.z - bz; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if (ins) { nx = -nx; nz = -nz; } p.x = bx + nx * r; p.z = bz + nz * r; hitN.x = nx; hitN.z = nz; hitN.hit = true; } }
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const c of W.circles.get(key(i, j)) || []) { if (y > c.top) continue; const dx = p.x - c.x || 1e-3 /* dead centre: any way out will do */, dz = p.z - c.z, d = Math.hypot(dx, dz), m = r + c.r; if (d < m) { const l = d || 1; p.x = c.x + dx / l * m; p.z = c.z + dz / l * m; hitN.x = dx / l; hitN.z = dz / l; hitN.hit = true; } }
  for (const w of W.walls) { if (y < w.y0 || y > w.y1) continue; const dx = w.bx - w.ax, dz = w.bz - w.az, t = clamp(((p.x - w.ax) * dx + (p.z - w.az) * dz) / (dx * dx + dz * dz), 0, 1), nx = p.x - w.ax - dx * t, nz = p.z - w.az - dz * t, d = Math.hypot(nx, nz), m = r + .12; if (d < m && d > 1e-4) { p.x += nx / d * (m - d); p.z += nz / d * (m - d); hitN.x = nx / d; hitN.z = nz / d; hitN.hit = true; } }
  return hitN;
}
/** Nearest clear, fairly level spot. */
/** Can one walk straight from a to b? No walls, water or steep steps on the way. */
export function walkable(a, b, skip = 1.2) { const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(L / .3); let py = null; for (let i = Math.ceil(skip / .3); i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n, y = heightAt(x, z), q = { x, z, y }; collide(q, .4, y); if (Math.hypot(q.x - x, q.z - z) > .02 || waterAt(x, z) > y - .1 || py !== null && Math.abs(y - py) > .3) return false; py = y; } return true; }
/** A free place r metres from c, near the bearing a0, that can be reached from `from` in a straight line; the first free one if there is none. taken: places to keep 3 m away from. */
export function openSpot(c, r, a0, from = c, taken = []) { let far = null; for (let k = 0; k < 48; k++) { const a = a0 + (k % 24 + 1 >> 1) * (k % 2 ? .26 : -.26), R = k < 24 ? r : r * .7, p = free(c.x + Math.cos(a) * R, c.z + Math.sin(a) * R, .7); if (taken.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 3)) continue; far = far || p; if (walkable(from, p)) return p; } return far; }
export function free(x, z, r = 1, away = 0) { for (let k = 0; k < 400; k++) { const a = k * 2.4, d = away + Math.sqrt(k) * .8, p = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d }; const y = heightAt(p.x, p.z), q = { ...p, y }; collide(q, r, y); if (Math.hypot(q.x - p.x, q.z - p.z) < .01 && waterAt(p.x, p.z) < y - .3 && normalAt(p.x, p.z).y > .85) return p; } return { x, z }; }

// ---------- terrain rendering ----------
export function noiseTex() {
  const S = 256, layer = (f, sd) => { const r = rng(sd), g = Float32Array.from({ length: f * f }, r); return (x, y) => { const u = x / S * f, v = y / S * f, i = u | 0, j = v | 0, a = smooth(0, 1, u - i), b = smooth(0, 1, v - j), G = (p, q) => g[(q % f) * f + p % f]; return lerp(lerp(G(i, j), G(i + 1, j), a), lerp(G(i, j + 1), G(i + 1, j + 1), a), b); }; };
  const L = [4, 8, 16, 32, 64, 128].map((f, i) => layer(f, i + 3)), M = [8, 16, 32, 64].map((f, i) => layer(f, i + 30)), d = new Uint8Array(S * S * 4), r = rng(5);
  const V = []; const cs = 16; for (let j = 0; j < cs; j++) for (let i = 0; i < cs; i++) V.push([(i + .5 + (r() - .5) * .75) * S / cs, (j + .5 + (r() - .5) * .75) * S / cs, r()]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = (y * S + x) * 4; let n = 0, a = .5; for (const l of L) { n += l(x, y) * a; a *= .55; } let m = 0; a = .55; for (const l of M) { m += l(x, y) * a; a *= .5; }
    let d1 = 1e9, d2 = 1e9, id = 0; const ci = (x / S * cs) | 0, cj = (y / S * cs) | 0; for (let q = cj - 1; q <= cj + 1; q++) for (let p = ci - 1; p <= ci + 1; p++) { const v = V[((q + cs) % cs) * cs + (p + cs) % cs], vx = v[0] + (p < 0 ? -S : p >= cs ? S : 0), vy = v[1] + (q < 0 ? -S : q >= cs ? S : 0), D = Math.hypot(x - vx, y - vy); if (D < d1) { d2 = d1; d1 = D; id = v[2]; } else if (D < d2) d2 = D; }
    d[k] = clamp(n * 1.02, 0, 1) * 255; d[k + 1] = clamp(m, 0, 1) * 255; d[k + 2] = clamp((d2 - d1) / 7, 0, 1) * 255; d[k + 3] = id * 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
// Ground layers in tex/ground.webp: 0 meadow 1 dry grass 2 pine litter 3 rock 4 river cobbles 5 track 6 flagstones 7 asphalt
function terrainMat() {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: .35 }); m.defines.HQ = 1; if (W.past) m.defines.PAST = 1;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { mA: { value: W.maskA }, mB: { value: W.maskB }, sat: { value: W.sat }, nz: { value: W.noise }, gA: { value: T.ground }, gN: { value: T.groundN }, uTime: W.uniforms.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vN2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vN2=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      varying vec3 vW;varying vec3 vN2;uniform sampler2D mA,mB,sat,nz;uniform mediump sampler2DArray gA,gN;uniform float uTime;
      vec3 tN;float tR,tH;vec2 dX,dY;float cD;
      void lay(inout vec4 acc,inout vec3 na,inout float ra,float w,float l,float sc,float rough,vec3 tint){ if(w<.012)return; vec2 u=vW.xz*sc; vec4 a=textureGrad(gA,vec3(u,l),dX*sc,dY*sc),n=textureGrad(gN,vec3(u,l),dX*sc,dY*sc);
        #ifdef HQ
        float f=smoothstep(6.,45.,cD)*.75; vec2 u2=mat2(.86,.5,-.5,.86)*vW.xz*sc*.19+.37; a.rgb=mix(a.rgb,textureGrad(gA,vec3(u2,l),dX*sc*.19,dY*sc*.19).rgb,f);
        #endif
        a.rgb*=tint*mix(1.,.62+.76*n.b,.8); float h=w*(.25+n.b); acc.rgb+=a.rgb*h; acc.a+=h; na+=vec3(n.x*2.-1.,0.,-(n.y*2.-1.))*h; ra+=rough*h; }
      vec4 wA;vec3 wN;float wR;`).replace('#include <map_fragment>', /* glsl */`
      cD=distance(cameraPosition,vW); dX=dFdx(vW.xz); dY=dFdy(vW.xz);
      vec2 q=vW.xz-vec2(${B.x0}.,${B.z0}.); vec2 uv=(q*.5+.5)/2048.; vec3 A=texture2D(mA,uv).rgb,Bm=texture2D(mB,uv).rgb; bool inB=all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(4096.)));
      vec4 n0=texture2D(nz,vW.xz*.0045),n1=texture2D(nz,vW.xz*.043),n2=texture2D(nz,mat2(.8,.6,-.6,.8)*vW.xz*.31); float slope=1.-vN2.y;
      float da=(128./255.-A.r)*21.25,dc=(128./255.-A.g)*21.25,dd=(128./255.-Bm.g)*21.25,dw=(128./255.-Bm.r)*31.9,forest=A.b;
      ${W.j.bridges.filter(b => b.k === 'road').map(b => { const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), f = v => v.toFixed(3); return `{vec2 bv=vW.xz-vec2(${f(b.a[0])},${f(b.a[1])}),bu=vec2(${f((b.b[0] - b.a[0]) / L)},${f((b.b[1] - b.a[1]) / L)});float bs=dot(bv,bu),bt=abs(bv.x*bu.y-bv.y*bu.x);if(bs>0.&&bs<${f(L)}&&bt<9.){float un=smoothstep(.35,.8,mix(${f(b.ya)},${f(b.yb)},bs/${f(L)})-vW.y)*smoothstep(9.,7.,bt);da+=un*9.;dd+=un*9.;}}`; }).join('\n      ')} // no asphalt on the banks below a bridge deck
      vec3 S=texture2D(sat,q/4096.).rgb; float lum=dot(S,vec3(.3,.6,.1)); float w=n1.r*.9-.45+(n2.g-.5)*.5;
      float dry=smoothstep(.36,.62,lum*1.4+n0.r*.5+n1.g*.25-.12), fw=smoothstep(.34,.72,forest+n1.r*.30-.15+(n2.g-.5)*.2);
      float rk=smoothstep(.36,.5,slope+n1.g*.16-.08+(n2.r-.5)*.06), gr=1.-smoothstep(.6,6.,dw+n1.r*5.-2.5+(n2.r-.5)*2.);
      float td=(1.-smoothstep(-.35,.45,dd+w*1.1)), mid=smoothstep(.55,.2,abs(dd+1.7))*step(dd,-.9)*.8, cb=1.-smoothstep(-.1,.14,dc+w*.35), as=1.-smoothstep(-.04,.05,da+w*.16), edge=1.-smoothstep(.0,.9,da+w*.8);
      #ifdef PAST
      td=max(td,as); as=0.; cb*=1.-smoothstep(380.,400.,vW.z);
      #endif
      td*=1.-mid*smoothstep(.35,.6,n1.g+n2.r*.3); float r=1.; as*=r; r*=1.-as; cb*=r; r*=1.-cb; edge*=r*.85; td=max(td*r,edge); r*=1.-td; gr*=r; r-=gr; rk*=r; r-=rk; fw*=r; r-=fw; float g1=r*dry,g0=r-g1;
      wA=vec4(0.);wN=vec3(0.);wR=0.; float big=(.72+.36*n0.g)*(.74+.52*n1.r)*(.86+.28*n2.g); vec3 sT=mix(vec3(1.),S/max(lum,.05)*vec3(.95,1.02,.85),.35);
      lay(wA,wN,wR,g0,0.,.24,.95,vec3(.57,.68,.47)*sT*big); lay(wA,wN,wR,g1,1.,.21,.97,vec3(.74,.77,.58)*sT*big); lay(wA,wN,wR,fw,2.,.28,.96,vec3(.80,.78,.74)*big);
      if(rk>.012){ vec3 an=abs(vN2); vec2 p0=vW.xz; vec2 pr=an.x>an.z?vW.zy:vW.xy; vec2 dx=dFdx(pr),dy=dFdy(pr); vec3 a=mix(textureGrad(gA,vec3(pr*.13,3.),dx*.13,dy*.13).rgb,textureGrad(gA,vec3(pr*.031+.3,3.),dx*.031,dy*.031).rgb,.5); vec4 n=textureGrad(gN,vec3(pr*.13,3.),dx*.13,dy*.13); float h=rk*(.25+n.b); float st=.75+.5*texture2D(nz,vec2(vW.y*.06+n1.r*.12,(vW.x+vW.z)*.004)).g; wA+=vec4(a*vec3(.92,.88,.8)*st*(.6+.7*n.b),1.)*h; wN+=(an.x>an.z?vec3(0.,n.y*2.-1.,n.x*2.-1.):vec3(n.x*2.-1.,n.y*2.-1.,0.))*1.3*h; wR+=.92*h; }
      lay(wA,wN,wR,gr,4.,.30,.72,vec3(.92)*(.8+.35*n1.g)); lay(wA,wN,wR,td,5.,.33,.96,mix(vec3(.78,.70,.60),vec3(.70,.68,.64),edge)*(.82+.3*n1.r)); lay(wA,wN,wR,cb,6.,.46,.80,vec3(.92,.90,.86)*(.8+.3*n1.r)); float vl=1.-smoothstep(330.,520.,length(vW.xz-vec2(20.,-20.))); lay(wA,wN,wR,as,7.,.40,.86,mix(vec3(1.2),vec3(.80,.76,.68),vl)*(.82+.4*n1.g)*mix(1.,(.55+.75*texture2D(nz,vW.xz*.017).r)*(1.-.34*smoothstep(.56,.70,n1.r))*(1.-.22*smoothstep(.60,.72,n2.g)),vl));
      wA.rgb/=max(wA.a,1e-4); wN/=max(wA.a,1e-4); tR=wR/max(wA.a,1e-4); vec3 col=wA.rgb;
      float ln=smoothstep(.10,.065,abs(da+.34))*as*smoothstep(.30,.42,n2.g+n1.r*.35-.1); col=mix(col,vec3(.62,.61,.57),ln*.75*(1.-vl));
      float wet=smoothstep(1.5,-.4,dw)*(1.-as)*(1.-cb); col*=1.-.48*wet; tR=mix(tR,.45,wet*.8); col=mix(col,col*vec3(.55,.72,.62),smoothstep(.3,-2.5,dw));
      float shade=mix(1.,mix(.92,.5,smoothstep(50.,260.,cD)),smoothstep(.25,.8,forest)*(1.-as*.5)); col*=shade; col=mix(col,S*vec3(.95,1.,.9),smoothstep(35.,170.,cD)*fw*.85);
      float cs=texture2D(nz,vW.xz*.00055+uTime*vec2(.0011,.0004)).r; float cloud=smoothstep(.60,.50,cs); col*=.62+.38*cloud;
      col=mix(col,vec3(.47,.445,.385)*(.78+.44*n1.g)*(.72+2.*col.g),as*vl);${winter.on ? `
      {float rs=as*max(smoothstep(-.75,-.25,da+n1.r*.5-.25),smoothstep(-2.0,-2.5,da+n1.g*.6-.3))*smoothstep(.30,.55,n2.g*.6+n1.r*.5);float keep=(1.-as*.93+rs*.62)*(1.-td*.45)*(1.-cb*(.35+.45*n1.r))*(1.-gr*.35);float sn=(1.-smoothstep(.34,.6,slope+n1.g*.22-.11))*smoothstep(-.6,.5,dw)*keep*smoothstep(-.25,.35,keep-.55+n2.g*.5);col=mix(col,vec3(.72,.77,.86)*(.84+.20*n1.g+.14*(n2.g-.5)+.10*(texture2D(nz,vW.xz*1.7).r-.5))*mix(1.,shade,.55)*(.72+.28*cloud),sn);col*=1.-.35*as*(1.-sn);tR=mix(tR,.86,sn);wN=mix(wN,vec3(n2.r-.5,0.,n2.g-.5)*.55+wN*.35,sn);}` : ''} diffuseColor.rgb=col;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=tR;').replace('#include <normal_fragment_maps>', 'vec3 wn=normalize(vN2);wn=normalize(wn+wN*mix(.95,.25,smoothstep(20.,160.,cD)));normal=normalize((viewMatrix*vec4(wn,0.)).xyz);');
  };
  return m;
}
const chunks = [], tiles = [];
export function buildTerrain(scene) {
  W.noise = noiseTex(); const mat = terrainMat(); W.tmat = mat;
  const cache = (i, j, st) => { const n = 64 / st, V = n + 1, tot = V * V + V * 4, P = new Float32Array(tot * 3), R = new Float32Array(tot * 3), I = []; const bi = i * 64, bj = j * 64, G = (a, b) => H[clamp(b, 0, N - 1) * N + clamp(a, 0, N - 1)];
    const put = (k, a, b, dy) => { P[k * 3] = B.x0 + a * C; P[k * 3 + 1] = G(a, b) - dy; P[k * 3 + 2] = B.z0 + b * C; const nx = G(a - 1, b) - G(a + 1, b), nz = G(a, b - 1) - G(a, b + 1), l = Math.hypot(nx, 2 * C, nz); R[k * 3] = nx / l; R[k * 3 + 1] = 2 * C / l; R[k * 3 + 2] = nz / l; };
    for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) put(y * V + x, bi + x * st, bj + y * st, 0);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = y * V + x, b = a + 1, c = a + V, d = c + 1; I.push(a, c, b, b, c, d); }
    let k = V * V; const sk = (f, fl) => { const s = k, D = (i === 0 || j === 0 || i === 31 || j === 31) ? 60 : 2 + st * 1.5; for (let t = 0; t < V; t++) { const [x, y] = f(t); put(k++, bi + x * st, bj + y * st, D); } for (let t = 0; t < n; t++) { const [x, y] = f(t), [x2, y2] = f(t + 1), a = y * V + x, b = y2 * V + x2, c = s + t, d = c + 1; fl ? I.push(a, c, b, b, c, d) : I.push(a, b, c, b, d, c); } };
    sk(t => [t, 0], 0); sk(t => [t, n], 1); sk(t => [0, t], 1); sk(t => [n, t], 0);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(R, 3)); g.setIndex(I); g.computeBoundingSphere(); return g; };
  for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) { const c = { i, j, x: B.x0 + (i + .5) * 128, z: B.z0 + (j + .5) * 128, g: {}, st: 0, make: cache }; c.g[8] = cache(i, j, 8); c.m = new THREE.Mesh(c.g[8], mat); c.st = 8; c.m.receiveShadow = true; c.m.matrixAutoUpdate = false; scene.add(c.m); chunks.push(c); }
  // Distant chunks are drawn as 512 m tiles: one draw call instead of sixteen.
  for (let J = 0; J < 8; J++) for (let I0 = 0; I0 < 8; I0++) { const kids = chunks.filter(c => c.i >> 2 === I0 && c.j >> 2 === J), P = [], R = [], I = []; for (const c of kids) { const g = c.g[8], o = P.length / 3; for (const v of g.attributes.position.array) P.push(v); for (const v of g.attributes.normal.array) R.push(v); for (const v of g.index.array) I.push(v + o); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(R, 3)); g.setIndex(I); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); tiles.push({ m, kids }); }
  // surrounding Pindos, 30 km across
  const n = W.j.far.n, st = 2, fn = ((n - 1) / st | 0) + 1, hf = W.j.far.half, cell = hf * 2 / (n - 1) * 1, P = [], U = [], I = [], F = (a, b) => { const k = b * n + a; return W.farP.d[k] + W.farP.d[k + n * n] * 256; };
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const x = -hf + a * cell, z = -hf + b * cell, ins = x > B.x0 + 20 && x < B.x1 - 20 && z > B.z0 + 20 && z < B.z1 - 20; P.push(x, F(a, b) - (ins ? 90 : 6), z); U.push((a + .5) / n, (b + .5) / n); if (a < n - 1 && b < n - 1) { const k = b * n + a; I.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const fmat = new THREE.MeshLambertMaterial({ map: W.satf, color: '#8f9c78' }); fmat.onBeforeCompile = s => { s.uniforms.nz = { value: W.noise }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform sampler2D nz;').replace('#include <map_fragment>', '#include <map_fragment>\nfloat fd=distance(cameraPosition,vW);vec4 a1=texture2D(nz,vW.xz*.035),a2=texture2D(nz,vW.xz*.011);float gn=smoothstep(.02,.10,diffuseColor.g-diffuseColor.r*.82);diffuseColor.rgb*=mix(1.,(.45+.9*a1.r*a1.b+.35*a2.g),gn*smoothstep(9000.,2500.,fd)*.9);' + (winter.on ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.70,.75,.84),mix(.88,.34,gn*(.6+.4*a1.g)));' : '')); };
  const fm = new THREE.Mesh(g, fmat); fm.frustumCulled = false; scene.add(fm);
}
export function updateTerrain(cx, cz, budget = 3) { const q = W.lodScale || 1; let b = budget; for (const c of chunks) { const d = Math.max(Math.abs(c.x - cx), Math.abs(c.z - cz)), st = d < 150 * q ? 1 : d < 380 * q ? 2 : d < 900 * q ? 4 : 8; if (st !== c.st) { if (!c.g[st]) { if (b-- <= 0) continue; c.g[st] = c.make(c.i, c.j, st); } c.m.geometry = c.g[st]; c.st = st; for (const s of [1, 2]) if (c.g[s] && s !== st && d > 700) { c.g[s].dispose(); delete c.g[s]; } } } for (const t of tiles) { const far = t.kids.every(c => c.st === 8); if (far !== t.far) { t.far = far; t.m.visible = far; for (const c of t.kids) c.m.visible = !far; } } }

// ---------- water ----------
const WV = `attribute vec2 fl;attribute float steep;varying vec2 vUv;varying vec3 vW;varying float vS;void main(){vUv=uv;vS=steep;vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`;
const WF = `uniform sampler2D nz,uH;uniform float uTime,uD,uSSR;uniform vec3 uSun,uSunC,uTop,uHor,uFog,uWood;uniform mat4 uVP;uniform float uSh;varying vec2 vUv;varying vec3 vW;varying float vS;
${HAZE}
vec2 slopeN(vec2 p,float k){float e=.006;float a=texture2D(nz,p).r;return vec2(a-texture2D(nz,p+vec2(e,0.)).r,a-texture2D(nz,p+vec2(0.,e)).r)*k;}
vec3 skyR(vec3 r){float h=clamp(r.y,0.,1.);vec3 c=mix(uHor,uTop,pow(h,.5));float t=texture2D(nz,vW.xz*.004+r.xz*.05).r*.16;return mix(uWood,c,smoothstep(.16+t,.40+t,h));}
void main(){ float t=uTime; vec2 f=vec2(vUv.x*3.2,vUv.y); float e=1.-abs(vUv.x*2.-1.),d=distance(cameraPosition,vW),sp=.7+1.6*vS;
 vec2 s=slopeN(vec2(f.x*.13,f.y*.030-t*.05*sp),3.2)+slopeN(vec2(f.x*.31+.3,f.y*.075-t*.13*sp),1.7)+slopeN(vW.xz*.21+vec2(t*.05,-t*.04),.8); s*=mix(1.,.3,smoothstep(12.,160.,d))*(.34+1.9*vS);
 vec3 n=normalize(vec3(s.x,1.,s.y)),V=normalize(cameraPosition-vW); float nv=clamp(dot(n,V),0.,1.),fr=.02+.98*pow(1.-nv,5.); vec3 R=reflect(-V,n);R.y=abs(R.y); vec3 rf=skyR(R);
 if(uSSR>.5&&d<160.){ float L=.4;vec3 p=vW;float hit=0.;vec3 hc=vec3(0.); for(int i=0;i<22;i++){p=vW+R*L;vec4 c=uVP*vec4(p,1.);vec2 q=c.xy/c.w*.5+.5;if(c.w<0.||q.x<0.||q.x>1.||q.y>1.||q.y<0.)break;vec4 h=texture2D(uH,q);float dz=c.w-h.a;if(dz>0.&&dz<L*.22+.6){hc=h.rgb;vec2 b=smoothstep(vec2(0.),vec2(.12),q)*smoothstep(vec2(1.),vec2(.88),q);hit=b.x*b.y;break;}L*=1.27;} rf=mix(rf,hc,hit); }
 float dep=(.25+1.35*(1.-pow(abs(vUv.x*2.-1.),2.)))*mix(1.,.16,uSh),path=dep/max(V.y,.22); vec3 lt=uSunC*(.25+.75*max(uSun.y,0.))+uHor*.35; vec3 body=vec3(.045,.115,.092)*lt; float ab=1.-exp(-path*.42);
 vec3 col=mix(body,rf,fr); vec3 Hf=normalize(V+uSun); vec2 s2=s*1.6+slopeN(vW.xz*.9+vec2(t*.11,-t*.09),1.5)+slopeN(vW.zx*2.3-vec2(t*.17,t*.05),1.); float gl=pow(max(dot(normalize(vec3(s2.x,1.,s2.y)),Hf),0.),1100.); col+=uSunC*min(gl*(.6+16.*fr),2.6)*smoothstep(.0,.10,uSun.y);
 float fo=texture2D(nz,vec2(f.x*.35,f.y*.09-t*.16*sp)).r*.62+texture2D(nz,vec2(f.x*.9,f.y*.27-t*.3*sp)).g*.42; float foam=smoothstep(.66,.86,fo+vS*.62+(1.-smoothstep(0.,.10,e))*.10); col=mix(col,(uSunC*.55+uHor*.5)*.8,foam*clamp(.25+vS*1.2,0.,.92));
 float al=max(max(ab,fr),foam*.9)*smoothstep(0.,.07,e+.02); vec3 dir=-V; float fa=hazeAmt(d,dir.y,cameraPosition.y,uD); gl_FragColor=vec4(mix(col,uFog,fa),al);gl_FragColor=mix(vec4(0.),min(gl_FragColor,vec4(vec3(900.),1.)),greaterThan(gl_FragColor,vec4(0.)));
}`;
export function buildWater(scene) {
  const V = c => ({ value: new THREE.Color(c) }), U = W.wu = { uSh: { value: 0 }, nz: { value: W.noise }, uH: { value: W.noise }, uSSR: { value: 0 }, uVP: { value: post.prevVP }, uTime: W.uniforms.uTime, uD: { value: .0002 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: V('#fff'), uTop: V('#58a'), uHor: V('#abc'), uFog: V('#abc'), uWood: V('#243018') };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: WV, fragmentShader: WF, transparent: true, depthWrite: false }), brook = new THREE.ShaderMaterial({ uniforms: { ...U, uSh: { value: 1 } }, vertexShader: WV, fragmentShader: WF, transparent: true, depthWrite: false, side: THREE.DoubleSide }); /* shallow and clear: the stones show through */
  const ribbon = (p, y, w, lift = 0) => { const P = [], T = [], S = [], I = [], X = 6; let s = 0; for (let k = 0; k < p.length; k++) { const a = p[Math.max(0, k - 1)], b = p[Math.min(p.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l, hw = (w.length ? w[k] + 1.6 : w * (.62 + .55 * hash2(k, 5))), sh = w.length ? 0 : (hash2(k, 6) - .5) * w * .5; if (k) s += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]);
      const st = clamp((y[Math.max(0, k - 1)] - y[Math.min(p.length - 1, k + 1)]) / l * (w.length ? 7 : 1.2) - .15, 0, w.length ? 1 : .24); for (let i = 0; i <= X; i++) { const u = i / X, q = (u * 2 - 1) * hw + sh; P.push(p[k][0] + nx * q, y[k] + lift, p[k][1] + nz * q); T.push(u, s); S.push(st); } if (k) for (let i = 0; i < X; i++) { const c = k * (X + 1) + i, d = c - X - 1; I.push(d, c, d + 1, d + 1, c, c + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('steep', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I); const m = new THREE.Mesh(g, w.length ? mat : brook); mat.side = THREE.DoubleSide; m.renderOrder = 2; scene.add(m); };
  const r = W.j.river; ribbon(r.p, r.y, r.w); for (const s of W.j.streams) ribbon(s.p, s.y.map((y, i) => { const [x, z] = s.p[i]; for (const [a, b] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) if (surfAt(x + a, z + b)) return y - 1.6; /* piped under roads */ if (x < 34 && x > 10 && z > 14 && z < 30) return y; return Math.min(y, heightAt(x, z) + .22); }), s.w * .62 + .5, .02);
  const mb = new MB(); let d = 0, k = 0; const S = [0]; for (let i = 1; i < r.p.length; i++) S.push(S[i - 1] + Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1]));
  for (const w of r.weirs) { k = S.findIndex(s => s > w); if (k < 1) continue; const a = r.p[k - 1], b = r.p[k + 1], an = Math.atan2(b[0] - a[0], b[1] - a[1]); mb.box('#9a968c', r.w[k] * 2 + 7, 2.2, 1.1, r.p[k][0], r.y[k] - 1.0, r.p[k][1], 0, an, 0); }
  scene.add(mb.mesh(W.M.stone));
}

// ---------- bridges ----------
export function buildBridges(scene, mats) {
  const st = new MB(), wd = new MB(), rd = new MB();
  for (const b of W.j.bridges) {
    const [ax, az] = b.a, [bx, bz] = b.b, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, nx = uz, nz = -ux, stone = b.k === 'stone', small = b.k === 'foot', old = stone || small, hw = stone ? 1.4 : small ? 1.15 : (L > 40 ? 4 : 2.5), arch = stone ? 11 : small ? 5.1 : 0, CR = 983.95;
    const off = b.k === 'road' ? bend(b) : () => 0, top = small ? s => s < 9.5 ? lerp(b.ya + .05, CR, s / 9.5) : s < 24 ? CR + .22 * Math.max(0, Math.cos((s - 17) / 7.5 * Math.PI / 2)) : lerp(CR, b.yb, (s - 24) / (L - 24)) : s => lerp(b.ya, b.yb, s / L) + (stone ? (b.w + 11.35 - lerp(b.ya, b.yb, .5)) * Math.pow(Math.sin(Math.PI * clamp(s / L, 0, 1)), 1.25) : lerp(-.06, .06, clamp(Math.min(s, L - s) / 3, 0, 1)));
    W.decks.push({ b, at(x, z) { const s = (x - ax) * ux + (z - az) * uz, t = (x - ax) * nx + (z - az) * nz - off(s); return s < 0 || s > L || Math.abs(t) > hw + .15 ? null : top(s); } });
    const pt = (s, t, y) => { t += off(s); return [ax + ux * s + nx * t, y, az + uz * s + nz * t]; }, n = stone ? 82 : small ? 96 : 24, mid = small ? 17 : L / 2 - (stone ? .5 : 0);
    const bot = s => { const g = Math.min(heightAt(ax + ux * s, az + uz * s), b.w) - 2.5; if (!old) return top(s) - .8; const d = Math.abs(s - mid); return d < arch ? b.w - .6 + (top(mid) - (small ? .62 : 1.05) - b.w + .6) * Math.sqrt(1 - (d / arch) ** 2) : g; };
    for (let i = 0; i < n; i++) { const s = i / n * L, e = (i + 1) / n * L, T0 = top(s), T1 = top(e), b0 = bot(s), b1 = bot(e), k = 2.4;
      for (const sd of [1, -1]) { const q = [pt(s, hw * sd, b0), pt(e, hw * sd, b1), pt(e, hw * sd, T1), pt(s, hw * sd, T0)], u = [[s / k, b0 / k], [e / k, b1 / k], [e / k, T1 / k], [s / k, T0 / k]]; if (sd < 0) { q.reverse(); u.reverse(); } st.quad(...q.reverse(), old ? '#cfc8b8' : '#bdbab2', u.reverse()); }
      if (!old && !W.past) rd.quad(pt(s, -hw, T0), pt(e, -hw, T1), pt(e, hw, T1), pt(s, hw, T0), '#ffffff', [[-hw, s], [-hw, e], [hw, e], [hw, s]]); else st.quad(pt(s, -hw, T0), pt(e, -hw, T1), pt(e, hw, T1), pt(s, hw, T0), old ? '#b9b2a2' : '#8a8984', old ? [[0, s / k], [0, e / k], [hw * 2 / k, e / k], [hw * 2 / k, s / k]] : [[s / k, 0], [e / k, 0], [e / k, hw * 2 / k], [s / k, hw * 2 / k]]); st.quad(pt(s, hw, b0), pt(e, hw, b1), pt(e, -hw, b1), pt(s, -hw, b0), '#8d877b', [[s / k, 0], [e / k, 0], [e / k, 1.5], [s / k, 1.5]]); }
    if (stone) { W.bridge = { b, L, mid, arch, hw, top, bot, pt, an: Math.atan2(ux, uz), ux, uz, nx, nz }; continue; }
    if (small) { // after the photograph: one thin ring of long voussoirs, a flat top edged with rough slabs, no railing
      const an = Math.atan2(ux, uz), ry = top(mid) - .62 - b.w + .6; for (const sd of [1, -1]) { for (let i = 0; i < 34; i++) { const f = (i + .5) / 34 * Math.PI, s = mid - Math.cos(f) * (arch + .2), y = b.w - .6 + Math.sin(f) * (ry + .2), q = pt(s, (hw + .03) * sd, y); st.tbox(i % 3 ? '#c9c1ae' : '#b3aa97', .16, .46, .44, q[0], q[1], q[2], an, 1, Math.atan2(Math.cos(f) * (ry + .2), Math.sin(f) * (arch + .2)) * -1 + 0); }
        for (let s = 1; s < L - 1; s += .62) { const j = hash2(s * 7 | 0, sd + 3), q = pt(s, (hw - .16) * sd, top(s) + .05 + j * .05); st.tbox(j > .5 ? '#a9a18f' : '#8f887a', .36, .14 + j * .1, .58, q[0], q[1], q[2], an + (j - .5) * .12, 1); } }
      continue; }
    const an = Math.atan2(ux, uz), ps = stone ? 2.2 : 2.5; // the 1748 bridge really does carry a timber rail (its stone parapet went in 1936)
    for (const sd of [1, -1]) { const o = (hw - .12) * sd, drop = s => { const q = pt(s, (hw + .9) * sd, 0); return top(s) - heightAt(q[0], q[2]) > .75; }; let r0 = 0, r1 = L; while (r0 < L / 2 && !drop(r0)) r0 += .5; while (r1 > L / 2 && !drop(r1)) r1 -= .5; /* rail only where there is something to fall off */ for (let s = r0; s <= r1; s += ps) { const p = pt(s, o, top(s)); wd.tbox('#8a6a4a', .11, 1.1, .11, p[0], p[1] + .5, p[2], an, .6); if (s + ps <= r1) { const q = pt(s + ps, o, top(s + ps)), pi = Math.atan2(p[1] - q[1], ps), l = Math.hypot(ps, p[1] - q[1]), an = Math.atan2(q[0] - p[0], q[2] - p[2]); for (const h of [.55, 1]) wd.tbox('#9a7a56', .07, .1, l + .06, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + h, (p[2] + q[2]) / 2, an, .6, pi, 0, 1); } }
      for (let i = 0; i < 4; i++) { const s = lerp(r0, r1, i / 4), e = lerp(r0, r1, (i + 1) / 4), p = pt(s, o + .1 * sd, 0), q = pt(e, o + .1 * sd, 0); W.walls.push({ ax: p[0], az: p[2], bx: q[0], bz: q[2], y0: Math.min(top(s), top(e)) - .5, y1: Math.max(top(s), top(e)) + .95 }); } }
  }
  const m = new THREE.Mesh(st.build(), mats.stone); m.castShadow = m.receiveShadow = true; scene.add(m, wd.mesh(mats.wood));
  if (rd.p.length) { // the road runs on over its bridges: same asphalt, same white edge lines
    const am = new THREE.MeshStandardMaterial({ roughness: .86, envMapIntensity: .35 }); am.defines = { ...am.defines, USE_UV: 1 }; am.onBeforeCompile = s => { Object.assign(s.uniforms, { gA: { value: T.ground }, gN: { value: T.groundN }, nz: { value: W.noise } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform sampler2D nz;uniform mediump sampler2DArray gA,gN;').replace('#include <map_fragment>', 'vec4 n1=texture2D(nz,vW.xz*.043),n2=texture2D(nz,mat2(.8,.6,-.6,.8)*vW.xz*.31);diffuseColor.rgb=texture(gA,vec3(vW.xz*.4,7.)).rgb*(.82+.4*n1.g)*mix(1.,.62+.76*texture(gN,vec3(vW.xz*.4,7.)).b,.8)*1.2;if(abs(vUv.x)<3.3)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.61,.57),smoothstep(.10,.065,abs(abs(vUv.x)-2.96))*smoothstep(.30,.42,n2.g+n1.r*.35-.1)*.75);'); };
    const q = new THREE.Mesh(rd.build(), am); q.receiveShadow = true; scene.add(q); }
  W.stoneBridge && W.stoneBridge(scene, mats);
}

// ---------- sky and time ----------
export const sky = { t: 9.2, sunDir: new THREE.Vector3(), night: 0 };
const SKYF = /* glsl */`varying vec3 d;uniform vec3 sun,top,hor,glow,sunC;uniform float night,uTime,disc,cover;uniform sampler2D nz;
float cl(vec2 p){return texture2D(nz,p).r*.55+texture2D(nz,p*2.7+.13).r*.28+texture2D(nz,p*6.9+.41+uTime*.0004).r*.17;}
void main(){vec3 v=normalize(d);float h=max(v.y,0.),s=max(dot(v,sun),0.);vec3 c=mix(hor,top,1.-exp(-h*3.6));c=mix(c,top*.72,smoothstep(.35,1.,h)*.5);c+=glow*(pow(s,6.)*.45+pow(s,48.)*.55)*(1.-h*.5)+sunC*(pow(s,900.)*.9+pow(s,220.)*.10);
 if(v.y>.012){float fd=smoothstep(.012,.16,v.y);vec2 w=vec2(uTime*.00042,uTime*.00015),p=v.xz/(v.y+.10)*.052+w;float a=cl(p),n=smoothstep(cover,cover+.19,a);
  if(n>.003){vec2 l=normalize(sun.xz+1e-4)*.012*(1.2-sun.y);float t1=smoothstep(cover,cover+.24,cl(p+l)),t2=smoothstep(cover,cover+.3,cl(p+l*2.4));float li=exp(-(t1*1.15+t2*.9+n*.35));vec3 lit=sunC*(.62*li+.6*pow(s,9.)*exp(-n*3.2))+mix(hor,top,.35)*(.62+.3*(1.-n));c=mix(c,lit*mix(1.,.5,night),n*fd*(.95-.25*(1.-smoothstep(.05,.3,v.y))));}
  float ci=texture2D(nz,vec2(p.x*.9+p.y*.35,p.y*2.6)*.6+.2).g*texture2D(nz,p*.7+.5).r;c+=(sunC*.10+hor*.12)*smoothstep(.27,.52,ci)*fd*(1.-n)*(1.-night*.8);
  vec2 g=floor(p*1500.);float r=fract(sin(dot(g,vec2(12.9898,78.233)))*43758.5453);vec2 o=fract(p*1500.)-.5;c+=night*(1.-n)*step(.990,r)*smoothstep(.5,.0,length(o))*(.06+.7*pow(fract(r*77.),3.))*fd;}
 c+=disc*sunC*smoothstep(.99985,.99993,s)*60.*(1.-night);c=mix(c,hor,smoothstep(.03,-.02,v.y));gl_FragColor=vec4(c,1.);gl_FragColor=mix(vec4(0.),min(gl_FragColor,vec4(vec3(900.),1.)),greaterThan(gl_FragColor,vec4(0.)));}`;
export function buildSky(scene) {
  const V = () => ({ value: new THREE.Color() }), U = { sun: { value: new THREE.Vector3(0, 1, 0) }, top: V(), hor: V(), glow: V(), sunC: V(), night: { value: 0 }, disc: { value: 1 }, cover: { value: .56 }, uTime: W.uniforms.uTime, nz: { value: W.noise } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 20), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: false, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: SKYF })); dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xbfd8ff, 0x5a5238, 1); sun.castShadow = true; sun.shadow.bias = -.00017; sun.shadow.normalBias = .03; /* 6 cm: thin legs keep their shadow and it starts at the feet */ sky.span = 75;
  scene.add(sun, sun.target, hemi); scene.fog = new THREE.FogExp2(0xbcd, .00016); Object.assign(sky, { U, sun, hemi, scene, dome }); setShadow(2048, 75);
}
export function setShadow(res, span) { const c = sky.sun.shadow; if (c.map) { c.map.dispose(); c.map = null; } c.mapSize.set(res, res); Object.assign(c.camera, { left: -span, right: span, top: span, bottom: -span, near: 150, far: 510 }); c.camera.updateProjectionMatrix(); sky.span = span; sky.res = res; }
// hour, zenith, horizon, glow, sun strength, sun colour, ambient, exposure
const K = [[0, '#04070f', '#101828', '#000000', .34, '#a9bcf0', .34, 2.5], [5, '#0a1430', '#2b3350', '#1a1010', .3, '#a9bcf0', .34, 2.1], [6.3, '#2c4f8c', '#d99a78', '#d8743a', 1.9, '#ff9c58', .62, 1.15], [8, '#2a62b0', '#b9cfe0', '#806040', 4.3, '#ffdcb0', .95, .92], [13, '#1f57ab', '#a5c6e4', '#4a4030', 5.2, '#fff3e0', 1.1, .84], [17.5, '#2b61a8', '#cdc6b4', '#906030', 4.4, '#ffd29a', .95, .92], [19.6, '#35467e', '#e88c5c', '#ff6a20', 2.0, '#ff8a48', .58, 1.15], [20.8, '#0e1630', '#352f4a', '#30141a', .3, '#a9bcf0', .36, 2.1], [24, '#04070f', '#101828', '#000000', .34, '#a9bcf0', .34, 2.5]], c1 = new THREE.Color(), c2 = new THREE.Color(); let envT = -9;
export function updateSky(dt, focus) {
  sky.t = (sky.t + dt * 24 / 1500) % 24; const t = sky.t; let i = 0; while (K[i + 1][0] <= t) i++; const a = K[i], b = K[i + 1], f = (t - a[0]) / (b[0] - a[0]), U = sky.U, mx = (o, k) => o.copy(c1.set(a[k])).lerp(c2.set(b[k]), f);
  mx(U.top.value, 1); mx(U.hor.value, 2); mx(U.glow.value, 3); sky.night = U.night.value = W.uniforms.uNight.value = 1 - smooth(5.2, 6.8, t) + smooth(19.4, 20.8, t);
  const day = t > 5.6 && t < 20.4, ph = day ? (t - 5.6) / 14.8 * Math.PI : ((t > 12 ? t - 20.4 : t + 3.6) / 9.2) * Math.PI; sky.sunDir.set(Math.cos(ph), Math.sin(ph) * .95 + .07, .42).normalize(); U.sun.value.copy(sky.sunDir);
  sky.sun.intensity = lerp(a[4], b[4], f); mx(sky.sun.color, 5); U.sunC.value.copy(sky.sun.color).multiplyScalar(sky.sun.intensity * .55); const am = lerp(a[6], b[6], f); sky.hemi.intensity = am * 2.5; sky.hemi.color.copy(U.top.value).lerp(U.hor.value, .55).lerp(c1.set('#ffffff'), .35); sky.hemi.groundColor.set('#6a6248').lerp(U.hor.value, .18);
  U.top.value.multiplyScalar(1.15); U.hor.value.multiplyScalar(1.12); post.exposure = lerp(a[7], b[7], f); post.sun.copy(sky.sunDir); post.sunC.copy(sky.sun.color).multiplyScalar(sky.sun.intensity * (1 - sky.night) * .5);
  sky.tint && sky.tint(U, t); // weather.js
  const s = sky.span * 2 / sky.res * 4, fx = Math.round(focus.x / s) * s, fz = Math.round(focus.z / s) * s; sky.sun.target.position.set(fx, focus.y, fz); sky.sun.position.copy(sky.sun.target.position).addScaledVector(sky.sunDir, 350);
  sky.scene.fog.color.copy(U.hor.value).lerp(U.top.value, .28).multiplyScalar(.82); const w = W.wu; w.uSun.value.copy(sky.sunDir); w.uSunC.value.copy(sky.sun.color).multiplyScalar(sky.sun.intensity / 3); w.uTop.value.copy(U.top.value); w.uHor.value.copy(U.hor.value); w.uWood.value.set('#1f2b16').multiplyScalar(am * .9 + sky.sun.intensity * .12); w.uFog.value.copy(sky.scene.fog.color); w.uD.value = sky.scene.fog.density % 1;
  if (sky.R && (Math.abs(t - envT) > .3 || sky.dirty)) { envT = t; sky.dirty = 0; updateEnv(sky.R, sky.scene, U, am * .5 + sky.sun.intensity * .16); }
}
export function initSkyEnv(R) { sky.R = R; initEnv(R, sky.dome); }
