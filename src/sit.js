// A free chair at the kafeneio: sit down, drink something, listen, and let the day go by without you.
import { THREE, MB, VMAT, pick, dist2 } from './util.js';
import { heightAt, sky, free } from './world.js';
import { G, P } from './game.js';
import { animPerson } from './actors.js';
import { S } from './audio.js';
import { ui, talk, bark, tk, talking } from './ui.js';
import { packs, CAST } from './missions.js';
import { props } from './props.js';

const COFFEE = ['Medium? You look like a *medium*.', 'You sit like your grandfather. He sat here for *eleven years*.', 'That chair is *Mitsos’*. Sit. He is dead since Tuesday. Of *what*, nobody knows. He is at the dentist.', 'I did not see you come. So you were *always* here.'];
const AFTER = ['The coffee was cold *an hour* ago. This is how it should be.', 'You slept. We all watched. It was a *good* evening.', 'Good morning. Nobody woke you. It was *beautiful*.'];
const TABLE = ['He sat down. Now it is *official*.', 'In my day a chair like that was for *three* people.', 'Do not move the table. It is level only *there*.', 'If you stay one more hour, you have to *vote* here.', 'They say there will be rain. They say it since *1974*.', 'The one from Stuttgart is sitting. Write it down.'];
let me = null, cup = null, wait = 0, busy = false, scene = null, sip = 0;
const taken = s => G.npcs.some(n => !n.hidden && !n.down && Math.abs(n.x - s.x) < .7 && Math.abs(n.z - s.z) < .7);
const seatNear = () => { let b = null, e = 1.5; for (const t of props.tables || []) for (const s of t.seats) { const d = dist2(s, P); if (d < e && !taken(s)) { e = d; b = { ...s, t }; } } return b; };
function down(s) { me = { ...s, y: heightAt(s.x, s.z), t0: G.time }; P.x = s.x; P.z = s.z; P.y = P.sy = me.y; P.vx = P.vz = P.vy = P.speed = 0; P.yaw = s.h; wait = 5 + Math.random() * 6; G.sit = sit; ui.help(tk('*E* to order or let time pass. Walk to get up.', 'Tap *Order* to drink or let time pass. Walk to get up.'), 6); }
export function up() { if (!me) return; const p = free(me.x - Math.sin(me.h) * .75, me.z - Math.cos(me.h) * .75, .36); if (dist2(me, P) < .5) { P.x = p.x; P.z = p.z; P.y = heightAt(p.x, p.z); } me = null; G.sit = null; if (cup) { cup.visible = false; } }
const key = c => !!G.keys[c];
function sit(dt) {
  if (dist2(me, P) > .5 || G.mission || P.veh || G.over || P.hurtT > 0 || G.heat > 0) { up(); return; } const move = !talking() && !busy && !G.lock && G.time - me.t0 > .4 && (key('KeyW') || key('KeyS') || key('KeyA') || key('KeyD') || key('Space') || key('ArrowUp') || key('ArrowDown') || Math.hypot(G.touch.x, G.touch.y) > .4 || G.touch.jump); if (move) { G.touch.jump = 0; up(); return; }
  P.x = me.x; P.z = me.z; P.y = P.sy = me.y; P.vx = P.vz = P.vy = P.speed = 0; P.ground = true; P.yaw = me.h; P.mode = 'sit'; if (sip > 0) { sip -= dt; P.hp = Math.min(100, P.hp + dt * 4); }
  const H = G.hero; H.position.set(P.x, P.y, P.z); H.rotation.set(0, P.yaw, 0); animPerson(H, dt, { mode: 'sit', near: 1, left: 99, beat: G.beat });
  if (!talking() && (wait -= dt) < 0) { wait = 14 + Math.random() * 16; const L = G.npcs.filter(n => !n.hidden && !(n.down > 0) && n.id !== 'stergios' && dist2(n, P) < 13); if (L.length) { const n = pick(L); bark(n, (G.gossip && G.gossip(n)) || pick(TABLE), 4.2); } }
}
function serve() { if (!cup) { const b = new MB(); b.cyl('#f4f2ec', .075, .06, .012, 0, .006, 0); b.cyl('#f4f2ec', .036, .028, .055, 0, .04, 0); b.cyl('#2c1a10', .031, .031, .004, 0, .066, 0); b.cyl('#dfeef2', .032, .028, .11, .13, .055, .03); cup = new THREE.Mesh(b.build(), VMAT); cup.castShadow = true; scene.add(cup); } const t = me.t, k = .30; cup.position.set(t.x + (me.x - t.x) * k, heightAt(t.x, t.z) + .755, t.z + (me.z - t.z) * k); cup.visible = true; }
const clock = () => sky.t < 5 || sky.t >= 20 ? ['Sit here until morning', 8] : sky.t >= 16.5 ? ['Sit here until night', 21.5] : ['Sit here until evening', 18.6];
async function order() {
  busy = true; try { const [n, s, hz] = CAST.stergios, far = clock(), r = await talk(n, s, pick(COFFEE), ['A Greek coffee · €2', 'Let an hour go by', far[0], 'Nothing. I am just sitting.'], hz); if (!me) return;
    if (r === 0) { if (G.money < 2) { S.bad(); await talk(n, s, 'No money? Then you drink it and *I* will be sad.', null, hz); } else { G.money -= 2; S.good(); } if (me) { serve(); sip = 14; } }
    else if (r === 1 || r === 2) { const h0 = sky.t; ui.fade(true); await new Promise(q => setTimeout(q, 900)); sky.t = r === 1 ? (h0 + 1) % 24 : far[1]; P.hp = 100; await new Promise(q => setTimeout(q, 500)); ui.fade(false); if (me) await talk(n, s, AFTER[r === 1 ? 0 : far[1] === 8 ? 2 : 1], null, hz); } } catch { /* called away */ } finally { busy = false; }
}
packs.pop.push(q => { scene = q.scene; me = null; cup = null; G.sit = null; });
const ASK = 'E — *order* something, or let time pass';
packs.tick.push(() => {
  if (G.past) return; if (me && !busy && !talking() && !G.lock) { G.hint = ASK; G.btn = 'Order'; if (G.useE()) { G.hint = G.btn = null; order(); } return; } if (G.hint === ASK) G.hint = G.btn = null;
  if (me || G.low || busy || G.mission || P.veh || P.swim || P.carry || G.over || G.cine || G.room || G.lock || talking() || P.speed > 2.5 || !G.done.has('coffee')) return; const s = seatNear(); if (s) G.low = { text: 'E — *sit down*', btn: 'Sit', f: () => down(s) };
});
export const sitting = { get me() { return me; }, get cup() { return cup; } };
