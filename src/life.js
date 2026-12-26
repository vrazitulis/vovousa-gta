// Everyday clutter that moves: parked cars along the lanes and hens in the yards.
import { TAU, dist2, rng, pick } from './util.js';
import { W, B, HW, heightAt, waterAt, normalAt, collide, inPoly, free, sky } from './world.js';
import { collideTrees, houses, props } from './village.js';
import { Vehicle } from './actors.js';
import { G, P, Beast, Npc } from './game.js';
import { S } from './audio.js';

const OWN = ['the baker', 'the vet', 'a cousin from Metsovo', 'the president’s nephew', 'Yiayia Vasilo’s son', 'the forestry co-op', 'the man who fixes the mill', 'somebody from Grevena', 'the priest’s brother-in-law', 'Kyria Evlampia', 'the postman', 'the last teacher', 'an uncle in Volos', 'the clarinet repairman', 'the Agricultural Bank'];
const FLEET = [['agrotiko', ['#e9e4d6', '#4a7fa8', '#8c2f2a', '#7a8b52', '#d8b25a']], ['sedan', ['#b9422f', '#e6dfcb', '#7c93a8', '#4d5f45', '#c7a45a']], ['hatch', ['#c9ccd0', '#30547f', '#a5202a', '#f1f1ee', '#3c4043']], ['viva', ['#d9d2b8', '#5c7a4a', '#a9492f', '#e8e6de']], ['agrotiko', ['#e9e4d6', '#4a7fa8']], ['van', ['#f3efe4', '#dfe5e8']], ['sedan', ['#e6dfcb', '#7c93a8']], ['hatch', ['#c9ccd0', '#a5202a']], ['papaki', ['#2f6fb5', '#c62828', '#3f8f5a']], ['suv', ['#23272b', '#e9e9e7']]];
const BOX = { x0: -345, x1: 330, z0: -300, z1: 420 };

/** Kerbside spots clear of walls, trees, doors, junctions, the square and anyone standing about. */
export function parkCars(scene, want = 44) {
  const r = rng(1937), J = W.j, spots = [], keep = [...G.npcs.filter(n => n.id), ...props.tables, ...houses.filter(h => h.door).map(h => h.door)], cross = W.nodes.filter(n => n.e.length > 2);
  const clear = (x, z, yaw, L, ro) => {
    const s = Math.sin(yaw), c = Math.cos(yaw); let lo = 1e9, hi = -1e9; if ((W.clear || []).some(P => inPoly(P, x, z)) || inPoly(J.plaza, x, z) || inPoly(J.low.p, x, z) || inPoly(J.lane.p, x, z)) return false;
    for (const f of [-L, 0, L]) for (const w of [-.8, .8]) { const px = x + s * f + c * w, pz = z + c * f - s * w, y = heightAt(px, pz), q = { x: px, z: pz, y }; lo = Math.min(lo, y); hi = Math.max(hi, y); if (waterAt(px, pz) > y - .4) return false; collide(q, .5, y + .2); collideTrees(q, .5); if (Math.hypot(q.x - px, q.z - pz) > .01) return false; if (J.plaza.some(p => Math.hypot(p[0] - px, p[1] - pz) < 2.5)) return false; }
    if (hi - lo > 1.1 || normalAt(x, z).y < .93) return false; for (const k of keep) if (Math.hypot(k.x - x, k.z - z) < 3.6) return false; for (const k of cross) if (Math.hypot(k.x - x, k.z - z) < 6.5) return false; for (const k of G.vehicles) if (!k.ai && dist2(k, { x, z }) < 7) return false;
    for (const o of J.roads) { if (o === ro || !HW[o.c]) continue; for (let k = 0; k < o.p.length - 1; k++) { const [ax, az] = o.p[k], [bx, bz] = o.p[k + 1], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < HW[o.c] + 1.3) return false; } }
    return true; };
  for (const ro of J.roads) { const w = HW[ro.c]; if (!['secondary', 'unclassified', 'residential', 'service'].includes(ro.c)) continue; for (let k = 0; k < ro.p.length - 1; k++) { const [ax, az] = ro.p[k], [bx, bz] = ro.p[k + 1], l = Math.hypot(bx - ax, bz - az); if (l < 3) continue; const dx = (bx - ax) / l, dz = (bz - az) / l;
    for (let s = 2; s < l - 1.5; s += 3) for (const sd of [1, -1]) { const o = w + 1.05, x = ax + dx * s + dz * o * sd, z = az + dz * s - dx * o * sd; if (x < BOX.x0 || x > BOX.x1 || z < BOX.z0 || z > BOX.z1) continue; let near = 1e9; for (const h of houses) if (h.k === 'house') near = Math.min(near, Math.hypot(h.cx - x, h.cz - z)); if (near < 26) spots.push({ x, z, yaw: Math.atan2(dx, dz) + (sd > 0 ? Math.PI : 0), ro, k: r() + near * .012 }); } } }
  spots.sort((a, b) => a.k - b.k); const got = []; for (const q of spots) { if (got.length >= want) break; if (got.some(g => dist2(g, q) < 13) || !clear(q.x, q.z, q.yaw, 1.7, q.ro)) continue; got.push(q); }
  got.forEach((q, i) => { const [t, cols] = FLEET[i % FLEET.length], v = new Vehicle(scene, t, q.x, q.z, q.yaw + (r() - .5) * .08, pick(cols, r)); v.owner = pick(OWN, r); v.parked = 1; G.vehicles.push(v); v.dirty = 1; v.update(.016, { vehicles: [], crash() {}, land() {} }); }); return got.length;
}

