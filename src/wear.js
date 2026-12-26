// Zisis' wardrobe (things earned in the missions) and the camera: a photograph of the village, stopped in time.
import { clamp } from './util.js';
import { sky, groundAt, updateSky } from './world.js';
import { G, P, persist } from './game.js';
import { ui, el } from './ui.js';
import { MISSIONS, packs } from './missions.js';
import { animPerson } from './actors.js';
import { suitColour } from './people.js';
import { S } from './audio.js';

// ---------- the wardrobe ----------
/** [slot, id, name, note, mission that earns it (or a test), what it changes] */
const CLOTHES = [
  ['suit', 'blue', 'The blue one', 'Your cousin’s. He is not asking for it back.', null, null],
  ['suit', 'red', 'Panigyri red', 'Hides the wine.', 'panigyri', '#b3202c'],
  ['suit', 'black', 'Customs black', 'Nobody saw you. In a tracksuit.', 'still', '#24262b'],
  ['suit', 'green', 'Forest green', 'With the compliments of the fire brigade.', 'fire', '#1f6b3a'],
  ['suit', 'pink', 'Kerasies pink', 'It was red before Morfo washed it.', 'kerasies', '#d2608f'],
  ['suit', 'gold', 'Wedding gold', 'Four hundred relatives can’t be wrong.', 'wedding', '#c08a1e'],
  ['head', 'none', 'Bare head', 'Yiayia worries.', null, {}],
  ['head', 'cap', 'Shepherd’s cap', 'Smells of sheep, but only when it rains.', 'sheep', { cap: '#3b3a38' }],
  ['head', 'sun', 'Straw hat', 'The bees have moved out. Mostly.', 'bees', { hat: 'sun' }],
  ['head', 'cop', 'Thanasis’ spare cap', 'He thinks it’s in the wash.', 'getaway', { hat: 'cop' }],
  ['face', 'none', 'Nothing', 'That is your face. It is fine.', null, {}],
  ['face', 'shades', 'Sunglasses', 'From the glove box of the *Kolonaki Edition*.', 'suv', { shades: 1 }],
  ['face', 'glasses', 'Reading glasses', 'You look as if you had finished school.', 'haunted', { glasses: 1 }],
  ['neck', 'chain', 'The gold chain', 'Gold *colour*.', null, { chain: 1 }],
  ['neck', 'none', 'Without the chain', 'Suddenly a serious man.', null, { chain: 0 }],
  ['neck', 'camera', 'A camera', 'You are now officially a tourist.', 'camper', { chain: 0, camera: 1 }],
  ['neck', 'cross', 'A priest’s cross', 'On loan. From the priest. He knows. He will know.', 'paraskevi', { chain: 0, cross: 1 }],
];
const SLOT = { suit: 'Track suit', head: 'Head', face: 'Face', neck: 'Neck' }, on = { suit: 'blue', head: 'none', face: 'none', neck: 'chain' };
const has = c => !c[4] || G.done.has(c[4]), find = (s, id) => CLOTHES.find(c => c[0] === s && c[1] === id);
/** Puts on what is chosen. In 1943 he goes as he came: in blue, without the fun. */
function dress() { if (!G.hero || !G.hero.userData.o || !G.hero.userData.mesh) return; const o = G.hero.userData.o, past = !!G.past; for (const k of ['cap', 'hat', 'shades', 'glasses', 'camera', 'cross']) o[k] = undefined; o.chain = 1; for (const s of ['head', 'face', 'neck']) { const c = find(s, on[s]); if (c && has(c) && !past) Object.assign(o, c[5]); } const c = find('suit', on.suit); suitColour(!past && c && has(c) ? c[5] : null, o); G.hero.userData.lod = -1; }
persist.wear = { get: () => on.suit === 'blue' && on.head === 'none' && on.face === 'none' && on.neck === 'chain' ? undefined : { ...on }, set: q => { if (q) for (const s in on) if (typeof q[s] === 'string' && find(s, q[s])) on[s] = q[s]; was = null; } };
let was = null, count = -1; packs.tick.push(() => { const k = `${!!G.past}|${G.hero && G.hero.id}`; if (k !== was) { was = k; dress(); } if (count < 0) count = G.done.size; else if (G.done.size !== count) { const n = CLOTHES.find(c => c[4] && G.done.has(c[4]) && !known.has(c[4])); count = G.done.size; for (const c of CLOTHES) if (c[4] && G.done.has(c[4])) known.add(c[4]); if (n && !G.past) setTimeout(() => ui.help(`New in the wardrobe: *${n[2]}*. You find it in the pause menu.`, 7), 9000); } });
const known = new Set();
function sheet() {
  const L = el('wearlist'); L.innerHTML = ''; for (const s in SLOT) { const h = document.createElement('h3'); h.textContent = SLOT[s]; L.append(h); for (const c of CLOTHES.filter(q => q[0] === s)) {
    const ok = has(c), b = document.createElement(ok ? 'button' : 'div'), m = !ok && MISSIONS.find(q => q.id === c[4]); b.className = 'job' + (ok ? ' go' : ''); b.innerHTML = `<i>${ok ? on[s] === c[1] ? '✓' : '' : '?'}</i><span><b>${ok ? c[2] : 'Not yet'}</b><span>${ok ? c[3].replace(/\*(.+?)\*/g, '<em style="font:inherit;font-style:italic;color:inherit">$1</em>') : `Finish <b>${m ? m.en : c[4]}</b> first.`}</span></span>`;
    if (s === 'suit' && ok) b.querySelector('i').style.background = c[5] || '#1747b5'; if (ok) { b.setAttribute('aria-pressed', on[s] === c[1]); b.onclick = () => { on[s] = c[1]; dress(); S.tick && S.tick(); G.save && G.save(); const i = [...L.querySelectorAll('button')].indexOf(b); sheet(); L.querySelectorAll('button')[i].focus({ preventScroll: true }); }; } L.append(b); } }
}
export function openWear() { sheet(); }

