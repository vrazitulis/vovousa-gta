// Winter in the village: a fir on the square with coloured bulbs, and the festival lights every evening.
import { THREE, MB, VMAT, TAU, pick, dist2 } from './util.js';
import { W, sky, surfAt, heightAt, groundAt, normalAt, waterAt, addCircle } from './world.js';
import { winter } from './gfx.js';
import { G, P, puff, inside } from './game.js';
import { S } from './audio.js';
import { props } from './village.js';
import { packs } from './missions.js';
import { ui, bark, talking } from './ui.js';
import { loadPrefs, setPref } from './save.js';

let bulbs = null, mine = false, tip = false;
packs.pop.push(({ scene }) => {
  tip = !winter.on && !loadPrefs().tip && [11, 0, 1].includes(new Date().getMonth()); // only in the cold months, and only once
  if (!winter.on || G.past) return; const c = props.square, x = c.x - 9.5, z = c.z - 4.5, y = heightAt(x, z), b = new MB(), l = new MB(); addCircle(x, z, 1.2); b.cyl('#5a4030', .10, .13, 1.0, 0, .5, 0); b.box('#7a5a3c', .8, .42, .8, 0, .21, 0);
  for (let k = 0; k < 7; k++) { const r = 1.55 * (1 - k / 7.6), h = .95 + k * .56; for (let i = 0; i < 15; i++) { const a = (i + k * .5) / 15 * TAU, s = r * (.86 + .14 * Math.sin(i * 7.3 + k * 3)); b.geo(new THREE.ConeGeometry(.19 * (1 - k * .07), s * 1.05, 5).rotateX(Math.PI / 2 + .42).rotateY(a), ['#23402c', '#2b4d33', '#1f3827'][(i + k) % 3], Math.sin(a) * s * .5, h - .06, Math.cos(a) * s * .5); if (i % 3 === k % 3) b.box('#e6ebf2', .16, .05, s * .5, Math.sin(a) * s * .55, h + .05, Math.cos(a) * s * .55, .3, a, 0); } b.cyl('#23402c', r * .16, r * .42, .62, 0, h + .05, 0);
    for (let i = 0; i < 8; i++) { const a = (i + k * .4) / 8 * TAU; l.sph(['#ff5a48', '#ffd98a', '#6ab8ff', '#8af0a0'][(i + k) % 4], .048, Math.sin(a) * r * .98, h - .20, Math.cos(a) * r * .98); } }
  l.sph('#ffd98a', .13, 0, 4.95, 0); const g = new THREE.Group(), m = new THREE.Mesh(b.build(), VMAT); m.castShadow = m.receiveShadow = true; bulbs = new THREE.Mesh(l.build(), new THREE.MeshBasicMaterial({ vertexColors: true })); g.add(m, bulbs); g.position.set(x, y, z); scene.add(g);
});
// Footprints: the last 160, pressed into whatever snow the player walks over. None on asphalt, paving, floors and bridges.
const PN = 160, m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), nr = new THREE.Vector3(), pt = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), qy = new THREE.Quaternion(); let prints = null, pi = 0, lx = 0, lz = 0, side = 1;
const snowy = (x, z) => { const k = surfAt(x, z); return k === 0 || k === 3; };
function press() {
  if (P.veh || P.swim || W.room || G.sit || Math.hypot(P.x - lx, P.z - lz) < .66) return; const yaw = Math.atan2(P.x - lx, P.z - lz), far = Math.hypot(P.x - lx, P.z - lz) > 3; lx = P.x; lz = P.z; if (far) return; side = -side; const x = P.x + Math.cos(yaw) * .11 * side, z = P.z - Math.sin(yaw) * .11 * side, y = heightAt(x, z); if (Math.abs(P.y - y) > .12 || waterAt(x, z) > y || !snowy(x, z)) return; normalAt(x, z, nr, .3); if (nr.y < .8) return;
  if (!prints) { const g = new THREE.CircleGeometry(.5, 10).rotateX(-Math.PI / 2).scale(.13, 1, .31); prints = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#5a6c8a', transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), PN); prints.count = 0; prints.frustumCulled = false; sky.scene.add(prints); }
  m4.compose(pt.set(x, y + .015, z), q4.setFromUnitVectors(up, nr).multiply(qy.setFromAxisAngle(up, yaw)), one); prints.setMatrixAt(pi, m4); prints.instanceMatrix.needsUpdate = true; pi = (pi + 1) % PN; prints.count = Math.max(prints.count, pi || PN);
}
// Snowballs: bare hands, standing on snow, nobody within slapping distance. They hurt nobody, they are no crime, and most people throw one back.
const FLY = [], BG = new THREE.SphereGeometry(.06, 8, 6), BM = new THREE.MeshLambertMaterial({ color: '#f2f6fb' }), MANY = 24; let told = false;
const OW = ['_(spits out snow)_', '_(wipes the glasses, slowly)_', '_(was champion of the primary school in 1974)_', '_(bends down and makes a bigger one)_', '_(looks at the sky. Looks at you.)_', '_(it went down the collar)_'];
function lob(from, a, own, to, up = 1.2) { if (FLY.length > MANY) return; const m = new THREE.Mesh(BG, BM), v = 15, t = to ? Math.max(.12, (dist2(from, to) - .45) / v) : 0; m.castShadow = true; m.position.set(from.x + Math.sin(a) * .45, from.y + 1.55, from.z + Math.cos(a) * .45); sky.scene.add(m); FLY.push({ m, own, l: 3, x: Math.sin(a) * v, z: Math.cos(a) * v, y: to ? 4.9 * t + (to.y + up - from.y - 1.55) / t : 2.6 - G.cam.pitch * 9 }); S.whoosh(); }
const near = (q, p, r, h) => !q.hidden && Math.abs(q.x - p.x) < r && Math.abs(q.z - p.z) < r && p.y > q.y - .1 && p.y < q.y + h;
G.onBare = a => {
  if (!winter.on || G.past || W.room || G.room || !snowy(P.x, P.z)) return false; const s = Math.sin(a), c = Math.cos(a), by = q => { const x = q.x - P.x, z = q.z - P.z, d = Math.hypot(x, z); return !q.hidden && d < 2.1 && (x * s + z * c) / (d || 1) > .4; }; if ([G.npcs, G.beasts, G.vehicles].some(L => L.some(by))) return false;
  let to = null, b0 = 24; for (const L of [G.npcs, G.beasts]) for (const q of L) { const d = dist2(q, P); if (q.hidden || q.room || d > b0 || q.down > 0) continue; const r = Math.atan2(q.x - P.x, q.z - P.z) - a; if (Math.abs(Math.atan2(Math.sin(r), Math.cos(r))) < .05 + .9 / d) { b0 = d; to = q; } } // whoever is roughly ahead
  if (to) P.yaw = a = Math.atan2(to.x - P.x, to.z - P.z); setTimeout(() => lob(P, a, P, to, to && to.k ? .45 : 1.25), 150); return true;
};
function fly(dt) {
  for (let i = FLY.length - 1; i >= 0; i--) {
    const f = FLY[i], p = f.m.position; f.y -= 9.8 * dt; p.x += f.x * dt; p.y += f.y * dt; p.z += f.z * dt; f.l -= dt; let hit = f.l < 0 || p.y < groundAt(p.x, p.z, p.y + .5) || inside(p.x, p.y, p.z);
    if (!hit && f.own === P) { for (const n of G.npcs) if (!n.room && !(n.down > 0) && near(n, p, .42, 1.85)) { hit = true; n.flinch = G.time + .4; bark(n, pick(OW), 3); if (!n.seat && !n.foe && !n.sacred && n.state !== 'cop' && !G.mission && dist2(n, P) < 26) setTimeout(() => { if (n.hidden || P.veh || W.room || G.cine) return; const x = P.x + P.vx * .4 - n.x, z = P.z + P.vz * .4 - n.z, a = Math.atan2(x, z) + (Math.random() - .5) * .16; n.yaw = a; n.punch = 1; n.toss = 1; lob(n, a, n, P); }, 1100 + Math.random() * 900); break; }
      if (!hit) for (const b of G.beasts) if (near(b, p, b.r + .2, 1.3)) { hit = true; b.k === 'dog' ? S.bark() : b.k === 'chicken' ? S.cluck() : b.k === 'goose' ? S.honk() : b.k === 'cow' ? S.moo() : b.k === 'sheep' || b.k === 'goat' ? S.baa() : 0; break; } }
    else if (!hit && !P.veh && near(P, p, .4, 1.85)) { hit = true; P.hurtT = .25; if (Math.random() < .5) bark(P, pick(OW.slice(0, 1).concat('_(fair enough)_', '_(they have been practising)_')), 3); }
    if (hit) { puff(p.x, p.y, p.z, { n: 9, c: ['#ffffff', '#e6edf6'], s: 1.4, z: .09, l: .5, vy: .8, g: 6 }); S.crunch(); f.m.removeFromParent(); FLY.splice(i, 1); }
  }
}
packs.tick.push(dt => {
  if (tip && G.time > 45 && !G.mission && !G.cine && !G.past && !talking()) { tip = false; setPref('tip', 1); ui.help('Winter where you are? *Pause menu, Season*: then it snows in Vovousa too.', 8); }
  winter.out.value = W.room || G.room ? 0 : 1; if (!bulbs) return; bulbs.material.color.setScalar(.8 + sky.night * 2.6 * (.86 + .14 * Math.sin(G.time * 2.2)));
  fly(dt); press(); if (!told && prints && !G.sit && !(G.quiet > G.time) && !G.mission && !G.cine && !talking() && G.weapons[G.weapon] === 'fists') { told = true; G.quiet = G.time + 8; ui.help('*Snow!* Bare hands and nobody in front of you: the attack button throws a *snowball*.', 7); } if (prints) prints.material.opacity = .14 + .40 * (1 - sky.night); const on = sky.night > .3; if (on && !props.party.visible) { props.party.visible = mine = true; } else if (!on && mine) { props.party.visible = mine = false; } });