/** A cock and his hens outside houses spread evenly over the village. */
export function buildFlocks(scene, extra = [], want = 19) {
  const r = rng(77), at = [...extra], H = houses.filter(h => h.k === 'house' && h.door && h.door.x > BOX.x0 && h.door.x < BOX.x1 && h.door.z > BOX.z0 && h.door.z < BOX.z1); let n = 0;
  while (at.length < want && H.length) { let b = null, bd = -1; for (const h of H) { const d = Math.min(200, ...at.map(a => Math.hypot(a[0] - h.door.x, a[1] - h.door.z)), 200) - Math.hypot(h.door.x - 40, h.door.z) * .12; if (d > bd) { bd = d; b = h; } } at.push([b.door.x + b.door.nx * 4, b.door.z + b.door.nz * 4]); }
  for (const [x, z] of at) { const c = free(x, z, 1.2), k = 4 + (r() * 3 | 0); for (let i = 0; i < k; i++) { const a = r() * TAU, d = .8 + r() * 3, p = free(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, .3), cock = i === 0; new Beast(scene, 'chicken', p.x, p.z, { home: { x: c.x, z: c.z }, col: cock ? 3 : r() * 3 | 0, s: cock ? 1.28 : 1, cock }); n++; } } return n;
}
let crowT = 6; export function crow(dt, P, night) { crowT -= dt; if (crowT > 0) return; crowT = 14 + Math.random() * 26; if (night > .6) return; let b = null, bd = 75; for (const q of G.beasts) if (q.cock) { const d = dist2(q, P); if (d < bd) { bd = d; b = q; } } if (b) S.crow(1 - bd / 85); }

// ---------- the day in the village ----------
// Who is out and about when: early birds, people with the shopping, the quiet hours after lunch, the evening stroll. Hours past 24 run into the night.
const OUT = [[6.4, 13.6], [8, 13.9, 17.2, 21.5], [9.5, 14.2, 18, 23.2], [7.2, 20.4], [17.6, 24.6], [10, 13.5, 16.8, 22.4]], EVE = [18.2, 24.8]; let folk = [], eve = [], dayT = 0, first = 1;
const on = (h, L) => { for (let i = 0; i < L.length; i += 2) if (h >= L[i] && h < L[i + 1]) return true; return false; };
/** Nobody appears or vanishes in front of the player: far away, or behind the camera and not close. */
const unseen = (x, z) => { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); return d > 120 || d > 26 && dx * Math.sin(G.cam.yaw) + dz * Math.cos(G.cam.yaw) < -d * .25; };
export function buildDay(scene) {
  folk = G.npcs.filter(n => !n.id && n.state === 'walk' && !n.ai); const L = [['old', 3, 0, { cap: '#4a4a40' }], ['man', 3, 2, { top: '#4f6f9a' }], ['woman', 1, 3, { top: '#a8763a', skirt: '#33333c' }], ['old', 2, 2, {}]];
  for (const [look, t, i, over] of L) { const s = props.tables[t] && props.tables[t].seats[i]; if (!s) continue; const n = new Npc(scene, { look, x: s.x, z: s.z, yaw: s.h, over, seat: { y: heightAt(s.x, s.z) }, mode: 'sit', hidden: true }); eve.push(n); }
}
export function dayLife(dt) {
  if ((dayT -= dt) > 0 || W.room) return; dayT = .8; const h = sky.t < 5 ? sky.t + 24 : sky.t, busy = G.mission && G.mission.m.id === 'panigyri';
  for (let i = 0; i < folk.length; i++) { const n = folk[i], want = on(h, OUT[i % OUT.length]); if (n.down > 0 || n.state !== 'walk' || n.hidden === !want) continue; if (!want) { if (first || unseen(n.x, n.z)) n.hidden = true; continue; }
    for (let k = 0; k < 6; k++) { const b = houses[Math.random() * houses.length | 0], d = b.door; if (!d || b.k !== 'house' || Math.hypot(d.x - 50, d.z + 20) > 260 || !(first || unseen(d.x, d.z))) continue; const p = free(d.x + d.nx, d.z + d.nz, .4); n.x = p.x; n.z = p.z; n.y = heightAt(p.x, p.z); n.yaw = Math.atan2(d.nx, d.nz); n.node = n.prev = undefined; n.hidden = false; break; } }
  for (const n of eve) { const want = on(h, EVE) && !busy; if (n.hidden === want && (first || unseen(n.x, n.z) || busy)) n.hidden = !want; } first = 0;
}