// ---------- the camera ----------
const POSES = [['Stand', 'idle', 0], ['Dance', 'dance', 0], ['Sit', 'sit', 0], ['Argue', 'talk', 0], ['Despair', 'angry', 0], ['Hold on', 'jump', 0]]; let pose = 0, keep = null;
export const photo = { on: false };
/** Freezes the world and lets the camera go round. */
export function openPhoto() { if (photo.on || G.cine) return false; Object.assign(photo, { on: true, yaw: P.yaw + Math.PI + .5, pitch: .08, r: P.veh ? 8 : 4.2, h: P.veh ? 1.3 : 1.25, x: 0, fov: 45 }); keep = { t: sky.t, y: G.hero.position.y }; pose = 0; seen = ''; el('photo').hidden = false; el('hud').hidden = true; el('ptime').value = sky.t; el('ppose').disabled = !!P.veh || !!P.swim; label(); return true; }
export function closePhoto() { if (!photo.on) return; photo.on = false; sky.t = keep.t; G.hero.position.y = keep.y; el('photo').hidden = true; el('hud').hidden = false; for (const k of ['cineNew']) G[k] = 0; }
const label = () => { el('ppose').textContent = 'Pose: ' + POSES[pose][0]; };
let seen = '', until = 0; /** Is a new picture needed? A still one is not drawn again and again. */
export const moved = now => { const q = photo, k = [q.yaw, q.pitch, q.r, q.h, q.x, q.fov, sky.t, pose, innerWidth, innerHeight].join(); if (k !== seen) { seen = k; until = now + 700; } return now < until; };
/** One still frame: places the camera, moves the hero into his pose. */
export function shootFrame(cam, dt) {
  const q = photo, t = { x: P.x, y: (P.veh ? P.veh.y : P.y) + q.h, z: P.z }, c = Math.cos(q.pitch); let x = t.x + Math.sin(q.yaw) * c * q.r, z = t.z + Math.cos(q.yaw) * c * q.r, y = t.y + Math.sin(q.pitch) * q.r; if (!G.room) y = Math.max(y, groundAt(x, z, y + 2) + .25); cam.position.set(x, y, z); cam.lookAt(t.x + Math.cos(q.yaw) * q.x, t.y, t.z - Math.sin(q.yaw) * q.x); if (cam.fov !== q.fov) { cam.fov = q.fov; cam.updateProjectionMatrix(); }
  if (pose) animPerson(G.hero, dt, { v: 0, mode: POSES[pose][1], beat: 1.35, vy: 0 }); updateSky(0, P);
}
function save(canvas, draw) { draw(); canvas.toBlob(b => { if (!b) return; const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = `vovousa-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.jpg`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); }, 'image/jpeg', .93); const f = el('pflash'); f.style.transition = 'none'; f.style.opacity = .9; requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = 'opacity .45s'; f.style.opacity = 0; })); S.click ? S.click() : S.tick && S.tick(); G.stats.photos = (G.stats.photos || 0) + 1; }
/** a: { canvas, draw(), leave() } */
export function initPhoto(a) {
  const B = el('photo'), F = new Map(); let gap = 0; const zoom = k => { photo.r = clamp(photo.r * k, 1.1, 40); };
  B.addEventListener('pointerdown', e => { if (e.target.closest('.pbar')) return; B.setPointerCapture(e.pointerId); F.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; });
  B.addEventListener('pointermove', e => { const o = F.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; F.set(e.pointerId, [e.clientX, e.clientY]); if (F.size === 2) { const [p, q] = [...F.values()], g = Math.hypot(p[0] - q[0], p[1] - q[1]); if (gap) zoom(gap / g); gap = g; photo.h = clamp(photo.h + dy * .002, .1, 6); return; } if (e.buttons & 2 || e.shiftKey) { photo.x = clamp(photo.x + dx * .004, -4, 4); photo.h = clamp(photo.h + dy * .004, .1, 8); return; } photo.yaw -= dx * .006; photo.pitch = clamp(photo.pitch + dy * .005, -.5, 1.4); });
  for (const t of ['pointerup', 'pointercancel']) B.addEventListener(t, e => { F.delete(e.pointerId); gap = 0; }); B.addEventListener('contextmenu', e => e.preventDefault()); B.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .0012)); }, { passive: false });
  el('ptime').oninput = e => { sky.t = +e.target.value; }; el('plens').oninput = e => { photo.fov = +e.target.value; }; el('ppose').onclick = () => { pose = (pose + 1) % POSES.length; label(); }; el('pshoot').onclick = () => save(a.canvas, a.draw); el('pdone').onclick = a.leave;
  document.addEventListener('keydown', e => { if (!photo.on) return; if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); e.stopImmediatePropagation(); a.leave(); } else if ((e.code === 'Enter' || e.code === 'Space') && !e.target.closest('button')) { e.preventDefault(); save(a.canvas, a.draw); e.stopImmediatePropagation(); } else if (!e.target.closest('input')) e.stopImmediatePropagation(); }, true);
}
