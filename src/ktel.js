// The KTEL: five bus stops on the main road. The bus comes when it comes, and then it takes you to any other stop.
import { THREE, MB, VMAT, pick, dist2 } from './util.js';
import { W, sky, heightAt, waterAt, groundAt, collide, free, addCircle } from './world.js';
import { G, P, drive, rmVeh, warp } from './game.js';
import { Vehicle } from './actors.js';
import { S } from './audio.js';
import { ui, talk, bark, talking } from './ui.js';
import { packs, CAST } from './missions.js';

/** Name, sign, and roughly where; the stop itself goes to the nearest good place on the verge. */
const AT = [['The square', 'ΠΛΑΤΕΙΑ', 80, 34], ['Guesthouse Kerasies', 'ΚΕΡΑΣΙΕΣ', -150, -190], ['The museum', 'ΜΟΥΣΕΙΟ', 40, 356], ['The road bridge', 'ΝΕΑ ΓΕΦΥΡΑ', -30, 725], ['The mountain refuge', 'ΚΑΤΑΦΥΓΙΟ', 575, 2440]];
const FARE = 2, ASK = 'E — read the *timetable*';
export const stops = [];
const TXT = {
  read: ['The bus comes on *Tuesdays*. Which Tuesday is under *discussion*.', 'Departures: 7:10. Arrivals: *God willing*.', 'Somebody has written on it with a pen: “I waited. *Tell my children*.”', 'Winter timetable: *no*. Summer timetable: *also no, but warmer*.'],
  poor: 'No ticket, no bus. No money, no *ticket*. It is a system.',
  on: ['Tickets! No, not *you*, I know your aunt.', 'Sit at the back. The front is for the *cheese*.', 'Hold on to something. Not to *her*.'],
  off: ['Your stop! Jump, I do not brake for *one*.', 'We are early. *Nobody must know*.', 'Say hello to your mother. She *rang* me.']
};
let scene = null, busy = false, bus = null;
function site(x, z) { // on the verge, level with the road, clear of walls and water
  const L = W.main.map((p, k) => [Math.hypot(p[0] - x, p[1] - z), k]).sort((a, b) => a[0] - b[0]).slice(0, 26), q = { x: 0, z: 0 };
  for (const o of [4.6, 5.4, 6.2]) for (const [, k] of L) { const a = W.main[Math.max(0, k - 1)], b = W.main[Math.min(W.main.length - 1, k + 1)], p = W.main[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    for (const sd of [1, -1]) { const sx = q.x = p[0] + dz * o * sd, sz = q.z = p[1] - dx * o * sd, y = heightAt(sx, sz); if (Math.abs(y - groundAt(p[0], p[1])) > .7 || waterAt(sx, sz) > y - .5 || (W.decks || []).some(d => d.at(p[0], p[1]) !== null && d.at(p[0], p[1]) !== undefined)) continue; collide(q, 1.3, y + .3); if (Math.hypot(q.x - sx, q.z - sz) > .02) continue; return { x: sx, z: sz, yaw: Math.atan2(-dz * sd, dx * sd), k }; } }
  return null;
}
function label(t) { const c = document.createElement('canvas'); c.width = 256; c.height = 320; const g = c.getContext('2d'); g.fillStyle = '#f2efe6'; g.fillRect(0, 0, 256, 320); g.fillStyle = '#1d6b72'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 58px sans-serif'; g.fillText('ΚΤΕΛ', 128, 68); g.fillStyle = '#1b2a33'; g.font = '700 34px sans-serif'; g.fillText(t, 128, 142, 232); g.font = '21px sans-serif'; g.textAlign = 'left'; ['ΤΡΙΤΗ      07:10', 'ΤΡΙΤΗ      (ΙΣΩΣ)', 'ΚΥΡΙΑΚΗ  ΟΧΙ'].forEach((s, i) => g.fillText(s, 26, 192 + i * 34)); g.strokeStyle = '#a33'; g.lineWidth = 3; g.beginPath(); g.moveTo(22, 220); g.lineTo(224, 214); g.stroke(); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x; }
function build(s) {
  const b = new MB(), g = new THREE.Group(); b.cyl('#8f9698', .035, .035, 2.7, 0, 1.35, -.055); b.box('#1d6b72', .56, .70, .03, 0, 2.3, 0); // the pole and its plate, and a bench that somebody made at home
  for (const x of [-.6, .6]) b.box('#6b5138', .09, .44, .34, 1.45 + x, .22, 0); b.box('#8a6a48', 1.6, .055, .20, 1.45, .46, .10); b.box('#80613f', 1.6, .055, .20, 1.45, .46, -.11); b.box('#8a6a48', 1.6, .16, .04, 1.45, .84, -.24); for (const x of [-.6, .6]) b.box('#6b5138', .06, .5, .05, 1.45 + x, .66, -.25);
  const m = new THREE.Mesh(b.build(), VMAT), f = new THREE.Mesh(new THREE.PlaneGeometry(.52, .65), new THREE.MeshLambertMaterial({ map: label(s.sign) })); m.castShadow = m.receiveShadow = true; f.position.set(0, 2.3, .018); g.add(m, f); g.position.set(s.x, heightAt(s.x, s.z) - .03, s.z); g.rotation.y = s.yaw; scene.add(g); addCircle(s.x, s.z, .1); for (const u of [.8, 1.45, 2.1]) addCircle(s.x + Math.cos(s.yaw) * u, s.z - Math.sin(s.yaw) * u, .3, heightAt(s.x, s.z) + .4);
}
/** The bus that brought you drives on and is gone round the bend. */
function leave(s) { if (bus) rmVeh(bus.v); const M = W.main, d = s.k > M.length / 2 ? -1 : 1, i = Math.max(0, Math.min(M.length - 1, s.k + d * 2)), a = M[s.k], b = M[i], v = new Vehicle(scene, 'bus', b[0], b[1], Math.atan2(b[0] - a[0], b[1] - a[1]), '#1f7f86'); G.vehicles.push(v); v.driver = 'npc'; v.say = 'iraklis'; v.locked = 'It is full. It is *always* full. There are two people in it.'; v.lane = 1.3; const path = []; for (let k = i + d, n = 0; k >= 0 && k < M.length && n < 60; k += d, n++) path.push(M[k]); bus = { v, path, t: 0 }; }
async function ride(i) {
  const from = stops[i], L = stops.filter(s => s !== from); let r = await talk('KTEL Ioannina', 'ΚΤΕΛ · timetable, more or less', pick(TXT.read), [...L.map(s => `${s.name} · €${FARE}`), 'Walk. It is faster.'], 120); if (!(r >= 0 && r < L.length) || G.mission || G.heat > 0 || P.veh) return;
  if (G.money < FARE) { S.bad(); await talk('KTEL Ioannina', 'ΚΤΕΛ · timetable, more or less', TXT.poor, null, 120); return; }
  const to = L[r], I = CAST.iraklis; G.money -= FARE; S.horn(); await talk(I[0], I[1], pick(TXT.on), null, I[2]); G.lock = 1; ui.fade(true); await new Promise(q => setTimeout(q, 1100)); sky.t = (sky.t + .3 + Math.hypot(to.x - from.x, to.z - from.z) / 4200) % 24;
  const M = W.main, d = to.k > M.length / 2 ? -1 : 1, a = M[to.k], b = M[Math.max(0, Math.min(M.length - 1, to.k + d * 2))], w = Math.atan2(b[0] - a[0], b[1] - a[1]), p = free(to.x + Math.sin(to.yaw) * 1.2 + Math.sin(w) * 1.6, to.z + Math.cos(to.yaw) * 1.2 + Math.cos(w) * 1.6, .5); warp(p.x, p.z, w); G.cam.yaw = w; /* and there it goes */ leave(to); await new Promise(q => setTimeout(q, 700)); G.lock = 0; ui.fade(false); bark(bus.v, pick(TXT.off), 4.5, 2.9); 
}
packs.pop.push(q => { scene = q.scene; stops.length = 0; bus = null; busy = false; for (const [name, sign, x, z] of AT) { const s = site(x, z); if (!s) continue; Object.assign(s, { name, sign }); stops.push(s); build(s); (G.sights || (G.sights = [])).push({ x: s.x, z: s.z, t: 'B', c: '#1d6b72', near: 1 }); } });
packs.tick.push(dt => {
  if (G.past) return; if (bus) { const v = bus.v; bus.t += dt; const e = bus.path[bus.path.length - 1]; if (P.veh === v || !G.vehicles.includes(v)) bus = null; else if (dist2(v, P) > 130 || bus.t > 45 && dist2(v, P) > 40 || Math.hypot(v.x - e[0], v.z - e[1]) < 9) { rmVeh(v); bus = null; } else drive(v, bus.path, { x: e[0], z: e[1] }, dt, 9, dist2(v, P) < 4.5); }
  if (G.low || busy || G.mission || P.veh || P.swim || P.carry || G.over || G.cine || G.room || G.lock || G.sit || G.heat > 0 || talking()) return;
  const i = stops.findIndex(s => dist2(s, P) < 2.3); if (i >= 0) G.low = { text: ASK, btn: 'Bus', f: () => { busy = true; ride(i).catch(() => {}).finally(() => { busy = false; G.lock = 0; }); } };
});
