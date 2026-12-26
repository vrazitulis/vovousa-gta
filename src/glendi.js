// Some evenings somebody brings a clarinet to the square, a circle forms, and there is always one gap in it.
import { THREE, pick, dist2, clamp, TAU } from './util.js';
import { sky, groundAt, free } from './world.js';
import { G, P, Npc, rmNpc, puff } from './game.js';
import { props } from './village.js';
import { S, radio } from './audio.js';
import { ui, talk, bark, tk, talking } from './ui.js';
import { packs, CAST, TALK, steps } from './missions.js';
import { wx } from './weather.js';

CAST.thymios = ['Barba-Thymios', 'Μπάρμπα-Θύμιος · clarinet, evenings', 124];
TALK.thymios = ['I play until *eleven*. Then the police come. Then *he* dances.', 'Lakis plays *faster*. I play *sadder*. In Epirus, sad wins.', 'This one is called “In Threes”. Do not ask why. *Count*.', 'My father played this at the bridge. The bridge *cried*. That is where the river comes from.'];
const CALL = ['*Opa!* Come in, there is a gap here!', 'Zisi! The circle is *missing a tooth!*', 'Dance, my child! It is cheaper than the *doctor!*', 'Slowly, slowly! My hip is from *1952!*'];
const WELL = ['*Look at him!* That is his *grandfather’s* left foot!', 'Twenty years in Stuttgart, and the knees *remember!*', 'Somebody *marry* that boy!'], SOSO = ['Not bad. For a *German*.', 'He got the *middle* right.'], BAD = ['He dances like he *parks*.', 'That was my foot. And that was my *other* foot.', 'It was brave. Let us call it *brave*.'];
const RING = 4.7, N = 8, FROM = 19.4, TO = 23.3; let scene = null, on = false, folk = [], man = null, eve = -1, tonight = false, was = 0, base = 0, d = null, paid = -1, shout = 6, lights = false, next = 0;
const evening = () => sky.t >= FROM && sky.t < TO, V = new THREE.Vector3();
const unseen = (x, z) => { const q = Math.hypot(x - P.x, z - P.z); if (q > 70 || document.getElementById('fade')?.classList.contains('on')) return true; V.set(x, groundAt(x, z) + 1, z).project(G.camera); return V.z > 1 || Math.abs(V.x) > 1.15 || Math.abs(V.y) > 1.2; };
const WHO = [['yiayia'], ['old'], ['woman', { top: '#3f6f8c' }], ['man', { top: '#8c3f34' }], ['yiayia', { scarf: '#6a2f4a' }], ['old', { cap: '#5a4a3a', vest: '#4a3a30' }], ['woman', { top: '#c9a24a', skirt: '#5a2f38' }], ['man', { top: '#e4e0d4' }]];
const slot = i => base + .55 + i / N * (TAU - .75); // the gap is where nobody stands
/** Straight to where he belongs; the last steps are taken out of sight, or after a while anyway. */
const walkIn = (n, at, then) => { let t = 0; n.ai = (q, dt) => { const [x, z] = at(), r = Math.hypot(x - q.x, z - q.z); t += dt; if (r < .75 || t > 30 && unseen(q.x, q.z) && unseen(x, z) || t > 60) { q.x = x; q.z = z; q.ai = null; then(q); return 0; } return q.step(x, z, r > 9 ? 1.9 : 1.35, dt); }; };
const EDGE = [[62, 27], [58, 33], [47, 31], [66, 14], [58, 2], [38, -6], [50, -4]]; // where people come onto the square
const door = () => { const c = props.square; for (const q of EDGE.slice().sort(() => Math.random() - .5)) if (unseen(q[0], q[1])) { const f = free(q[0], q[1], .4); return f; } const f = EDGE.map(q => [dist2({ x: q[0], z: q[1] }, P), q]).sort((a, b) => b[0] - a[0])[0]; return f[0] > 24 ? free(f[1][0], f[1][1], .4) : null; };
const spot = i => { const c = props.square, a = slot(i); return [c.x + Math.cos(a) * RING, c.z + Math.sin(a) * RING]; };
function place(i) { let [x, z] = spot(i), far = null; if (!unseen(x, z)) { far = door(); if (!far) return; x = far.x; z = far.z; } const n = new Npc(scene, { look: WHO[i][0], over: WHO[i][1], x, z, fixed: 1, state: far ? 'stand' : 'dance', rad: RING, ang: slot(i), ring: i }); folk[i] = n; if (far) walkIn(n, () => spot(i), q => { q.state = 'dance'; q.ang = slot(i); }); }
function player() { const c = props.square; let x = c.x, z = c.z, far = null; if (!unseen(x, z)) { far = door(); if (!far) return; x = far.x; z = far.z; } man = new Npc(scene, { id: 'thymios', look: 'music', over: { hair: '#bdb7ad', cap: '#2e2a28' }, x, z, name: CAST.thymios[0], voice: CAST.thymios[2], fixed: 1, mode: far ? null : 'play' }); man.yaw = 2; man.here = !far; if (far) walkIn(man, () => [c.x, c.z], q => { q.here = 1; q.mode = 'play'; }); }
function end() { on = false; if (lights) { props.party.visible = false; lights = false; } if (!G.mission) { radio.party = false; } radio.far = 1; for (const n of folk) if (n && !n.gone && n.state === 'dance') { n.state = 'walk'; n.fixed = 0; n.t = 0; } for (const n of folk) if (n) n.ai = null; if (man) { man.mode = null; man.ai = null; } }
function clear() { for (let i = 0; i < folk.length; i++) { const n = folk[i]; if (n && (n.gone || unseen(n.x, n.z))) { if (!n.gone) rmNpc(n); folk[i] = null; } } if (man && unseen(man.x, man.z)) { rmNpc(man); if (G.byId.thymios === man) delete G.byId.thymios; man = null; } }
function join() { const c = props.square, a = base + .175 - .05; P.x = c.x + Math.cos(a) * RING; P.z = c.z + Math.sin(a) * RING; P.y = P.sy = groundAt(P.x, P.z); P.vx = P.vz = P.speed = 0; P.dance = 1; d = steps(c, P.y, 36); d.k = G.onKey; G.onKey = q => q === 'KeyE' || q === 'Space' ? (quit(), true) : d.k(q); G.cineNew = 1; ui.help(tk('Hit the arrows on the beat. *E* to stop.', 'Tap the arrows on the beat.'), 5); }
function quit() { if (!d) return; d.stop(); d = null; P.dance = 0; G.cine = null; G.camHold = 0; const c = props.square, a = Math.atan2(P.z - c.z, P.x - c.x), q = free(c.x + Math.cos(a) * (RING + 1.6), c.z + Math.sin(a) * (RING + 1.6), .4); P.x = q.x; P.z = q.z; P.y = P.sy = groundAt(q.x, q.z); }
function finish() { const k = d.score(), L = folk.filter(n => n && !n.gone && !(n.down > 0)); quit(); const n = L.length ? pick(L) : man; if (k >= .7) { S.good(); if (n) bark(n, pick(WELL), 4.5); puff(P.x, P.y + 2.1, P.z, { n: 18, c: '#7fbf7a', s: 2, vy: 1.4, z: .2, g: 2, l: 1.6, gr: 0, a: 1 }); if (paid !== eve) { paid = eve; G.money += 15; ui.help(`*${Math.round(k * 100)}%* in step. They stick banknotes to your forehead: *€15*.`, 6); } else ui.help(`*${Math.round(k * 100)}%* in step. The banknotes stay where they are: once an evening is *enough*.`, 5); } else { S.ui(); if (n) bark(n, pick(k > .4 ? SOSO : BAD), 4.5); ui.help(`*${Math.round(k * 100)}%* in step.`, 4); } }
packs.pop.push(q => { scene = q.scene; on = false; folk = []; man = null; d = null; eve = -1; was = 0; tonight = false; lights = false; radio.far = 1; });
packs.tick.push(dt => {
  if (G.past) return; if (evening() && !was) { eve++; radio.pi = eve % 2; tonight = eve === 0 || Math.random() < .6; } was = evening();
  if (d) { if (G.mission || P.veh || P.hurtT > 0 || G.over || G.room || !on) quit(); else if (d.tick()) finish(); }
  const want = evening() && tonight && G.done.has('coffee') && !G.mission && wx.rain < .25; if (!want) { if (on) end(); if (folk.some(Boolean) || man) clear(); return; }
  const c = props.square, r = dist2(c, P); if (!folk.some(n => n && n.ai)) base += dt * .32; /* it only turns once everybody has found a hand */ if (!on) { if (r > 170) return; on = true; } if (r > 230) { end(); clear(); return; }
  if (!man) player(); else if (man.here) man.mode = 'play'; if ((next -= dt) < 0) { const i = [...Array(N).keys()].find(k => !folk[k] || folk[k].gone); if (man && i !== undefined) { place(i); next = unseen(c.x, c.z) ? 0 : .8 + Math.random() * 1.4; } }
  for (let i = 0; i < N; i++) { const n = folk[i]; if (!n || n.gone) continue; if (n.state === 'dance') n.ang = slot(i); else if (n.state === 'walk' && unseen(n.x, n.z) && unseen(c.x, c.z)) { n.state = 'dance'; n.fixed = 1; } }
  if (!lights && !props.party.visible) { props.party.visible = lights = true; } if (man && !G.mission) { radio.party = !P.veh && r < 95 && !!man.here && !(man.down > 0); radio.far = Math.pow(clamp(1.12 - r / 85, 0, 1), 1.6) * (G.room ? .25 : 1); }
  if ((shout -= dt) < 0) { shout = 13 + Math.random() * 14; const L = folk.filter(n => n && !n.gone && n.state === 'dance'); if (r < 24 && L.length && !talking() && !d) bark(pick(L), pick(CALL), 4); }
  if (d || G.low || P.veh || P.carry || P.swim || G.over || G.cine || G.room || G.lock || G.sit || G.heat > 0 || talking() || !man || !man.here || r < 2.2 || r > RING + 2.4 || folk.filter(n => n && n.state === 'dance').length < 4) return; G.low = { text: 'E — join the *dance*', btn: 'Dance', f: join };
});
export const glendi = { get on() { return on; }, get folk() { return folk; }, get dancing() { return d; }, get man() { return man; } };
